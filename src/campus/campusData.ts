export type LandmarkId =
  | 'overview'
  | 'map-view'
  | 'main-gate'
  | 'admin-block'
  | 'central-library'
  | 'learning-centre-2'
  | 'cricket-ground'
  | 'auditorium'
  | 'learning-centre-1'
  | 'activity-centre'
  | 'food-court'
  | 'hostels'
  | 'sports-complex';

export type LightingPresetId = 'morning' | 'noon' | 'golden' | 'dusk';

export type ViewModeId = 'realistic' | 'maquette' | 'cutaway';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface Point2D {
  x: number;
  z: number;
}

export interface FootprintRect {
  id: string;
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
}

export interface RoadSegment {
  points: Point2D[];
  width: number;
}

export interface CampusLandmark {
  id: LandmarkId;
  name: string;
  shortName: string;
  zone: string;
  floors: string;
  footprintSqm: string;
  summary: string;
  highlights: string[];
  position: Vec3Tuple;
  rotationY?: number;
  labelHeight: number;
  footprint?: { halfW: number; halfD: number };
  cameraPos: Vec3Tuple;
  cameraTarget: Vec3Tuple;
}

export interface LightingPreset {
  id: LightingPresetId;
  label: string;
  timeLabel: string;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  sunColor: number;
  sunIntensity: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  fogColor: number;
  fogDensity: number;
  skyTopColor: number;
  skyHorizonColor: number;
  skyGroundColor: number;
  windowEmissive: number;
  lampEmissive: number;
  exposure: number;
}

/**
 * Spatial projection scale: 1 Three.js world unit = 2 real-world meters.
 * Origin (0, 0) corresponds to 12.7297587° N, 77.7087603° E (Central Campus).
 * Coordinate frame: +X = East, -X = West, -Z = North, +Z = South.
 */
export const MAP_SCALE = 0.5;

const p = (realX: number, realZ: number): Point2D => ({
  x: +(realX * MAP_SCALE).toFixed(2),
  z: +(realZ * MAP_SCALE).toFixed(2),
});

/** Exact Alliance University campus boundary polygon from OSM way/170216218 */
export const CAMPUS_BOUNDARY_POLYGON: Point2D[] = [
  p(-251.1, -176.7),
  p(-299.4, -37.0),
  p(-72.0, 37.0),
  p(-74.9, 93.1),
  p(-113.8, 210.2),
  p(-116.7, 289.6),
  p(-36.1, 297.9),
  p(-34.9, 265.7),
  p(175.2, 291.4),
  p(191.8, -169.6),
  p(193.0, -241.0),
  p(144.8, -237.3),
  p(90.4, -240.3),
  p(43.7, -248.4),
  p(-7.7, -257.3),
  p(-86.4, -291.2),
  p(-154.1, -149.6),
  p(-251.1, -176.7),
];

/** Chandapura–Anekal State Highway (SH-168) along West edge from OSM */
export const HIGHWAY_SH168_POINTS: Point2D[] = [
  p(-152.7, -452.5),
  p(-192.4, -346.0),
  p(-248.0, -195.0),
  p(-254.3, -179.1),
  p(-260.5, -162.2),
  p(-282.7, -107.7),
  p(-298.2, -64.9),
  p(-305.0, -45.4),
  p(-329.6, 13.5),
  p(-360.0, 101.6),
  p(-411.5, 250.4),
  p(-460.9, 388.7),
  p(-499.9, 515.9),
];

/** Bangalore–Salem Railway Line running North–South along East campus boundary */
export const RAILWAY_CORRIDOR_POINTS: Point2D[] = [
  p(226.0, -504.5),
  p(227.3, -403.0),
  p(225.8, -300.9),
  p(223.5, -134.4),
  p(221.4, 38.0),
  p(214.7, 367.2),
  p(211.5, 533.8),
];

/** Exact internal campus service road network traced from OpenStreetMap */
export const CAMPUS_INTERNAL_ROADS: RoadSegment[] = [
  // Main Gate entry ramp off SH-168 (OSM 1455753470)
  {
    width: 5.2,
    points: [p(-260.5, -162.2), p(-252.9, -155.3), p(-244.2, -144.6)],
  },
  // Main Service Road North carriageway (OSM 1455753465 + 1455753466)
  {
    width: 4.0,
    points: [
      p(-244.2, -144.6),
      p(-230.9, -140.8),
      p(-218.6, -131.2),
      p(-192.8, -117.0),
      p(-165.4, -110.6),
      p(-146.1, -109.7),
      p(-121.1, -103.1),
      p(-96.5, -84.2),
      p(-85.4, -68.5),
      p(-64.8, -52.6),
      p(-36.8, -46.6),
      p(-10.4, -45.3),
      p(-0.5, -39.1),
    ],
  },
  // Main Service Road South carriageway (OSM 1455753469)
  {
    width: 4.0,
    points: [
      p(-244.2, -144.6),
      p(-236.5, -133.8),
      p(-214.4, -117.5),
      p(-189.9, -105.2),
      p(-172.8, -101.0),
      p(-146.5, -101.4),
      p(-125.1, -95.1),
      p(-100.4, -78.2),
      p(-84.1, -52.3),
      p(-65.3, -40.7),
      p(-33.5, -36.7),
      p(-11.7, -36.0),
      p(-0.5, -39.1),
    ],
  },
  // Admin Block oval loop driveway (OSM 213641451)
  {
    width: 3.4,
    points: [
      p(-172.8, -101.0),
      p(-172.5, -77.5),
      p(-177.5, -55.2),
      p(-187.7, -39.7),
      p(-203.8, -34.6),
      p(-217.8, -34.3),
      p(-235.1, -37.9),
      p(-247.9, -45.9),
      p(-256.3, -69.2),
      p(-246.1, -89.2),
      p(-243.4, -92.4),
      p(-201.5, -110.1),
    ],
  },
  // Visitor Car Parking access spur (OSM 1455753473)
  {
    width: 3.6,
    points: [
      p(-224.2, -124.3),
      p(-210.7, -142.0),
      p(-202.3, -149.2),
      p(-155.4, -135.5),
    ],
  },
  // North Academic & Cricket Ground perimeter drive (OSM 213641511 + 1455753464)
  {
    width: 3.6,
    points: [
      p(-96.5, -84.2),
      p(-88.8, -96.1),
      p(-77.4, -93.6),
      p(-71.6, -107.0),
      p(-60.7, -129.5),
      p(-31.3, -125.3),
      p(10.8, -115.2),
      p(22.2, -129.4),
      p(33.3, -199.4),
      p(43.7, -237.5),
      p(56.4, -242.2),
      p(183.2, -234.5),
    ],
  },
  // Library & Engineering frontage link (OSM 1455753463)
  {
    width: 3.4,
    points: [p(-82.8, -104.9), p(-69.9, -133.2), p(-58.8, -162.7), p(-37.6, -211.8)],
  },
  // Red-earth practice field south edge spur (OSM 1455753474)
  {
    width: 3.2,
    points: [p(-77.4, -93.6), p(-28.3, -80.9), p(42.5, -63.7)],
  },
  // Central Valley curve toward Learning Centre 1 & Aromas (OSM 214092564)
  {
    width: 3.6,
    points: [
      p(-100.4, -78.2),
      p(-98.4, -41.1),
      p(-92.2, -23.2),
      p(-83.0, -5.2),
      p(-68.9, 10.0),
      p(-45.6, 21.1),
      p(-25.8, 24.9),
      p(-2.8, 23.2),
    ],
  },
  // Learning Centre 1 North & East Ring Road continuing South past Hostels (OSM 170216219)
  {
    width: 4.4,
    points: [
      p(-0.5, -39.1),
      p(30.9, -29.9),
      p(67.5, -21.4),
      p(99.3, -11.9),
      p(95.8, 90.7),
      p(93.2, 208.6),
      p(91.6, 273.0),
    ],
  },
  // Learning Centre 1 West Ring Road continuing South past Football Ground (OSM 170216222 + 1455753471)
  {
    width: 4.2,
    points: [p(-0.5, -39.1), p(-2.8, 23.2), p(-5.1, 87.6), p(-6.6, 201.3)],
  },
  // Learning Centre 1 South Ring Road extending East between Hostels (OSM 170216221 + 213641488)
  {
    width: 4.0,
    points: [p(-5.1, 87.6), p(95.8, 90.7), p(173.2, 95.6)],
  },
  // Indoor Arena East access spur (OSM 170216220)
  {
    width: 3.6,
    points: [p(99.3, -11.9), p(178.9, 14.8)],
  },
  // South Student Enclave loop road (OSM 213641560 + 1455753472)
  {
    width: 3.4,
    points: [
      p(-6.6, 201.3),
      p(-3.5, 206.2),
      p(61.6, 207.0),
      p(60.0, 270.9),
      p(89.5, 275.8),
      p(91.6, 273.0),
    ],
  },
];

export const CAMPUS_LANDMARKS: CampusLandmark[] = [
  {
    id: 'overview',
    name: 'Alliance University Central Campus',
    shortName: 'Overview',
    zone: 'Chikkahagade Cross · Anekal',
    floors: '55-Acre True-Map Layout',
    footprintSqm: '222,500 m²',
    summary:
      'True-to-map 3D architectural model of Alliance University off Chandapura–Anekal Main Road (SH-168), bordered to the east by the Bangalore–Salem railway line and anchored by the iconic 6-petal Learning Centre 1.',
    highlights: [
      'True Geographic North-Up Orientation',
      '6-Petal Learning Centre 1 Lotus Complex',
      'Domed Chancellery & Central Library',
      'Cricket Ground, Hangars & Twin Residences',
    ],
    position: { x: -12, y: 0, z: -8 },
    labelHeight: 0,
    cameraPos: { x: -42, y: 185, z: 262 },
    cameraTarget: { x: -10, y: 0, z: 4 },
  },
  {
    id: 'map-view',
    name: 'Top-Down Satellite Map View',
    shortName: 'Map View',
    zone: 'North-Up Geographic Plan',
    floors: '12.7298° N · 77.7088° E',
    footprintSqm: '490 m × 585 m',
    summary:
      'Orthographic-style high-altitude North-Up view aligned directly with satellite imagery of the Anekal campus, showing SH-168 to the west, the railway line to the east, and every building in its true geographic position.',
    highlights: [
      'North-Up Cardinal Orientation',
      'Exact OpenStreetMap Road Network',
      'Chandapura–Anekal Highway (West)',
      'Bangalore–Salem Railway Line (East)',
    ],
    position: { x: -12, y: 0, z: 0 },
    labelHeight: 0,
    cameraPos: { x: -14, y: 428, z: 32 },
    cameraTarget: { x: -14, y: 0, z: 12 },
  },
  {
    id: 'main-gate',
    name: 'Main Gate & Entry Parking',
    shortName: 'Main Gate',
    zone: 'North-West Entry · SH-168',
    floors: 'Portal Archway + Parking',
    footprintSqm: '2,400 m²',
    summary:
      'Primary campus gateway opening off Chandapura–Anekal State Highway on the north-west frontage, flanked by security pavilions, visitor car parking, and the divided palm-lined service boulevard.',
    highlights: [
      'Direct Access off SH-168 Highway',
      'Twin Security & Visitor Checkpoints',
      'Dedicated Visitor Car Parking Bay',
      'Divided Entry Boulevard to Chancellery',
    ],
    position: { x: -125, y: 0, z: -76 },
    rotationY: 0.74,
    labelHeight: 9.5,
    footprint: { halfW: 11, halfD: 9 },
    cameraPos: { x: -138, y: 20, z: -38 },
    cameraTarget: { x: -108, y: 2.5, z: -72 },
  },
  {
    id: 'admin-block',
    name: 'Central Administration & Chancellery',
    shortName: 'Admin Block',
    zone: 'West Campus · Loop Driveway',
    floors: 'Cruciform Dome Complex',
    footprintSqm: '3,800 m²',
    summary:
      'Signature neoclassical Chancellery set inside a landscaped oval driveway just south of the Main Gate, crowned by a bright white central dome, flanking side domes, and terracotta-pitched wings.',
    highlights: [
      'Iconic White Central Chancellery Dome',
      'Terracotta-Roofed Cruciform Wings',
      'Oval Ceremonial Arrival Loop',
      'Adjacent Daana Paani Cafe Pavilion',
    ],
    position: { x: -107, y: 0, z: -35.5 },
    rotationY: 0.39,
    labelHeight: 15.5,
    footprint: { halfW: 17.5, halfD: 15.5 },
    cameraPos: { x: -140, y: 28, z: 2 },
    cameraTarget: { x: -107, y: 5, z: -35.5 },
  },
  {
    id: 'central-library',
    name: 'Alliance University Central Library',
    shortName: 'Library',
    zone: 'North-West Academic Precinct',
    floors: '3 Floors + Reading Dome',
    footprintSqm: '3,200 m²',
    summary:
      'Recognizable by its dark circular front dome joined to a green-hipped reading hall immediately south of the Faculty of Engineering, housing quiet study tiers and digital research collections.',
    highlights: [
      'Signature Circular Front Reading Dome',
      'Green-Hipped Multi-Level Reading Hall',
      '50,000+ Volume Academic Collections',
      'Direct Walkway to Engineering Block',
    ],
    position: { x: -54, y: 0, z: -74.5 },
    rotationY: 0.4,
    labelHeight: 13.5,
    footprint: { halfW: 12.5, halfD: 11.5 },
    cameraPos: { x: -86, y: 24, z: -44 },
    cameraTarget: { x: -54, y: 4.5, z: -74.5 },
  },
  {
    id: 'learning-centre-2',
    name: 'Faculty of Engineering & Design',
    shortName: 'Engineering',
    zone: 'North-West Innovation Sector',
    floors: '4 Floors · Twin Courtyards',
    footprintSqm: '9,400 m²',
    summary:
      'Expansive white-roofed modern academic complex occupying the northern summit of campus behind the Library, featuring twin recessed daylight courtyard wells, computing labs, and the adjacent U-shaped academic annex.',
    highlights: [
      'Twin Internal Skylight Courtyard Wells',
      'Engineering, Robotics & AI Laboratories',
      'Adjacent U-Shaped Academic Annex',
      'Rooftop Solar Photovoltaic Arrays',
    ],
    position: { x: -40.5, y: 0, z: -111 },
    rotationY: 0.4,
    labelHeight: 14.5,
    footprint: { halfW: 17, halfD: 21 },
    cameraPos: { x: -82, y: 36, z: -76 },
    cameraTarget: { x: -36, y: 5, z: -108 },
  },
  {
    id: 'cricket-ground',
    name: 'Alliance Cricket Ground',
    shortName: 'Cricket Ground',
    zone: 'North-East Athletic Expanse',
    floors: 'Full Turf Pitch & Outfield',
    footprintSqm: '16,500 m²',
    summary:
      'Full-size manicured cricket ground spanning the north-east quadrant beside the railway corridor, featuring a central north-south turf pitch, practice nets, and an adjoining red-earth athletics field.',
    highlights: [
      'Full-Scale Cricket Outfield & Turf Pitch',
      'North-East Campus Perimeter Track',
      'Adjacent Red-Earth Athletics Field',
      'Boundary Sightscreens & Pavilion',
    ],
    position: { x: 54, y: 0, z: -86 },
    rotationY: -0.06,
    labelHeight: 8.5,
    footprint: { halfW: 34, halfD: 27 },
    cameraPos: { x: 108, y: 48, z: -34 },
    cameraTarget: { x: 54, y: 1, z: -86 },
  },
  {
    id: 'auditorium',
    name: 'Indoor Sports Arena & Multipurpose Hangars',
    shortName: 'Indoor Arena',
    zone: 'East-Central Sports Belt',
    floors: 'Twin Barrel-Vault Halls',
    footprintSqm: '5,200 m²',
    summary:
      'Pair of unmistakable parallel white ribbed barrel-vault curved canopies immediately south of the Cricket Ground, hosting indoor badminton, table tennis, convocations, and large student assemblies.',
    highlights: [
      'Twin Ribbed White Barrel-Vault Canopies',
      'Indoor Courts & Multi-Purpose Halls',
      'Convocation & Cultural Event Venue',
      'Direct Link to Athletics Practice Field',
    ],
    position: { x: 59, y: 0, z: -28 },
    rotationY: -0.22,
    labelHeight: 11.5,
    footprint: { halfW: 26, halfD: 13.5 },
    cameraPos: { x: 108, y: 30, z: 10 },
    cameraTarget: { x: 59, y: 4, z: -28 },
  },
  {
    id: 'learning-centre-1',
    name: 'Learning Centre 1 · Business, Law & Liberal Arts',
    shortName: 'Learning Centre 1',
    zone: 'Central-East Architectural Core',
    floors: '4 Floors · 6-Petal Lotus',
    footprintSqm: '11,800 m²',
    summary:
      'The unmistakable architectural icon of Alliance University: six radial terracotta-roofed lotus petals encircling a sunlit circular turquoise courtyard and flanked by twin cylindrical satellite rotundas.',
    highlights: [
      'Six-Petal Terracotta Lotus Architecture',
      'Circular Central Courtyard & Cloister',
      'Schools of Business, Law & Liberal Arts',
      'Twin NE & SW Cylindrical Satellite Rotundas',
    ],
    position: { x: 24, y: 0, z: 15.5 },
    rotationY: 0,
    labelHeight: 14.5,
    footprint: { halfW: 22.5, halfD: 22.5 },
    cameraPos: { x: 62, y: 40, z: 58 },
    cameraTarget: { x: 24, y: 4.5, z: 15.5 },
  },
  {
    id: 'activity-centre',
    name: 'Aromas Mayura & Basketball Court',
    shortName: 'Activity Plaza',
    zone: 'Central-West Student Hub',
    floors: 'Tensile Pavilion + Outdoor Court',
    footprintSqm: '2,200 m²',
    summary:
      'Lively student gathering node immediately west of Learning Centre 1, pairing the white scalloped tensile-roofed Aromas Mayura cafe pavilion with the regulation red-and-blue outdoor basketball court.',
    highlights: [
      'Scalloped Tensile-Roofed Aromas Pavilion',
      'Regulation Red & Blue Basketball Court',
      'Shaded Student Cafe & Social Plaza',
      'Direct Promenade to Learning Centre 1',
    ],
    position: { x: -18.5, y: 0, z: 36 },
    rotationY: 0,
    labelHeight: 9.5,
    footprint: { halfW: 11.5, halfD: 12.5 },
    cameraPos: { x: -48, y: 22, z: 62 },
    cameraTarget: { x: -18.5, y: 3, z: 36 },
  },
  {
    id: 'food-court',
    name: 'Alliance Food Court & South Enclave',
    shortName: 'Food Court',
    zone: 'South-Central Student Precinct',
    floors: '2 Floors + Dining Pavilions',
    footprintSqm: '6,800 m²',
    summary:
      'Central multi-cuisine dining complex located directly south of Learning Centre 1, combining a broad white-roofed main dining hall, terracotta kitchen pavilions, and adjacent student amenity blocks.',
    highlights: [
      'Main Multi-Cuisine Dining Hall',
      'Terracotta-Roofed Cafe Pavilions',
      'Student Amenities & Salon Row',
      'South Garden Amphitheatre & Villas',
    ],
    position: { x: 20, y: 0, z: 75 },
    rotationY: 0,
    labelHeight: 10.5,
    footprint: { halfW: 20, halfD: 18 },
    cameraPos: { x: -14, y: 26, z: 110 },
    cameraTarget: { x: 20, y: 3.5, z: 75 },
  },
  {
    id: 'hostels',
    name: 'Halls of Residence · East Enclave',
    shortName: 'Residences',
    zone: 'East Residential Corridor',
    floors: '4 Floors · Twin Courtyard Blocks',
    footprintSqm: '12,400 m²',
    summary:
      'Twin four-sided terracotta-roofed residential courtyard complexes aligned along the quiet eastern boundary beside the railway corridor, each enclosing a sunlit green central quadrangle.',
    highlights: [
      'North & South Four-Sided Courtyard Blocks',
      'Terracotta Pitched Roofs & Corner Towers',
      'Sunlit Landscaped Inner Quadrangles',
      'Walkable Access to Food Court & LC-1',
    ],
    position: { x: 69, y: 0, z: 62 },
    rotationY: 0,
    labelHeight: 14,
    footprint: { halfW: 18, halfD: 43 },
    cameraPos: { x: 124, y: 42, z: 98 },
    cameraTarget: { x: 69, y: 4.5, z: 62 },
  },
  {
    id: 'sports-complex',
    name: 'South-West Football & Athletics Ground',
    shortName: 'Football Ground',
    zone: 'South-West Campus Lobe',
    floors: 'Regulation Football Turf',
    footprintSqm: '8,200 m²',
    summary:
      'Full-length green football pitch nestled inside the south-west lobe of campus along the perimeter wall, equipped with goalposts, perimeter athletic border, and evening floodlight masts.',
    highlights: [
      'Regulation-Length Grass Football Pitch',
      'South-End Athletics Track Apron',
      'Corner Stadium Floodlight Masts',
      'Natural Wooded Perimeter Screening',
    ],
    position: { x: -26, y: 0, z: 99 },
    rotationY: 0.14,
    labelHeight: 8.5,
    footprint: { halfW: 17, halfD: 33 },
    cameraPos: { x: -72, y: 36, z: 140 },
    cameraTarget: { x: -26, y: 1.5, z: 99 },
  },
];

export const LIGHTING_PRESETS: Record<LightingPresetId, LightingPreset> = {
  morning: {
    id: 'morning',
    label: 'Morning',
    timeLabel: '08:15 IST',
    sunElevationDeg: 28,
    sunAzimuthDeg: 105,
    sunColor: 0xffe4be,
    sunIntensity: 2.35,
    hemiSkyColor: 0x9cd0f8,
    hemiGroundColor: 0x4e6644,
    hemiIntensity: 0.95,
    rimColor: 0xb7d9ff,
    rimIntensity: 0.55,
    fogColor: 0xdbe9f4,
    fogDensity: 0.00145,
    skyTopColor: 0x4f90cc,
    skyHorizonColor: 0xdcebf6,
    skyGroundColor: 0x8ea388,
    windowEmissive: 0.05,
    lampEmissive: 0.0,
    exposure: 1.06,
  },
  noon: {
    id: 'noon',
    label: 'Bengaluru Noon',
    timeLabel: '12:30 IST',
    sunElevationDeg: 62,
    sunAzimuthDeg: 145,
    sunColor: 0xfff6e5,
    sunIntensity: 2.65,
    hemiSkyColor: 0x8ec8fa,
    hemiGroundColor: 0x4c6840,
    hemiIntensity: 1.05,
    rimColor: 0xcbe3ff,
    rimIntensity: 0.5,
    fogColor: 0xd4e7f5,
    fogDensity: 0.00135,
    skyTopColor: 0x2f7ac7,
    skyHorizonColor: 0xcfe4f5,
    skyGroundColor: 0x809a7a,
    windowEmissive: 0.02,
    lampEmissive: 0.0,
    exposure: 1.08,
  },
  golden: {
    id: 'golden',
    label: 'Golden Hour',
    timeLabel: '17:45 IST',
    sunElevationDeg: 15,
    sunAzimuthDeg: 252,
    sunColor: 0xffa657,
    sunIntensity: 2.45,
    hemiSkyColor: 0x8ea4d2,
    hemiGroundColor: 0x4f4030,
    hemiIntensity: 0.78,
    rimColor: 0x9ab5e8,
    rimIntensity: 0.45,
    fogColor: 0xe8c7a8,
    fogDensity: 0.00135,
    skyTopColor: 0x3b588c,
    skyHorizonColor: 0xf2bf8c,
    skyGroundColor: 0x6e5c4a,
    windowEmissive: 0.35,
    lampEmissive: 0.55,
    exposure: 1.04,
  },
  dusk: {
    id: 'dusk',
    label: 'Dusk',
    timeLabel: '19:15 IST',
    sunElevationDeg: 8,
    sunAzimuthDeg: 270,
    sunColor: 0x6884c4,
    sunIntensity: 0.85,
    hemiSkyColor: 0x334b7a,
    hemiGroundColor: 0x1d242d,
    hemiIntensity: 0.65,
    rimColor: 0x4b6aa3,
    rimIntensity: 0.35,
    fogColor: 0x1d2940,
    fogDensity: 0.0016,
    skyTopColor: 0x0d1629,
    skyHorizonColor: 0x2b3e5e,
    skyGroundColor: 0x151d28,
    windowEmissive: 1.15,
    lampEmissive: 1.6,
    exposure: 1.0,
  },
};

export const VIEW_MODES: Array<{ id: ViewModeId; label: string }> = [
  { id: 'realistic', label: 'Realistic' },
  { id: 'maquette', label: 'Clay Model' },
  { id: 'cutaway', label: 'Roof Cutaway' },
];

export const CAMPUS_MAX_PAN_RADIUS = 185;

/**
 * Compute directional sun world coordinates from elevation & azimuth degrees.
 */
export function computeSunPosition(
  elevationDeg: number,
  azimuthDeg: number,
  distance = 220,
): Vec3Tuple {
  const elev = (elevationDeg * Math.PI) / 180;
  const azim = (azimuthDeg * Math.PI) / 180;
  const cosE = Math.cos(elev);
  return {
    x: Math.sin(azim) * cosE * distance,
    y: Math.sin(elev) * distance,
    z: Math.cos(azim) * cosE * distance,
  };
}

/**
 * Frame-rate independent exponential damping helper.
 */
export function dampValue(
  current: number,
  target: number,
  lambda: number,
  dt: number,
): number {
  if (dt <= 0) return current;
  const t = 1 - Math.exp(-lambda * dt);
  return current + (target - current) * t;
}

/**
 * Clamp camera pan target inside the campus boundary disc.
 */
export function clampCameraTarget(
  x: number,
  z: number,
  maxRadius = CAMPUS_MAX_PAN_RADIUS,
): { x: number; z: number } {
  const distSq = x * x + z * z;
  if (distSq <= maxRadius * maxRadius) {
    return { x, z };
  }
  const dist = Math.sqrt(distSq);
  const scale = maxRadius / dist;
  return { x: x * scale, z: z * scale };
}

/**
 * Retrieve landmark by id, falling back to overview.
 */
export function getLandmarkById(id: LandmarkId): CampusLandmark {
  return CAMPUS_LANDMARKS.find((l) => l.id === id) ?? CAMPUS_LANDMARKS[0];
}

/**
 * Cycle through inspectable building landmarks (excluding 'overview' and 'map-view').
 */
export function getNextLandmarkId(
  currentId: LandmarkId,
  direction: 1 | -1,
): LandmarkId {
  const buildings = CAMPUS_LANDMARKS.filter(
    (l) => l.id !== 'overview' && l.id !== 'map-view',
  );
  const idx = buildings.findIndex((b) => b.id === currentId);
  if (idx === -1) {
    return direction === 1 ? buildings[0].id : buildings[buildings.length - 1].id;
  }
  const next = (idx + direction + buildings.length) % buildings.length;
  return buildings[next].id;
}

/**
 * Shortest distance from point (px, pz) to line segment (ax, az)-(bx, bz).
 */
export function distanceToSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

/**
 * Returns true if point (px, pz) is within `clearance` of any polyline road/corridor.
 */
export function isPointNearPolyline(
  px: number,
  pz: number,
  points: Point2D[],
  clearance: number,
): boolean {
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (distanceToSegment2D(px, pz, a.x, a.z, b.x, b.z) <= clearance) {
      return true;
    }
  }
  return false;
}

/**
 * Build rectangular exclusion footprints for all landmarks + secondary campus
 * blocks, parking bays, and practice fields so procedural foliage never spawns
 * inside structures, sports turf, or roadways.
 */
export function getCampusExclusionFootprints(): FootprintRect[] {
  const rects: FootprintRect[] = [];
  for (const lm of CAMPUS_LANDMARKS) {
    if (lm.footprint) {
      rects.push({
        id: lm.id,
        cx: lm.position.x,
        cz: lm.position.z,
        halfW: lm.footprint.halfW,
        halfD: lm.footprint.halfD,
      });
    }
  }
  // Secondary real-world campus structures & open athletic grounds
  rects.push(
    { id: 'engineering-annex', cx: -5, cz: -83, halfW: 12, halfD: 19 },
    { id: 'red-earth-field', cx: -2, cz: -46, halfW: 32, halfD: 12 },
    { id: 'visitor-car-parking', cx: -94, cz: -71, halfW: 15, halfD: 8 },
    { id: 'daana-paani-cafe', cx: -130, cz: -23, halfW: 6, halfD: 6 },
    { id: 'south-amenities-row', cx: 21, cz: 98, halfW: 23, halfD: 8 },
    { id: 'south-amphitheatre-villas', cx: 24, cz: 124, halfW: 24, halfD: 17 },
  );
  return rects;
}

/**
 * Returns true if a point (x, z) falls inside any exclusion rect or real road/rail corridor.
 */
export function isPointInsideFootprint(
  x: number,
  z: number,
  footprints: FootprintRect[],
  padding = 2.0,
): boolean {
  for (const r of footprints) {
    if (
      Math.abs(x - r.cx) <= r.halfW + padding &&
      Math.abs(z - r.cz) <= r.halfD + padding
    ) {
      return true;
    }
  }
  // Exclude Chandapura–Anekal State Highway (SH-168)
  if (isPointNearPolyline(x, z, HIGHWAY_SH168_POINTS, 6.5 + padding)) {
    return true;
  }
  // Exclude Bangalore–Salem Railway Corridor
  if (isPointNearPolyline(x, z, RAILWAY_CORRIDOR_POINTS, 7.5 + padding)) {
    return true;
  }
  // Exclude internal campus service roads
  for (const road of CAMPUS_INTERNAL_ROADS) {
    if (isPointNearPolyline(x, z, road.points, road.width * 0.5 + padding)) {
      return true;
    }
  }
  return false;
}
