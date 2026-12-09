import { getLandmarkById, type LandmarkId } from './campusData';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type DissectableBuildingId =
  | 'learning-centre-2'
  | 'admin-block'
  | 'central-library'
  | 'cricket-ground'
  | 'learning-centre-1';

export type BeaconSideCode = 'NW' | 'NE' | 'SE' | 'SW' | 'N' | 'E' | 'S' | 'W';

export type FloorDissectionMode = 'whole' | 'explode' | 'floor';

export interface FloorDissectionState {
  buildingId: DissectableBuildingId | null;
  mode: FloorDissectionMode;
  activeFloorIndex: number; // Used when mode === 'floor' (0 = Ground, 1 = 1F, ...)
}

export interface FloorCornerSpec {
  sideCode: BeaconSideCode;
  sideLabel: string;
  localX: number;
  localZ: number;
  nearestAccess: string;
}

export interface BuildingFloorSpec {
  index: number;
  code: string; // 'G', '1F', '2F', '3F'
  name: string;
  summary: string;
  baseY: number;
  height: number;
  zones: string[];
}

export interface DissectableBuildingSpec {
  id: DissectableBuildingId;
  shortCode: string; // 'ENG', 'ADM', 'LIB', 'CRK', 'LC1'
  displayName: string;
  explodeGap: number; // Vertical separation per floor in Explode All mode
  floors: BuildingFloorSpec[];
  corners: [FloorCornerSpec, FloorCornerSpec, FloorCornerSpec, FloorCornerSpec];
  /** Ground-level waypoints along campus roads from Main Gate QRF HQ to building entry */
  qrfRoadWaypoints: Array<{ x: number; z: number }>;
  /** Local building entrance where QRF enters before vertical ascent */
  localEntry: { x: number; z: number };
}

export interface QRBeacon {
  id: string; // e.g. 'ENG-2F-NE'
  buildingId: DissectableBuildingId;
  buildingName: string;
  floorIndex: number;
  floorCode: string;
  floorName: string;
  sideCode: BeaconSideCode;
  sideLabel: string;
  nearestAccess: string;
  localPos: Vec3; // Relative to building group origin at assembled floor height
  worldPos: Vec3; // Base assembled world position
  gpsLat: number;
  gpsLng: number;
}

export type EmergencyCategory = 'medical' | 'security' | 'fire' | 'safety';

export interface EmergencyCategoryMeta {
  id: EmergencyCategory;
  label: string;
  shortLabel: string;
  description: string;
  guidance: string;
}

export const EMERGENCY_CATEGORIES: EmergencyCategoryMeta[] = [
  {
    id: 'medical',
    label: 'Medical Emergency',
    shortLabel: 'Medical',
    description: 'Injury, fainting, breathing trouble, or urgent first aid',
    guidance: 'Keep the person still and clear space around them. Campus medic & QRF are bringing first-aid gear.',
  },
  {
    id: 'security',
    label: 'Security Threat',
    shortLabel: 'Security',
    description: 'Intrusion, altercation, harassment, or suspicious activity',
    guidance: 'Move to a well-lit corridor or locked classroom if safe. Keep your phone on silent if needed.',
  },
  {
    id: 'fire',
    label: 'Fire or Hazard',
    shortLabel: 'Fire / Hazard',
    description: 'Smoke, electrical spark, lab chemical spill, or fire',
    guidance: 'Do not use elevators. Move away from smoke toward the nearest stairwell exit if it is clear.',
  },
  {
    id: 'safety',
    label: 'Personal Safety',
    shortLabel: 'Safety Escort',
    description: 'Feel unsafe, trapped in lift lobby, or need immediate escort',
    guidance: 'Remain near the QR access point where stairwell cameras and corridor lighting are active.',
  },
];

export function getEmergencyCategoryMeta(category: EmergencyCategory): EmergencyCategoryMeta {
  return (
    EMERGENCY_CATEGORIES.find((c) => c.id === category) ?? EMERGENCY_CATEGORIES[0]
  );
}

export type EmergencyPingStatus = 'incoming' | 'dispatched' | 'resolved' | 'cancelled';

export interface EmergencyPing {
  pingId: string;
  beaconId: string;
  buildingId: DissectableBuildingId;
  buildingName: string;
  floorIndex: number;
  floorCode: string;
  floorName: string;
  sideCode: BeaconSideCode;
  sideLabel: string;
  nearestAccess: string;
  timestampIso: string;
  updatedAtIso?: string;
  dispatchedAtIso?: string;
  status: EmergencyPingStatus;
  category: EmergencyCategory;
  distanceMeters: number;
  etaSeconds: number;
  source: 'qr-scan' | 'deep-link' | '3d-beacon' | 'client-sos';
  note: string;
}

/** Main Gate Campus Quick Reaction Force (QRF) Station HQ world position */
export const QRF_STATION_POS: Vec3 = { x: -120, y: 0.35, z: -69 };

/** Approximate meters per 3D scene unit across the 55-acre Alliance campus */
export const METERS_PER_SCENE_UNIT = 1.65;

/** Campus origin GPS reference (Alliance University Central Campus, Anekal) */
const CAMPUS_ORIGIN_LAT = 12.7302;
const CAMPUS_ORIGIN_LNG = 77.7072;

export const DISSECTABLE_BUILDINGS: Record<DissectableBuildingId, DissectableBuildingSpec> = {
  'learning-centre-2': {
    id: 'learning-centre-2',
    shortCode: 'ENG',
    displayName: 'Engineering Block',
    explodeGap: 5.2,
    floors: [
      {
        index: 0,
        code: 'G',
        name: 'Ground Floor',
        summary: 'Robotics & Prototyping Labs, Reception Foyer & Twin Courtyard Atrium',
        baseY: 0.85,
        height: 2.65,
        zones: ['Robotics Workshop', 'Central Atrium', 'East Lab Hall', 'South Reception'],
      },
      {
        index: 1,
        code: '1F',
        name: '1st Floor',
        summary: 'Computer Science Clusters, AI & Embedded Systems Laboratories',
        baseY: 3.5,
        height: 2.65,
        zones: ['CS Lab Wing', 'Embedded Systems', 'Courtyard Gallery', 'Server Core'],
      },
      {
        index: 2,
        code: '2F',
        name: '2nd Floor',
        summary: 'Product Design Studios, CAD Suites & Tiered Engineering Classrooms',
        baseY: 6.15,
        height: 2.65,
        zones: ['Design Studio North', 'CAD Suite East', 'Lecture Bay West', 'Collaboration Bridge'],
      },
      {
        index: 3,
        code: '3F',
        name: '3rd Floor',
        summary: 'Faculty Research Wing, Innovation Cell & Upper Skylight Walkways',
        baseY: 8.8,
        height: 2.65,
        zones: ['Research Labs', 'Dean of Engineering', 'Innovation Hub', 'Upper Skybridge'],
      },
    ],
    corners: [
      {
        sideCode: 'NW',
        sideLabel: 'North-West Corner',
        localX: -11.4,
        localZ: -18.8,
        nearestAccess: 'West Crimson Stair Core A',
      },
      {
        sideCode: 'NE',
        sideLabel: 'North-East Corner',
        localX: 11.4,
        localZ: -18.8,
        nearestAccess: 'East Crimson Stair Core B',
      },
      {
        sideCode: 'SE',
        sideLabel: 'South-East Corner',
        localX: 11.4,
        localZ: 18.8,
        nearestAccess: 'South-East Lift & Stair Core C',
      },
      {
        sideCode: 'SW',
        sideLabel: 'South-West Corner',
        localX: -11.4,
        localZ: 18.8,
        nearestAccess: 'South-West Main Entry Stair D',
      },
    ],
    qrfRoadWaypoints: [
      { x: -120, z: -69 },
      { x: -102, z: -55 },
      { x: -75, z: -48 },
      { x: -58, z: -49 },
    ],
    localEntry: { x: -13.2, z: 0 },
  },

  'admin-block': {
    id: 'admin-block',
    shortCode: 'ADM',
    displayName: 'Admin Block (Chancellery)',
    explodeGap: 5.0,
    floors: [
      {
        index: 0,
        code: 'G',
        name: 'Ground Floor',
        summary: 'Ceremonial Arrival Foyer, Admissions Wing & Student Services',
        baseY: 1.48,
        height: 2.55,
        zones: ['Central Rotunda Lobby', 'Admissions East', 'Registrar West', 'North Portico'],
      },
      {
        index: 1,
        code: '1F',
        name: '1st Floor',
        summary: 'Academic Council Chambers, Finance Directorate & Dean Suites',
        baseY: 4.03,
        height: 2.55,
        zones: ['Council Chamber', 'Finance Wing', 'HR & Governance', 'South Balcony'],
      },
      {
        index: 2,
        code: '2F',
        name: '2nd Floor',
        summary: 'Chancellery Executive Suite, Senate Boardroom & Central Dome Gallery',
        baseY: 6.58,
        height: 2.55,
        zones: ['Chancellery Office', 'Senate Boardroom', 'Dome Atrium Ring', 'East Archive'],
      },
    ],
    corners: [
      {
        sideCode: 'N',
        sideLabel: 'North Wing Portico',
        localX: 0,
        localZ: -9.4,
        nearestAccess: 'North Ceremonial Portico Stairs',
      },
      {
        sideCode: 'E',
        sideLabel: 'East Wing',
        localX: 12.6,
        localZ: 0,
        nearestAccess: 'East Wing Fire Stairwell',
      },
      {
        sideCode: 'S',
        sideLabel: 'South Wing Portico',
        localX: 0,
        localZ: 9.4,
        nearestAccess: 'South Garden Exit Lobby',
      },
      {
        sideCode: 'W',
        sideLabel: 'West Wing',
        localX: -12.6,
        localZ: 0,
        nearestAccess: 'West Wing Service Lift',
      },
    ],
    qrfRoadWaypoints: [
      { x: -120, z: -69 },
      { x: -108, z: -54 },
      { x: -107, z: -47 },
    ],
    localEntry: { x: 0, z: -11.2 },
  },

  'central-library': {
    id: 'central-library',
    shortCode: 'LIB',
    displayName: 'Central Library',
    explodeGap: 5.0,
    floors: [
      {
        index: 0,
        code: 'G',
        name: 'Ground Floor',
        summary: 'Circulation Desk, Periodicals Lounge & Circular Rotunda Entry',
        baseY: 0.75,
        height: 2.6,
        zones: ['Circulation Lobby', 'Periodicals Hall', 'Rotunda Ground Drum', 'Book Drop'],
      },
      {
        index: 1,
        code: '1F',
        name: '1st Floor',
        summary: 'Main Reference Book Stacks, Law & Engineering Collections & Reading Ring',
        baseY: 3.35,
        height: 2.6,
        zones: ['Reference Stacks', 'Rotunda Reading Ring', 'Group Study Bays', 'Mezzanine Bridge'],
      },
      {
        index: 2,
        code: '2F',
        name: '2nd Floor',
        summary: 'Digital Knowledge Hub, Research Carrels & Quiet Upper Rotunda',
        baseY: 5.95,
        height: 2.6,
        zones: ['Digital Terminals', 'Silent Study Carrels', 'Upper Rotunda Dome', 'Faculty Reserve'],
      },
    ],
    corners: [
      {
        sideCode: 'NW',
        sideLabel: 'North-West Stacks',
        localX: -9.4,
        localZ: -8.8,
        nearestAccess: 'North-West Emergency Stairwell',
      },
      {
        sideCode: 'NE',
        sideLabel: 'North-East Wing',
        localX: 9.4,
        localZ: -8.8,
        nearestAccess: 'North-East Staff Lift Core',
      },
      {
        sideCode: 'SE',
        sideLabel: 'South-East Rotunda',
        localX: 4.9,
        localZ: 7.4,
        nearestAccess: 'East Rotunda Spiral Stair',
      },
      {
        sideCode: 'SW',
        sideLabel: 'South-West Rotunda',
        localX: -4.9,
        localZ: 7.4,
        nearestAccess: 'Main Rotunda Entrance Foyer',
      },
    ],
    qrfRoadWaypoints: [
      { x: -120, z: -69 },
      { x: -102, z: -55 },
      { x: -84, z: -42 },
    ],
    localEntry: { x: -3.5, z: 9.5 },
  },

  'cricket-ground': {
    id: 'cricket-ground',
    shortCode: 'CRK',
    displayName: 'Cricket Ground & Pavilion',
    explodeGap: 6.5,
    floors: [
      {
        index: 0,
        code: 'G',
        name: 'Ground Level',
        summary: 'Main Turf Outfield, Central Pitch, Dugouts & Lower Pavilion Changing Rooms',
        baseY: 0.24,
        height: 2.7,
        zones: ['Central Pitch Strip', 'North-East Lower Pavilion', 'Perimeter Track', 'Team Dugouts'],
      },
      {
        index: 1,
        code: '1F',
        name: 'Upper Pavilion & Deck',
        summary: 'Pavilion VIP Viewing Deck, Match Control Box & Floodlight Perimeter Posts',
        baseY: 2.94,
        height: 2.7,
        zones: ['VIP Viewing Gallery', 'Scoreboard Control Box', 'North-West Floodlight Post', 'South Perimeter Catwalk'],
      },
    ],
    corners: [
      {
        sideCode: 'NW',
        sideLabel: 'North-West Gate',
        localX: -28.5,
        localZ: -21.5,
        nearestAccess: 'North-West Field Ambulance Gate',
      },
      {
        sideCode: 'NE',
        sideLabel: 'North-East Pavilion',
        localX: 27.5,
        localZ: -21.5,
        nearestAccess: 'Pavilion Central Staircase',
      },
      {
        sideCode: 'SE',
        sideLabel: 'South-East Stand',
        localX: 28.5,
        localZ: 21.5,
        nearestAccess: 'South-East Spectator Entry',
      },
      {
        sideCode: 'SW',
        sideLabel: 'South-West Dugout',
        localX: -28.5,
        localZ: 21.5,
        nearestAccess: 'South-West Campus Road Access',
      },
    ],
    qrfRoadWaypoints: [
      { x: -120, z: -69 },
      { x: -96, z: -52 },
      { x: -45, z: -26 },
      { x: 10, z: -26 },
      { x: 30, z: -38 },
    ],
    localEntry: { x: -30, z: 18 },
  },

  'learning-centre-1': {
    id: 'learning-centre-1',
    shortCode: 'LC1',
    displayName: 'Learning Centre 1',
    explodeGap: 5.2,
    floors: [
      {
        index: 0,
        code: 'G',
        name: 'Ground Floor',
        summary: 'Turquoise Lotus Courtyard Cloister, Admissions Atrium & Seminar Petals',
        baseY: 0.65,
        height: 2.6,
        zones: ['Central Lotus Basin', 'Cloister Colonnade', 'Business Seminar Petals', 'Student Lounge'],
      },
      {
        index: 1,
        code: '1F',
        name: '1st Floor',
        summary: 'School of Business, Law Classrooms & Interconnected Radial Lecture Suites',
        baseY: 3.25,
        height: 2.6,
        zones: ['North Business Petal', 'South Law Petal', 'East Lecture Wings', 'West Liberal Arts'],
      },
      {
        index: 2,
        code: '2F',
        name: '2nd Floor',
        summary: 'Moot Court Hall, Case Study Amphitheatres & Senior Faculty Petals',
        baseY: 5.85,
        height: 2.6,
        zones: ['Moot Court Amphitheatre', 'Executive Case Rooms', 'Faculty Offices', 'Cloister Sky-Ring'],
      },
    ],
    corners: [
      {
        sideCode: 'N',
        sideLabel: 'North Lotus Petal',
        localX: 0,
        localZ: -17.6,
        nearestAccess: 'North Petal Core Stair 1',
      },
      {
        sideCode: 'E',
        sideLabel: 'East Lotus Petals',
        localX: 15.8,
        localZ: 0,
        nearestAccess: 'East Cloister Elevator Core',
      },
      {
        sideCode: 'S',
        sideLabel: 'South Lotus Petal',
        localX: 0,
        localZ: 17.6,
        nearestAccess: 'South Petal Food Court Access',
      },
      {
        sideCode: 'W',
        sideLabel: 'West Lotus Petals',
        localX: -15.8,
        localZ: 0,
        nearestAccess: 'West Ceremonial Arrival Stairs',
      },
    ],
    qrfRoadWaypoints: [
      { x: -120, z: -69 },
      { x: -96, z: -48 },
      { x: -64, z: -12 },
      { x: -28, z: 24 },
      { x: -18, z: 36 },
    ],
    localEntry: { x: -17.5, z: -4 },
  },
};

export const DISSECTABLE_BUILDING_IDS: DissectableBuildingId[] = [
  'learning-centre-2',
  'admin-block',
  'central-library',
  'cricket-ground',
  'learning-centre-1',
];

export function isDissectableBuilding(id: string): id is DissectableBuildingId {
  return id in DISSECTABLE_BUILDINGS;
}

/**
 * Transform local building-space coordinates (accounting for building world position
 * and Y-axis rotation) into Three.js world space.
 */
export function localToWorldPos(
  buildingId: DissectableBuildingId,
  localX: number,
  localY: number,
  localZ: number,
): Vec3 {
  const lm = getLandmarkById(buildingId);
  const rot = lm.rotationY ?? 0;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  // Three.js Y-rotation maps (x, z) -> (x*cos + z*sin, -x*sin + z*cos)
  const wx = lm.position.x + localX * cos + localZ * sin;
  const wz = lm.position.z - localX * sin + localZ * cos;
  return {
    x: Number(wx.toFixed(2)),
    y: Number(localY.toFixed(2)),
    z: Number(wz.toFixed(2)),
  };
}

/**
 * Compute dynamic world position of a QR beacon given the active floor dissection state
 * (e.g. shifted vertically when the building is in Explode All mode).
 */
export function getBeaconWorldPosWithDissection(
  beacon: QRBeacon,
  dissection: FloorDissectionState,
  explodeProgress: number,
): Vec3 {
  const spec = DISSECTABLE_BUILDINGS[beacon.buildingId];
  let extraY = 0;
  if (dissection.buildingId === beacon.buildingId && dissection.mode === 'explode') {
    extraY = beacon.floorIndex * spec.explodeGap * explodeProgress;
  }
  return {
    x: beacon.worldPos.x,
    y: Number((beacon.worldPos.y + extraY).toFixed(2)),
    z: beacon.worldPos.z,
  };
}

function buildAllQRBeacons(): QRBeacon[] {
  const beacons: QRBeacon[] = [];
  for (const bId of DISSECTABLE_BUILDING_IDS) {
    const spec = DISSECTABLE_BUILDINGS[bId];
    for (const floor of spec.floors) {
      const beaconY = floor.baseY + 1.05;
      for (const corner of spec.corners) {
        const worldPos = localToWorldPos(bId, corner.localX, beaconY, corner.localZ);
        // Approximate lat/lng offset from campus origin (-Z = North = +lat, +X = East = +lng)
        const metersNorth = -worldPos.z * METERS_PER_SCENE_UNIT;
        const metersEast = worldPos.x * METERS_PER_SCENE_UNIT;
        const gpsLat = Number((CAMPUS_ORIGIN_LAT + metersNorth / 111320).toFixed(6));
        const gpsLng = Number((CAMPUS_ORIGIN_LNG + metersEast / 108580).toFixed(6));

        beacons.push({
          id: `${spec.shortCode}-${floor.code}-${corner.sideCode}`,
          buildingId: bId,
          buildingName: spec.displayName,
          floorIndex: floor.index,
          floorCode: floor.code,
          floorName: floor.name,
          sideCode: corner.sideCode,
          sideLabel: corner.sideLabel,
          nearestAccess: corner.nearestAccess,
          localPos: { x: corner.localX, y: beaconY, z: corner.localZ },
          worldPos,
          gpsLat,
          gpsLng,
        });
      }
    }
  }
  return beacons;
}

export const ALL_QR_BEACONS: QRBeacon[] = buildAllQRBeacons();

const BEACON_MAP = new Map<string, QRBeacon>(
  ALL_QR_BEACONS.map((b) => [b.id.toUpperCase(), b]),
);

export function getQRBeaconById(id: string): QRBeacon | null {
  return BEACON_MAP.get(id.trim().toUpperCase()) ?? null;
}

export function getBeaconsForFloor(
  buildingId: DissectableBuildingId,
  floorIndex: number,
): QRBeacon[] {
  return ALL_QR_BEACONS.filter(
    (b) => b.buildingId === buildingId && b.floorIndex === floorIndex,
  );
}

export function getBeaconsForBuilding(buildingId: DissectableBuildingId): QRBeacon[] {
  return ALL_QR_BEACONS.filter((b) => b.buildingId === buildingId);
}

export interface QRFRouteSolution {
  waypoints: Vec3[];
  distanceMeters: number;
  etaSeconds: number;
}

/**
 * Compute the 3D Quick Reaction Force (QRF) response path from Main Gate QRF Station HQ
 * along campus roads, into the building entry, and vertically up to the pinged floor & QR corner.
 */
export function computeQRFRoute(
  beacon: QRBeacon,
  targetWorldPos?: Vec3,
): QRFRouteSolution {
  const spec = DISSECTABLE_BUILDINGS[beacon.buildingId];
  const dest = targetWorldPos ?? beacon.worldPos;
  const entryWorld = localToWorldPos(
    beacon.buildingId,
    spec.localEntry.x,
    0.85,
    spec.localEntry.z,
  );

  const waypoints: Vec3[] = [
    ...spec.qrfRoadWaypoints.map((p) => ({ x: p.x, y: 0.75, z: p.z })),
    entryWorld,
  ];

  // Vertical stairwell ascent inside building entry to target floor elevation
  if (dest.y > entryWorld.y + 0.5) {
    waypoints.push({ x: entryWorld.x, y: dest.y + 0.35, z: entryWorld.z });
  }
  waypoints.push({ x: dest.x, y: dest.y + 0.35, z: dest.z });

  let totalSceneDist = 0;
  for (let i = 1; i < waypoints.length; i++) {
    const a = waypoints[i - 1];
    const b = waypoints[i];
    totalSceneDist += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }

  const distanceMeters = Math.max(15, Math.round(totalSceneDist * METERS_PER_SCENE_UNIT));
  // Rapid campus security buggy (~3.6 m/s) + 12s per floor vertical stair sprint + 10s dispatch mobilization
  const etaSeconds = Math.round(10 + distanceMeters / 3.6 + beacon.floorIndex * 12);

  return { waypoints, distanceMeters, etaSeconds };
}

export function formatEta(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem === 0 ? `${mins}m` : `${mins}m ${rem}s`;
}

/** Build a scannable URL encoding full building, floor, and corner details for instant auto-ping */
export function buildBeaconScanUrl(beaconId: string, baseUrl: string): string {
  const cleanBase = baseUrl.split('?')[0].split('#')[0];
  const beacon = getQRBeaconById(beaconId);
  if (!beacon) {
    return `${cleanBase}?qr=${encodeURIComponent(beaconId)}`;
  }
  const params = new URLSearchParams({
    qr: beacon.id,
    b: beacon.buildingId,
    f: beacon.floorCode,
    c: beacon.sideCode,
  });
  return `${cleanBase}?${params.toString()}`;
}

/** Parse `?qr=ENG-2F-NE` or `?emergencyQr=ENG-2F-NE` from a query string */
export function parseEmergencyQrParam(search: string): QRBeacon | null {
  try {
    const params = new URLSearchParams(search);
    const raw = params.get('qr') ?? params.get('emergencyQr');
    if (!raw) return null;
    return getQRBeaconById(raw);
  } catch {
    return null;
  }
}

/**
 * Decode any scanned QR code payload into a verified campus QRBeacon.
 * Supports:
 * - Full URLs (`https://host/?qr=ENG-3F-NW&b=learning-centre-2&f=3F&c=NW`)
 * - Relative query strings (`?qr=ENG-3F-NW`)
 * - Raw beacon codes (`ENG-3F-NW`, case-insensitive)
 * - JSON payloads (`{"qr":"ENG-3F-NW"}` or `{"beaconId":"ENG-3F-NW"}`)
 */
export function parseScannedQrPayload(rawText: string): QRBeacon | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  // 1. Direct beacon ID (e.g. ENG-3F-NW)
  const direct = getQRBeaconById(trimmed.toUpperCase());
  if (direct) return direct;

  // 2. Full URL or query string containing ?qr=...
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const parsed = new URL(trimmed);
      const fromQuery = parseEmergencyQrParam(parsed.search);
      if (fromQuery) return fromQuery;
    } else if (trimmed.includes('qr=') || trimmed.includes('emergencyQr=')) {
      const qIdx = trimmed.indexOf('?');
      const searchPart = qIdx >= 0 ? trimmed.slice(qIdx) : `?${trimmed}`;
      const fromQuery = parseEmergencyQrParam(searchPart);
      if (fromQuery) return fromQuery;
    }
  } catch {
    // Fall through to JSON / token matching
  }

  // 3. JSON payload
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const candidate =
        typeof obj.qr === 'string'
          ? obj.qr
          : typeof obj.beaconId === 'string'
            ? obj.beaconId
            : typeof obj.id === 'string'
              ? obj.id
              : null;
      if (candidate) {
        const resolved = getQRBeaconById(candidate.trim().toUpperCase());
        if (resolved) return resolved;
      }
    } catch {
      // Ignore invalid JSON
    }
  }

  return null;
}

export type AppViewMode = 'portal' | 'client' | 'qrf';

export interface ParsedAppRoute {
  view: AppViewMode;
  qrBeacon: QRBeacon | null;
  focusBuildingId: DissectableBuildingId | null;
}

/**
 * Pure URL query router:
 * - `?qr=ENG-3F-NW` opens the lightweight zero-3D Client Emergency SOS view locked to that beacon
 * - `?mode=client` opens the Client Emergency SOS view (with optional `&qr=` or default ENG-3F-NW)
 * - `?mode=qrf` opens the full 3D QRF Command Center (optional `&building=...`)
 * - Root `/` opens the Alliance University Safety Portal landing page
 */
export function parseAppRoute(search: string): ParsedAppRoute {
  try {
    const params = new URLSearchParams(search);
    const qrBeacon = parseEmergencyQrParam(search);
    const rawMode = (params.get('mode') ?? '').toLowerCase();
    const rawBuilding = params.get('building') ?? '';
    const focusBuildingId = isDissectableBuilding(rawBuilding) ? rawBuilding : null;

    if (rawMode === 'qrf') {
      return { view: 'qrf', qrBeacon, focusBuildingId };
    }
    if (qrBeacon || rawMode === 'client') {
      return { view: 'client', qrBeacon, focusBuildingId };
    }
    return { view: 'portal', qrBeacon: null, focusBuildingId };
  } catch {
    return { view: 'portal', qrBeacon: null, focusBuildingId: null };
  }
}

export function buildAppRouteUrl(
  view: AppViewMode,
  options?: { beaconId?: string | null; buildingId?: DissectableBuildingId | null },
): string {
  const params = new URLSearchParams();
  if (view === 'client') {
    if (options?.beaconId) {
      params.set('qr', options.beaconId);
    } else {
      params.set('mode', 'client');
    }
  } else if (view === 'qrf') {
    params.set('mode', 'qrf');
    if (options?.buildingId) {
      params.set('building', options.buildingId);
    }
  }
  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
}

/** Normalized 2D coordinates (0..100 SVG space) for rendering a zero-3D corner locator schematic */
export function getCornerFloorPlanCoords(beacon: QRBeacon): { x: number; y: number } {
  switch (beacon.sideCode) {
    case 'NW':
      return { x: 22, y: 24 };
    case 'NE':
      return { x: 78, y: 24 };
    case 'SE':
      return { x: 78, y: 76 };
    case 'SW':
      return { x: 22, y: 76 };
    case 'N':
      return { x: 50, y: 20 };
    case 'S':
      return { x: 50, y: 80 };
    case 'E':
      return { x: 82, y: 50 };
    case 'W':
      return { x: 18, y: 50 };
    default:
      return { x: 50, y: 50 };
  }
}

export function createEmergencyPing(
  beacon: QRBeacon,
  source: EmergencyPing['source'] = 'qr-scan',
  note = 'Emergency QR scanned — immediate QRF assistance requested',
  category: EmergencyCategory = 'medical',
): EmergencyPing {
  const route = computeQRFRoute(beacon);
  const nowIso = new Date().toISOString();
  return {
    pingId: `QRF-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`,
    beaconId: beacon.id,
    buildingId: beacon.buildingId,
    buildingName: beacon.buildingName,
    floorIndex: beacon.floorIndex,
    floorCode: beacon.floorCode,
    floorName: beacon.floorName,
    sideCode: beacon.sideCode,
    sideLabel: beacon.sideLabel,
    nearestAccess: beacon.nearestAccess,
    timestampIso: nowIso,
    updatedAtIso: nowIso,
    status: 'incoming',
    category,
    distanceMeters: route.distanceMeters,
    etaSeconds: route.etaSeconds,
    source,
    note: note.trim().slice(0, 280),
  };
}

export function transitionPingStatus(
  ping: EmergencyPing,
  nextStatus: EmergencyPingStatus,
): EmergencyPing {
  if (ping.status === 'resolved' || ping.status === 'cancelled') return ping;
  if (ping.status === 'dispatched' && nextStatus === 'incoming') return ping;
  const nowIso = new Date().toISOString();
  return {
    ...ping,
    status: nextStatus,
    updatedAtIso: nowIso,
    dispatchedAtIso:
      nextStatus === 'dispatched' && !ping.dispatchedAtIso
        ? nowIso
        : ping.dispatchedAtIso,
  };
}

export interface FloorPeelTransform {
  y: number;
  visible: boolean;
}

/**
 * Pure architectural peel-away kinematics for each individual floor slice.
 * As peelProgress advances 0 -> 1, upper floors smoothly rise upward in a staggered
 * architectural cascade (like Roof Cutaway) and hide cleanly only once lifted clear.
 */
export function computeFloorPeelTransform(
  baseY: number,
  rankAboveActive: number,
  peelProgress: number,
): FloorPeelTransform {
  const p = Math.max(0, Math.min(1, peelProgress));
  if (p <= 0.001) {
    return { y: baseY, visible: true };
  }
  const eased = 1 - Math.pow(1 - p, 3);
  const rank = Math.max(1, rankAboveActive);
  const lift = (18.0 + rank * 7.5) * eased;
  return {
    y: Number((baseY + lift).toFixed(3)),
    visible: p < 0.88,
  };
}

/**
 * Pure roof peel-away kinematics coordinated above any peeling upper floors.
 */
export function computeRoofPeelTransform(
  roofBaseY: number,
  floorsAboveActive: number,
  peelProgress: number,
): FloorPeelTransform {
  const p = Math.max(0, Math.min(1, peelProgress));
  if (p <= 0.001) {
    return { y: roofBaseY, visible: true };
  }
  const eased = 1 - Math.pow(1 - p, 3);
  const lift = (24.0 + Math.max(1, floorsAboveActive) * 8.0) * eased;
  return {
    y: Number((roofBaseY + lift).toFixed(3)),
    visible: p < 0.88,
  };
}

export interface CameraStagePose {
  pos: Vec3;
  target: Vec3;
}

export interface EmergencyCameraChoreography {
  /** Stage 1: Approach the building from the triggered corner's outward direction while floors start splitting */
  approach: CameraStagePose;
  /** Stage 2: Smooth close-up lock onto the exact dissected floor & warning corner */
  focus: CameraStagePose;
}

/**
 * Compute an intuitive 2-stage camera choreography oriented directly toward the side/corner
 * where the emergency QR beacon was triggered.
 */
export function computeEmergencyChoreography(
  beacon: QRBeacon,
  targetWorldPos?: Vec3,
): EmergencyCameraChoreography {
  const lm = getLandmarkById(beacon.buildingId);
  const pos = targetWorldPos ?? beacon.worldPos;

  // Outward vector from building center toward the triggered corner/side
  let dx = pos.x - lm.position.x;
  let dz = pos.z - lm.position.z;
  const horizLen = Math.hypot(dx, dz);
  if (horizLen < 0.5) {
    dx = -0.35;
    dz = 0.94;
  } else {
    dx /= horizLen;
    dz /= horizLen;
  }

  // Slight rotational offset (22 deg) so the camera views the corner at an architectural 3/4 angle
  const angleOffset = 0.38;
  const cosA = Math.cos(angleOffset);
  const sinA = Math.sin(angleOffset);
  const viewDirX = dx * cosA - dz * sinA;
  const viewDirZ = dx * sinA + dz * cosA;

  const isWideField = beacon.buildingId === 'cricket-ground';
  const approachDist = isWideField ? 96 : 76;
  const focusDist = isWideField ? 68 : 48;

  // Stage 1: Sweeping approach framing the whole building + triggered side as roof & upper floors lift
  const approachTarget: Vec3 = {
    x: Number((lm.position.x * 0.65 + pos.x * 0.35).toFixed(2)),
    y: Number((pos.y + 3.2).toFixed(2)),
    z: Number((lm.position.z * 0.65 + pos.z * 0.35).toFixed(2)),
  };
  const approachPos: Vec3 = {
    x: Number((approachTarget.x + viewDirX * approachDist).toFixed(2)),
    y: Number((pos.y + (isWideField ? 54 : 44)).toFixed(2)),
    z: Number((approachTarget.z + viewDirZ * approachDist).toFixed(2)),
  };

  // Stage 2: Crisp cutaway close-up centered on the warning corner & dissected floor.
  // Aim slightly in front of the beacon toward the camera (+viewDir * dockBias) so the
  // illuminated warning area projects into the upper-center viewport, completely clear of the HUD dock.
  const dockBias = isWideField ? 10.5 : 7.5;
  const focusTarget: Vec3 = {
    x: Number((pos.x + viewDirX * dockBias).toFixed(2)),
    y: Number(pos.y.toFixed(2)),
    z: Number((pos.z + viewDirZ * dockBias).toFixed(2)),
  };
  const focusPos: Vec3 = {
    x: Number((pos.x + viewDirX * focusDist).toFixed(2)),
    y: Number((pos.y + (isWideField ? 44 : 34)).toFixed(2)),
    z: Number((pos.z + viewDirZ * focusDist).toFixed(2)),
  };

  return {
    approach: { pos: approachPos, target: approachTarget },
    focus: { pos: focusPos, target: focusTarget },
  };
}

