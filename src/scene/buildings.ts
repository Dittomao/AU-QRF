import * as THREE from 'three';
import type { LandmarkId } from '../campus/campusData';
import { getLandmarkById } from '../campus/campusData';
import type { CampusMaterialLibrary } from './materials';
import {
  buildDissectableAdminBlock,
  buildDissectableCentralLibrary,
  buildDissectableCricketGround,
  buildDissectableEngineeringBlock,
  buildDissectableLearningCentre1,
  type BuildingEntry,
  type FloorSliceEntry,
} from './floorDissectionBuilders';

export type { BuildingEntry, FloorSliceEntry };

export interface BuiltCampusStructures {
  root: THREE.Group;
  entries: BuildingEntry[];
  proxyMeshes: THREE.Mesh[];
  dispose: () => void;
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

/**
 * Exact rectangular architectural ridge-line hipped roof (y=0 at eaves, y=h at ridge).
 * Guarantees exact w x d rectangular base with crisp faceted outward normals.
 */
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
    // South slope (+Z, +Y)
    ...fl, ...fr, ...r2,
    ...fl, ...r2, ...r1,
    // North slope (-Z, +Y)
    ...br, ...bl, ...r1,
    ...br, ...r1, ...r2,
    // East hip (+X, +Y)
    ...fr, ...br, ...r2,
    // West hip (-X, +Y)
    ...bl, ...fl, ...r1,
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));

  // World-scaled roof tile UVs so Mangalore clay tiles align cleanly along eaves and slopes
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

function createProxy(
  id: LandmarkId,
  w: number,
  h: number,
  d: number,
): THREE.Mesh {
  const proxy = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  proxy.position.y = h / 2;
  proxy.layers.set(1);
  proxy.userData.landmarkId = id;
  return proxy;
}

/** 1. Main Gate & Ceremonial Portal off Chandapura–Anekal State Highway (NW Entry) */
function buildMainGate(mats: CampusMaterialLibrary): BuildingEntry {
  const lm = getLandmarkById('main-gate');
  const group = new THREE.Group();
  group.position.set(lm.position.x, 0, lm.position.z);
  group.rotation.y = lm.rotationY ?? 0;

  const roofGroup = new THREE.Group();
  group.add(roofGroup);

  // Granite paved entry apron spanning the divided service boulevard
  group.add(createBox(18.5, 0.24, 9.5, mats.plazaPaver, 0, 0.12, 0));

  // Monumental twin sandstone & crimson gate pylons
  for (const side of [-1, 1]) {
    const px = side * 5.6;
    group.add(createBox(2.5, 1.0, 2.8, mats.granitePlinth, px, 0.5, 0));
    group.add(createBox(2.1, 5.8, 2.2, mats.stuccoWhite, px, 3.9, 0));
    group.add(createBox(0.36, 6.0, 2.45, mats.allianceCrimson, px - side * 1.05, 3.9, 0));
    group.add(createBox(0.28, 6.0, 2.45, mats.darkBronzeMetal, px + side * 1.05, 3.9, 0));

    // Security & visitor reception pavilions flanking the pylons
    const gx = side * 8.1;
    group.add(createBox(2.8, 0.45, 3.8, mats.granitePlinth, gx, 0.225, 0));
    group.add(createBox(2.4, 2.6, 3.2, mats.stuccoWhite, gx, 1.75, 0));
    group.add(createBox(2.52, 1.35, 2.1, mats.curtainWallGlass, gx, 1.9, 0.15));
    roofGroup.add(createBox(3.4, 0.28, 4.4, mats.darkBronzeMetal, gx, 3.25, 0));
  }

  // Sweeping horizontal portal arch beam spanning the entrance
  roofGroup.add(createBox(15.6, 1.85, 2.1, mats.stuccoWhite, 0, 7.05, 0));
  roofGroup.add(createBox(16.2, 0.36, 2.6, mats.allianceCrimson, 0, 8.12, 0));
  roofGroup.add(createBox(13.6, 0.28, 2.4, mats.darkBronzeMetal, 0, 6.1, 0));

  // Crisp "ALLIANCE UNIVERSITY" fascia plaques facing highway & interior
  const outerSign = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 1.6), mats.gateSign);
  outerSign.position.set(0, 7.08, -1.08);
  outerSign.rotation.y = Math.PI;
  roofGroup.add(outerSign);

  const innerSign = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 1.6), mats.gateSign);
  innerSign.position.set(0, 7.08, 1.08);
  roofGroup.add(innerSign);

  // Median planter & security barrier booms
  group.add(createBox(1.2, 0.4, 5.4, mats.granitePlinth, 0, 0.2, 0));
  group.add(createBox(0.8, 0.55, 4.2, mats.lawnQuad, 0, 0.45, 0));
  group.add(createBox(3.8, 0.1, 0.12, mats.allianceCrimson, -2.9, 1.1, 1.1));
  group.add(createBox(3.8, 0.1, 0.12, mats.allianceCrimson, 2.9, 1.1, -1.1));

  addShadowFlags(group, true, true);
  const proxyMesh = createProxy('main-gate', 20, 9.5, 11);
  const highlightMesh = createRectHighlight(20, 10.5, mats.selectionRing);
  group.add(proxyMesh, highlightMesh);

  return {
    id: 'main-gate',
    group,
    roofGroup,
    roofBaseY: 0,
    roofLiftY: 3.0,
    floors: [],
    proxyMesh,
    highlightMesh,
  };
}

/** 6. Indoor Sports Arena & Multipurpose Hangars (Twin Parallel White Ribbed Barrel-Vaults) */
function buildAuditorium(mats: CampusMaterialLibrary): BuildingEntry {
  const lm = getLandmarkById('auditorium');
  const group = new THREE.Group();
  group.position.set(lm.position.x, 0, lm.position.z);
  group.rotation.y = lm.rotationY ?? 0;

  const roofGroup = new THREE.Group();
  group.add(roofGroup);

  // Broad concrete apron supporting the twin parallel hangars
  group.add(createBox(53.0, 0.55, 25.5, mats.plazaPaver, 0, 0.275, 0));

  // Helper to construct each gleaming white ribbed barrel-vault curved hangar
  const buildBarrelHangar = (length: number, span: number, centerX: number, centerZ: number, bayCount: number) => {
    const wallH = 3.8;
    const archH = 3.4;

    // Floor slab + painted indoor court markings (visible in Roof Cutaway!)
    group.add(createBox(length - 0.8, 0.25, span - 0.8, mats.basketballCourt, centerX, 0.65, centerZ));

    // Side structural walls + translucent daylight upper clerestory strips
    for (const side of [-1, 1]) {
      group.add(createBox(length, wallH, 0.45, mats.stuccoWhite, centerX, 0.55 + wallH / 2, centerZ + side * (span / 2 - 0.25)));
    }
    // Glazed end gable walls
    for (const side of [-1, 1]) {
      group.add(createBox(0.45, wallH, span - 0.4, mats.curtainWallGlass, centerX + side * (length / 2 - 0.25), 0.55 + wallH / 2, centerZ));
    }

    // Sweeping white curved barrel-vault shell (ExtrudeGeometry along hangar length)
    const vaultShape = new THREE.Shape();
    vaultShape.moveTo(-span / 2 - 0.3, 0);
    vaultShape.quadraticCurveTo(0, archH * 1.9, span / 2 + 0.3, 0);
    vaultShape.lineTo(span / 2 + 0.3, 0.45);
    vaultShape.quadraticCurveTo(0, archH * 1.9 + 0.45, -span / 2 - 0.3, 0.45);
    vaultShape.closePath();

    const vaultGeo = new THREE.ExtrudeGeometry(vaultShape, {
      depth: length + 0.6,
      bevelEnabled: false,
    });
    // Orient extrusion along X axis so arch spans across Z
    vaultGeo.rotateY(Math.PI / 2);
    const vaultMesh = new THREE.Mesh(vaultGeo, mats.tensileFabric);
    vaultMesh.position.set(centerX - (length + 0.6) / 2, 0.55 + wallH, centerZ);
    roofGroup.add(vaultMesh);

    // Rhythmic exterior structural arch ribs + translucent daylight ridge skylight strip
    for (let i = 0; i <= bayCount; i++) {
      const rx = centerX - length / 2 + (i / bayCount) * length;
      const ribGeo = new THREE.ExtrudeGeometry(vaultShape, {
        depth: 0.38,
        bevelEnabled: false,
      });
      ribGeo.rotateY(Math.PI / 2);
      const rib = new THREE.Mesh(ribGeo, mats.brushedSteel);
      rib.position.set(rx - 0.19, 0.65 + wallH, centerZ);
      roofGroup.add(rib);
    }
    roofGroup.add(
      createBox(length - 1.2, 0.28, 1.4, mats.clearAtriumGlass, centerX, 0.55 + wallH + archH * 0.98, centerZ),
    );
    roofGroup.add(
      createBox(length - 1.0, 0.14, 1.65, mats.darkBronzeMetal, centerX, 0.55 + wallH + archH * 0.94, centerZ),
    );
  };

  // North Hangar Row (slightly shorter, centered slightly west like satellite photo)
  buildBarrelHangar(42, 10.6, -2.5, -6.2, 8);
  // South Hangar Row (full 51u length, 10 segmented bays)
  buildBarrelHangar(51, 11.2, 0, 6.2, 10);

  addShadowFlags(group, true, true);
  const proxyMesh = createProxy('auditorium', 53, 9.5, 26);
  const highlightMesh = createRectHighlight(53, 26, mats.selectionRing);
  group.add(proxyMesh, highlightMesh);

  return {
    id: 'auditorium',
    group,
    roofGroup,
    roofBaseY: 0,
    roofLiftY: 5.0,
    floors: [],
    proxyMesh,
    highlightMesh,
  };
}

/** 8. Aromas Mayura Tensile Pavilion & Outdoor Basketball Court (West of Learning Centre 1) */
function buildActivityCentre(mats: CampusMaterialLibrary): BuildingEntry {
  const lm = getLandmarkById('activity-centre');
  const group = new THREE.Group();
  group.position.set(lm.position.x, 0, lm.position.z);

  const roofGroup = new THREE.Group();
  group.add(roofGroup);

  // North half: Aromas Mayura Scalloped White Tensile Pavilion (local z = -5.8)
  const pavZ = -5.8;
  group.add(createBox(21.0, 0.5, 11.2, mats.plazaPaver, 0, 0.25, pavZ));
  group.add(createBox(18.6, 0.62, 8.8, mats.warmTimber, 0, 0.31, pavZ));
  // Open cafe counter core
  group.add(createBox(14.0, 2.8, 4.4, mats.stuccoWhite, 0, 1.9, pavZ - 1.4));
  group.add(createBox(13.2, 2.0, 4.6, mats.curtainWallGlass, 0, 1.9, pavZ - 1.4));

  // 5-bay scalloped white tensile membrane canopy (unmistakable bright white roof on satellite!)
  for (let i = -2; i <= 2; i++) {
    const bx = i * 3.9;
    // Steel mast columns
    group.add(createCyl(0.12, 0.16, 4.4, 8, mats.darkBronzeMetal, bx, 2.5, pavZ - 4.4));
    group.add(createCyl(0.12, 0.16, 4.4, 8, mats.darkBronzeMetal, bx, 2.5, pavZ + 4.4));

    const peakGeo = new THREE.ConeGeometry(3.1, 1.9, 4);
    peakGeo.rotateY(Math.PI / 4);
    const peak = new THREE.Mesh(peakGeo, mats.tensileFabric);
    peak.scale.set(0.92, 1.0, 2.15);
    peak.position.set(bx, 5.4, pavZ);
    roofGroup.add(peak);
  }
  roofGroup.add(createBox(20.6, 0.28, 10.6, mats.tensileFabric, 0, 4.45, pavZ));

  // South half: Regulation Red & Blue Outdoor Basketball Court (local z = +7.0)
  const courtZ = 7.0;
  group.add(createBox(16.2, 0.24, 9.6, mats.basketballCourt, 0, 0.14, courtZ));
  // Basketball hoops at East & West baselines
  for (const side of [-1, 1]) {
    const hx = side * 7.2;
    group.add(createCyl(0.1, 0.1, 3.0, 8, mats.darkBronzeMetal, hx, 1.6, courtZ));
    group.add(createBox(0.12, 1.0, 1.5, mats.stuccoWhite, hx - side * 0.45, 3.0, courtZ));
    group.add(createBox(0.45, 0.08, 0.45, mats.allianceCrimson, hx - side * 0.78, 2.75, courtZ));
  }

  addShadowFlags(group, true, true);
  const proxyMesh = createProxy('activity-centre', 22, 8.0, 24);
  const highlightMesh = createRectHighlight(22, 24, mats.selectionRing);
  group.add(proxyMesh, highlightMesh);

  return {
    id: 'activity-centre',
    group,
    roofGroup,
    roofBaseY: 0,
    roofLiftY: 4.0,
    floors: [],
    proxyMesh,
    highlightMesh,
  };
}

/** 9. Alliance Food Court & Student Dining Pavilions (South of Learning Centre 1) */
function buildFoodCourt(mats: CampusMaterialLibrary): BuildingEntry {
  const lm = getLandmarkById('food-court');
  const group = new THREE.Group();
  group.position.set(lm.position.x, 0, lm.position.z);

  const roofGroup = new THREE.Group();
  group.add(roofGroup);

  // Broad stepped dining plaza
  group.add(createBox(37, 0.55, 32, mats.plazaPaver, 0, 0.275, 0));

  // Main White-Roofed Rectangular Food Court Hall (matches prominent bright white roof south of LC1!)
  group.add(createBox(26.5, 5.4, 10.6, mats.stuccoWhite, -2.5, 3.25, 2.5));
  group.add(createBox(25.2, 4.2, 10.9, mats.curtainWallGlass, -2.5, 3.15, 2.5));
  roofGroup.add(createBox(28.0, 0.65, 12.0, mats.stuccoWhite, -2.5, 6.25, 2.5));
  roofGroup.add(createBox(28.2, 0.24, 12.2, mats.darkBronzeMetal, -2.5, 6.65, 2.5));

  // North Terracotta-Roofed Cafe Pavilion (local z = -10.5)
  group.add(createBox(15.5, 4.2, 6.8, mats.sandstone, -5.0, 2.65, -10.5));
  group.add(createBox(14.5, 3.1, 7.1, mats.curtainWallGlass, -5.0, 2.6, -10.5));
  roofGroup.add(createHippedRoof(16.8, 2.2, 8.0, mats.terracottaRoof, -5.0, 4.75, -10.5));

  // East Terracotta-Roofed Student Dining Wing (local x = +13.5)
  group.add(createBox(7.2, 4.6, 17.5, mats.stuccoWhite, 13.5, 2.85, -1.5));
  group.add(createBox(7.5, 3.4, 16.2, mats.curtainWallGlass, 13.5, 2.8, -1.5));
  roofGroup.add(createHippedRoof(8.4, 2.2, 18.6, mats.terracottaRoof, 13.5, 5.15, -1.5));

  // Al-fresco cafe umbrellas in the courtyard between halls
  for (const ux of [-8, -3, 2, 6]) {
    group.add(createCyl(0.08, 0.08, 2.4, 8, mats.darkBronzeMetal, ux, 1.75, -4.5));
    const umb = new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.5, 8), mats.tensileFabric);
    umb.position.set(ux, 3.0, -4.5);
    group.add(umb);
  }

  addShadowFlags(group, true, true);
  const proxyMesh = createProxy('food-court', 38, 9.0, 33);
  const highlightMesh = createRectHighlight(38, 33, mats.selectionRing);
  group.add(proxyMesh, highlightMesh);

  return {
    id: 'food-court',
    group,
    roofGroup,
    roofBaseY: 0,
    roofLiftY: 4.5,
    floors: [],
    proxyMesh,
    highlightMesh,
  };
}

/** 10. Halls of Residence — Twin 4-Sided Terracotta Courtyard Hostel Blocks (East Edge) */
function buildHostels(mats: CampusMaterialLibrary): BuildingEntry {
  const lm = getLandmarkById('hostels');
  const group = new THREE.Group();
  group.position.set(lm.position.x, 0, lm.position.z);

  const roofGroup = new THREE.Group();
  group.add(roofGroup);

  const buildCourtyardHostelBlock = (centerZ: number, totalW: number, totalD: number) => {
    const wingT = 6.2;
    const h = 9.4;

    // Podium & lush central landscaped quadrangle inside the 4-sided courtyard
    group.add(createBox(totalW + 1.4, 0.65, totalD + 1.4, mats.granitePlinth, 0, 0.325, centerZ));
    group.add(createBox(totalW - wingT * 2 + 0.6, 0.24, totalD - wingT * 2 + 0.6, mats.lawnQuad, 0, 0.74, centerZ));
    group.add(createBox(4.2, 0.28, 4.2, mats.plazaPaver, 0, 0.76, centerZ));

    // North & South wings
    for (const side of [-1, 1]) {
      const wz = centerZ + side * (totalD / 2 - wingT / 2);
      group.add(createBox(totalW, h, wingT, mats.hostelWall, 0, 0.65 + h / 2, wz));
      for (let f = 1; f <= 3; f++) {
        group.add(createBox(totalW + 0.35, 0.24, wingT + 0.35, mats.stuccoWhite, 0, 0.65 + f * 2.35, wz));
      }
      // Continuous terracotta hipped roof along N & S wings
      roofGroup.add(createBox(totalW + 0.8, 0.45, wingT + 0.8, mats.stuccoWhite, 0, 0.65 + h + 0.22, wz));
      roofGroup.add(createHippedRoof(totalW + 0.9, 2.2, wingT + 0.9, mats.terracottaRoof, 0, 0.65 + h + 0.45, wz));
    }

    // West & East connecting wings
    const innerSpan = totalD - wingT * 2 + 0.4;
    for (const side of [-1, 1]) {
      const wx = side * (totalW / 2 - wingT / 2);
      group.add(createBox(wingT, h, innerSpan, mats.hostelWall, wx, 0.65 + h / 2, centerZ));
      for (let f = 1; f <= 3; f++) {
        group.add(createBox(wingT + 0.35, 0.24, innerSpan + 0.35, mats.stuccoWhite, wx, 0.65 + f * 2.35, centerZ));
      }
      roofGroup.add(createBox(wingT + 0.8, 0.45, innerSpan + 0.8, mats.stuccoWhite, wx, 0.65 + h + 0.22, centerZ));
      roofGroup.add(createHippedRoof(wingT + 0.9, 2.1, innerSpan + 0.9, mats.terracottaRoof, wx, 0.65 + h + 0.45, centerZ));
    }

    // Four terracotta-capped corner stair & tower pavilions (matching satellite corners!)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cx = sx * (totalW / 2 - wingT / 2);
        const cz = centerZ + sz * (totalD / 2 - wingT / 2);
        group.add(createBox(wingT + 0.8, h + 1.2, wingT + 0.8, mats.stuccoWhite, cx, 0.65 + (h + 1.2) / 2, cz));
        roofGroup.add(createHippedRoof(wingT + 1.2, 2.2, wingT + 1.2, mats.terracottaRoof, cx, 0.65 + h + 1.2, cz));
      }
    }
  };

  // North Courtyard Residence Block at local z = -29 (world z = 33)
  buildCourtyardHostelBlock(-29, 33, 25);
  // South Courtyard Residence Block at local z = +29 (world z = 91)
  buildCourtyardHostelBlock(29, 33, 26);

  addShadowFlags(group, true, true);
  const proxyMesh = createProxy('hostels', 36, 13.5, 85);
  const highlightMesh = createRectHighlight(36, 85, mats.selectionRing);
  group.add(proxyMesh, highlightMesh);

  return {
    id: 'hostels',
    group,
    roofGroup,
    roofBaseY: 0,
    roofLiftY: 5.5,
    floors: [],
    proxyMesh,
    highlightMesh,
  };
}

/** 11. South-West Football & Athletics Ground (SW Campus Lobe) */
function buildSportsComplex(mats: CampusMaterialLibrary): BuildingEntry {
  const lm = getLandmarkById('sports-complex');
  const group = new THREE.Group();
  group.position.set(lm.position.x, 0, lm.position.z);
  group.rotation.y = lm.rotationY ?? 0;

  const roofGroup = new THREE.Group();
  group.add(roofGroup);

  // Full regulation green football turf plate (30u × 60u)
  const fieldPlate = new THREE.Mesh(new THREE.BoxGeometry(30, 0.22, 60), mats.sportsField);
  fieldPlate.position.set(0, 0.12, -1);
  group.add(fieldPlate);

  // South-end red-earth athletic warmup apron (visible on satellite south edge of field!)
  group.add(createBox(30.6, 0.16, 4.5, mats.redEarthGround, 0, 0.08, 30.8));

  // Football goalposts on North & South ends
  for (const gz of [-26.5, 24.5]) {
    group.add(createCyl(0.09, 0.09, 2.3, 8, mats.stuccoWhite, -3.2, 1.35, gz));
    group.add(createCyl(0.09, 0.09, 2.3, 8, mats.stuccoWhite, 3.2, 1.35, gz));
    group.add(createBox(6.5, 0.14, 0.14, mats.stuccoWhite, 0, 2.5, gz));
  }

  // Corner stadium floodlight masts
  for (const [fx, fz] of [
    [-15.4, -29],
    [15.4, -29],
    [-15.4, 28],
    [15.4, 28],
  ]) {
    group.add(createCyl(0.16, 0.26, 11.5, 8, mats.brushedSteel, fx, 5.75, fz));
    group.add(createBox(1.8, 0.85, 0.42, mats.darkBronzeMetal, fx, 11.6, fz));
    group.add(createBox(1.5, 0.5, 0.46, mats.lampGlow, fx, 11.6, fz));
  }

  // East touchline team dugout shelter
  group.add(createBox(2.2, 2.1, 8.2, mats.darkBronzeMetal, 15.8, 1.15, 0));
  roofGroup.add(createBox(2.8, 0.22, 8.8, mats.allianceCrimson, 15.8, 2.3, 0));

  addShadowFlags(group, true, true);
  const proxyMesh = createProxy('sports-complex', 33, 9, 65);
  const highlightMesh = createRectHighlight(33, 65, mats.selectionRing);
  group.add(proxyMesh, highlightMesh);

  return {
    id: 'sports-complex',
    group,
    roofGroup,
    roofBaseY: 0,
    roofLiftY: 3.0,
    floors: [],
    proxyMesh,
    highlightMesh,
  };
}

export function buildCampusStructures(
  mats: CampusMaterialLibrary,
): BuiltCampusStructures {
  const root = new THREE.Group();
  root.name = 'AllianceCampusStructures';

  const entries: BuildingEntry[] = [
    buildMainGate(mats),
    buildDissectableAdminBlock(mats),
    buildDissectableCentralLibrary(mats),
    buildDissectableEngineeringBlock(mats),
    buildDissectableCricketGround(mats),
    buildAuditorium(mats),
    buildDissectableLearningCentre1(mats),
    buildActivityCentre(mats),
    buildFoodCourt(mats),
    buildHostels(mats),
    buildSportsComplex(mats),
  ];

  const proxyMeshes: THREE.Mesh[] = [];
  for (const e of entries) {
    root.add(e.group);
    proxyMeshes.push(e.proxyMesh);
  }

  return {
    root,
    entries,
    proxyMeshes,
    dispose: () => {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (obj.userData.landmarkId) {
            (obj.material as THREE.Material).dispose();
          }
        }
      });
    },
  };
}
