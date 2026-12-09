import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_QR_BEACONS,
  DISSECTABLE_BUILDINGS,
  DISSECTABLE_BUILDING_IDS,
  buildBeaconScanUrl,
  computeQRFRoute,
  createEmergencyPing,
  formatEta,
  getBeaconsForFloor,
  getQRBeaconById,
  parseEmergencyQrParam,
  transitionPingStatus,
} from './qrDispatch';

test('all 5 requested campus structures have discrete floors and exactly 4 QR beacons per floor', () => {
  assert.deepEqual(DISSECTABLE_BUILDING_IDS, [
    'learning-centre-2',
    'admin-block',
    'central-library',
    'cricket-ground',
    'learning-centre-1',
  ]);

  let expectedTotal = 0;
  const seenIds = new Set<string>();

  for (const bId of DISSECTABLE_BUILDING_IDS) {
    const spec = DISSECTABLE_BUILDINGS[bId];
    assert.ok(spec.floors.length >= 2, `${bId} must have at least 2 dissectable levels`);
    assert.equal(spec.corners.length, 4, `${bId} must define 4 QR corner/side positions`);

    for (const floor of spec.floors) {
      const floorBeacons = getBeaconsForFloor(bId, floor.index);
      assert.equal(
        floorBeacons.length,
        4,
        `${bId} floor ${floor.code} must have exactly 4 QR beacons`,
      );
      expectedTotal += 4;

      const sideCodes = new Set(floorBeacons.map((b) => b.sideCode));
      assert.equal(sideCodes.size, 4, `${bId} floor ${floor.code} sides must be distinct`);

      for (const b of floorBeacons) {
        assert.ok(!seenIds.has(b.id), `Duplicate QR beacon ID ${b.id}`);
        seenIds.add(b.id);
        assert.ok(b.worldPos.y > 0, `Beacon ${b.id} must sit above ground`);
      }
    }
  }

  assert.equal(ALL_QR_BEACONS.length, expectedTotal);
  assert.equal(ALL_QR_BEACONS.length, 60); // 4+3+3+2+3 = 15 floors * 4 QR beacons = 60
});

test('QRF route solver produces valid multi-waypoint path, distance, and increasing ETA on upper floors', () => {
  const groundBeacon = getQRBeaconById('ENG-G-NW');
  const topBeacon = getQRBeaconById('ENG-3F-NW');
  assert.ok(groundBeacon && topBeacon);

  const groundRoute = computeQRFRoute(groundBeacon);
  const topRoute = computeQRFRoute(topBeacon);

  assert.ok(groundRoute.waypoints.length >= 4);
  assert.ok(groundRoute.distanceMeters > 50);
  assert.ok(topRoute.etaSeconds > groundRoute.etaSeconds);
  assert.equal(formatEta(85), '1m 25s');
  assert.equal(formatEta(45), '45s');
});

test('QR deep-link builder and URL/payload parser round-trip cleanly and reject invalid IDs', async () => {
  const { parseScannedQrPayload } = await import('./qrDispatch');
  const url = buildBeaconScanUrl('ADM-2F-N', 'https://campus.alliance.edu.in/');
  assert.equal(
    url,
    'https://campus.alliance.edu.in/?qr=ADM-2F-N&b=admin-block&f=2F&c=N',
  );

  const parsed = parseEmergencyQrParam('?qr=adm-2f-n');
  assert.ok(parsed);
  assert.equal(parsed.id, 'ADM-2F-N');
  assert.equal(parsed.buildingId, 'admin-block');
  assert.equal(parsed.floorIndex, 2);

  // Scanned QR payload decoder handles full URLs, query strings, raw IDs, and JSON
  assert.equal(parseScannedQrPayload(url)?.id, 'ADM-2F-N');
  assert.equal(parseScannedQrPayload('eng-3f-nw')?.id, 'ENG-3F-NW');
  assert.equal(parseScannedQrPayload('?qr=LIB-1F-SE')?.id, 'LIB-1F-SE');
  assert.equal(parseScannedQrPayload('{"qr":"CRK-G-NE"}')?.id, 'CRK-G-NE');
  assert.equal(parseScannedQrPayload('https://example.com/?foo=bar'), null);
  assert.equal(parseScannedQrPayload('NOT-A-BEACON'), null);

  assert.equal(parseEmergencyQrParam('?qr=UNKNOWN-99'), null);
  assert.equal(parseEmergencyQrParam(''), null);
});

test('Emergency ping lifecycle transitions monotonically from incoming -> dispatched -> resolved', () => {
  const beacon = getQRBeaconById('LC1-1F-S');
  assert.ok(beacon);

  const ping = createEmergencyPing(beacon, 'qr-scan');
  assert.equal(ping.status, 'incoming');
  assert.equal(ping.beaconId, 'LC1-1F-S');

  const dispatched = transitionPingStatus(ping, 'dispatched');
  assert.equal(dispatched.status, 'dispatched');

  // Cannot regress from dispatched back to incoming
  const regressAttempt = transitionPingStatus(dispatched, 'incoming');
  assert.equal(regressAttempt.status, 'dispatched');

  const resolved = transitionPingStatus(dispatched, 'resolved');
  assert.equal(resolved.status, 'resolved');
});

test('floor and roof peel kinematics rise smoothly in staggered cascade and hide once cleared', async () => {
  const { computeFloorPeelTransform, computeRoofPeelTransform } = await import('./qrDispatch');

  const seated = computeFloorPeelTransform(6.15, 1, 0);
  assert.equal(seated.y, 6.15);
  assert.equal(seated.visible, true);

  const mid1 = computeFloorPeelTransform(6.15, 1, 0.5);
  const mid2 = computeFloorPeelTransform(8.8, 2, 0.5);
  const roofMid = computeRoofPeelTransform(0, 2, 0.5);

  assert.ok(mid1.y > 6.15 && mid1.visible);
  assert.ok(mid2.y - 8.8 > mid1.y - 6.15, 'Higher peeled floors must lift faster in staggered cascade');
  assert.ok(roofMid.y > 10 && roofMid.visible);

  const cleared = computeFloorPeelTransform(6.15, 1, 0.98);
  assert.equal(cleared.visible, false);
});

test('emergency camera choreography approaches from triggered corner side and zooms closer in stage 2', async () => {
  const { computeEmergencyChoreography } = await import('./qrDispatch');
  const beaconNE = getQRBeaconById('ENG-1F-NE');
  const beaconSW = getQRBeaconById('ENG-1F-SW');
  assert.ok(beaconNE && beaconSW);

  const choreoNE = computeEmergencyChoreography(beaconNE);
  const choreoSW = computeEmergencyChoreography(beaconSW);

  const distApproach = Math.hypot(
    choreoNE.approach.pos.x - beaconNE.worldPos.x,
    choreoNE.approach.pos.y - beaconNE.worldPos.y,
    choreoNE.approach.pos.z - beaconNE.worldPos.z,
  );
  const distFocus = Math.hypot(
    choreoNE.focus.pos.x - beaconNE.worldPos.x,
    choreoNE.focus.pos.y - beaconNE.worldPos.y,
    choreoNE.focus.pos.z - beaconNE.worldPos.z,
  );

  assert.ok(distFocus < distApproach, 'Stage 2 focus pose must zoom closer than Stage 1 approach');
  assert.ok(
    choreoNE.focus.pos.x !== choreoSW.focus.pos.x &&
      choreoNE.focus.pos.z !== choreoSW.focus.pos.z,
    'Opposite corners must approach from distinct outward directions',
  );
});

test('URL route parser separates Safety Portal, zero-3D Client QR view, and QRF 3D Command cleanly', async () => {
  const { parseAppRoute, buildAppRouteUrl, getCornerFloorPlanCoords } = await import('./qrDispatch');

  const rootRoute = parseAppRoute('');
  assert.equal(rootRoute.view, 'portal');
  assert.equal(rootRoute.qrBeacon, null);

  const scannedRoute = parseAppRoute('?qr=ENG-3F-NW');
  assert.equal(scannedRoute.view, 'client');
  assert.equal(scannedRoute.qrBeacon?.id, 'ENG-3F-NW');
  assert.equal(scannedRoute.qrBeacon?.floorIndex, 3);
  assert.equal(scannedRoute.qrBeacon?.sideCode, 'NW');

  const qrfRoute = parseAppRoute('?mode=qrf&building=central-library');
  assert.equal(qrfRoute.view, 'qrf');
  assert.equal(qrfRoute.focusBuildingId, 'central-library');

  assert.equal(buildAppRouteUrl('portal'), '/');
  assert.equal(buildAppRouteUrl('client', { beaconId: 'ENG-3F-NW' }), '/?qr=ENG-3F-NW');
  assert.equal(buildAppRouteUrl('qrf', { buildingId: 'admin-block' }), '/?mode=qrf&building=admin-block');

  const coord = getCornerFloorPlanCoords(scannedRoute.qrBeacon!);
  assert.ok(coord.x < 50 && coord.y < 50, 'NW corner must map to upper-left quadrant of 2D schematic');
});

test('cancelled emergency status locks as terminal state and supports emergency categories', () => {
  const beacon = getQRBeaconById('ENG-3F-NW');
  assert.ok(beacon);
  const ping = createEmergencyPing(beacon, 'client-sos', 'Smoke near lab bench', 'fire');
  assert.equal(ping.category, 'fire');
  const cancelled = transitionPingStatus(ping, 'cancelled');
  assert.equal(cancelled.status, 'cancelled');
  const afterAttempt = transitionPingStatus(cancelled, 'dispatched');
  assert.equal(afterAttempt.status, 'cancelled');
});
