import * as THREE from 'three';
import type { CampusMaterialLibrary } from './materials';

export type VehicleStyle = 'sedan' | 'suv';

/**
 * Shared procedural geometries for sleek, smooth, realistic campus vehicles.
 * Created once per build and disposed cleanly with the environment.
 */
export interface VehicleGeometryKit {
  sedanBody: THREE.BufferGeometry;
  sedanCabin: THREE.BufferGeometry;
  sedanGlass: THREE.BufferGeometry;
  suvBody: THREE.BufferGeometry;
  suvCabin: THREE.BufferGeometry;
  suvGlass: THREE.BufferGeometry;
  tireGeo: THREE.BufferGeometry;
  rimGeo: THREE.BufferGeometry;
  hubGeo: THREE.BufferGeometry;
  mirrorGeo: THREE.BufferGeometry;
  lightGeo: THREE.BufferGeometry;
  grilleGeo: THREE.BufferGeometry;
  railGeo: THREE.BufferGeometry;
  dispose: () => void;
}

function extrudeCarProfile(
  shape: THREE.Shape,
  width: number,
  bevelSize: number,
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 3,
    curveSegments: 14,
  });
  // Extrude runs along +Z; center along Z then rotate so length runs along Z (+Z front) and width along X
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function createVehicleGeometryKit(): VehicleGeometryKit {
  // 1. Sleek Aerodynamic Sedan Profile (length ~2.75u, width ~1.22u)
  const sedanBodyShape = new THREE.Shape();
  sedanBodyShape.moveTo(-1.32, 0.22);
  sedanBodyShape.quadraticCurveTo(-1.38, 0.34, -1.33, 0.56); // Rear bumper curve
  sedanBodyShape.lineTo(-1.22, 0.68); // Trunk lip
  sedanBodyShape.lineTo(-0.78, 0.72); // Rear deck
  sedanBodyShape.lineTo(0.55, 0.72); // Beltline
  sedanBodyShape.quadraticCurveTo(1.06, 0.68, 1.32, 0.52); // Sloped aerodynamic hood
  sedanBodyShape.quadraticCurveTo(1.4, 0.42, 1.36, 0.24); // Front nose & bumper
  sedanBodyShape.lineTo(1.24, 0.2);
  sedanBodyShape.lineTo(-1.24, 0.2);
  sedanBodyShape.closePath();

  const sedanCabinShape = new THREE.Shape();
  sedanCabinShape.moveTo(-0.86, 0.68);
  sedanCabinShape.quadraticCurveTo(-0.58, 1.06, -0.3, 1.12); // Fastback C-pillar
  sedanCabinShape.quadraticCurveTo(0.05, 1.15, 0.32, 1.1); // Curved roofline
  sedanCabinShape.quadraticCurveTo(0.56, 0.94, 0.74, 0.68); // Raked A-pillar windshield
  sedanCabinShape.closePath();

  const sedanGlassShape = new THREE.Shape();
  sedanGlassShape.moveTo(-0.76, 0.72);
  sedanGlassShape.quadraticCurveTo(-0.52, 1.02, -0.28, 1.06);
  sedanGlassShape.lineTo(0.28, 1.05);
  sedanGlassShape.quadraticCurveTo(0.5, 0.91, 0.68, 0.72);
  sedanGlassShape.closePath();

  const sedanBody = extrudeCarProfile(sedanBodyShape, 1.06, 0.085);
  const sedanCabin = extrudeCarProfile(sedanCabinShape, 0.92, 0.065);
  const sedanGlass = extrudeCarProfile(sedanGlassShape, 0.97, 0.045);

  // 2. Sculpted Modern SUV Profile (length ~2.9u, taller stance & hatchback rear)
  const suvBodyShape = new THREE.Shape();
  suvBodyShape.moveTo(-1.38, 0.26);
  suvBodyShape.quadraticCurveTo(-1.44, 0.42, -1.38, 0.74);
  suvBodyShape.lineTo(0.62, 0.8);
  suvBodyShape.quadraticCurveTo(1.12, 0.78, 1.38, 0.62);
  suvBodyShape.quadraticCurveTo(1.45, 0.48, 1.4, 0.28);
  suvBodyShape.lineTo(1.26, 0.24);
  suvBodyShape.lineTo(-1.28, 0.24);
  suvBodyShape.closePath();

  const suvCabinShape = new THREE.Shape();
  suvCabinShape.moveTo(-1.26, 0.75);
  suvCabinShape.quadraticCurveTo(-1.18, 1.18, -0.96, 1.28); // Rear hatch D-pillar
  suvCabinShape.lineTo(0.32, 1.28); // Flat muscular SUV roof
  suvCabinShape.quadraticCurveTo(0.58, 1.06, 0.74, 0.76); // Windshield rake
  suvCabinShape.closePath();

  const suvGlassShape = new THREE.Shape();
  suvGlassShape.moveTo(-1.17, 0.8);
  suvGlassShape.quadraticCurveTo(-1.1, 1.14, -0.92, 1.21);
  suvGlassShape.lineTo(0.28, 1.21);
  suvGlassShape.quadraticCurveTo(0.52, 1.02, 0.68, 0.8);
  suvGlassShape.closePath();

  const suvBody = extrudeCarProfile(suvBodyShape, 1.14, 0.09);
  const suvCabin = extrudeCarProfile(suvCabinShape, 1.0, 0.065);
  const suvGlass = extrudeCarProfile(suvGlassShape, 1.05, 0.045);

  // 3. Smooth Wheel, Alloy Rim & Automotive Detail Geometries
  const tireGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.19, 18);
  tireGeo.rotateZ(Math.PI / 2);

  const rimGeo = new THREE.CylinderGeometry(0.165, 0.165, 0.205, 16);
  rimGeo.rotateZ(Math.PI / 2);

  const hubGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.22, 10);
  hubGeo.rotateZ(Math.PI / 2);

  const mirrorGeo = new THREE.BoxGeometry(0.16, 0.09, 0.12);
  const lightGeo = new THREE.BoxGeometry(0.24, 0.11, 0.06);
  const grilleGeo = new THREE.BoxGeometry(0.62, 0.16, 0.05);
  const railGeo = new THREE.BoxGeometry(0.05, 0.05, 1.25);

  const all = [
    sedanBody,
    sedanCabin,
    sedanGlass,
    suvBody,
    suvCabin,
    suvGlass,
    tireGeo,
    rimGeo,
    hubGeo,
    mirrorGeo,
    lightGeo,
    grilleGeo,
    railGeo,
  ];

  return {
    sedanBody,
    sedanCabin,
    sedanGlass,
    suvBody,
    suvCabin,
    suvGlass,
    tireGeo,
    rimGeo,
    hubGeo,
    mirrorGeo,
    lightGeo,
    grilleGeo,
    railGeo,
    dispose: () => {
      for (const g of all) g.dispose();
    },
  };
}

/** Build a single sculpted Sedan or SUV with curved bodywork, wheels, rims, glazing & lights */
export function buildSculptedCar(
  style: VehicleStyle,
  paintMat: THREE.Material,
  kit: VehicleGeometryKit,
  mats: CampusMaterialLibrary,
): THREE.Group {
  const car = new THREE.Group();
  const isSuv = style === 'suv';

  // Sculpted beveled lower body & greenhouse cabin
  const body = new THREE.Mesh(isSuv ? kit.suvBody : kit.sedanBody, paintMat);
  body.castShadow = true;
  body.receiveShadow = true;
  car.add(body);

  const cabin = new THREE.Mesh(isSuv ? kit.suvCabin : kit.sedanCabin, paintMat);
  cabin.castShadow = true;
  car.add(cabin);

  // Wrap-around dark tinted automotive glazing
  const glass = new THREE.Mesh(isSuv ? kit.suvGlass : kit.sedanGlass, mats.carGlass);
  car.add(glass);

  // Four smooth rubber tires with brushed-alloy rims & dark hubs
  const halfTrack = isSuv ? 0.59 : 0.55;
  const wheelY = isSuv ? 0.27 : 0.25;
  const wheelScale = isSuv ? 1.12 : 1.0;
  for (const wz of [-0.82, 0.84]) {
    for (const side of [-1, 1]) {
      const wx = side * halfTrack;
      const tire = new THREE.Mesh(kit.tireGeo, mats.carTire);
      tire.position.set(wx, wheelY, wz);
      tire.scale.setScalar(wheelScale);
      tire.castShadow = true;
      car.add(tire);

      const rim = new THREE.Mesh(kit.rimGeo, mats.brushedSteel);
      rim.position.set(wx, wheelY, wz);
      rim.scale.setScalar(wheelScale);
      car.add(rim);

      const hub = new THREE.Mesh(kit.hubGeo, mats.darkBronzeMetal);
      hub.position.set(wx, wheelY, wz);
      hub.scale.setScalar(wheelScale);
      car.add(hub);
    }
  }

  // Front radiator grille, glowing headlights & crimson LED taillights
  const frontZ = isSuv ? 1.48 : 1.44;
  const rearZ = isSuv ? -1.46 : -1.4;
  const lightY = isSuv ? 0.54 : 0.48;
  const lightX = isSuv ? 0.42 : 0.39;

  const grille = new THREE.Mesh(kit.grilleGeo, mats.darkBronzeMetal);
  grille.position.set(0, lightY - 0.04, frontZ);
  car.add(grille);

  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(kit.lightGeo, mats.carHeadlight);
    hl.position.set(side * lightX, lightY, frontZ);
    car.add(hl);

    const tl = new THREE.Mesh(kit.lightGeo, mats.carTaillight);
    tl.position.set(side * lightX, lightY + 0.04, rearZ);
    car.add(tl);

    // Side wing mirrors
    const mirror = new THREE.Mesh(kit.mirrorGeo, paintMat);
    mirror.position.set(side * (halfTrack + 0.08), isSuv ? 0.82 : 0.74, 0.44);
    car.add(mirror);
  }

  // Sleek silver roof rails on SUVs
  if (isSuv) {
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(kit.railGeo, mats.brushedSteel);
      rail.position.set(side * 0.42, 1.35, -0.32);
      car.add(rail);
    }
  }

  return car;
}

/** Build a sculpted Alliance University Campus Shuttle Bus */
export function buildCampusShuttleBus(
  mats: CampusMaterialLibrary,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const bus = new THREE.Group();

  // Smooth beveled aerodynamic coach profile (length 5.6u, width 1.6u, height 1.9u)
  const busShape = new THREE.Shape();
  busShape.moveTo(-2.75, 0.36);
  busShape.quadraticCurveTo(-2.85, 0.45, -2.8, 1.85);
  busShape.quadraticCurveTo(-2.75, 2.08, -2.5, 2.12);
  busShape.lineTo(2.35, 2.12);
  busShape.quadraticCurveTo(2.68, 2.08, 2.78, 1.62); // Sloped panoramic windshield
  busShape.lineTo(2.85, 0.78);
  busShape.quadraticCurveTo(2.85, 0.42, 2.62, 0.36);
  busShape.closePath();

  const bodyGeo = extrudeCarProfile(busShape, 1.48, 0.1);
  const body = new THREE.Mesh(bodyGeo, mats.stuccoWhite);
  body.castShadow = true;
  body.receiveShadow = true;
  bus.add(body);
  disposables.push(bodyGeo);

  // Signature Alliance Crimson livery accent stripe along both sides
  const stripeGeo = new THREE.BoxGeometry(1.72, 0.24, 5.42);
  const stripe = new THREE.Mesh(stripeGeo, mats.allianceCrimson);
  stripe.position.set(0, 0.96, -0.02);
  bus.add(stripe);
  disposables.push(stripeGeo);

  // Panoramic tinted passenger window band & front windshield
  const winBandGeo = new THREE.BoxGeometry(1.71, 0.64, 4.95);
  const winBand = new THREE.Mesh(winBandGeo, mats.carGlass);
  winBand.position.set(0, 1.54, 0.08);
  bus.add(winBand);
  disposables.push(winBandGeo);

  const windGeo = new THREE.BoxGeometry(1.48, 0.78, 0.12);
  const windshield = new THREE.Mesh(windGeo, mats.carGlass);
  windshield.position.set(0, 1.54, 2.82);
  windshield.rotation.x = -0.14;
  bus.add(windshield);
  disposables.push(windGeo);

  // Rooftop HVAC climate pod
  const acGeo = new THREE.BoxGeometry(0.95, 0.22, 1.85);
  const acPod = new THREE.Mesh(acGeo, mats.concreteWarm);
  acPod.position.set(0, 2.3, -0.15);
  acPod.castShadow = true;
  bus.add(acPod);
  disposables.push(acGeo);

  // 4 heavy-duty coach wheels with metallic alloy rims
  const bTireGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 18);
  bTireGeo.rotateZ(Math.PI / 2);
  const bRimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.26, 14);
  bRimGeo.rotateZ(Math.PI / 2);
  disposables.push(bTireGeo, bRimGeo);

  for (const wz of [-1.72, 1.72]) {
    for (const side of [-1, 1]) {
      const tire = new THREE.Mesh(bTireGeo, mats.carTire);
      tire.position.set(side * 0.78, 0.36, wz);
      tire.castShadow = true;
      const rim = new THREE.Mesh(bRimGeo, mats.brushedSteel);
      rim.position.set(side * 0.78, 0.36, wz);
      bus.add(tire, rim);
    }
  }

  // Headlights & Taillights
  const lGeo = new THREE.BoxGeometry(0.28, 0.14, 0.06);
  disposables.push(lGeo);
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(lGeo, mats.carHeadlight);
    hl.position.set(side * 0.56, 0.64, 2.94);
    const tl = new THREE.Mesh(lGeo, mats.carTaillight);
    tl.position.set(side * 0.56, 0.72, -2.9);
    bus.add(hl, tl);
  }

  return bus;
}

/**
 * Build the upgraded Visitor Car Parking Station (-94, -71) with painted stalls,
 * concrete curbs & wheel-stops, cantilevered curved solar/shade canopies,
 * security booth, boom barrier, and realistic sculpted sedans & SUVs.
 */
export function buildVisitorParkingStation(
  mats: CampusMaterialLibrary,
  kit: VehicleGeometryKit,
  paintMats: THREE.Material[],
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const parkGroup = new THREE.Group();
  parkGroup.position.set(-94, 0.06, -71);
  parkGroup.rotation.y = -0.32;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  // Raised stone perimeter apron + painted asphalt parking lot deck
  const curbGeo = trackGeo(new THREE.BoxGeometry(29.4, 0.18, 14.6));
  const curb = new THREE.Mesh(curbGeo, mats.granitePlinth);
  curb.position.y = 0.09;
  curb.receiveShadow = true;
  parkGroup.add(curb);

  const asphaltGeo = trackGeo(new THREE.BoxGeometry(28.4, 0.16, 13.6));
  const asphalt = new THREE.Mesh(asphaltGeo, mats.parkingLot);
  asphalt.position.y = 0.14;
  asphalt.receiveShadow = true;
  parkGroup.add(asphalt);

  // Landscaped concrete end planter islands on East & West ends
  const planterCurbGeo = trackGeo(new THREE.BoxGeometry(1.6, 0.34, 4.2));
  const planterSoilGeo = trackGeo(new THREE.BoxGeometry(1.25, 0.38, 3.85));
  for (const sx of [-13.3, 13.3]) {
    for (const sz of [-4.2, 4.2]) {
      const pCurb = new THREE.Mesh(planterCurbGeo, mats.concreteWarm);
      pCurb.position.set(sx, 0.25, sz);
      pCurb.castShadow = true;
      pCurb.receiveShadow = true;
      const pGrass = new THREE.Mesh(planterSoilGeo, mats.lawnQuad);
      pGrass.position.set(sx, 0.28, sz);
      parkGroup.add(pCurb, pGrass);
    }
  }

  // Concrete wheel-stop bumpers in parking bays (9 stalls north row, 9 stalls south row)
  const stopGeo = trackGeo(new THREE.BoxGeometry(1.35, 0.14, 0.22));
  for (let col = 0; col < 9; col++) {
    const bx = -10.8 + col * 2.7;
    for (const sz of [-5.85, 5.85]) {
      const stop = new THREE.Mesh(stopGeo, mats.concreteWarm);
      stop.position.set(bx, 0.26, sz);
      parkGroup.add(stop);
    }
  }

  // Sleek Cantilevered Curved Shade/Solar Carport Canopies over North & South parking rows
  const canopyArcShape = new THREE.Shape();
  canopyArcShape.moveTo(-2.35, 0);
  canopyArcShape.quadraticCurveTo(0, 0.65, 2.35, 0);
  canopyArcShape.lineTo(2.35, 0.12);
  canopyArcShape.quadraticCurveTo(0, 0.77, -2.35, 0.12);
  canopyArcShape.closePath();

  const canopyGeo = trackGeo(
    new THREE.ExtrudeGeometry(canopyArcShape, {
      depth: 22.8,
      bevelEnabled: false,
      curveSegments: 14,
    }),
  );
  canopyGeo.rotateY(Math.PI / 2);
  canopyGeo.translate(-11.4, 0, 0);

  const postGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 2.85, 10));
  const armGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.16, 4.4));
  const solarStripGeo = trackGeo(new THREE.BoxGeometry(21.4, 0.08, 1.9));

  for (const rowSide of [-1, 1]) {
    const canopyZ = rowSide * 4.55;
    const canopy = new THREE.Mesh(canopyGeo, mats.tensileFabric);
    canopy.position.set(0, 2.85, canopyZ);
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    parkGroup.add(canopy);

    // Subtle rooftop photovoltaic strip crowning each parking canopy
    const solar = new THREE.Mesh(solarStripGeo, mats.solarPanel);
    solar.position.set(0, 3.3, canopyZ);
    parkGroup.add(solar);

    // Dark-bronze structural steel carport stanchions along the outer edge (leaving bays wide open)
    const postZ = rowSide * 6.3;
    for (let p = 0; p < 5; p++) {
      const px = -10.4 + p * 5.2;
      const post = new THREE.Mesh(postGeo, mats.darkBronzeMetal);
      post.position.set(px, 1.55, postZ);
      post.castShadow = true;
      parkGroup.add(post);

      const arm = new THREE.Mesh(armGeo, mats.darkBronzeMetal);
      arm.position.set(px, 2.88, canopyZ);
      parkGroup.add(arm);
    }
  }

  // Compact Parking Attendant Kiosk & Entry Boom Gate on West Entry Aisle
  const kioskBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.7, 2.1, 1.6)),
    mats.stuccoWhite,
  );
  kioskBody.position.set(-13.2, 1.22, 0.2);
  kioskBody.castShadow = true;
  const kioskGlass = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.76, 0.85, 1.25)),
    mats.curtainWallGlass,
  );
  kioskGlass.position.set(-13.2, 1.48, 0.2);
  const kioskRoof = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.25, 0.18, 2.15)),
    mats.allianceCrimson,
  );
  kioskRoof.position.set(-13.2, 2.34, 0.2);
  kioskRoof.castShadow = true;
  parkGroup.add(kioskBody, kioskGlass, kioskRoof);

  // Entry boom arm
  const boomPost = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.26, 0.95, 0.26)),
    mats.allianceCrimson,
  );
  boomPost.position.set(-13.1, 0.65, -1.2);
  const boomArm = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.08, 0.08, 2.4)),
    mats.stuccoWhite,
  );
  boomArm.position.set(-13.1, 1.0, -2.3);
  parkGroup.add(boomPost, boomArm);

  // Realistic Sculpted Parked Sedans & SUVs cleanly aligned inside painted stalls
  const parkedCars: Array<{
    col: number;
    row: -1 | 1;
    style: VehicleStyle;
    paintIdx: number;
    backedIn: boolean;
  }> = [
    { col: 1, row: -1, style: 'sedan', paintIdx: 0, backedIn: false },
    { col: 2, row: -1, style: 'suv', paintIdx: 1, backedIn: true },
    { col: 3, row: -1, style: 'sedan', paintIdx: 2, backedIn: false },
    { col: 5, row: -1, style: 'suv', paintIdx: 3, backedIn: false },
    { col: 6, row: -1, style: 'sedan', paintIdx: 4, backedIn: true },
    { col: 8, row: -1, style: 'sedan', paintIdx: 5, backedIn: false },
    { col: 0, row: 1, style: 'suv', paintIdx: 4, backedIn: true },
    { col: 1, row: 1, style: 'sedan', paintIdx: 5, backedIn: false },
    { col: 3, row: 1, style: 'suv', paintIdx: 0, backedIn: true },
    { col: 4, row: 1, style: 'sedan', paintIdx: 1, backedIn: false },
    { col: 6, row: 1, style: 'suv', paintIdx: 2, backedIn: false },
    { col: 7, row: 1, style: 'sedan', paintIdx: 3, backedIn: true },
  ];

  for (const spec of parkedCars) {
    const car = buildSculptedCar(
      spec.style,
      paintMats[spec.paintIdx % paintMats.length],
      kit,
      mats,
    );
    const bx = -10.8 + spec.col * 2.7;
    const bz = spec.row * 4.35;
    // Slight realistic parking angle micro-variation (±2 degrees)
    const yawBase = spec.row === -1 ? (spec.backedIn ? 0 : Math.PI) : (spec.backedIn ? Math.PI : 0);
    const jitter = ((spec.col * 7 + spec.paintIdx * 3) % 5 - 2) * 0.018;
    car.position.set(bx, 0.2, bz);
    car.rotation.y = yawBase + jitter;
    parkGroup.add(car);
  }

  return parkGroup;
}
