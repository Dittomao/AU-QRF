import * as THREE from 'three';
import {
  QRF_STATION_POS,
  computeQRFRoute,
  type QRBeacon,
  type Vec3,
} from '../campus/qrDispatch';
import type { CampusMaterialLibrary } from './materials';

export interface QRFVisualController {
  root: THREE.Group;
  setActiveEmergency: (beacon: QRBeacon | null, targetWorldPos?: Vec3) => void;
  updatePulse: (elapsedSec: number) => void;
  dispose: () => void;
}

export function createQRFVisuals(mats: CampusMaterialLibrary): QRFVisualController {
  const root = new THREE.Group();
  root.name = 'QRFDispatchVisuals';

  // Dedicated transparent materials for warning sector wash & expanding sonar ripples
  const sectorZoneMat = new THREE.MeshBasicMaterial({
    color: 0xdc2626,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  const rippleAMat = new THREE.MeshBasicMaterial({
    color: 0xf87171,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });

  const rippleBMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });

  const responderMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: new THREE.Color(0xf59e0b),
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.2,
  });

  // 1. Permanent Campus QRF Station HQ Pad next to Main Gate Security Post
  const hqGroup = new THREE.Group();
  hqGroup.position.set(QRF_STATION_POS.x, QRF_STATION_POS.y, QRF_STATION_POS.z);

  const padMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(2.3, 2.5, 0.22, 12),
    mats.darkBronzeMetal,
  );
  padMesh.position.y = 0.11;
  hqGroup.add(padMesh);

  const padRingGeo = new THREE.RingGeometry(1.75, 2.2, 24);
  padRingGeo.rotateX(-Math.PI / 2);
  const padRing = new THREE.Mesh(padRingGeo, mats.selectionRing);
  padRing.position.y = 0.25;
  hqGroup.add(padRing);

  const hqPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.16, 2.6, 10),
    mats.brushedSteel,
  );
  hqPost.position.set(1.3, 1.3, -1.2);
  hqGroup.add(hqPost);

  const hqBeaconCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 14, 12),
    mats.allianceCrimson,
  );
  hqBeaconCap.position.set(1.3, 2.7, -1.2);
  hqGroup.add(hqBeaconCap);

  root.add(hqGroup);

  // 2. Active Emergency Warning Zone + Beacon Tower (locked onto pinged QR floor corner)
  const alertGroup = new THREE.Group();
  alertGroup.visible = false;

  // Soft crimson illuminated warning zone disc covering the immediate room/corner area
  const sectorDiscGeo = new THREE.CircleGeometry(4.6, 36);
  sectorDiscGeo.rotateX(-Math.PI / 2);
  const sectorDisc = new THREE.Mesh(sectorDiscGeo, sectorZoneMat);
  sectorDisc.position.y = 0.06;
  alertGroup.add(sectorDisc);

  // Crisp inner floor target ring
  const innerRingGeo = new THREE.RingGeometry(1.15, 1.72, 32);
  innerRingGeo.rotateX(-Math.PI / 2);
  const innerRing = new THREE.Mesh(innerRingGeo, mats.selectionRing);
  innerRing.position.y = 0.09;
  alertGroup.add(innerRing);

  // Dual expanding sonar radar ripple rings across the warning zone
  const rippleGeo = new THREE.RingGeometry(0.85, 1.18, 36);
  rippleGeo.rotateX(-Math.PI / 2);
  const rippleA = new THREE.Mesh(rippleGeo, rippleAMat);
  rippleA.position.y = 0.11;
  alertGroup.add(rippleA);

  const rippleB = new THREE.Mesh(rippleGeo, rippleBMat);
  rippleB.position.y = 0.12;
  alertGroup.add(rippleB);

  // Translucent vertical SOS beacon pillar rising from the warning corner
  const beamMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.95, 15.5, 20, 1, true),
    mats.emergencyBeacon,
  );
  beamMesh.position.y = 7.9;
  alertGroup.add(beamMesh);

  // Rotating amber-crimson diamond pin hovering right over the QR totem
  const corePin = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0), mats.qrfRoute);
  corePin.position.y = 3.2;
  alertGroup.add(corePin);

  root.add(alertGroup);

  // 3. Dynamic QRF Dispatch Route Group + Moving Tactical QRF Unit Marker
  const routeGroup = new THREE.Group();
  root.add(routeGroup);

  const qrfRunner = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), responderMat);
  qrfRunner.visible = false;
  root.add(qrfRunner);

  // Cached route segments for zero-GC travelling QRF marker animation
  let routePoints: THREE.Vector3[] = [];
  let routeCumLen: number[] = [];
  let routeTotalLen = 0;

  const clearRoute = () => {
    while (routeGroup.children.length > 0) {
      const child = routeGroup.children[0];
      routeGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    }
    routePoints = [];
    routeCumLen = [];
    routeTotalLen = 0;
    qrfRunner.visible = false;
  };

  let currentKey = '';

  const setActiveEmergency = (beacon: QRBeacon | null, targetWorldPos?: Vec3) => {
    if (!beacon) {
      alertGroup.visible = false;
      clearRoute();
      currentKey = '';
      return;
    }

    const pos = targetWorldPos ?? beacon.worldPos;
    alertGroup.visible = true;
    alertGroup.position.set(pos.x, pos.y - 0.85, pos.z);

    const nextKey = `${beacon.id}:${pos.x.toFixed(1)},${pos.y.toFixed(1)},${pos.z.toFixed(1)}`;
    if (nextKey === currentKey) return;
    currentKey = nextKey;

    clearRoute();
    const route = computeQRFRoute(beacon, pos);
    if (route.waypoints.length < 2) return;

    const up = new THREE.Vector3(0, 1, 0);
    let runningLen = 0;
    routePoints = route.waypoints.map((w) => new THREE.Vector3(w.x, w.y, w.z));
    routeCumLen = [0];

    for (let i = 0; i < routePoints.length - 1; i++) {
      const start = routePoints[i];
      const end = routePoints[i + 1];
      const diff = new THREE.Vector3().subVectors(end, start);
      const len = diff.length();
      runningLen += len;
      routeCumLen.push(runningLen);
      if (len < 0.05) continue;

      const segMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, len, 10),
        mats.qrfRoute,
      );
      segMesh.position.copy(start).addScaledVector(diff, 0.5);
      segMesh.quaternion.setFromUnitVectors(up, diff.clone().normalize());
      routeGroup.add(segMesh);

      const joint = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 10, 8),
        mats.qrfRoute,
      );
      joint.position.copy(end);
      routeGroup.add(joint);

      if (len > 8 && Math.abs(diff.y) < 1.5) {
        const arrow = new THREE.Mesh(
          new THREE.ConeGeometry(0.75, 1.85, 8),
          mats.allianceCrimson,
        );
        arrow.position.copy(start).addScaledVector(diff, 0.5);
        arrow.position.y += 0.38;
        arrow.quaternion.setFromUnitVectors(up, diff.clone().normalize());
        routeGroup.add(arrow);
      }
    }

    routeTotalLen = runningLen;
    if (routeTotalLen > 1) {
      qrfRunner.visible = true;
      qrfRunner.position.copy(routePoints[0]);
      qrfRunner.position.y += 0.85;
    }
  };

  const updatePulse = (elapsedSec: number) => {
    if (!alertGroup.visible) return;

    // Dual phase-offset expanding sonar ripples radiating across the warning zone
    const phaseA = (elapsedSec * 0.72) % 1;
    const phaseB = (elapsedSec * 0.72 + 0.5) % 1;

    const scaleA = 1.0 + phaseA * 3.8;
    rippleA.scale.set(scaleA, scaleA, 1);
    rippleAMat.opacity = (1 - phaseA) * 0.82;

    const scaleB = 1.0 + phaseB * 3.8;
    rippleB.scale.set(scaleB, scaleB, 1);
    rippleBMat.opacity = (1 - phaseB) * 0.72;

    sectorZoneMat.opacity = 0.22 + 0.1 * Math.sin(elapsedSec * 4.2);

    corePin.position.y = 3.15 + Math.sin(elapsedSec * 3.8) * 0.38;
    corePin.rotation.y = elapsedSec * 2.1;

    // Advance QRF responder marker smoothly along campus route -> building -> floor
    if (qrfRunner.visible && routePoints.length >= 2 && routeTotalLen > 1) {
      const dist = ((elapsedSec * 26) % routeTotalLen);
      for (let i = 0; i < routeCumLen.length - 1; i++) {
        const segStart = routeCumLen[i];
        const segEnd = routeCumLen[i + 1];
        if (dist <= segEnd || i === routeCumLen.length - 2) {
          const span = Math.max(0.001, segEnd - segStart);
          const t = Math.max(0, Math.min(1, (dist - segStart) / span));
          qrfRunner.position.lerpVectors(routePoints[i], routePoints[i + 1], t);
          qrfRunner.position.y += 0.9;
          qrfRunner.rotation.y = elapsedSec * 3.2;
          break;
        }
      }
    }
  };

  const dispose = () => {
    clearRoute();
    hqGroup.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    alertGroup.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    qrfRunner.geometry.dispose();
    sectorZoneMat.dispose();
    rippleAMat.dispose();
    rippleBMat.dispose();
    responderMat.dispose();
  };

  return {
    root,
    setActiveEmergency,
    updatePulse,
    dispose,
  };
}
