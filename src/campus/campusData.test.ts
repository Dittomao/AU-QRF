import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMPUS_LANDMARKS,
  LIGHTING_PRESETS,
  clampCameraTarget,
  computeSunPosition,
  dampValue,
  getCampusExclusionFootprints,
  getLandmarkById,
  getNextLandmarkId,
  isPointInsideFootprint,
} from './campusData';

test('all building landmarks have non-overlapping footprints', () => {
  const buildings = CAMPUS_LANDMARKS.filter((l) => l.footprint !== undefined);
  assert.ok(buildings.length >= 11, 'Expected at least 11 map-accurate campus landmarks');

  for (let i = 0; i < buildings.length; i++) {
    for (let j = i + 1; j < buildings.length; j++) {
      const a = buildings[i];
      const b = buildings[j];
      const af = a.footprint!;
      const bf = b.footprint!;
      const overlapX = Math.abs(a.position.x - b.position.x) < af.halfW + bf.halfW;
      const overlapZ = Math.abs(a.position.z - b.position.z) < af.halfD + bf.halfD;
      assert.equal(
        overlapX && overlapZ,
        false,
        `Footprints overlap between ${a.id} and ${b.id}`,
      );
    }
  }
});

test('campus landmarks preserve real-world geographic relative bearings', () => {
  const gate = getLandmarkById('main-gate').position;
  const admin = getLandmarkById('admin-block').position;
  const library = getLandmarkById('central-library').position;
  const eng = getLandmarkById('learning-centre-2').position;
  const cricket = getLandmarkById('cricket-ground').position;
  const arena = getLandmarkById('auditorium').position;
  const lc1 = getLandmarkById('learning-centre-1').position;
  const activity = getLandmarkById('activity-centre').position;
  const food = getLandmarkById('food-court').position;
  const hostels = getLandmarkById('hostels').position;
  const football = getLandmarkById('sports-complex').position;

  // Main Gate is on the North-West entrance off SH-168
  assert.ok(gate.x < admin.x && gate.z < admin.z, 'Main Gate is NW of Admin Block');
  // Admin Block is West of Learning Centre 1 & Library
  assert.ok(admin.x < library.x && admin.x < lc1.x, 'Admin Block is West of Library and LC1');
  // Faculty of Engineering is North of Central Library
  assert.ok(eng.z < library.z, 'Engineering is North of Central Library');
  // Cricket Ground is in the North-East quadrant (East of Engineering, North of Indoor Arena)
  assert.ok(cricket.x > eng.x && cricket.z < arena.z, 'Cricket Ground is NE of campus');
  // Indoor Sports Hangars sit directly South of Cricket Ground and North of Hostels
  assert.ok(arena.z > cricket.z && arena.z < hostels.z, 'Indoor Arena is between Cricket and Hostels');
  // Activity Plaza (Aromas & Basketball) sits immediately West of Learning Centre 1
  assert.ok(activity.x < lc1.x, 'Activity Plaza is West of Learning Centre 1');
  // Halls of Residence sit on the East edge beside Learning Centre 1
  assert.ok(hostels.x > lc1.x, 'Residences are East of Learning Centre 1');
  // Alliance Food Court sits directly South of Learning Centre 1
  assert.ok(food.z > lc1.z, 'Food Court is South of Learning Centre 1');
  // Football Ground sits in the South-West lobe (West of Food Court, South of Activity Plaza)
  assert.ok(football.x < food.x && football.z > activity.z, 'Football Ground is in SW lobe');
});

test('computeSunPosition maintains target distance and positive elevation height', () => {
  const distance = 220;
  for (const preset of Object.values(LIGHTING_PRESETS)) {
    const pos = computeSunPosition(
      preset.sunElevationDeg,
      preset.sunAzimuthDeg,
      distance,
    );
    const mag = Math.hypot(pos.x, pos.y, pos.z);
    assert.ok(Math.abs(mag - distance) < 1e-6);
    assert.ok(pos.y > 0, `Sun should be above horizon for ${preset.id}`);
  }
});

test('dampValue approaches target monotonically without overshoot', () => {
  let value = 0;
  const target = 10;
  for (let i = 0; i < 30; i++) {
    const next = dampValue(value, target, 6, 1 / 60);
    assert.ok(next > value, 'Damping should progress toward target');
    assert.ok(next <= target, 'Damping should never overshoot target');
    value = next;
  }
  assert.equal(dampValue(5, 10, 6, 0), 5);
});

test('clampCameraTarget constrains out-of-bounds pan targets to max radius', () => {
  const inside = clampCameraTarget(30, 40, 185);
  assert.deepEqual(inside, { x: 30, z: 40 });

  const outside = clampCameraTarget(300, 400, 100);
  assert.ok(Math.abs(Math.hypot(outside.x, outside.z) - 100) < 1e-6);
  assert.ok(Math.abs(outside.x - 60) < 1e-6);
  assert.ok(Math.abs(outside.z - 80) < 1e-6);
});

test('getNextLandmarkId cycles cleanly forward and backward across building landmarks', () => {
  const first = getNextLandmarkId('overview', 1);
  assert.equal(first, 'main-gate');

  const firstFromMap = getNextLandmarkId('map-view', 1);
  assert.equal(firstFromMap, 'main-gate');

  const last = getNextLandmarkId('overview', -1);
  assert.equal(last, 'sports-complex');

  assert.equal(getNextLandmarkId('sports-complex', 1), 'main-gate');
  assert.equal(getNextLandmarkId('main-gate', -1), 'sports-complex');
  assert.equal(getLandmarkById('central-library').shortName, 'Library');
});

test('isPointInsideFootprint excludes buildings, SH-168 highway, railway, and internal roads', () => {
  const footprints = getCampusExclusionFootprints();
  // Inside Learning Centre 1 lotus complex
  assert.equal(isPointInsideFootprint(24, 15.5, footprints, 1.5), true);
  // Inside Admin Block
  assert.equal(isPointInsideFootprint(-107, -35.5, footprints, 1.5), true);
  // On Chandapura-Anekal State Highway (West edge)
  assert.equal(isPointInsideFootprint(-141, -54, footprints, 1.0), true);
  // On Bangalore-Salem Railway corridor (East edge)
  assert.equal(isPointInsideFootprint(111, 10, footprints, 1.0), true);
  // Open wooded green valley between Admin Block and Learning Centre 1
  assert.equal(isPointInsideFootprint(-58, -14, footprints, 2.0), false);
});
