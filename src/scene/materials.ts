import * as THREE from 'three';
import type { ViewModeId } from '../campus/campusData';
import type { CampusTextureSet } from './textures';

interface SavedMaterialState {
  color: THREE.Color;
  roughness: number;
  metalness: number;
  map: THREE.Texture | null;
}

export interface CampusMaterialLibrary {
  stuccoWhite: THREE.MeshStandardMaterial;
  concreteWarm: THREE.MeshStandardMaterial;
  granitePlinth: THREE.MeshStandardMaterial;
  sandstone: THREE.MeshStandardMaterial;
  allianceCrimson: THREE.MeshStandardMaterial;
  terracottaAccent: THREE.MeshStandardMaterial;
  darkBronzeMetal: THREE.MeshStandardMaterial;
  brushedSteel: THREE.MeshStandardMaterial;
  copperRoof: THREE.MeshStandardMaterial;
  warmTimber: THREE.MeshStandardMaterial;
  tensileFabric: THREE.MeshStandardMaterial;
  curtainWallGlass: THREE.MeshStandardMaterial;
  clearAtriumGlass: THREE.MeshPhysicalMaterial;
  hostelWall: THREE.MeshStandardMaterial;
  solarPanel: THREE.MeshStandardMaterial;
  waterPool: THREE.MeshPhysicalMaterial;
  grassGround: THREE.MeshStandardMaterial;
  lawnQuad: THREE.MeshStandardMaterial;
  asphaltRoad: THREE.MeshStandardMaterial;
  plazaPaver: THREE.MeshStandardMaterial;
  sportsField: THREE.MeshStandardMaterial;
  cricketField: THREE.MeshStandardMaterial;
  redEarthGround: THREE.MeshStandardMaterial;
  parkingLot: THREE.MeshStandardMaterial;
  libraryGreenRoof: THREE.MeshStandardMaterial;
  terracottaRoof: THREE.MeshStandardMaterial;
  railwayBallast: THREE.MeshStandardMaterial;
  carTire: THREE.MeshStandardMaterial;
  carGlass: THREE.MeshPhysicalMaterial;
  carHeadlight: THREE.MeshStandardMaterial;
  carTaillight: THREE.MeshStandardMaterial;
  basketballCourt: THREE.MeshStandardMaterial;
  tennisCourt: THREE.MeshStandardMaterial;
  gateSign: THREE.MeshStandardMaterial;
  adminSign: THREE.MeshStandardMaterial;
  lampGlow: THREE.MeshStandardMaterial;
  treeTrunk: THREE.MeshStandardMaterial;
  foliageCanopy: THREE.MeshStandardMaterial;
  palmFrond: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  selectionRing: THREE.MeshBasicMaterial;
  interiorFloor: THREE.MeshStandardMaterial;
  interiorPartition: THREE.MeshStandardMaterial;
  qrPlaque: THREE.MeshStandardMaterial;
  emergencyBeacon: THREE.MeshBasicMaterial;
  qrfRoute: THREE.MeshStandardMaterial;
  setViewMode: (mode: ViewModeId) => void;
  setEmissiveLevels: (windowLevel: number, lampLevel: number) => void;
  dispose: () => void;
}

export function createCampusMaterials(
  textures: CampusTextureSet,
  isSoftwareGl: boolean,
): CampusMaterialLibrary {
  const stuccoWhite = new THREE.MeshStandardMaterial({
    color: 0xf2eee6,
    roughness: 0.84,
    metalness: 0.02,
    bumpMap: textures.concreteBump,
    bumpScale: 0.04,
  });

  const concreteWarm = new THREE.MeshStandardMaterial({
    color: 0xd6cfc3,
    roughness: 0.88,
    metalness: 0.04,
    bumpMap: textures.concreteBump,
    bumpScale: 0.06,
  });

  const granitePlinth = new THREE.MeshStandardMaterial({
    color: 0x6f747a,
    roughness: 0.72,
    metalness: 0.08,
    bumpMap: textures.concreteBump,
    bumpScale: 0.05,
  });

  const sandstone = new THREE.MeshStandardMaterial({
    color: 0xd8c3a5,
    roughness: 0.82,
    metalness: 0.02,
    bumpMap: textures.concreteBump,
    bumpScale: 0.06,
  });

  const allianceCrimson = new THREE.MeshStandardMaterial({
    color: 0x8e2428,
    roughness: 0.56,
    metalness: 0.08,
  });

  const terracottaAccent = new THREE.MeshStandardMaterial({
    color: 0xb24a38,
    roughness: 0.64,
    metalness: 0.05,
  });

  const darkBronzeMetal = new THREE.MeshStandardMaterial({
    color: 0x2d3238,
    roughness: 0.34,
    metalness: 0.78,
  });

  const brushedSteel = new THREE.MeshStandardMaterial({
    color: 0xb8c1ca,
    roughness: 0.28,
    metalness: 0.85,
  });

  const copperRoof = new THREE.MeshStandardMaterial({
    color: 0x5c473e,
    roughness: 0.42,
    metalness: 0.62,
  });

  const warmTimber = new THREE.MeshStandardMaterial({
    color: 0x9b6e46,
    roughness: 0.74,
    metalness: 0.02,
  });

  const tensileFabric = new THREE.MeshStandardMaterial({
    color: 0xf7f5f0,
    roughness: 0.65,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const curtainWallGlass = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.facadeGlassMap,
    emissive: new THREE.Color(0xffdfa6),
    emissiveMap: textures.facadeGlassEmissive,
    emissiveIntensity: 0.05,
    roughness: 0.16,
    metalness: 0.32,
    envMapIntensity: 1.35,
    side: THREE.DoubleSide,
  });

  const clearAtriumGlass = new THREE.MeshPhysicalMaterial({
    color: 0x6ea0c4,
    roughness: 0.12,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
    transparent: true,
    opacity: isSoftwareGl ? 0.52 : 0.68,
    envMapIntensity: 1.4,
    depthWrite: false,
  });

  const hostelWall = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.hostelFacadeMap,
    emissive: new THREE.Color(0xffdca0),
    emissiveMap: textures.hostelFacadeEmissive,
    emissiveIntensity: 0.05,
    roughness: 0.76,
    metalness: 0.04,
  });

  const solarPanel = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.solarPanelMap,
    roughness: 0.22,
    metalness: 0.65,
    envMapIntensity: 1.2,
  });

  const waterPool = new THREE.MeshPhysicalMaterial({
    color: 0x2c8a9e,
    roughness: 0.08,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.5,
  });

  const grassGround = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.grassMap,
    bumpMap: textures.grassBump,
    bumpScale: 0.08,
    roughness: 0.94,
    metalness: 0.0,
  });

  const lawnQuad = new THREE.MeshStandardMaterial({
    color: 0x578d4a,
    roughness: 0.92,
    metalness: 0.0,
    bumpMap: textures.grassBump,
    bumpScale: 0.05,
  });

  const asphaltRoad = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.asphaltMap,
    roughness: 0.88,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const plazaPaver = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.paverMap,
    roughness: 0.82,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const sportsField = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sportsFieldMap,
    roughness: 0.9,
    metalness: 0.0,
  });

  const cricketField = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.cricketFieldMap,
    roughness: 0.9,
    metalness: 0.0,
  });

  const redEarthGround = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.redEarthMap,
    roughness: 0.94,
    metalness: 0.0,
  });

  const parkingLot = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.parkingLotMap,
    roughness: 0.86,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const libraryGreenRoof = new THREE.MeshStandardMaterial({
    color: 0x2f5f47,
    roughness: 0.52,
    metalness: 0.14,
    bumpMap: textures.terracottaTileBump,
    bumpScale: 0.05,
  });

  const terracottaRoof = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.terracottaTileMap,
    roughness: 0.62,
    metalness: 0.04,
    bumpMap: textures.terracottaTileBump,
    bumpScale: 0.08,
  });

  const railwayBallast = new THREE.MeshStandardMaterial({
    color: 0x86827b,
    roughness: 0.95,
    metalness: 0.02,
    bumpMap: textures.concreteBump,
    bumpScale: 0.08,
  });

  const carTire = new THREE.MeshStandardMaterial({
    color: 0x1b1e23,
    roughness: 0.86,
    metalness: 0.05,
  });

  const carGlass = new THREE.MeshPhysicalMaterial({
    color: 0x1d2d3d,
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.6,
  });

  const carHeadlight = new THREE.MeshStandardMaterial({
    color: 0xfff8e7,
    emissive: new THREE.Color(0xffe9b5),
    emissiveIntensity: 0.35,
    roughness: 0.15,
    metalness: 0.2,
  });

  const carTaillight = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: new THREE.Color(0xef4444),
    emissiveIntensity: 0.4,
    roughness: 0.2,
    metalness: 0.1,
  });

  const basketballCourt = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.basketballCourtMap,
    roughness: 0.78,
    metalness: 0.02,
  });

  const tennisCourt = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.tennisCourtMap,
    roughness: 0.82,
    metalness: 0.02,
  });

  const gateSign = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.gateSignMap,
    emissive: new THREE.Color(0xfff1d6),
    emissiveMap: textures.gateSignMap,
    emissiveIntensity: 0.12,
    roughness: 0.48,
    metalness: 0.1,
  });

  const adminSign = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.adminSignMap,
    emissive: new THREE.Color(0xfff1d6),
    emissiveMap: textures.adminSignMap,
    emissiveIntensity: 0.08,
    roughness: 0.45,
    metalness: 0.15,
  });

  const lampGlow = new THREE.MeshStandardMaterial({
    color: 0xfff5e0,
    emissive: new THREE.Color(0xffcf7a),
    emissiveIntensity: 0.15,
    roughness: 0.25,
    metalness: 0.0,
  });

  const treeTrunk = new THREE.MeshStandardMaterial({
    color: 0x6b5340,
    roughness: 0.92,
    metalness: 0.0,
  });

  // Note: vertex/instance color tints multiply with base color, so keep foliage base light neutral!
  const foliageCanopy = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
  });

  const palmFrond = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const selectionRing = new THREE.MeshBasicMaterial({
    color: 0xdc2626,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  const interiorFloor = new THREE.MeshStandardMaterial({
    color: 0xeae5db,
    roughness: 0.82,
    metalness: 0.03,
    bumpMap: textures.concreteBump,
    bumpScale: 0.03,
  });

  const interiorPartition = new THREE.MeshStandardMaterial({
    color: 0xd5cec2,
    roughness: 0.86,
    metalness: 0.02,
  });

  const qrPlaque = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.qrPlaqueMap,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: textures.qrPlaqueMap,
    emissiveIntensity: 0.25,
    roughness: 0.35,
    metalness: 0.05,
  });

  const emergencyBeacon = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const qrfRoute = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: new THREE.Color(0xef4444),
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.1,
  });

  // Snapshot original material parameters for clean Realistic <-> Architectural Clay Maquette switching
  const claySwitchable: Array<{
    mat: THREE.MeshStandardMaterial;
    clayColor: number;
    clayRoughness: number;
    saved: SavedMaterialState;
  }> = [
    { mat: stuccoWhite, clayColor: 0xf4f1eb, clayRoughness: 0.9, saved: capture(stuccoWhite) },
    { mat: concreteWarm, clayColor: 0xe7e2d9, clayRoughness: 0.92, saved: capture(concreteWarm) },
    { mat: granitePlinth, clayColor: 0xd0cbc2, clayRoughness: 0.9, saved: capture(granitePlinth) },
    { mat: sandstone, clayColor: 0xebe6dc, clayRoughness: 0.9, saved: capture(sandstone) },
    { mat: allianceCrimson, clayColor: 0xb93c3c, clayRoughness: 0.78, saved: capture(allianceCrimson) },
    { mat: terracottaAccent, clayColor: 0xc97b6d, clayRoughness: 0.85, saved: capture(terracottaAccent) },
    { mat: darkBronzeMetal, clayColor: 0x9fa4aa, clayRoughness: 0.72, saved: capture(darkBronzeMetal) },
    { mat: brushedSteel, clayColor: 0xd8dce0, clayRoughness: 0.75, saved: capture(brushedSteel) },
    { mat: copperRoof, clayColor: 0xc4beb4, clayRoughness: 0.84, saved: capture(copperRoof) },
    { mat: warmTimber, clayColor: 0xded5c8, clayRoughness: 0.88, saved: capture(warmTimber) },
    { mat: curtainWallGlass, clayColor: 0xcbd5e1, clayRoughness: 0.45, saved: capture(curtainWallGlass) },
    { mat: hostelWall, clayColor: 0xeeebe5, clayRoughness: 0.9, saved: capture(hostelWall) },
    { mat: grassGround, clayColor: 0xe3e1dc, clayRoughness: 0.96, saved: capture(grassGround) },
    { mat: lawnQuad, clayColor: 0xd8d7d2, clayRoughness: 0.95, saved: capture(lawnQuad) },
    { mat: asphaltRoad, clayColor: 0xc5c3be, clayRoughness: 0.94, saved: capture(asphaltRoad) },
    { mat: plazaPaver, clayColor: 0xdedbd4, clayRoughness: 0.92, saved: capture(plazaPaver) },
    { mat: sportsField, clayColor: 0xd5d4ce, clayRoughness: 0.94, saved: capture(sportsField) },
    { mat: cricketField, clayColor: 0xd9d8d2, clayRoughness: 0.94, saved: capture(cricketField) },
    { mat: redEarthGround, clayColor: 0xddd6cc, clayRoughness: 0.95, saved: capture(redEarthGround) },
    { mat: parkingLot, clayColor: 0xc8c6c1, clayRoughness: 0.94, saved: capture(parkingLot) },
    { mat: libraryGreenRoof, clayColor: 0xbfc7c2, clayRoughness: 0.84, saved: capture(libraryGreenRoof) },
    { mat: terracottaRoof, clayColor: 0xc97b6d, clayRoughness: 0.82, saved: capture(terracottaRoof) },
    { mat: railwayBallast, clayColor: 0xc7c5c0, clayRoughness: 0.95, saved: capture(railwayBallast) },
    { mat: carTire, clayColor: 0x9ea2a8, clayRoughness: 0.9, saved: capture(carTire) },
    { mat: basketballCourt, clayColor: 0xd1cfc9, clayRoughness: 0.92, saved: capture(basketballCourt) },
    { mat: tennisCourt, clayColor: 0xd1cfc9, clayRoughness: 0.92, saved: capture(tennisCourt) },
    { mat: treeTrunk, clayColor: 0xc4bfb6, clayRoughness: 0.94, saved: capture(treeTrunk) },
    { mat: foliageCanopy, clayColor: 0xdadbd8, clayRoughness: 0.92, saved: capture(foliageCanopy) },
    { mat: palmFrond, clayColor: 0xd5d6d2, clayRoughness: 0.92, saved: capture(palmFrond) },
    { mat: interiorFloor, clayColor: 0xeeeae3, clayRoughness: 0.92, saved: capture(interiorFloor) },
    { mat: interiorPartition, clayColor: 0xdad5cc, clayRoughness: 0.92, saved: capture(interiorPartition) },
  ];

  function capture(mat: THREE.MeshStandardMaterial): SavedMaterialState {
    return {
      color: mat.color.clone(),
      roughness: mat.roughness,
      metalness: mat.metalness,
      map: mat.map,
    };
  }

  let currentMode: ViewModeId = 'realistic';

  function setViewMode(mode: ViewModeId) {
    currentMode = mode;
    const isClay = mode === 'maquette';
    for (const item of claySwitchable) {
      if (isClay) {
        item.mat.map = null;
        item.mat.color.setHex(item.clayColor);
        item.mat.roughness = item.clayRoughness;
        item.mat.metalness = 0.02;
      } else {
        item.mat.map = item.saved.map;
        item.mat.color.copy(item.saved.color);
        item.mat.roughness = item.saved.roughness;
        item.mat.metalness = item.saved.metalness;
      }
      item.mat.needsUpdate = true;
    }
    waterPool.color.setHex(isClay ? 0xb4c6d4 : 0x2c8a9e);
    waterPool.needsUpdate = true;
  }

  function setEmissiveLevels(windowLevel: number, lampLevel: number) {
    const scale = currentMode === 'maquette' ? 0.15 : 1.0;
    curtainWallGlass.emissiveIntensity = windowLevel * scale;
    hostelWall.emissiveIntensity = windowLevel * 0.9 * scale;
    gateSign.emissiveIntensity = (0.12 + lampLevel * 0.45) * scale;
    adminSign.emissiveIntensity = (0.08 + lampLevel * 0.35) * scale;
    lampGlow.emissiveIntensity = Math.max(0.12, lampLevel * 1.35);
  }

  const allMaterials: THREE.Material[] = [
    stuccoWhite,
    concreteWarm,
    granitePlinth,
    sandstone,
    allianceCrimson,
    terracottaAccent,
    darkBronzeMetal,
    brushedSteel,
    copperRoof,
    warmTimber,
    tensileFabric,
    curtainWallGlass,
    clearAtriumGlass,
    hostelWall,
    solarPanel,
    waterPool,
    grassGround,
    lawnQuad,
    asphaltRoad,
    plazaPaver,
    sportsField,
    cricketField,
    redEarthGround,
    parkingLot,
    libraryGreenRoof,
    terracottaRoof,
    railwayBallast,
    carTire,
    carGlass,
    carHeadlight,
    carTaillight,
    basketballCourt,
    tennisCourt,
    gateSign,
    adminSign,
    lampGlow,
    treeTrunk,
    foliageCanopy,
    palmFrond,
    contactShadow,
    selectionRing,
    interiorFloor,
    interiorPartition,
    qrPlaque,
    emergencyBeacon,
    qrfRoute,
  ];

  return {
    stuccoWhite,
    concreteWarm,
    granitePlinth,
    sandstone,
    allianceCrimson,
    terracottaAccent,
    darkBronzeMetal,
    brushedSteel,
    copperRoof,
    warmTimber,
    tensileFabric,
    curtainWallGlass,
    clearAtriumGlass,
    hostelWall,
    solarPanel,
    waterPool,
    grassGround,
    lawnQuad,
    asphaltRoad,
    plazaPaver,
    sportsField,
    cricketField,
    redEarthGround,
    parkingLot,
    libraryGreenRoof,
    terracottaRoof,
    railwayBallast,
    carTire,
    carGlass,
    carHeadlight,
    carTaillight,
    basketballCourt,
    tennisCourt,
    gateSign,
    adminSign,
    lampGlow,
    treeTrunk,
    foliageCanopy,
    palmFrond,
    contactShadow,
    selectionRing,
    interiorFloor,
    interiorPartition,
    qrPlaque,
    emergencyBeacon,
    qrfRoute,
    setViewMode,
    setEmissiveLevels,
    dispose: () => {
      for (const m of allMaterials) m.dispose();
    },
  };
}
