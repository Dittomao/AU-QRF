import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CAMPUS_LANDMARKS,
  LIGHTING_PRESETS,
  type LandmarkId,
  type LightingPresetId,
  type ViewModeId,
  clampCameraTarget,
  computeSunPosition,
  dampValue,
  getLandmarkById,
} from '../campus/campusData';
import {
  DISSECTABLE_BUILDINGS,
  computeEmergencyChoreography,
  computeFloorPeelTransform,
  computeRoofPeelTransform,
  getBeaconWorldPosWithDissection,
  getBeaconsForFloor,
  type DissectableBuildingId,
  type EmergencyCameraChoreography,
  type FloorDissectionState,
  type QRBeacon,
} from '../campus/qrDispatch';
import {
  buildCampusStructures,
  type BuiltCampusStructures,
} from './buildings';
import {
  buildCampusEnvironment,
  type CampusEnvironment,
} from './environment';
import {
  createCampusMaterials,
  type CampusMaterialLibrary,
} from './materials';
import {
  createQRFVisuals,
  type QRFVisualController,
} from './qrfVisuals';
import {
  createCampusTextures,
  type CampusTextureSet,
} from './textures';

export interface CampusSceneCallbacks {
  onSelectLandmark: (id: LandmarkId) => void;
  onHoverLandmark: (id: LandmarkId | null) => void;
  onContextLost: (lost: boolean) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class CampusSceneManager {
  private container: HTMLElement;
  private callbacks: CampusSceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;

  private textures: CampusTextureSet;
  private materials: CampusMaterialLibrary;
  private structures: BuiltCampusStructures;
  private environment: CampusEnvironment;
  private qrfVisuals: QRFVisualController;
  private envRenderTarget: THREE.WebGLRenderTarget;

  // Render pacing & transition state
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private disposed = false;
  private lastFrameMs = 0;
  private elapsedSec = 0;

  // Camera flight, roof cutaway & multi-floor dissection state
  private flyActive = false;
  private desiredCamPos = new THREE.Vector3();
  private desiredTarget = new THREE.Vector3();
  private roofLiftTarget = 0;
  private roofLiftCurrent = 0;

  private dissection: FloorDissectionState = {
    buildingId: null,
    mode: 'whole',
    activeFloorIndex: 0,
  };
  private explodeProgress = new Map<DissectableBuildingId, number>();
  private floorPeelMap = new Map<string, number>();
  private roofPeelMap = new Map<DissectableBuildingId, number>();
  private activeEmergencyBeacon: QRBeacon | null = null;
  private emergencyReveal: {
    beacon: QRBeacon;
    choreo: EmergencyCameraChoreography;
    elapsed: number;
  } | null = null;

  // Selection, hover, and raycasting
  private selectedId: LandmarkId = 'overview';
  private hoveredId: LandmarkId | null = null;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private lastHoverRaycastMs = 0;
  private showLabels = true;
  private labelElements = new Map<LandmarkId, HTMLElement>();
  private qrBeaconElements = new Map<string, HTMLElement>();
  private compassNeedleEl: HTMLElement | null = null;

  // Keyboard pan state
  private keysPressed = new Set<string>();
  private keyLoopActive = false;

  // Reusable scratch objects (zero GC in render loop)
  private readonly _projVec = new THREE.Vector3();
  private readonly _forward = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();
  private readonly _up = new THREE.Vector3(0, 1, 0);
  private readonly _panDelta = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: CampusSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.dataset.testid = 'campus-webgl-canvas';
    container.appendChild(this.renderer.domElement);

    // Scene & horizon-matched exponential fog
    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xd4e7f5, 0.0021);
    this.scene.fog = this.fog;

    // Mandatory RoomEnvironment IBL on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Camera framed on Aerial Masterplan hero view
    const overview = getLandmarkById('overview');
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.8, 1600);
    this.camera.position.set(
      overview.cameraPos.x,
      overview.cameraPos.y,
      overview.cameraPos.z,
    );
    this.desiredCamPos.copy(this.camera.position);
    this.desiredTarget.set(
      overview.cameraTarget.x,
      overview.cameraTarget.y,
      overview.cameraTarget.z,
    );

    // OrbitControls (minPolarAngle 0.04 allows crisp Top-Down Map View comparison)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.desiredTarget);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 16;
    this.controls.maxDistance = 520;
    this.controls.maxPolarAngle = Math.PI * 0.465;
    this.controls.minPolarAngle = 0.04;
    this.controls.panSpeed = 0.95;
    this.controls.update();

    // Three-point warm/cool outdoor lighting rig (single shadow caster covering full 55-acre map)
    this.sunLight = new THREE.DirectionalLight(0xfff6e5, 2.65);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 560;
    const d = 178;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x8ec8fa, 0x4c6840, 1.05);
    this.scene.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight(0xcbe3ff, 0.5);
    this.rimLight.position.set(-110, 65, -95);
    this.scene.add(this.rimLight);

    // Build textures, materials, buildings & campus landscape
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createCampusTextures(maxAniso);
    this.materials = createCampusMaterials(this.textures, this.isSoftwareGl);
    this.environment = buildCampusEnvironment(this.materials);
    this.structures = buildCampusStructures(this.materials);
    this.qrfVisuals = createQRFVisuals(this.materials);
    this.scene.add(this.environment.root);
    this.scene.add(this.structures.root);
    this.scene.add(this.qrfVisuals.root);

    // Configure raycaster for proxy collision layer 1 only
    this.raycaster.layers.set(1);

    // Apply default Bengaluru Noon lighting
    this.setLightingPreset('noon');

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.requestRender();
  }

  public setLabelElement(id: LandmarkId, el: HTMLElement | null) {
    if (el) {
      this.labelElements.set(id, el);
      this.updateProjectedLabels();
    } else {
      this.labelElements.delete(id);
    }
  }

  public setCompassElement(el: HTMLElement | null) {
    this.compassNeedleEl = el;
    this.updateProjectedLabels();
  }

  public setShowLabels(show: boolean) {
    this.showLabels = show;
    this.updateProjectedLabels();
  }

  public flyToLandmark(id: LandmarkId) {
    const lm = getLandmarkById(id);
    this.selectedId = id;
    this.emergencyReveal = null;
    this.desiredCamPos.set(lm.cameraPos.x, lm.cameraPos.y, lm.cameraPos.z);
    this.desiredTarget.set(lm.cameraTarget.x, lm.cameraTarget.y, lm.cameraTarget.z);
    this.flyActive = true;
    this.updateHighlights();
    this.requestRender();
  }

  public setLightingPreset(presetId: LightingPresetId) {
    const p = LIGHTING_PRESETS[presetId];
    const sunPos = computeSunPosition(p.sunElevationDeg, p.sunAzimuthDeg, 240);
    this.sunLight.position.set(sunPos.x, sunPos.y, sunPos.z);
    this.sunLight.color.setHex(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;

    this.hemiLight.color.setHex(p.hemiSkyColor);
    this.hemiLight.groundColor.setHex(p.hemiGroundColor);
    this.hemiLight.intensity = p.hemiIntensity;

    this.rimLight.color.setHex(p.rimColor);
    this.rimLight.intensity = p.rimIntensity;

    this.fog.color.setHex(p.fogColor);
    this.fog.density = p.fogDensity;

    this.environment.skyUniforms.uTopColor.value.setHex(p.skyTopColor);
    this.environment.skyUniforms.uHorizonColor.value.setHex(p.skyHorizonColor);
    this.environment.skyUniforms.uGroundColor.value.setHex(p.skyGroundColor);
    this.environment.skyUniforms.uSunDir.value
      .set(sunPos.x, sunPos.y, sunPos.z)
      .normalize();

    this.renderer.toneMappingExposure = p.exposure;
    this.materials.setEmissiveLevels(p.windowEmissive, p.lampEmissive);
    this.requestRender();
  }

  public setQrBeaconElement(beaconId: string, el: HTMLElement | null) {
    if (el) {
      this.qrBeaconElements.set(beaconId, el);
      this.updateProjectedLabels();
    } else {
      this.qrBeaconElements.delete(beaconId);
    }
  }

  public setFloorDissection(next: FloorDissectionState) {
    const matchesReveal =
      this.emergencyReveal !== null &&
      next.mode === 'floor' &&
      next.buildingId === this.emergencyReveal.beacon.buildingId &&
      next.activeFloorIndex === this.emergencyReveal.beacon.floorIndex;

    if (!matchesReveal) {
      this.emergencyReveal = null;
    }

    this.dissection = { ...next };
    this.syncEmergencyVisualPosition();
    this.updateProjectedLabels();
    this.requestRender();
  }

  public setActiveEmergencyBeacon(beacon: QRBeacon | null) {
    this.activeEmergencyBeacon = beacon;
    this.syncEmergencyVisualPosition();
    this.updateProjectedLabels();
    this.requestRender();
  }

  /**
   * Intuitive 2-stage emergency reveal when a QR code is triggered:
   * 1) Smoothly navigates camera toward the triggered side/corner of the building.
   * 2) Stagger-peels roof & upper stories upward (just like Roof Cutaway) while zooming
   *    onto the illuminated warning area & incoming QRF route.
   */
  public triggerEmergencyReveal(beacon: QRBeacon) {
    this.selectedId = beacon.buildingId;
    this.activeEmergencyBeacon = beacon;
    this.dissection = {
      buildingId: beacon.buildingId,
      mode: 'floor',
      activeFloorIndex: beacon.floorIndex,
    };
    this.flyActive = false;
    this.emergencyReveal = {
      beacon,
      choreo: computeEmergencyChoreography(beacon),
      elapsed: 0,
    };
    this.updateHighlights();
    this.syncEmergencyVisualPosition();
    this.updateProjectedLabels();
    this.requestRender();
  }

  public flyToFloorDissection(
    buildingId: DissectableBuildingId,
    floorIndex?: number,
    mode?: FloorDissectionState['mode'],
  ) {
    const lm = getLandmarkById(buildingId);
    const spec = DISSECTABLE_BUILDINGS[buildingId];
    this.selectedId = buildingId;
    this.emergencyReveal = null;
    const fIdx = floorIndex ?? 0;
    const isExplode = mode === 'explode';

    if (isExplode) {
      // Dramatic side-isometric angle showing every vertically separated floor slab & air gap
      const focusY = spec.floors.length * spec.explodeGap * 0.42 + 4.5;
      const dist = buildingId === 'cricket-ground' ? 92 : buildingId === 'learning-centre-2' ? 78 : 76;
      this.desiredCamPos.set(
        lm.position.x - dist * 0.56,
        focusY + dist * 0.38,
        lm.position.z + dist * 0.86,
      );
      this.desiredTarget.set(lm.position.x, focusY - 2.0, lm.position.z + 5.5);
    } else {
      // Elevated cutaway framing centered in the upper viewport so all 4 corner QR beacons stay visible above the dock
      const focusY = (spec.floors[fIdx]?.baseY ?? 2) + 1.2;
      const dist = buildingId === 'cricket-ground' ? 84 : buildingId === 'learning-centre-2' ? 66 : 58;
      this.desiredCamPos.set(
        lm.position.x - dist * 0.34,
        focusY + dist * 0.86,
        lm.position.z + dist * 0.72,
      );
      this.desiredTarget.set(lm.position.x, focusY, lm.position.z + 6.5);
    }

    this.flyActive = true;
    this.updateHighlights();
    this.requestRender();
  }

  public flyToBeacon(beacon: QRBeacon) {
    this.triggerEmergencyReveal(beacon);
  }

  public setViewMode(mode: ViewModeId) {
    this.materials.setViewMode(mode);
    this.roofLiftTarget = mode === 'cutaway' ? 1 : 0;
    this.requestRender();
  }

  private syncEmergencyVisualPosition() {
    if (!this.activeEmergencyBeacon) {
      this.qrfVisuals.setActiveEmergency(null);
      return;
    }
    const prog = this.explodeProgress.get(this.activeEmergencyBeacon.buildingId) ?? 0;
    const pos = getBeaconWorldPosWithDissection(this.activeEmergencyBeacon, this.dissection, prog);
    this.qrfVisuals.setActiveEmergency(this.activeEmergencyBeacon, pos);
  }

  private applyBuildingFloors(
    entry: BuiltCampusStructures['entries'][number],
    spec: (typeof DISSECTABLE_BUILDINGS)[DissectableBuildingId],
    isTarget: boolean,
    explodeProg: number,
    stepDt: number,
    peelAllowed: boolean,
  ): boolean {
    let moving = false;
    const bId = entry.id as DissectableBuildingId;
    const isFloorSlice = isTarget && this.dissection.mode === 'floor';
    const isExplode = isTarget && this.dissection.mode === 'explode';
    const alertOnThisBuilding = this.activeEmergencyBeacon?.buildingId === entry.id;
    const activeFloor = isFloorSlice ? this.dissection.activeFloorIndex : entry.floors.length - 1;
    const floorsAboveCount = Math.max(0, entry.floors.length - 1 - activeFloor);

    for (const fl of entry.floors) {
      const key = `${bId}:${fl.floorIndex}`;
      const rankAbove = Math.max(1, fl.floorIndex - activeFloor);
      const targetPeel =
        isFloorSlice && peelAllowed && fl.floorIndex > activeFloor ? 1 : 0;
      let curPeel = this.floorPeelMap.get(key) ?? 0;

      if (Math.abs(curPeel - targetPeel) > 0.002) {
        // Stagger upper floors with smooth linear-eased progression (cubic ease applied in computeFloorPeelTransform)
        const rate = targetPeel > curPeel ? 1.55 + rankAbove * 0.35 : 2.3;
        const delta = rate * stepDt;
        if (curPeel < targetPeel) {
          curPeel = Math.min(targetPeel, curPeel + delta);
        } else {
          curPeel = Math.max(targetPeel, curPeel - delta);
        }
        if (Math.abs(curPeel - targetPeel) > 0.002) {
          moving = true;
        }
        this.floorPeelMap.set(key, curPeel);
      }

      if (curPeel > 0.001) {
        const tf = computeFloorPeelTransform(fl.baseY, rankAbove, curPeel);
        fl.group.visible = tf.visible;
        fl.group.position.y = tf.y + fl.floorIndex * spec.explodeGap * explodeProg;
      } else {
        fl.group.visible = true;
        fl.group.position.y = fl.baseY + fl.floorIndex * spec.explodeGap * explodeProg;
      }

      if (isFloorSlice) {
        fl.qrGroup.visible =
          fl.floorIndex === activeFloor ||
          (alertOnThisBuilding && this.activeEmergencyBeacon?.floorIndex === fl.floorIndex);
      } else {
        fl.qrGroup.visible =
          isExplode ||
          explodeProg > 0.15 ||
          (alertOnThisBuilding && this.activeEmergencyBeacon?.floorIndex === fl.floorIndex);
      }
    }

    const targetRoofPeel = isFloorSlice && peelAllowed ? 1 : 0;
    let curRoofPeel = this.roofPeelMap.get(bId) ?? 0;
    if (Math.abs(curRoofPeel - targetRoofPeel) > 0.002) {
      const rate = targetRoofPeel > curRoofPeel ? 2.15 : 2.5;
      const delta = rate * stepDt;
      if (curRoofPeel < targetRoofPeel) {
        curRoofPeel = Math.min(targetRoofPeel, curRoofPeel + delta);
      } else {
        curRoofPeel = Math.max(targetRoofPeel, curRoofPeel - delta);
      }
      if (Math.abs(curRoofPeel - targetRoofPeel) > 0.002) {
        moving = true;
      }
      this.roofPeelMap.set(bId, curRoofPeel);
    }

    if (curRoofPeel > 0.001) {
      const baseRoofWithCutaway = entry.roofBaseY + entry.roofLiftY * this.roofLiftCurrent;
      const roofTf = computeRoofPeelTransform(
        baseRoofWithCutaway,
        Math.max(1, floorsAboveCount),
        curRoofPeel,
      );
      entry.roofGroup.visible = roofTf.visible;
      entry.roofGroup.position.y =
        roofTf.y + (spec.floors.length * spec.explodeGap + 2.2) * explodeProg;
    } else if (explodeProg > 0.005) {
      entry.roofGroup.visible = true;
      entry.roofGroup.position.y =
        entry.roofBaseY +
        (spec.floors.length * spec.explodeGap + 2.2) * explodeProg +
        entry.roofLiftY * this.roofLiftCurrent * (1 - explodeProg);
    } else {
      entry.roofGroup.visible = true;
      entry.roofGroup.position.y =
        entry.roofBaseY + entry.roofLiftY * this.roofLiftCurrent;
    }

    return moving;
  }

  private updateHighlights() {
    for (const entry of this.structures.entries) {
      entry.highlightMesh.visible =
        entry.id === this.selectedId || entry.id === this.hoveredId;
    }
  }

  private bindEvents() {
    const canvas = this.renderer.domElement;

    this.controls.addEventListener('start', this.onControlsStart);
    this.controls.addEventListener('change', this.onControlsChange);

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('webglcontextlost', this.onContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored, false);
  }

  private onControlsStart = () => {
    this.flyActive = false;
    this.emergencyReveal = null;
  };

  private onControlsChange = () => {
    const clamped = clampCameraTarget(
      this.controls.target.x,
      this.controls.target.z,
    );
    if (
      clamped.x !== this.controls.target.x ||
      clamped.z !== this.controls.target.z
    ) {
      const dx = clamped.x - this.controls.target.x;
      const dz = clamped.z - this.controls.target.z;
      this.controls.target.x = clamped.x;
      this.controls.target.z = clamped.z;
      this.camera.position.x += dx;
      this.camera.position.z += dz;
    }
    this.requestRender();
  };

  private onResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.requestRender();
  };

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
  };

  private onPointerMove = (e: PointerEvent) => {
    const now = performance.now();
    if (now - this.lastHoverRaycastMs < 65) return;
    this.lastHoverRaycastMs = now;

    const hit = this.pickLandmark(e.clientX, e.clientY);
    if (hit !== this.hoveredId) {
      this.hoveredId = hit;
      this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      this.updateHighlights();
      this.callbacks.onHoverLandmark(hit);
      this.requestRender();
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    if (dist > 5) return; // Ignore orbit/pan drags
    const hit = this.pickLandmark(e.clientX, e.clientY);
    if (hit) {
      this.flyToLandmark(hit);
      this.callbacks.onSelectLandmark(hit);
    }
  };

  private pickLandmark(clientX: number, clientY: number): LandmarkId | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.structures.proxyMeshes, false);
    if (hits.length > 0) {
      return (hits[0].object.userData.landmarkId as LandmarkId) ?? null;
    }
    return null;
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement
    ) {
      return;
    }
    const code = e.code;
    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      this.flyActive = false;
      this.emergencyReveal = null;
      this.keysPressed.add(code);
      if (!this.keyLoopActive) {
        this.keyLoopActive = true;
        this.requestRender();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysPressed.delete(e.code);
    if (this.keysPressed.size === 0) {
      this.keyLoopActive = false;
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private onContextRestored = () => {
    this.callbacks.onContextLost(false);
    this.requestRender();
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public requestRender() {
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame((now) => {
      if (this.disposed) return;
      this.renderDirty = false;
      const dt =
        this.lastFrameMs === 0
          ? 1 / 60
          : Math.min(0.1, Math.max(0.001, (now - this.lastFrameMs) / 1000));
      this.lastFrameMs = now;

      const needsAnotherFrame = this.stepTransitions(dt);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this.updateProjectedLabels();

      const done = () => {
        this.renderBusy = false;
        if (this.disposed) return;
        if (this.renderDirty || needsAnotherFrame) {
          this.requestRender();
        }
      };

      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  private stepTransitions(dt: number): boolean {
    let animating = false;
    // Cap software-GL step smoothly so choreographed camera glides and floor peels
    // render visibly across frames and settle reliably without burning CPU.
    const stepDt = this.isSoftwareGl ? Math.min(0.24, Math.max(0.14, dt)) : dt;

    // 1. Keyboard WASD / Arrow smooth camera pan
    if (this.keysPressed.size > 0) {
      this.camera.getWorldDirection(this._forward);
      this._forward.y = 0;
      if (this._forward.lengthSq() > 1e-4) this._forward.normalize();
      this._right.crossVectors(this._forward, this._up).normalize();

      const moveSpeed = 48 * dt;
      this._panDelta.set(0, 0, 0);
      if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) {
        this._panDelta.addScaledVector(this._forward, moveSpeed);
      }
      if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) {
        this._panDelta.addScaledVector(this._forward, -moveSpeed);
      }
      if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) {
        this._panDelta.addScaledVector(this._right, moveSpeed);
      }
      if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) {
        this._panDelta.addScaledVector(this._right, -moveSpeed);
      }

      if (this._panDelta.lengthSq() > 0) {
        const nextT = clampCameraTarget(
          this.controls.target.x + this._panDelta.x,
          this.controls.target.z + this._panDelta.z,
        );
        const dx = nextT.x - this.controls.target.x;
        const dz = nextT.z - this.controls.target.z;
        this.controls.target.x = nextT.x;
        this.controls.target.z = nextT.z;
        this.camera.position.x += dx;
        this.camera.position.z += dz;
        animating = true;
      }
    }

    // 2A. Choreographed 2-stage emergency QR camera reveal (Approach -> Floor Peel -> Focus Lock-on)
    if (this.emergencyReveal) {
      this.emergencyReveal.elapsed += stepDt;
      const t = this.emergencyReveal.elapsed;
      const { approach, focus } = this.emergencyReveal.choreo;
      const isStage1 = t < 0.52;
      const goal = isStage1 ? approach : focus;
      const lambda = isStage1 ? 6.2 : 5.8;

      this.camera.position.x = dampValue(this.camera.position.x, goal.pos.x, lambda, stepDt);
      this.camera.position.y = dampValue(this.camera.position.y, goal.pos.y, lambda, stepDt);
      this.camera.position.z = dampValue(this.camera.position.z, goal.pos.z, lambda, stepDt);

      this.controls.target.x = dampValue(this.controls.target.x, goal.target.x, lambda, stepDt);
      this.controls.target.y = dampValue(this.controls.target.y, goal.target.y, lambda, stepDt);
      this.controls.target.z = dampValue(this.controls.target.z, goal.target.z, lambda, stepDt);

      const focusPosErr = Math.hypot(
        this.camera.position.x - focus.pos.x,
        this.camera.position.y - focus.pos.y,
        this.camera.position.z - focus.pos.z,
      );
      const focusTgtErr = Math.hypot(
        this.controls.target.x - focus.target.x,
        this.controls.target.y - focus.target.y,
        this.controls.target.z - focus.target.z,
      );

      if ((!isStage1 && focusPosErr < 0.4 && focusTgtErr < 0.4) || t > 1.9) {
        this.camera.position.set(focus.pos.x, focus.pos.y, focus.pos.z);
        this.controls.target.set(focus.target.x, focus.target.y, focus.target.z);
        this.emergencyReveal = null;
      } else {
        animating = true;
      }
    } else if (this.flyActive) {
      // 2B. Smooth exponential damping for regular camera preset flights
      if (this.isSoftwareGl) {
        this.camera.position.copy(this.desiredCamPos);
        this.controls.target.copy(this.desiredTarget);
        this.flyActive = false;
      } else {
        const lambda = 6.5;
        this.camera.position.x = dampValue(
          this.camera.position.x,
          this.desiredCamPos.x,
          lambda,
          dt,
        );
        this.camera.position.y = dampValue(
          this.camera.position.y,
          this.desiredCamPos.y,
          lambda,
          dt,
        );
        this.camera.position.z = dampValue(
          this.camera.position.z,
          this.desiredCamPos.z,
          lambda,
          dt,
        );

        this.controls.target.x = dampValue(
          this.controls.target.x,
          this.desiredTarget.x,
          lambda,
          dt,
        );
        this.controls.target.y = dampValue(
          this.controls.target.y,
          this.desiredTarget.y,
          lambda,
          dt,
        );
        this.controls.target.z = dampValue(
          this.controls.target.z,
          this.desiredTarget.z,
          lambda,
          dt,
        );

        const posErr = this.camera.position.distanceTo(this.desiredCamPos);
        const tgtErr = this.controls.target.distanceTo(this.desiredTarget);
        if (posErr < 0.25 && tgtErr < 0.25) {
          this.camera.position.copy(this.desiredCamPos);
          this.controls.target.copy(this.desiredTarget);
          this.flyActive = false;
        } else {
          animating = true;
        }
      }
    }

    // 3. Smooth roof elevation transition for Roof Cutaway mode
    if (Math.abs(this.roofLiftCurrent - this.roofLiftTarget) > 0.004) {
      const lambda = this.isSoftwareGl ? 10 : 7.5;
      this.roofLiftCurrent = dampValue(
        this.roofLiftCurrent,
        this.roofLiftTarget,
        lambda,
        stepDt,
      );
      if (Math.abs(this.roofLiftCurrent - this.roofLiftTarget) <= 0.004) {
        this.roofLiftCurrent = this.roofLiftTarget;
      } else {
        animating = true;
      }
      for (const entry of this.structures.entries) {
        if (entry.floors.length === 0) {
          entry.roofGroup.position.y =
            entry.roofBaseY + entry.roofLiftY * this.roofLiftCurrent;
        }
      }
    }

    // 4. Smooth staggered multi-floor peel & exploded-stack transitions on the 5 dissectable buildings
    for (const entry of this.structures.entries) {
      if (entry.floors.length === 0) continue;
      const bId = entry.id as DissectableBuildingId;
      const spec = DISSECTABLE_BUILDINGS[bId];
      const isTarget = this.dissection.buildingId === bId;
      const targetExplode = isTarget && this.dissection.mode === 'explode' ? 1 : 0;
      let curExplode = this.explodeProgress.get(bId) ?? 0;

      if (Math.abs(curExplode - targetExplode) > 0.005) {
        curExplode = dampValue(curExplode, targetExplode, 7.2, stepDt);
        if (Math.abs(curExplode - targetExplode) <= 0.005) {
          curExplode = targetExplode;
        } else {
          animating = true;
        }
        this.explodeProgress.set(bId, curExplode);
      }

      // During an emergency reveal, start peeling upper stories ~0.14s into the camera approach
      // so the roof & upper floors lift cleanly out of frame right before Stage 2 zooms in.
      const revealHoldsPeel =
        this.emergencyReveal !== null &&
        this.emergencyReveal.beacon.buildingId === bId &&
        this.emergencyReveal.elapsed < 0.14;

      const floorMoving = this.applyBuildingFloors(
        entry,
        spec,
        isTarget,
        curExplode,
        stepDt,
        !revealHoldsPeel,
      );
      if (floorMoving) {
        animating = true;
      }
    }

    // 5. Emergency warning area radar ripples & travelling QRF responder marker
    if (this.activeEmergencyBeacon) {
      this.syncEmergencyVisualPosition();
      if (!this.isSoftwareGl) {
        this.elapsedSec += dt;
        this.qrfVisuals.updatePulse(this.elapsedSec);
        animating = true;
      } else if (animating) {
        // Animate warning ripples & responder marker during active reveal/peel on software GL,
        // then rest cleanly once settled.
        this.elapsedSec += stepDt;
        this.qrfVisuals.updatePulse(this.elapsedSec);
      }
    }

    return animating;
  }

  private updateProjectedLabels() {
    // Rotate live North-Up compass needle to reflect camera azimuth (-Z = true North)
    if (this.compassNeedleEl) {
      const azimuthRad = Math.atan2(
        this.camera.position.x - this.controls.target.x,
        this.camera.position.z - this.controls.target.z,
      );
      const deg = (azimuthRad * 180) / Math.PI;
      this.compassNeedleEl.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    }

    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width === 0 || height === 0) return;

    for (const lm of CAMPUS_LANDMARKS) {
      if (lm.id === 'overview' || lm.id === 'map-view') continue;
      const el = this.labelElements.get(lm.id);
      if (!el) continue;

      if (!this.showLabels) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }

      this._projVec.set(
        lm.position.x,
        lm.labelHeight + this.roofLiftCurrent * 4.2,
        lm.position.z,
      );
      this._projVec.project(this.camera);

      const inFront = this._projVec.z >= -1 && this._projVec.z <= 1;
      const sx = (this._projVec.x * 0.5 + 0.5) * width;
      const sy = (-this._projVec.y * 0.5 + 0.5) * height;
      const inBounds =
        sx > 48 && sx < width - 48 && sy > 64 && sy < height - 155;

      if (inFront && inBounds) {
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
      } else {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
      }
    }

    // Project 3D QR corner beacon chips for the active dissected floor (or active emergency beacon)
    const activeFloorBeacons = new Map<string, QRBeacon>();
    if (this.dissection.buildingId && this.dissection.mode !== 'whole') {
      const floorIdx =
        this.dissection.mode === 'floor'
          ? this.dissection.activeFloorIndex
          : this.dissection.activeFloorIndex;
      for (const b of getBeaconsForFloor(this.dissection.buildingId, floorIdx)) {
        activeFloorBeacons.set(b.id, b);
      }
    }
    if (this.activeEmergencyBeacon) {
      activeFloorBeacons.set(this.activeEmergencyBeacon.id, this.activeEmergencyBeacon);
    }

    for (const [beaconId, el] of this.qrBeaconElements.entries()) {
      const beacon = activeFloorBeacons.get(beaconId);
      if (!beacon) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }
      const prog = this.explodeProgress.get(beacon.buildingId) ?? 0;
      const pos = getBeaconWorldPosWithDissection(beacon, this.dissection, prog);
      this._projVec.set(pos.x, pos.y + 1.9, pos.z);
      this._projVec.project(this.camera);

      const inFront = this._projVec.z >= -1 && this._projVec.z <= 1;
      const sx = (this._projVec.x * 0.5 + 0.5) * width;
      const sy = (-this._projVec.y * 0.5 + 0.5) * height;
      const inBounds = sx > 32 && sx < width - 32 && sy > 58 && sy < height - 185;

      if (inFront && inBounds) {
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
      } else {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
      }
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    const canvas = this.renderer.domElement;
    this.controls.removeEventListener('start', this.onControlsStart);
    this.controls.removeEventListener('change', this.onControlsChange);
    this.controls.dispose();

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);

    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.qrfVisuals.dispose();
    this.structures.dispose();
    this.environment.dispose();
    this.materials.dispose();
    this.textures.dispose();
    this.envRenderTarget.dispose();
    this.renderer.dispose();

    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
