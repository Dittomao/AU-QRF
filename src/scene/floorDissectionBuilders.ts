import * as THREE from 'three';
import { getLandmarkById, type LandmarkId } from '../campus/campusData';
import { DISSECTABLE_BUILDINGS, type DissectableBuildingId } from '../campus/qrDispatch';
import type { CampusMaterialLibrary } from './materials';

export interface FloorSliceEntry {
  floorIndex: number;
  group: THREE.Group;
  baseY: number;
  qrGroup: THREE.Group;
}

export interface BuildingEntry {
  id: LandmarkId;
  group: THREE.Group;
  roofGroup: THREE.Group;
  roofBaseY: number;
  roofLiftY: number;
  floors: FloorSliceEntry[];
  proxyMesh: THREE.Mesh;
  highlightMesh: THREE.Mesh;
}

function addShadowFlags(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

function createBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  return mesh;
}

function createCyl(
  rTop: number,
  rBot: number,
  h: number,
  segs: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat);
  mesh.position.set(x, y, z);
  return mesh;
}

function createHippedRoof(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const rotated = d > w;
  const bw = rotated ? d : w;
  const bd = rotated ? w : d;
  const hw = bw / 2;
  const hd = bd / 2;
  const rx = Math.max(0.05, hw - hd * 0.85);

  const fl: [number, number, number] = [-hw, 0, hd];
  const fr: [number, number, number] = [hw, 0, hd];
  const br: [number, number, number] = [hw, 0, -hd];
  const bl: [number, number, number] = [-hw, 0, -hd];
  const r1: [number, number, number] = [-rx, h, 0];
  const r2: [number, number, number] = [rx, h, 0];

  const verts = new Float32Array([
    ...fl, ...fr, ...r2,
    ...fl, ...r2, ...r1,
    ...br, ...bl, ...r1,
    ...br, ...r1, ...r2,
    ...fr, ...br, ...r2,
    ...bl, ...fl, ...r1,
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));

  const uvs = new Float32Array(18 * 2);
  const uvScale = 0.08;
  for (let i = 0; i < 18; i++) {
    const px = verts[i * 3];
    const py = verts[i * 3 + 1];
    const pz = verts[i * 3 + 2];
    uvs[i * 2] = (px + hw) * uvScale;
    uvs[i * 2 + 1] = (pz + hd + py * 1.4) * uvScale;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

  if (rotated) {
    geo.rotateY(Math.PI / 2);
  }
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  return mesh;
}

function createRectHighlight(
  w: number,
  d: number,
  mat: THREE.Material,
  border = 0.75,
): THREE.Mesh {
  const outer = new THREE.Shape();
  const hw = w / 2 + 1.2;
  const hd = d / 2 + 1.2;
  outer.moveTo(-hw, -hd);
  outer.lineTo(hw, -hd);
  outer.lineTo(hw, hd);
  outer.lineTo(-hw, hd);
  outer.closePath();

  const hole = new THREE.Path();
  const ihw = hw - border;
  const ihd = hd - border;
  hole.moveTo(-ihw, -ihd);
  hole.lineTo(ihw, -ihd);
  hole.lineTo(ihw, ihd);
  hole.lineTo(-ihw, ihd);
  hole.closePath();
  outer.holes.push(hole);

  const geo = new THREE.ShapeGeometry(outer);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.16;
  mesh.visible = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

function createCircleHighlight(
  radius: number,
  mat: THREE.Material,
  border = 0.85,
): THREE.Mesh {
  const geo = new THREE.RingGeometry(radius + 0.6, radius + 0.6 + border, 56);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.16;
  mesh.visible = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

function createProxy(id: LandmarkId, w: number, h: number, d: number): THREE.Mesh {
  const proxy = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  proxy.position.y = h / 2;
  proxy.layers.set(1);
  proxy.userData.landmarkId = id;
  return proxy;
}

/**
 * Open-top hollow architectural room perimeter (4 thin walls) so dissecting a floor
 * cleanly reveals the interior floorplan, furniture, corridors, and QR beacons inside!
 */
function addHollowPerimeterWalls(
  target: THREE.Group,
  w: number,
  h: number,
  d: number,
  wallT: number,
  wallMat: THREE.Material,
  glassMat: THREE.Material,
  cx: number,
  baseY: number,
  cz: number,
) {
  const cy = baseY + h / 2;
  const glassH = Math.max(0.6, h - 0.55);
  // North & South walls
  for (const side of [-1, 1]) {
    const wz = cz + side * (d / 2 - wallT / 2);
    target.add(createBox(w, h, wallT, wallMat, cx, cy, wz));
    target.add(createBox(w - 0.8, glassH, wallT + 0.14, glassMat, cx, cy, wz));
  }
  // West & East walls
  const innerD = Math.max(0.4, d - wallT * 2);
  for (const side of [-1, 1]) {
    const wx = cx + side * (w / 2 - wallT / 2);
    target.add(createBox(wallT, h, innerD, wallMat, wx, cy, cz));
    target.add(createBox(wallT + 0.14, glassH, Math.max(0.4, innerD - 0.6), glassMat, wx, cy, cz));
  }
}

/**
 * Composite 3D Emergency QR Beacon Totem placed on each of the 4 sides/corners of every floor.
 * Includes bronze base plate, crimson safety pedestal, double-sided SOS QR plaque, and beacon cap.
 */
function buildQRBeaconTotem(
  mats: CampusMaterialLibrary,
  x: number,
  floorSurfaceY: number,
  z: number,
  rotY: number,
): THREE.Group {
  const totem = new THREE.Group();
  totem.position.set(x, floorSurfaceY, z);
  totem.rotation.y = rotY;

  // Grounded circular base flange & crimson alert ring
  totem.add(createCyl(0.55, 0.62, 0.1, 16, mats.darkBronzeMetal, 0, 0.05, 0));
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.92, 20),
    mats.selectionRing,
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  totem.add(ring);

  // Sleek pedestal post
  totem.add(createCyl(0.08, 0.1, 1.35, 10, mats.brushedSteel, 0, 0.72, 0));

  // Double-sided QR plaque frame mounted at eye level
  totem.add(createBox(1.18, 1.18, 0.14, mats.darkBronzeMetal, 0, 1.48, 0));
  const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 1.04), mats.qrPlaque);
  frontFace.position.set(0, 1.48, 0.08);
  totem.add(frontFace);
  const backFace = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 1.04), mats.qrPlaque);
  backFace.position.set(0, 1.48, -0.08);
  backFace.rotation.y = Math.PI;
  totem.add(backFace);

  // Crimson SOS beacon cap crown
  totem.add(createBox(1.22, 0.16, 0.22, mats.allianceCrimson, 0, 2.12, 0));
  return totem;
}

function attachFloorQRBeacons(
  buildingId: DissectableBuildingId,
  floorSurfaceY: number,
  mats: CampusMaterialLibrary,
): THREE.Group {
  const spec = DISSECTABLE_BUILDINGS[buildingId];
  const qrGroup = new THREE.Group();
  for (const c of spec.corners) {
    const faceAngle = Math.atan2(c.localX, c.localZ);
    qrGroup.add(buildQRBeaconTotem(mats, c.localX, floorSurfaceY, c.localZ, faceAngle));
  }
  return qrGroup;
}

/** 1. Central Administration & Chancellery — 3 Dissectable Cruciform Floors + White Ribbed Domes */
export function buildDissectableAdminBlock(mats: CampusMaterialLibrary): BuildingEntry {
  const lm = getLandmarkById('admin-block');
  const spec = DISSECTABLE_BUILDINGS['admin-block'];
  const group = new THREE.Group();
  group.position.set(lm.position.x, 0, lm.position.z);
  group.rotation.y = lm.rotationY ?? 0;

  // Fixed stepped stone podium
  group.add(createBox(32, 0.9, 25, mats.plazaPaver, 0, 0.45, 0));
  group.add(createBox(29.5, 0.65, 22.5, mats.granitePlinth, 0, 1.15, 0));

  const floors: FloorSliceEntry[] = [];

  for (const fSpec of spec.floors) {
    const fGroup = new THREE.Group();
    fGroup.position.y = fSpec.baseY;
    const h = fSpec.height;
    const slabH = 0.22;

    // Cruciform interior terrazzo floor slab (East-West + North-South)
    fGroup.add(createBox(27.8, slabH, 10.0, mats.interiorFloor, 0, slabH / 2, 0));
    fGroup.add(createBox(11.2, slabH, 21.0, mats.interiorFloor, 0, slabH / 2, 0));
    // Central rotunda inlaid floor disc
    fGroup.add(createCyl(4.4, 4.4, slabH + 0.04, 28, mats.sandstone, 0, slabH / 2 + 0.01, 0));

    // Open-top exterior perimeter walls + glazing for this exact story
    addHollowPerimeterWalls(fGroup, 28.0, h - 0.12, 10.2, 0.36, mats.stuccoWhite, mats.curtainWallGlass, 0, slabH, 0);
    addHollowPerimeterWalls(fGroup, 11.4, h - 0.12, 21.2, 0.36, mats.stuccoWhite, mats.curtainWallGlass, 0, slabH, 0);

    // Interior room partitions, grand stairs, & executive furniture (visible when floor is split!)
    // Corridor walls dividing East & West executive suites
    for (const side of [-1, 1]) {
      fGroup.add(createBox(7.2, 1.5, 0.22, mats.interiorPartition, side * 9.2, slabH + 0.75, -1.8));
      fGroup.add(createBox(7.2, 1.5, 0.22, mats.interiorPartition, side * 9.2, slabH + 0.75, 1.8));
      // Executive desks / conference tables in wings
      fGroup.add(createBox(3.4, 0.55, 1.4, mats.warmTimber, side * 9.4, slabH + 0.28, -3.4));
      fGroup.add(createBox(3.4, 0.55, 1.4, mats.warmTimber, side * 9.4, slabH + 0.28, 3.4));
    }
    // North/South wing divider partitions & stairwells
    for (const side of [-1, 1]) {
      fGroup.add(createBox(0.22, 1.5, 5.2, mats.interiorPartition, -2.1, slabH + 0.75, side * 6.8));
      fGroup.add(createBox(0.22, 1.5, 5.2, mats.interiorPartition, 2.1, slabH + 0.75, side * 6.8));
      fGroup.add(createBox(2.4, 0.55, 3.2, mats.warmTimber, 0, slabH + 0.28, side * 6.5));
    }
    // Central stairwell & lift core beside rotunda
    fGroup.add(createBox(2.2, 1.9, 2.2, mats.allianceCrimson, 3.8, slabH + 0.95, -3.4));

    // Story-slice exterior classical colonnade pilasters & North/South portico columns
    for (let i = -5; i <= 5; i++) {
      if (Math.abs(i) < 2) continue;
      const cx = i * 2.55;
      fGroup.add(createCyl(0.28, 0.31, h, 10, mats.stuccoWhite, cx, h / 2, 5.4));
      fGroup.add(createCyl(0.28, 0.31, h, 10, mats.stuccoWhite, cx, h / 2, -5.4));
    }
    for (const side of [-1, 1]) {
      const pz = side * 11.4;
      for (let i = -2; i <= 2; i++) {
        fGroup.add(createCyl(0.32, 0.35, h, 12, mats.stuccoWhite, i * 2.2, h / 2, pz));
      }
    }

    // 4 Corner/Side QR Emergency Beacons on this floor (N, E, S, W)
    const qrGroup = attachFloorQRBeacons('admin-block', slabH, mats);
    qrGroup.visible = false;
    fGroup.add(qrGroup);

    group.add(fGroup);
    floors.push({ floorIndex: fSpec.index, group: fGroup, baseY: fSpec.baseY, qrGroup });
  }

  // Roof & Iconic White Chancellery Domes Group (lifts/hides smoothly in Cutaway & Floor Split!)
  const roofGroup = new THREE.Group();
  group.add(roofGroup);

  // Portico entablatures + Chancellery fascia plaque attached to roofGroup so top floor opens cleanly
  for (const side of [-1, 1]) {
    roofGroup.add(createBox(10.6, 0.7, 2.2, mats.stuccoWhite, 0, 8.75, side * 11.4));
  }
  const signPlate = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 0.95), mats.adminSign);
  signPlate.position.set(0, 8.75, -12.55);
  signPlate.rotation.y = Math.PI;
  roofGroup.add(signPlate);

  roofGroup.add(createBox(29.2, 0.55, 11.4, mats.stuccoWhite, 0, 9.25, 0));
  roofGroup.add(createBox(12.6, 0.55, 22.4, mats.stuccoWhite, 0, 9.25, 0));
  roofGroup.add(createHippedRoof(29.4, 2.5, 11.6, mats.terracottaRoof, 0, 9.52, 0));
  roofGroup.add(createHippedRoof(12.8, 2.5, 22.6, mats.terracottaRoof, 0, 9.52, 0));

  // Monumental Bright-White Central Chancellery Dome with classical pilasters & ribs
  roofGroup.add(createCyl(5.35, 5.55, 0.35, 36, mats.concreteWarm, 0, 9.6, 0));
  roofGroup.add(createCyl(5.05, 5.25, 2.0, 36, mats.stuccoWhite, 0, 10.65, 0));
  roofGroup.add(createCyl(4.85, 4.85, 0.95, 36, mats.curtainWallGlass, 0, 10.7, 0));
  roofGroup.add(createCyl(5.3, 5.2, 0.32, 36, mats.concreteWarm, 0, 11.65, 0));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const pil = createBox(0.32, 1.95, 0.38, mats.stuccoWhite, Math.cos(a) * 5.05, 10.65, Math.sin(a) * 5.05);
    pil.rotation.y = -a;
    roofGroup.add(pil);
  }
  const mainDome = new THREE.Mesh(
    new THREE.SphereGeometry(4.85, 36, 22, 0, Math.PI * 2, 0, Math.PI * 0.52),
    mats.stuccoWhite,
  );
  mainDome.position.set(0, 11.7, 0);
  roofGroup.add(mainDome);
  for (let i = 0; i < 8; i++) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(4.88, 0.08, 6, 24, Math.PI),
      mats.concreteWarm,
    );
    rib.position.set(0, 11.7, 0);
    rib.rotation.y = (i / 8) * Math.PI;
    roofGroup.add(rib);
  }
  roofGroup.add(createCyl(0.95, 1.15, 0.95, 18, mats.stuccoWhite, 0, 16.65, 0));
  roofGroup.add(createCyl(0.8, 0.8, 0.55, 18, mats.curtainWallGlass, 0, 16.7, 0));
  roofGroup.add(createCyl(1.08, 1.08, 0.22, 18, mats.darkBronzeMetal, 0, 17.18, 0));
  roofGroup.add(createCyl(0.08, 0.22, 1.55, 10, mats.darkBronzeMetal, 0, 17.95, 0));

  for (const side of [-1, 1]) {
    const dx = side * 12.2;
    roofGroup.add(createCyl(2.55, 2.7, 0.28, 28, mats.concreteWarm, dx, 9.55, 0));
    roofGroup.add(createCyl(2.35, 2.5, 1.35, 28, mats.stuccoWhite, dx, 10.25, 0));
    roofGroup.add(createCyl(2.5, 2.45, 0.24, 28, mats.concreteWarm, dx, 10.95, 0));
    const subDome = new THREE.Mesh(
      new THREE.SphereGeometry(2.32, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
      mats.stuccoWhite,
    );
    subDome.position.set(dx, 11.0, 0);
    roofGroup.add(subDome);
    roofGroup.add(createCyl(0.06, 0.14, 0.75, 8, mats.darkBronzeMetal, dx, 13.6, 0));
  }

  addShadowFlags(group, true, true);
  const proxyMesh = createProxy('admin-block', 33, 17, 27);
  const highlightMesh = createRectHighlight(33, 27, mats.selectionRing);
  group.add(proxyMesh, highlightMesh);

  return {
    id: 'admin-block',
    group,
    roofGroup,
    roofBaseY: 0,
    roofLiftY: 5.5,
    floors,
    proxyMesh,
    highlightMesh,
  };
}

/** 2. Alliance University Central Library — 3 Dissectable Reading Hall & Rotunda Floors */
export function buildDissectableCentralLibrary(mats: CampusMaterialLibrary): BuildingEntry {
  const lm = getLandmarkById('central-library');
  const spec = DISSECTABLE_BUILDINGS['central-library'];
  const group = new THREE.Group();
  group.position.set(lm.position.x, 0, lm.position.z);
  group.rotation.y = lm.rotationY ?? 0;

  // Base sandstone plinth & rotunda podium
  const rotZ = 6.2;
  group.add(createBox(23.5, 0.75, 22, mats.granitePlinth, 0, 0.375, 0));
  group.add(createCyl(6.2, 6.5, 0.78, 32, mats.sandstone, 0, 0.4, rotZ));

  const floors: FloorSliceEntry[] = [];

  for (const fSpec of spec.floors) {
    const fGroup = new THREE.Group();
    fGroup.position.y = fSpec.baseY;
    const h = fSpec.height;
    const slabH = 0.22;

    // North rectangular library reading hall slab + open-top hollow walls
    fGroup.add(createBox(21.2, slabH, 12.6, mats.interiorFloor, 0, slabH / 2, -3.8));
    addHollowPerimeterWalls(fGroup, 21.5, h - 0.12, 12.8, 0.36, mats.stuccoWhite, mats.curtainWallGlass, 0, slabH, -3.8);

    // Interior bookshelves, study tables & central reading aisle
    for (let s = -3; s <= 3; s++) {
      if (s === 0) continue; // Central corridor aisle
      fGroup.add(createBox(1.5, 1.35, 7.6, fSpec.index === 1 ? mats.warmTimber : mats.sandstone, s * 2.6, slabH + 0.68, -4.0));
    }
    // Circulation / reading desk & stairwell core
    fGroup.add(createBox(3.4, 0.65, 1.8, mats.warmTimber, 0, slabH + 0.32, 0.6));
    fGroup.add(createBox(2.4, 1.8, 2.2, mats.allianceCrimson, -8.8, slabH + 0.9, -1.2));

    // South Circular Reading Rotunda Floor Ring + Open-Ended Glazed Drum Slice + Radial Fins
    const ringGeo = new THREE.RingGeometry(1.5, 5.45, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMesh = new THREE.Mesh(ringGeo, mats.warmTimber);
    ringMesh.position.set(0, slabH + 0.02, rotZ);
    fGroup.add(ringMesh);
    // Solid underside ring slab so Explode All looks architectural from below too
    fGroup.add(createCyl(5.48, 5.48, slabH, 32, mats.interiorFloor, 0, slabH / 2, rotZ));
    fGroup.add(createCyl(1.35, 1.45, h - 0.12, 20, mats.stuccoWhite, 0, h / 2, rotZ));

    const drumMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 5.5, h - 0.14, 32, 1, true),
      mats.curtainWallGlass,
    );
    drumMesh.position.set(0, h / 2, rotZ);
    fGroup.add(drumMesh);

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.5, h - 0.08, 0.2), mats.sandstone);
      fin.position.set(Math.cos(a) * 5.75, h / 2, rotZ + Math.sin(a) * 5.75);
      fin.rotation.y = -a;
      fGroup.add(fin);
    }

    // 4 Corner/Side QR Emergency Beacons (NW, NE, SE, SW)
    const qrGroup = attachFloorQRBeacons('central-library', slabH, mats);
    qrGroup.visible = false;
    fGroup.add(qrGroup);

    group.add(fGroup);
    floors.push({ floorIndex: fSpec.index, group: fGroup, baseY: fSpec.baseY, qrGroup });
  }

  // Roof Group (Green Hipped Roof + Bronze Rotunda Dome)
  const roofGroup = new THREE.Group();
  group.add(roofGroup);

  roofGroup.add(createBox(22.6, 0.55, 13.8, mats.stuccoWhite, 0, 8.8, -3.8));
  roofGroup.add(createHippedRoof(22.8, 3.2, 14.0, mats.libraryGreenRoof, 0, 9.08, -3.8));
  roofGroup.add(createBox(10.0, 0.55, 1.8, mats.clearAtriumGlass, 0, 12.15, -3.8));

  roofGroup.add(createCyl(6.3, 6.2, 0.65, 32, mats.stuccoWhite, 0, 8.7, rotZ));
  const domeMesh = new THREE.Mesh(
    new THREE.SphereGeometry(5.55, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.5),
    mats.copperRoof,
  );
  domeMesh.position.set(0, 9.0, rotZ);
  domeMesh.scale.set(1, 0.68, 1);
  roofGroup.add(domeMesh);
  roofGroup.add(createCyl(1.1, 1.3, 0.6, 16, mats.darkBronzeMetal, 0, 12.85, rotZ));

  addShadowFlags(group, true, true);
  const proxyMesh = createProxy('central-library', 24, 13.5, 23);
  const highlightMesh = createRectHighlight(24, 23, mats.selectionRing);
  group.add(proxyMesh, highlightMesh);

  return {
    id: 'central-library',
    group,
    roofGroup,
    roofBaseY: 0,
    roofLiftY: 5.0,
    floors,
    proxyMesh,
    highlightMesh,
  };
}

/** 3. Faculty of Engineering & Design — 4 Dissectable Twin-Courtyard Academic Floors */
export function buildDissectableEngineeringBlock(mats: CampusMaterialLibrary): BuildingEntry {
  const lm = getLandmarkById('learning-centre-2');
  const spec = DISSECTABLE_BUILDINGS['learning-centre-2'];
  const group = new THREE.Group();
  group.position.set(lm.position.x, 0, lm.position.z);
  group.rotation.y = lm.rotationY ?? 0;

  // Granite podium & Twin Landscaped Courtyard Wells
  group.add(createBox(27.5, 0.85, 44.0, mats.granitePlinth, 0, 0.425, 0));
  for (const cz of [-8.8, 8.8]) {
    group.add(createBox(9.8, 0.24, 9.4, mats.lawnQuad, 0, 0.96, cz));
    group.add(createBox(4.0, 0.28, 4.0, mats.plazaPaver, 0, 0.98, cz));
  }

  const floors: FloorSliceEntry[] = [];

  for (const fSpec of spec.floors) {
    const fGroup = new THREE.Group();
    fGroup.position.y = fSpec.baseY;
    const h = fSpec.height;
    const slabH = 0.24;

    // West & East long wing slabs + open-top hollow glass/stucco walls + lab interiors
    for (const side of [-1, 1]) {
      const wx = side * 9.2;
      fGroup.add(createBox(8.2, slabH, 42.6, mats.interiorFloor, wx, slabH / 2, 0));
      fGroup.add(createBox(8.7, 0.16, 43.0, mats.concreteWarm, wx, 0.08, 0));
      addHollowPerimeterWalls(fGroup, 8.2, h - 0.12, 42.6, 0.34, mats.stuccoWhite, mats.curtainWallGlass, wx, slabH, 0);

      // Interior lab/classroom partition dividers + workbenches along each wing
      for (const pz of [-13.5, -4.5, 4.5, 13.5]) {
        fGroup.add(createBox(5.2, 1.45, 0.2, mats.interiorPartition, wx + side * 1.1, slabH + 0.72, pz));
      }
      for (const lz of [-16.2, -9.0, 0, 9.0, 16.2]) {
        fGroup.add(createBox(3.4, 0.55, 2.2, mats.warmTimber, wx + side * 1.3, slabH + 0.28, lz));
      }
    }

    // North, Center & South cross-bridges framing the twin courtyard wells
    for (const bz of [-17.4, 0, 17.4]) {
      fGroup.add(createBox(10.6, slabH, 7.8, mats.interiorFloor, 0, slabH / 2, bz));
      addHollowPerimeterWalls(fGroup, 10.6, h - 0.12, 7.8, 0.34, mats.stuccoWhite, mats.curtainWallGlass, 0, slabH, bz);
      // Collaboration/seminar bench inside bridge
      fGroup.add(createBox(5.8, 0.52, 2.4, mats.warmTimber, 0, slabH + 0.26, bz));
    }

    // Per-story crimson architectural stair core slices on East & West faces
    for (const sz of [-11, 11]) {
      fGroup.add(createBox(1.15, h, 3.6, mats.allianceCrimson, -13.5, h / 2, sz));
      fGroup.add(createBox(1.15, h, 3.6, mats.allianceCrimson, 13.5, h / 2, sz));
    }

    // 4 Corner QR Emergency Beacons (NW, NE, SE, SW)
    const qrGroup = attachFloorQRBeacons('learning-centre-2', slabH, mats);
    qrGroup.visible = false;
    fGroup.add(qrGroup);

    group.add(fGroup);
    floors.push({ floorIndex: fSpec.index, group: fGroup, baseY: fSpec.baseY, qrGroup });
  }

  // Roof Group (Gleaming white flat roof, skylights & solar arrays)
  const roofGroup = new THREE.Group();
  group.add(roofGroup);

  for (const side of [-1, 1]) {
    roofGroup.add(createBox(8.8, 0.65, 43.4, mats.stuccoWhite, side * 9.2, 11.75, 0));
    for (let r = -3; r <= 3; r++) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.14, 3.6), mats.solarPanel);
      panel.position.set(side * 9.2, 12.45, r * 5.4);
      panel.rotation.x = 0.18;
      roofGroup.add(panel);
    }
  }
  for (const bz of [-17.4, 0, 17.4]) {
    roofGroup.add(createBox(10.8, 0.65, 8.2, mats.stuccoWhite, 0, 11.75, bz));
  }
  for (const cz of [-8.8, 8.8]) {
    roofGroup.add(createBox(9.8, 0.35, 9.4, mats.darkBronzeMetal, 0, 11.8, cz));
    roofGroup.add(createBox(8.8, 0.26, 8.4, mats.clearAtriumGlass, 0, 12.1, cz));
  }
  roofGroup.add(createBox(27.4, 0.32, 0.5, mats.darkBronzeMetal, 0, 12.22, -21.5));
  roofGroup.add(createBox(27.4, 0.32, 0.5, mats.darkBronzeMetal, 0, 12.22, 21.5));

  addShadowFlags(group, true, true);
  const proxyMesh = createProxy('learning-centre-2', 28, 13, 45);
  const highlightMesh = createRectHighlight(28, 45, mats.selectionRing);
  group.add(proxyMesh, highlightMesh);

  return {
    id: 'learning-centre-2',
    group,
    roofGroup,
    roofBaseY: 0,
    roofLiftY: 5.5,
    floors,
    proxyMesh,
    highlightMesh,
  };
}

/** 4. Alliance Cricket Ground & 2-Level Pavilion — Dissectable Ground Level & Upper VIP Deck */
export function buildDissectableCricketGround(mats: CampusMaterialLibrary): BuildingEntry {
  const lm = getLandmarkById('cricket-ground');
  const spec = DISSECTABLE_BUILDINGS['cricket-ground'];
  const group = new THREE.Group();
  group.position.set(lm.position.x, 0, lm.position.z);
  group.rotation.y = lm.rotationY ?? 0;

  // Base turf outfield plate, perimeter curb, sightscreens & corner floodlight towers
  group.add(createBox(68, 0.22, 54, mats.cricketField, 0, 0.12, 0));
  group.add(createBox(69, 0.14, 55, mats.granitePlinth, 0, 0.05, 0));

  for (const sz of [-23.5, 23.5]) {
    group.add(createBox(5.4, 2.8, 0.35, mats.stuccoWhite, 0, 1.6, sz));
    group.add(createCyl(0.1, 0.1, 2.8, 6, mats.darkBronzeMetal, -2.5, 1.5, sz));
    group.add(createCyl(0.1, 0.1, 2.8, 6, mats.darkBronzeMetal, 2.5, 1.5, sz));
  }
  for (const [fx, fz] of [
    [-32, -25],
    [32, -25],
    [-32, 25],
    [32, 25],
  ]) {
    group.add(createCyl(0.18, 0.28, 12.5, 8, mats.brushedSteel, fx, 6.25, fz));
    group.add(createBox(2.0, 0.9, 0.45, mats.darkBronzeMetal, fx, 12.6, fz));
    group.add(createBox(1.6, 0.55, 0.5, mats.lampGlow, fx, 12.6, fz));
  }

  const floors: FloorSliceEntry[] = [];

  // Level 0 (G): Ground Level — Lower Pavilion Changing Rooms, Dugouts & 4 Perimeter Field Corner QR Posts
  const gSpec = spec.floors[0];
  const gGroup = new THREE.Group();
  gGroup.position.y = gSpec.baseY;
  // NE Lower Pavilion slab + open-top changing room walls + benches
  gGroup.add(createBox(10.6, 0.26, 7.2, mats.plazaPaver, 27.5, 0.13, -21.5));
  addHollowPerimeterWalls(gGroup, 9.2, 2.45, 5.6, 0.3, mats.stuccoWhite, mats.curtainWallGlass, 27.5, 0.26, -21.5);
  gGroup.add(createBox(0.2, 1.4, 4.6, mats.interiorPartition, 27.5, 0.96, -21.5));
  gGroup.add(createBox(2.4, 0.5, 1.2, mats.warmTimber, 25.0, 0.52, -21.5));
  gGroup.add(createBox(2.4, 0.5, 1.2, mats.warmTimber, 30.0, 0.52, -21.5));
  // SW & SE Ground-level team dugout shelters
  gGroup.add(createBox(5.2, 0.24, 3.2, mats.plazaPaver, -28.5, 0.12, 21.5));
  gGroup.add(createBox(5.2, 0.24, 3.2, mats.plazaPaver, 28.5, 0.12, 21.5));
  gGroup.add(createBox(5.2, 0.24, 3.2, mats.plazaPaver, -28.5, 0.12, -21.5));
  const gQr = attachFloorQRBeacons('cricket-ground', 0.24, mats);
  gQr.visible = false;
  gGroup.add(gQr);
  group.add(gGroup);
  floors.push({ floorIndex: 0, group: gGroup, baseY: gSpec.baseY, qrGroup: gQr });

  // Level 1 (1F): Upper Pavilion VIP Gallery, Scoreboard Control Box & Elevated Corner Observation Decks
  const uSpec = spec.floors[1];
  const uGroup = new THREE.Group();
  uGroup.position.y = uSpec.baseY;
  // NE Upper Pavilion VIP Viewing Deck & Control Box
  uGroup.add(createBox(10.8, 0.26, 7.4, mats.warmTimber, 27.5, 0.13, -21.5));
  addHollowPerimeterWalls(uGroup, 9.4, 2.4, 5.8, 0.28, mats.stuccoWhite, mats.curtainWallGlass, 27.5, 0.26, -21.5);
  // Commentator / Match control desk inside upper pavilion
  uGroup.add(createBox(4.8, 0.7, 1.4, mats.darkBronzeMetal, 27.5, 0.62, -20.2));
  // Elevated spectator/security observation platforms at the other 3 corners
  for (const [cx, cz] of [
    [-28.5, -21.5],
    [28.5, 21.5],
    [-28.5, 21.5],
  ]) {
    uGroup.add(createBox(4.6, 0.24, 4.2, mats.interiorFloor, cx, 0.12, cz));
    uGroup.add(createBox(4.6, 0.85, 0.18, mats.darkBronzeMetal, cx, 0.56, cz - 2.0));
    uGroup.add(createBox(4.6, 0.85, 0.18, mats.darkBronzeMetal, cx, 0.56, cz + 2.0));
  }
  const uQr = attachFloorQRBeacons('cricket-ground', 0.26, mats);
  uQr.visible = false;
  uGroup.add(uQr);
  group.add(uGroup);
  floors.push({ floorIndex: 1, group: uGroup, baseY: uSpec.baseY, qrGroup: uQr });

  // Pavilion Crimson Roof Canopy
  const roofGroup = new THREE.Group();
  group.add(roofGroup);
  roofGroup.add(createBox(11.4, 0.38, 8.0, mats.allianceCrimson, 27.5, 5.75, -21.5));
  roofGroup.add(createBox(9.8, 0.22, 6.6, mats.darkBronzeMetal, 27.5, 6.02, -21.5));

  addShadowFlags(group, true, true);
  const proxyMesh = createProxy('cricket-ground', 69, 9, 55);
  const highlightMesh = createRectHighlight(69, 55, mats.selectionRing);
  group.add(proxyMesh, highlightMesh);

  return {
    id: 'cricket-ground',
    group,
    roofGroup,
    roofBaseY: 0,
    roofLiftY: 3.8,
    floors,
    proxyMesh,
    highlightMesh,
  };
}

/** 5. Learning Centre 1 — 3 Dissectable 6-Petal Lotus Floors + Central Turquoise Basin */
export function buildDissectableLearningCentre1(mats: CampusMaterialLibrary): BuildingEntry {
  const lm = getLandmarkById('learning-centre-1');
  const spec = DISSECTABLE_BUILDINGS['learning-centre-1'];
  const group = new THREE.Group();
  group.position.set(lm.position.x, 0, lm.position.z);

  // Fixed circular podium, central turquoise lotus basin & sculpted centerpiece fountain
  group.add(createCyl(21.8, 22.2, 0.65, 56, mats.plazaPaver, 0, 0.325, 0));
  group.add(createCyl(7.9, 8.1, 0.78, 48, mats.granitePlinth, 0, 0.42, 0));
  group.add(createCyl(7.1, 7.1, 0.68, 48, mats.waterPool, 0, 0.52, 0));
  group.add(createCyl(1.9, 2.2, 0.6, 28, mats.stuccoWhite, 0, 0.85, 0));
  group.add(createCyl(1.15, 1.35, 0.55, 24, mats.sandstone, 0, 1.35, 0));
  group.add(createCyl(0.45, 0.65, 0.75, 20, mats.allianceCrimson, 0, 1.9, 0));

  // Shared petal & cloister 2D shapes for clean open-top hollow dissection!
  const makePetalShape = (innerR: number, outerR: number, lobeR: number) => {
    const s = new THREE.Shape();
    const tipCenter = outerR - lobeR;
    s.moveTo(innerR, -lobeR * 0.74);
    s.lineTo(tipCenter, -lobeR);
    s.absarc(tipCenter, 0, lobeR, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(innerR, lobeR * 0.74);
    s.closePath();
    return s;
  };

  const makeHollowPetalShape = () => {
    const outer = makePetalShape(9.2, 20.6, 5.5);
    const inner = new THREE.Path();
    const innerR = 9.75;
    const outerR = 19.95;
    const lobeR = 4.85;
    const tipCenter = outerR - lobeR;
    inner.moveTo(innerR, -lobeR * 0.74);
    inner.lineTo(tipCenter, -lobeR);
    inner.absarc(tipCenter, 0, lobeR, -Math.PI / 2, Math.PI / 2, false);
    inner.lineTo(innerR, lobeR * 0.74);
    inner.closePath();
    outer.holes.push(inner);
    return outer;
  };

  const cloisterShape = new THREE.Shape();
  cloisterShape.absarc(0, 0, 11.6, 0, Math.PI * 2, false);
  const cloisterHole = new THREE.Path();
  cloisterHole.absarc(0, 0, 8.2, 0, Math.PI * 2, true);
  cloisterShape.holes.push(cloisterHole);

  const cloisterSlabGeo = new THREE.ExtrudeGeometry(cloisterShape, {
    depth: 0.24,
    bevelEnabled: false,
    curveSegments: 36,
  });
  cloisterSlabGeo.rotateX(-Math.PI / 2);

  const petalSlabGeo = new THREE.ExtrudeGeometry(makePetalShape(9.2, 20.5, 5.45), {
    depth: 0.24,
    bevelEnabled: false,
    curveSegments: 20,
  });
  petalSlabGeo.rotateX(-Math.PI / 2);

  const hollowPetalWallGeo = new THREE.ExtrudeGeometry(makeHollowPetalShape(), {
    depth: 2.38,
    bevelEnabled: false,
    curveSegments: 20,
  });
  hollowPetalWallGeo.rotateX(-Math.PI / 2);

  // Outer glazed facade rim matching original lotus exterior look
  const hollowPetalGlassShape = makePetalShape(9.5, 20.8, 5.58);
  const glassHole = new THREE.Path();
  const gTip = 20.3 - 5.15;
  glassHole.moveTo(9.8, -5.15 * 0.74);
  glassHole.lineTo(gTip, -5.15);
  glassHole.absarc(gTip, 0, 5.15, -Math.PI / 2, Math.PI / 2, false);
  glassHole.lineTo(9.8, 5.15 * 0.74);
  glassHole.closePath();
  hollowPetalGlassShape.holes.push(glassHole);
  const hollowPetalGlassGeo = new THREE.ExtrudeGeometry(hollowPetalGlassShape, {
    depth: 1.85,
    bevelEnabled: false,
    curveSegments: 20,
  });
  hollowPetalGlassGeo.rotateX(-Math.PI / 2);

  const floors: FloorSliceEntry[] = [];

  for (const fSpec of spec.floors) {
    const fGroup = new THREE.Group();
    fGroup.position.y = fSpec.baseY;
    const h = fSpec.height;
    const slabH = 0.24;

    // Cloister ring walkway floor + inner glazed courtyard ring + terrace railing
    const cSlab = new THREE.Mesh(cloisterSlabGeo, mats.interiorFloor);
    fGroup.add(cSlab);

    const innerGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(8.18, 8.18, h - 0.35, 36, 1, true),
      mats.curtainWallGlass,
    );
    innerGlass.position.y = slabH + (h - 0.35) / 2;
    fGroup.add(innerGlass);

    const railTorus = new THREE.Mesh(
      new THREE.TorusGeometry(8.12, 0.09, 8, 48),
      mats.stuccoWhite,
    );
    railTorus.rotation.x = Math.PI / 2;
    railTorus.position.y = slabH + 0.95;
    fGroup.add(railTorus);

    // 6 Dissectable Open-Top Lotus Petals with interior classrooms & seminar tables!
    for (let i = 0; i < 6; i++) {
      const angle = Math.PI / 2 + (i * Math.PI) / 3;
      const pGroup = new THREE.Group();
      pGroup.rotation.y = angle;

      pGroup.add(new THREE.Mesh(petalSlabGeo, mats.interiorFloor));

      const pWall = new THREE.Mesh(hollowPetalWallGeo, mats.stuccoWhite);
      pWall.position.y = slabH;
      pGroup.add(pWall);

      const pGlass = new THREE.Mesh(hollowPetalGlassGeo, mats.curtainWallGlass);
      pGlass.position.y = slabH + 0.32;
      pGroup.add(pGlass);

      // Interior seminar classroom divider & tiered warm-timber lecture rows
      pGroup.add(createBox(0.22, 1.45, 7.6, mats.interiorPartition, 14.4, slabH + 0.72, 0));
      pGroup.add(createBox(2.2, 0.52, 5.2, mats.warmTimber, 12.2, slabH + 0.26, 0));
      pGroup.add(createBox(2.4, 0.52, 4.4, mats.warmTimber, 16.8, slabH + 0.26, 0));

      // Exterior crimson architectural fin slice
      pGroup.add(createBox(0.35, h - 0.08, 11.2, mats.allianceCrimson, 14.6, h / 2, 0));
      fGroup.add(pGroup);
    }

    // Twin Cylindrical Satellite Rotunda story slices (NE & SW)
    for (const [rx, rz] of [
      [17.5, -16.5],
      [-18.0, 17.5],
    ]) {
      fGroup.add(createCyl(4.4, 4.4, slabH, 24, mats.interiorFloor, rx, slabH / 2, rz));
      const rotGlass = new THREE.Mesh(
        new THREE.CylinderGeometry(4.48, 4.48, h - 0.16, 24, 1, true),
        mats.curtainWallGlass,
      );
      rotGlass.position.set(rx, slabH + (h - 0.16) / 2, rz);
      fGroup.add(rotGlass);
      fGroup.add(createCyl(1.8, 1.8, 0.55, 16, mats.warmTimber, rx, slabH + 0.28, rz));
    }

    // 4 Cardinal QR Emergency Beacons (N, E, S, W)
    const qrGroup = attachFloorQRBeacons('learning-centre-1', slabH, mats);
    qrGroup.visible = false;
    fGroup.add(qrGroup);

    group.add(fGroup);
    floors.push({ floorIndex: fSpec.index, group: fGroup, baseY: fSpec.baseY, qrGroup });
  }

  // Fixed podiums under twin satellite rotundas
  for (const [rx, rz] of [
    [17.5, -16.5],
    [-18.0, 17.5],
  ]) {
    group.add(createCyl(5.1, 5.3, 0.7, 28, mats.granitePlinth, rx, 0.35, rz));
  }

  // Roof Group (6-Petal Terracotta Lotus Roofs + Cloister Ring + Twin Satellite Cones)
  const roofGroup = new THREE.Group();
  group.add(roofGroup);

  const cloisterRoofGeo = new THREE.ExtrudeGeometry(cloisterShape, {
    depth: 0.8,
    bevelEnabled: true,
    bevelThickness: 0.25,
    bevelSize: 0.25,
    bevelSegments: 2,
    curveSegments: 36,
  });
  cloisterRoofGeo.rotateX(-Math.PI / 2);
  const cloisterRoof = new THREE.Mesh(cloisterRoofGeo, mats.terracottaRoof);
  cloisterRoof.position.y = 8.45;
  roofGroup.add(cloisterRoof);

  const petalRoofBaseGeo = new THREE.ExtrudeGeometry(makePetalShape(8.8, 21.6, 6.0), {
    depth: 0.85,
    bevelEnabled: true,
    bevelThickness: 0.35,
    bevelSize: 0.35,
    bevelSegments: 2,
    curveSegments: 22,
  });
  petalRoofBaseGeo.rotateX(-Math.PI / 2);

  const petalRoofTopGeo = new THREE.ExtrudeGeometry(makePetalShape(10.4, 19.6, 3.8), {
    depth: 1.35,
    bevelEnabled: true,
    bevelThickness: 0.55,
    bevelSize: 0.65,
    bevelSegments: 2,
    curveSegments: 18,
  });
  petalRoofTopGeo.rotateX(-Math.PI / 2);

  for (let i = 0; i < 6; i++) {
    const angle = Math.PI / 2 + (i * Math.PI) / 3;
    const petalRoofGroup = new THREE.Group();
    petalRoofGroup.rotation.y = angle;
    const rBase = new THREE.Mesh(petalRoofBaseGeo, mats.terracottaRoof);
    rBase.position.y = 8.65;
    petalRoofGroup.add(rBase);

    const rTop = new THREE.Mesh(petalRoofTopGeo, mats.terracottaRoof);
    rTop.position.y = 9.75;
    petalRoofGroup.add(rTop);

    petalRoofGroup.add(createBox(6.8, 0.45, 1.3, mats.darkBronzeMetal, 14.8, 11.55, 0));
    roofGroup.add(petalRoofGroup);
  }

  for (const [rx, rz] of [
    [17.5, -16.5],
    [-18.0, 17.5],
  ]) {
    roofGroup.add(createCyl(5.2, 5.2, 0.45, 28, mats.stuccoWhite, rx, 8.5, rz));
    const cone = new THREE.Mesh(new THREE.ConeGeometry(5.3, 2.5, 28), mats.terracottaRoof);
    cone.position.set(rx, 9.95, rz);
    roofGroup.add(cone);
    roofGroup.add(createCyl(0.55, 0.75, 0.7, 14, mats.darkBronzeMetal, rx, 11.3, rz));
  }

  addShadowFlags(group, true, true);
  const proxyMesh = createProxy('learning-centre-1', 46, 12.5, 46);
  const highlightMesh = createCircleHighlight(22.2, mats.selectionRing);
  group.add(proxyMesh, highlightMesh);

  return {
    id: 'learning-centre-1',
    group,
    roofGroup,
    roofBaseY: 0,
    roofLiftY: 5.5,
    floors,
    proxyMesh,
    highlightMesh,
  };
}
