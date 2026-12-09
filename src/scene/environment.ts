import * as THREE from 'three';
import {
  CAMPUS_BOUNDARY_POLYGON,
  CAMPUS_INTERNAL_ROADS,
  HIGHWAY_SH168_POINTS,
  RAILWAY_CORRIDOR_POINTS,
  type Point2D,
  getCampusExclusionFootprints,
  isPointInsideFootprint,
} from '../campus/campusData';
import type { CampusMaterialLibrary } from './materials';
import {
  buildCampusShuttleBus,
  buildSculptedCar,
  buildVisitorParkingStation,
  createVehicleGeometryKit,
} from './vehicles';

export interface CampusEnvironment {
  root: THREE.Group;
  skyUniforms: {
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uGroundColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
  };
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Gentle rolling Anekal plateau topography outside the flat central 185u campus plateau */
export function groundHeightAt(x: number, z: number): number {
  const r = Math.hypot(x + 12, z);
  if (r <= 185) return 0;
  const t = Math.min(1, (r - 185) / 195);
  const smooth = t * t * (3 - 2 * t);
  const hills =
    Math.sin(x * 0.014 + 0.8) * Math.cos(z * 0.013 - 0.5) * 9.5 +
    Math.sin((x + z) * 0.01) * 5.2 +
    3.4;
  return Math.max(0, hills * smooth);
}

/** Point-in-polygon helper for clustering dense lush trees inside the campus green belts */
function isPointInPolygon(x: number, z: number, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect =
      zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function buildCampusEnvironment(
  mats: CampusMaterialLibrary,
): CampusEnvironment {
  const root = new THREE.Group();
  root.name = 'AllianceCampusEnvironment';
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Procedural Atmospheric Sky Dome (gradient + soft Bengaluru sun halo)
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(0x2f7ac7) },
    uHorizonColor: { value: new THREE.Color(0xcfe4f5) },
    uGroundColor: { value: new THREE.Color(0x809a7a) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4).normalize() },
  };
  const skyGeo = new THREE.SphereGeometry(680, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = dir.y;
        vec3 col = h >= 0.0
          ? mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.55))
          : mix(uHorizonColor, uGroundColor, pow(clamp(-h, 0.0, 1.0), 0.45));
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.92, 0.78) * pow(sunAmt, 36.0) * 0.45;
        col += vec3(1.0, 0.88, 0.70) * pow(sunAmt, 6.0) * 0.12;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  root.add(skyDome);
  disposables.push(skyGeo, skyMat);

  // 2. Extended Circular Rolling Bengaluru-Anekal Plateau Terrain
  const terrainGeo = new THREE.PlaneGeometry(1180, 1180, 84, 84);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    let vx = posAttr.getX(i);
    let vz = posAttr.getZ(i);
    const r = Math.hypot(vx, vz);
    if (r > 590) {
      const clamp = 590 / r;
      vx *= clamp;
      vz *= clamp;
      posAttr.setX(i, vx);
      posAttr.setZ(i, vz);
    }
    posAttr.setY(i, groundHeightAt(vx, vz));
  }
  terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(terrainGeo, mats.grassGround);
  terrain.receiveShadow = true;
  terrain.castShadow = false;
  root.add(terrain);
  disposables.push(terrainGeo);

  // Helper: smooth continuous roadway along exact OSM polyline with rounded vertex joints
  const addPolylineRoad = (
    points: Point2D[],
    width: number,
    mat: THREE.Material,
    y = 0.06,
    thickness = 0.07,
  ) => {
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.2) continue;

      const midX = (a.x + b.x) * 0.5;
      const midZ = (a.z + b.z) * 0.5;
      const segGeo = new THREE.BoxGeometry(width, thickness, len + 0.15);
      const segMesh = new THREE.Mesh(segGeo, mat);
      segMesh.position.set(midX, y + groundHeightAt(midX, midZ), midZ);
      segMesh.rotation.y = Math.atan2(dx, dz);
      segMesh.receiveShadow = true;
      root.add(segMesh);
      disposables.push(segGeo);

      if (i > 0) {
        const capGeo = new THREE.CylinderGeometry(width * 0.5, width * 0.5, thickness, 12);
        const capMesh = new THREE.Mesh(capGeo, mat);
        capMesh.position.set(a.x, y + groundHeightAt(a.x, a.z), a.z);
        capMesh.receiveShadow = true;
        root.add(capMesh);
        disposables.push(capGeo);
      }
    }
  };

  // 3. Real OpenStreetMap Road Network: SH-168 Highway + All Internal Campus Service Roads
  addPolylineRoad(HIGHWAY_SH168_POINTS, 8.6, mats.asphaltRoad, 0.06, 0.08);
  for (const road of CAMPUS_INTERNAL_ROADS) {
    addPolylineRoad(road.points, road.width, mats.asphaltRoad, 0.07, 0.07);
  }

  // 4. Bangalore–Salem Railway Corridor running North–South along East Campus Boundary
  addPolylineRoad(RAILWAY_CORRIDOR_POINTS, 9.2, mats.railwayBallast, 0.18, 0.36);
  // Twin steel railway rails & timber sleepers along the track
  const sleeperSpots: Array<{ x: number; z: number; rotY: number }> = [];
  for (let i = 0; i < RAILWAY_CORRIDOR_POINTS.length - 1; i++) {
    const a = RAILWAY_CORRIDOR_POINTS[i];
    const b = RAILWAY_CORRIDOR_POINTS[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const rotY = Math.atan2(dx, dz);
    const midX = (a.x + b.x) * 0.5;
    const midZ = (a.z + b.z) * 0.5;
    const nx = dz / len;
    const nz = -dx / len;

    for (const trackOffset of [-1.8, 1.8]) {
      for (const railSide of [-0.45, 0.45]) {
        const off = trackOffset + railSide;
        const railGeo = new THREE.BoxGeometry(0.14, 0.16, len);
        const rail = new THREE.Mesh(railGeo, mats.brushedSteel);
        rail.position.set(
          midX + nx * off,
          0.46 + groundHeightAt(midX, midZ),
          midZ + nz * off,
        );
        rail.rotation.y = rotY;
        root.add(rail);
        disposables.push(railGeo);
      }
    }

    const steps = Math.floor(len / 2.2);
    for (let s = 0; s < steps; s++) {
      const t = s / Math.max(1, steps);
      const sx = a.x + dx * t;
      const sz = a.z + dz * t;
      if (Math.abs(sz) < 220) {
        sleeperSpots.push({ x: sx + nx * -1.8, z: sz + nz * -1.8, rotY });
        sleeperSpots.push({ x: sx + nx * 1.8, z: sz + nz * 1.8, rotY });
      }
    }
  }
  const sleeperGeo = new THREE.BoxGeometry(1.7, 0.1, 0.32);
  const sleeperInst = new THREE.InstancedMesh(sleeperGeo, mats.warmTimber, sleeperSpots.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < sleeperSpots.length; i++) {
    const sp = sleeperSpots[i];
    dummy.position.set(sp.x, 0.38 + groundHeightAt(sp.x, sp.z), sp.z);
    dummy.rotation.set(0, sp.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    sleeperInst.setMatrixAt(i, dummy.matrix);
  }
  sleeperInst.instanceMatrix.needsUpdate = true;
  sleeperInst.computeBoundingSphere();
  sleeperInst.frustumCulled = false;
  root.add(sleeperInst);
  disposables.push(sleeperGeo);

  // 5. Exact Alliance University Campus Perimeter Compound Wall (OSM way/170216218)
  for (let i = 0; i < CAMPUS_BOUNDARY_POLYGON.length - 1; i++) {
    const a = CAMPUS_BOUNDARY_POLYGON[i];
    const b = CAMPUS_BOUNDARY_POLYGON[i + 1];
    // Segment 0 is the NW frontage containing the Main Gate opening (-125, -76)
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) continue;
    const rotY = Math.atan2(dx, dz);

    const buildWallSpan = (tStart: number, tEnd: number) => {
      const spanLen = (tEnd - tStart) * len;
      if (spanLen < 1) return;
      const tm = (tStart + tEnd) * 0.5;
      const wx = a.x + dx * tm;
      const wz = a.z + dz * tm;
      const wGeo = new THREE.BoxGeometry(0.42, 1.65, spanLen);
      const wMesh = new THREE.Mesh(wGeo, mats.sandstone);
      wMesh.position.set(wx, 0.825, wz);
      wMesh.rotation.y = rotY;
      wMesh.castShadow = true;
      wMesh.receiveShadow = true;
      root.add(wMesh);

      const cGeo = new THREE.BoxGeometry(0.56, 0.2, spanLen + 0.1);
      const cMesh = new THREE.Mesh(cGeo, mats.allianceCrimson);
      cMesh.position.set(wx, 1.72, wz);
      cMesh.rotation.y = rotY;
      root.add(cMesh);
      disposables.push(wGeo, cGeo);
    };

    if (i === 0) {
      // Leave clean entrance gap for Main Gate off SH-168
      buildWallSpan(0, 0.08);
      buildWallSpan(0.26, 1.0);
    } else {
      buildWallSpan(0, 1.0);
    }
  }

  // 6. Real Secondary Campus Features (Matching Satellite Imagery 1:1)
  // 6a. Red-Earth Athletics / Practice Field between Engineering & Learning Centre 1
  const earthGroup = new THREE.Group();
  earthGroup.position.set(-2, 0.08, -46);
  earthGroup.rotation.y = -0.22;
  const earthGeo = new THREE.BoxGeometry(61, 0.14, 16.5);
  const earthMesh = new THREE.Mesh(earthGeo, mats.redEarthGround);
  earthMesh.receiveShadow = true;
  earthGroup.add(earthMesh);
  const earthCurbGeo = new THREE.BoxGeometry(62, 0.09, 17.4);
  const earthCurb = new THREE.Mesh(earthCurbGeo, mats.granitePlinth);
  earthCurb.position.y = -0.02;
  earthCurb.receiveShadow = true;
  earthGroup.add(earthCurb);
  root.add(earthGroup);
  disposables.push(earthGeo, earthCurbGeo);

  // 6b. U-Shaped Academic Annex immediately East of Engineering Block (x=-5, z=-83)
  const annexGroup = new THREE.Group();
  annexGroup.position.set(-5, 0, -83);
  annexGroup.rotation.y = 0.16;
  const addAnnexBox = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    annexGroup.add(m);
    disposables.push(g);
  };
  addAnnexBox(19.5, 0.55, 33, mats.granitePlinth, 0, 0.275, 0);
  // Central green courtyard opening East
  addAnnexBox(11.5, 0.2, 16.5, mats.lawnQuad, 3.5, 0.62, 0);
  // West spine + North & South wings
  addAnnexBox(6.8, 7.6, 31.5, mats.stuccoWhite, -5.8, 4.35, 0);
  addAnnexBox(7.0, 6.2, 30.0, mats.curtainWallGlass, -5.8, 4.2, 0);
  addAnnexBox(18.5, 7.6, 7.2, mats.stuccoWhite, 0, 4.35, -12.1);
  addAnnexBox(17.5, 6.2, 7.4, mats.curtainWallGlass, 0, 4.2, -12.1);
  addAnnexBox(18.5, 7.6, 7.2, mats.stuccoWhite, 0, 4.35, 12.1);
  addAnnexBox(17.5, 6.2, 7.4, mats.curtainWallGlass, 0, 4.2, 12.1);
  // White flat roofs + parapet trim
  addAnnexBox(7.4, 0.5, 32.2, mats.stuccoWhite, -5.8, 8.4, 0);
  addAnnexBox(19.0, 0.5, 7.8, mats.stuccoWhite, 0, 8.4, -12.1);
  addAnnexBox(19.0, 0.5, 7.8, mats.stuccoWhite, 0, 8.4, 12.1);
  root.add(annexGroup);

  // 6c. Upgraded Covered Visitor Car Parking Station + Sculpted Cars & Campus Shuttle
  const vehicleKit = createVehicleGeometryKit();
  disposables.push(vehicleKit);

  const carPaintColors = [
    0xf2f4f7, // Pearl White
    0x2c3642, // Graphite Metallic
    0x8f1d24, // Deep Crimson Metallic
    0x223b59, // Midnight Sapphire
    0xbec6cf, // Champagne Silver
    0x4a5562, // Slate Titanium
  ];
  const carPaintMats = carPaintColors.map((hex) => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: hex,
      roughness: 0.24,
      metalness: 0.45,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.35,
    });
    disposables.push(mat);
    return mat;
  });

  const parkingStation = buildVisitorParkingStation(
    mats,
    vehicleKit,
    carPaintMats,
    disposables,
  );
  root.add(parkingStation);

  // Alliance University Campus Shuttle Bus cruising/parked along the entry boulevard
  const shuttle = buildCampusShuttleBus(mats, disposables);
  shuttle.position.set(-108, 0.11, -61.2);
  shuttle.rotation.y = 1.05;
  root.add(shuttle);

  // A couple of visitor sedans on the Admin Block oval arrival loop & Learning Centre 1 drop-off
  const adminDropoffCar = buildSculptedCar('sedan', carPaintMats[0], vehicleKit, mats);
  adminDropoffCar.position.set(-88.2, 0.11, -37.2);
  adminDropoffCar.rotation.y = -0.15;
  root.add(adminDropoffCar);

  const lc1DropoffSuv = buildSculptedCar('suv', carPaintMats[3], vehicleKit, mats);
  lc1DropoffSuv.position.set(16.0, 0.11, -15.2);
  lc1DropoffSuv.rotation.y = 1.32;
  root.add(lc1DropoffSuv);

  // 6d. Daana Paani Cafe Pavilion (SW of Admin Block near campus corner)
  const cafeGroup = new THREE.Group();
  cafeGroup.position.set(-130, 0, -23);
  cafeGroup.rotation.y = 0.35;
  const cafePlinth = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.45, 6.8), mats.plazaPaver);
  cafePlinth.position.y = 0.225;
  const cafeWall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.0, 5.4), mats.stuccoWhite);
  cafeWall.position.y = 1.95;
  cafeWall.castShadow = true;
  const cafeRoofGeo = new THREE.ConeGeometry(5.6, 2.1, 4);
  cafeRoofGeo.rotateY(Math.PI / 4);
  const cafeRoof = new THREE.Mesh(cafeRoofGeo, mats.terracottaRoof);
  cafeRoof.position.y = 4.45;
  cafeRoof.castShadow = true;
  cafeGroup.add(cafePlinth, cafeWall, cafeRoof);
  root.add(cafeGroup);
  disposables.push(cafePlinth.geometry, cafeWall.geometry, cafeRoofGeo);

  // 6e. South Student Amenities Row, Curved Amphitheatre/Club & South Residence Wing
  const southGroup = new THREE.Group();
  const addSouthBox = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    southGroup.add(m);
    disposables.push(g);
  };
  // Salon & Student Amenities Pavilion row (x=21, z=98)
  addSouthBox(41, 0.5, 11.5, mats.plazaPaver, 21, 0.25, 98);
  addSouthBox(38, 4.4, 8.6, mats.stuccoWhite, 21, 2.7, 98);
  addSouthBox(36.5, 3.0, 8.9, mats.curtainWallGlass, 21, 2.6, 98);
  addSouthBox(39.4, 0.45, 9.8, mats.concreteWarm, 21, 5.1, 98);
  // Terracotta accent roof peaks
  for (const px of [10, 21, 32]) {
    const g = new THREE.ConeGeometry(4.2, 1.9, 4);
    g.rotateY(Math.PI / 4);
    const m = new THREE.Mesh(g, mats.terracottaRoof);
    m.position.set(px, 6.2, 98);
    m.castShadow = true;
    southGroup.add(m);
    disposables.push(g);
  }
  // Curved terracotta South Club / Amphitheatre Pavilion (x=9, z=124)
  const clubArcGeo = new THREE.CylinderGeometry(8.5, 8.8, 3.8, 20, 1, false, Math.PI * 0.1, Math.PI * 1.1);
  const clubArc = new THREE.Mesh(clubArcGeo, mats.stuccoWhite);
  clubArc.position.set(9, 1.9, 124);
  clubArc.castShadow = true;
  southGroup.add(clubArc);
  const clubRoofGeo = new THREE.ConeGeometry(9.4, 2.4, 16);
  const clubRoof = new THREE.Mesh(clubRoofGeo, mats.terracottaRoof);
  clubRoof.position.set(9, 4.9, 124);
  clubRoof.castShadow = true;
  southGroup.add(clubRoof);
  disposables.push(clubArcGeo, clubRoofGeo);

  // South Residence / Faculty Wing (x=39, z=124)
  addSouthBox(12.5, 0.55, 30, mats.granitePlinth, 39, 0.275, 124);
  addSouthBox(10.5, 6.4, 28, mats.hostelWall, 39, 3.7, 124);
  addSouthBox(11.4, 0.5, 28.8, mats.terracottaRoof, 39, 7.15, 124);
  root.add(southGroup);

  // 7. Instanced Tropical Bengaluru Canopy Trees (~430 multi-crown trees matching wooded belts)
  const footprints = getCampusExclusionFootprints();
  const rand = seededRandom(202609);
  const treePositions: Array<{ x: number; y: number; z: number; scale: number; tint: THREE.Color }> = [];

  const canopyPalette = [
    new THREE.Color(0x3a6e37), // Bengaluru rain tree green
    new THREE.Color(0x477d3e), // Sunlit neem green
    new THREE.Color(0x2f5e31), // Deep banyan canopy
    new THREE.Color(0x558c44), // Fresh monsoon leaf
    new THREE.Color(0x3c6b3a), // Olive campus canopy
    new THREE.Color(0xd64e2a), // Bengaluru Gulmohar flame blossom accent
  ];

  // Phase A: Dense authentic wooded green belt inside campus (especially central valley & perimeters)
  let attempts = 0;
  while (treePositions.length < 280 && attempts < 5500) {
    attempts++;
    const x = -155 + rand() * 260;
    const z = -148 + rand() * 300;
    if (!isPointInPolygon(x, z, CAMPUS_BOUNDARY_POLYGON)) continue;
    if (isPointInsideFootprint(x, z, footprints, 4.2)) continue;

    let tooClose = false;
    for (let i = 0; i < treePositions.length; i++) {
      const dx = treePositions[i].x - x;
      const dz = treePositions[i].z - z;
      if (dx * dx + dz * dz < 22) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const isGulmohar = rand() < 0.075;
    const baseColor = isGulmohar
      ? canopyPalette[5].clone()
      : canopyPalette[Math.floor(rand() * 5)].clone();
    baseColor.offsetHSL((rand() - 0.5) * 0.03, (rand() - 0.5) * 0.06, (rand() - 0.5) * 0.06);

    treePositions.push({
      x,
      y: groundHeightAt(x, z),
      z,
      scale: 0.78 + rand() * 0.44,
      tint: baseColor,
    });
  }

  // Phase B: Surrounding Anekal rural groves & highway tree line outside campus
  attempts = 0;
  while (treePositions.length < 430 && attempts < 3000) {
    attempts++;
    const x = (rand() - 0.5) * 520;
    const z = (rand() - 0.5) * 520;
    if (isPointInPolygon(x, z, CAMPUS_BOUNDARY_POLYGON)) continue;
    if (isPointInsideFootprint(x, z, footprints, 3.5)) continue;

    let tooClose = false;
    for (let i = 0; i < treePositions.length; i++) {
      const dx = treePositions[i].x - x;
      const dz = treePositions[i].z - z;
      if (dx * dx + dz * dz < 42) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const baseColor = canopyPalette[Math.floor(rand() * 5)].clone();
    baseColor.offsetHSL((rand() - 0.5) * 0.03, (rand() - 0.5) * 0.06, (rand() - 0.5) * 0.06);
    treePositions.push({
      x,
      y: groundHeightAt(x, z),
      z,
      scale: 0.9 + rand() * 0.5,
      tint: baseColor,
    });
  }

  // Smooth organically perturbed botanical crown geometries (indexed sphere -> silky smooth shading)
  const makeOrganicCrownGeo = (radius: number, seedOffset: number) => {
    const geo = new THREE.SphereGeometry(radius, 18, 12);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const ripple =
        1 +
        0.08 * Math.sin(vx * 1.9 + seedOffset) * Math.cos(vz * 1.7 - seedOffset) +
        0.055 * Math.cos(vy * 2.3 + vx * 1.3);
      pos.setXYZ(i, vx * ripple, vy * ripple * 0.94, vz * ripple);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const treeCount = treePositions.length;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.42, 3.5, 9);
  trunkGeo.translate(0, 1.75, 0);
  const crownMainGeo = makeOrganicCrownGeo(2.35, 1.1);
  const crownSideGeo = makeOrganicCrownGeo(1.7, 3.7);
  const shadowDiscGeo = new THREE.CircleGeometry(2.8, 16);
  shadowDiscGeo.rotateX(-Math.PI / 2);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.treeTrunk, treeCount);
  const crown1Inst = new THREE.InstancedMesh(crownMainGeo, mats.foliageCanopy, treeCount);
  const crown2Inst = new THREE.InstancedMesh(crownSideGeo, mats.foliageCanopy, treeCount);
  const crown3Inst = new THREE.InstancedMesh(crownSideGeo, mats.foliageCanopy, treeCount);
  const shadowInst = new THREE.InstancedMesh(shadowDiscGeo, mats.contactShadow, treeCount);

  trunkInst.castShadow = true;
  crown1Inst.castShadow = true;
  crown1Inst.receiveShadow = true;
  crown2Inst.castShadow = true;
  crown3Inst.castShadow = true;

  for (let i = 0; i < treeCount; i++) {
    const t = treePositions[i];
    const yaw = rand() * Math.PI * 2;

    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(t.scale, t.scale, t.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, t.y + 4.2 * t.scale, t.z);
    dummy.scale.set(t.scale * 1.15, t.scale * 0.88, t.scale * 1.12);
    dummy.updateMatrix();
    crown1Inst.setMatrixAt(i, dummy.matrix);
    crown1Inst.setColorAt(i, t.tint);

    dummy.position.set(
      t.x + Math.cos(yaw) * 1.2 * t.scale,
      t.y + 3.65 * t.scale,
      t.z + Math.sin(yaw) * 1.2 * t.scale,
    );
    dummy.scale.set(t.scale * 0.95, t.scale * 0.82, t.scale * 0.95);
    dummy.updateMatrix();
    crown2Inst.setMatrixAt(i, dummy.matrix);
    crown2Inst.setColorAt(i, t.tint);

    dummy.position.set(
      t.x - Math.cos(yaw + 0.9) * 1.1 * t.scale,
      t.y + 3.8 * t.scale,
      t.z - Math.sin(yaw + 0.9) * 1.1 * t.scale,
    );
    dummy.scale.set(t.scale * 0.9, t.scale * 0.78, t.scale * 0.9);
    dummy.updateMatrix();
    crown3Inst.setMatrixAt(i, dummy.matrix);
    crown3Inst.setColorAt(i, t.tint);

    dummy.position.set(t.x, t.y + 0.04, t.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(t.scale, 1, t.scale);
    dummy.updateMatrix();
    shadowInst.setMatrixAt(i, dummy.matrix);
  }

  for (const inst of [trunkInst, crown1Inst, crown2Inst, crown3Inst, shadowInst]) {
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.frustumCulled = false;
    root.add(inst);
  }
  disposables.push(trunkGeo, crownMainGeo, crownSideGeo, shadowDiscGeo);

  // 8. Instanced Royal Palms lining the Main Entry Boulevard & Learning Centre 1 Ring
  const palmSpots: Array<{ x: number; z: number; scale: number }> = [
    { x: -116, z: -69, scale: 0.95 },
    { x: -108, z: -64, scale: 0.98 },
    { x: -98, z: -59, scale: 0.96 },
    { x: -86, z: -54, scale: 0.94 },
    { x: -73, z: -52, scale: 0.98 },
    { x: -60, z: -48, scale: 0.95 },
    // Around Learning Centre 1 Ring Road corners
    { x: 2, z: -13, scale: 1.02 },
    { x: 46, z: -11, scale: 1.0 },
    { x: 47, z: 42, scale: 1.02 },
    { x: 1, z: 40, scale: 0.98 },
    // Admin loop focal palms
    { x: -92, z: -46, scale: 0.96 },
    { x: -89, z: -26, scale: 0.96 },
    { x: -124, z: -28, scale: 0.98 },
  ];

  const palmCount = palmSpots.length;
  const palmTrunkGeo = new THREE.CylinderGeometry(0.15, 0.32, 7.2, 10, 5);
  palmTrunkGeo.translate(0, 3.6, 0);

  // Gracefully arched curved palm frond blade (smooth 6-segment arching leaf!)
  const frondSegs = 6;
  const frondVerts: number[] = [];
  const frondIndices: number[] = [];
  const frondLen = 3.55;
  for (let s = 0; s <= frondSegs; s++) {
    const t = s / frondSegs;
    const z = t * frondLen;
    const archY = Math.sin(t * Math.PI * 0.85) * 0.72 - t * t * 1.15;
    const halfW = Math.sin(Math.pow(t, 0.7) * Math.PI) * 0.56 + (1 - t) * 0.08;
    // Left edge, raised center spine, right edge
    frondVerts.push(-halfW, archY - 0.14 * halfW, z);
    frondVerts.push(0, archY + 0.06, z);
    frondVerts.push(halfW, archY - 0.14 * halfW, z);
    if (s < frondSegs) {
      const r0 = s * 3;
      const r1 = (s + 1) * 3;
      frondIndices.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
      frondIndices.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
    }
  }
  const frondGeo = new THREE.BufferGeometry();
  frondGeo.setAttribute('position', new THREE.Float32BufferAttribute(frondVerts, 3));
  frondGeo.setIndex(frondIndices);
  frondGeo.computeVertexNormals();

  const palmTrunkInst = new THREE.InstancedMesh(palmTrunkGeo, mats.treeTrunk, palmCount);
  const frondsPerPalm = 8;
  const palmFrondInst = new THREE.InstancedMesh(
    frondGeo,
    mats.palmFrond,
    palmCount * frondsPerPalm,
  );
  palmTrunkInst.castShadow = true;
  palmFrondInst.castShadow = true;

  const palmColor = new THREE.Color();
  let frondIdx = 0;
  for (let i = 0; i < palmCount; i++) {
    const p = palmSpots[i];
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(p.scale, p.scale, p.scale);
    dummy.updateMatrix();
    palmTrunkInst.setMatrixAt(i, dummy.matrix);

    const topY = 7.15 * p.scale;
    const baseAngle = rand() * Math.PI;
    for (let f = 0; f < frondsPerPalm; f++) {
      const fa = baseAngle + (f / frondsPerPalm) * Math.PI * 2;
      const tierTilt = f % 2 === 0 ? -0.1 : 0.14;
      dummy.position.set(p.x, topY, p.z);
      dummy.rotation.set(tierTilt, fa, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      palmFrondInst.setMatrixAt(frondIdx, dummy.matrix);
      palmColor.setHex(0x4b823f).offsetHSL(0, 0, (rand() - 0.5) * 0.08);
      palmFrondInst.setColorAt(frondIdx, palmColor);
      frondIdx++;
    }
  }
  palmTrunkInst.instanceMatrix.needsUpdate = true;
  palmFrondInst.instanceMatrix.needsUpdate = true;
  if (palmFrondInst.instanceColor) palmFrondInst.instanceColor.needsUpdate = true;
  palmTrunkInst.computeBoundingSphere();
  palmFrondInst.computeBoundingSphere();
  palmTrunkInst.frustumCulled = false;
  palmFrondInst.frustumCulled = false;
  root.add(palmTrunkInst, palmFrondInst);
  disposables.push(palmTrunkGeo, frondGeo);

  // 9. Instanced Campus Streetlamps along Real Service Road Spine & Ring Road
  const lampSpots: Array<[number, number]> = [];
  for (const road of [
    CAMPUS_INTERNAL_ROADS[1],
    CAMPUS_INTERNAL_ROADS[9],
    CAMPUS_INTERNAL_ROADS[10],
    CAMPUS_INTERNAL_ROADS[11],
  ]) {
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 6) continue;
      const nx = -dz / len;
      const nz = dx / len;
      const count = Math.max(1, Math.floor(len / 22));
      for (let k = 1; k <= count; k++) {
        const t = k / (count + 1);
        lampSpots.push([
          a.x + dx * t + nx * (road.width * 0.5 + 1.2),
          a.z + dz * t + nz * (road.width * 0.5 + 1.2),
        ]);
      }
    }
  }

  const lampCount = lampSpots.length;
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 4.2, 8);
  poleGeo.translate(0, 2.1, 0);
  const globeGeo = new THREE.SphereGeometry(0.28, 10, 8);

  const poleInst = new THREE.InstancedMesh(poleGeo, mats.darkBronzeMetal, lampCount);
  const globeInst = new THREE.InstancedMesh(globeGeo, mats.lampGlow, lampCount);

  for (let i = 0; i < lampCount; i++) {
    const [lx, lz] = lampSpots[i];
    dummy.position.set(lx, 0, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, 4.35, lz);
    dummy.updateMatrix();
    globeInst.setMatrixAt(i, dummy.matrix);
  }
  poleInst.instanceMatrix.needsUpdate = true;
  globeInst.instanceMatrix.needsUpdate = true;
  poleInst.computeBoundingSphere();
  globeInst.computeBoundingSphere();
  poleInst.frustumCulled = false;
  globeInst.frustumCulled = false;
  root.add(poleInst, globeInst);
  disposables.push(poleGeo, globeGeo);

  return {
    root,
    skyUniforms,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
