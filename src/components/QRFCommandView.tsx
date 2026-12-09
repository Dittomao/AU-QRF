import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getLandmarkById,
  getNextLandmarkId,
  type LandmarkId,
  type LightingPresetId,
  type ViewModeId,
} from '../campus/campusData';
import {
  getBeaconsForFloor,
  getQRBeaconById,
  isDissectableBuilding,
  type DissectableBuildingId,
  type EmergencyPing,
  type FloorDissectionState,
  type QRBeacon,
} from '../campus/qrDispatch';
import { CampusSceneManager } from '../scene/CampusSceneManager';
import { CampusHUD } from './CampusHUD';
import type { QRFModalTab } from './QRCodeModal';

export interface QRFCommandViewProps {
  pings: EmergencyPing[];
  activePingId: string | null;
  initialFocusBuildingId: DissectableBuildingId | null;
  modalOpen: boolean;
  onSelectActivePingId: (pingId: string | null) => void;
  onTriggerBeaconPing: (beacon: QRBeacon, source: EmergencyPing['source']) => void;
  onDispatchPing: (pingId: string) => void;
  onResolvePing: (pingId: string) => void;
  onOpenModal: (tab: QRFModalTab, buildingId: DissectableBuildingId, floorIndex: number) => void;
  onCloseModal: () => void;
  onBackToPortal: () => void;
  onOpenClientSos: (beaconId?: string) => void;
  onSignOut: () => void;
  focusRequestBeacon: QRBeacon | null;
  onConsumeFocusRequest: () => void;
}

export function QRFCommandView({
  pings,
  activePingId,
  initialFocusBuildingId,
  modalOpen,
  onSelectActivePingId,
  onTriggerBeaconPing,
  onDispatchPing,
  onResolvePing,
  onOpenModal,
  onCloseModal,
  onBackToPortal,
  onOpenClientSos,
  onSignOut,
  focusRequestBeacon,
  onConsumeFocusRequest,
}: QRFCommandViewProps) {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CampusSceneManager | null>(null);
  const labelNodesRef = useRef<Map<LandmarkId, HTMLElement>>(new Map());
  const qrBeaconNodesRef = useRef<Map<string, HTMLElement>>(new Map());
  const compassNodeRef = useRef<HTMLElement | null>(null);
  const lastRevealedPingIdRef = useRef<string | null>(null);

  const skipInitialDissectionSyncRef = useRef<boolean>(true);

  const activePing = useMemo(
    () => pings.find((p) => p.pingId === activePingId) ?? null,
    [pings, activePingId],
  );

  const activeEmergencyBeacon = useMemo(() => {
    if (!activePing || activePing.status === 'resolved' || activePing.status === 'cancelled') {
      return null;
    }
    return getQRBeaconById(activePing.beaconId);
  }, [activePing]);

  const [selectedId, setSelectedId] = useState<LandmarkId>(
    () => activeEmergencyBeacon?.buildingId ?? initialFocusBuildingId ?? 'overview',
  );
  const [hoveredId, setHoveredId] = useState<LandmarkId | null>(null);
  const [lighting, setLighting] = useState<LightingPresetId>('noon');
  const [viewMode, setViewMode] = useState<ViewModeId>('realistic');
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [hudCollapsed, setHudCollapsed] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);

  const [dissection, setDissection] = useState<FloorDissectionState>(() =>
    activeEmergencyBeacon
      ? {
          buildingId: activeEmergencyBeacon.buildingId,
          mode: 'floor',
          activeFloorIndex: activeEmergencyBeacon.floorIndex,
        }
      : {
          buildingId: null,
          mode: 'whole',
          activeFloorIndex: 0,
        },
  );

  const selectedLandmark = useMemo(
    () => getLandmarkById(selectedId),
    [selectedId],
  );

  const unresolvedPingCount = useMemo(
    () => pings.filter((p) => p.status !== 'resolved' && p.status !== 'cancelled').length,
    [pings],
  );

  const visibleQrBeacons = useMemo(() => {
    const map = new Map<string, QRBeacon>();
    if (dissection.buildingId && dissection.mode !== 'whole') {
      for (const b of getBeaconsForFloor(
        dissection.buildingId,
        dissection.activeFloorIndex,
      )) {
        map.set(b.id, b);
      }
    }
    if (activeEmergencyBeacon) {
      map.set(activeEmergencyBeacon.id, activeEmergencyBeacon);
    }
    return Array.from(map.values());
  }, [dissection, activeEmergencyBeacon]);

  const triggerRevealForBeacon = useCallback((beacon: QRBeacon) => {
    const nextDissection: FloorDissectionState = {
      buildingId: beacon.buildingId,
      mode: 'floor',
      activeFloorIndex: beacon.floorIndex,
    };
    setSelectedId(beacon.buildingId);
    setDissection(nextDissection);
    setHudCollapsed(false);
    sceneRef.current?.triggerEmergencyReveal(beacon);
  }, []);

  // Mount Three.js WebGL scene strictly inside QRF Command View (never on Portal or Client SOS)
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const manager = new CampusSceneManager(mountEl, {
      onSelectLandmark: (id) => {
        setSelectedId(id);
        setDissection({ buildingId: null, mode: 'whole', activeFloorIndex: 0 });
        manager.setFloorDissection({
          buildingId: null,
          mode: 'whole',
          activeFloorIndex: 0,
        });
      },
      onHoverLandmark: (id) => setHoveredId(id),
      onContextLost: (lost) => setContextLost(lost),
    });
    sceneRef.current = manager;

    for (const [id, el] of labelNodesRef.current.entries()) {
      manager.setLabelElement(id, el);
    }
    for (const [bId, el] of qrBeaconNodesRef.current.entries()) {
      manager.setQrBeaconElement(bId, el);
    }
    if (compassNodeRef.current) {
      manager.setCompassElement(compassNodeRef.current);
    }

    // If an active unresolved ping exists on entry, play the choreographed reveal immediately;
    // otherwise fly to any requested building from the Safety Portal.
    if (activeEmergencyBeacon && activePing) {
      lastRevealedPingIdRef.current = activePing.pingId;
      const nextDissection: FloorDissectionState = {
        buildingId: activeEmergencyBeacon.buildingId,
        mode: 'floor',
        activeFloorIndex: activeEmergencyBeacon.floorIndex,
      };
      setSelectedId(activeEmergencyBeacon.buildingId);
      setDissection(nextDissection);
      manager.triggerEmergencyReveal(activeEmergencyBeacon);
    } else if (initialFocusBuildingId) {
      setSelectedId(initialFocusBuildingId);
      manager.flyToLandmark(initialFocusBuildingId);
    }

    return () => {
      manager.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-reveal whenever a brand-new live emergency arrives from a Client phone scan or QR simulation
  useEffect(() => {
    if (!sceneRef.current || !activePing || !activeEmergencyBeacon) return;
    if (lastRevealedPingIdRef.current === activePing.pingId) return;
    lastRevealedPingIdRef.current = activePing.pingId;
    triggerRevealForBeacon(activeEmergencyBeacon);
  }, [activePing, activeEmergencyBeacon, triggerRevealForBeacon]);

  // Honor explicit Focus Floor requests from QRCodeModal
  useEffect(() => {
    if (!focusRequestBeacon) return;
    triggerRevealForBeacon(focusRequestBeacon);
    onConsumeFocusRequest();
  }, [focusRequestBeacon, triggerRevealForBeacon, onConsumeFocusRequest]);

  // Keep 3D scene synced whenever dissection changes after initial mount
  useEffect(() => {
    if (skipInitialDissectionSyncRef.current) {
      skipInitialDissectionSyncRef.current = false;
      return;
    }
    sceneRef.current?.setFloorDissection(dissection);
  }, [dissection]);

  useEffect(() => {
    sceneRef.current?.setActiveEmergencyBeacon(activeEmergencyBeacon);
  }, [activeEmergencyBeacon]);

  // Global keyboard shortcuts (H toggles HUD, R resets view, Escape closes modal / returns to overview)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'Escape') {
        if (modalOpen) {
          onCloseModal();
          return;
        }
        setSelectedId('overview');
        setDissection({ buildingId: null, mode: 'whole', activeFloorIndex: 0 });
        sceneRef.current?.flyToLandmark('overview');
      } else if (e.key === 'h' || e.key === 'H') {
        if (!modalOpen) setHudCollapsed((prev) => !prev);
      } else if (e.key === 'r' || e.key === 'R') {
        if (!modalOpen) {
          setSelectedId('overview');
          setDissection({ buildingId: null, mode: 'whole', activeFloorIndex: 0 });
          sceneRef.current?.flyToLandmark('overview');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, onCloseModal]);

  const handleSelectLandmark = useCallback((id: LandmarkId) => {
    setSelectedId(id);
    setDissection({ buildingId: null, mode: 'whole', activeFloorIndex: 0 });
    sceneRef.current?.flyToLandmark(id);
  }, []);

  const handleStepLandmark = useCallback(
    (dir: 1 | -1) => {
      const next = getNextLandmarkId(selectedId, dir);
      setSelectedId(next);
      setDissection({ buildingId: null, mode: 'whole', activeFloorIndex: 0 });
      sceneRef.current?.flyToLandmark(next);
    },
    [selectedId],
  );

  const handleSetFloorDissection = useCallback(
    (
      buildingId: DissectableBuildingId,
      mode: FloorDissectionState['mode'],
      floorIndex: number,
    ) => {
      const next: FloorDissectionState = {
        buildingId: mode === 'whole' ? null : buildingId,
        mode,
        activeFloorIndex: floorIndex,
      };
      setSelectedId(buildingId);
      setDissection(next);
      sceneRef.current?.setFloorDissection(next);
      if (mode === 'whole') {
        sceneRef.current?.flyToLandmark(buildingId);
      } else {
        sceneRef.current?.flyToFloorDissection(buildingId, floorIndex, mode);
      }
    },
    [],
  );

  const handleChangeLighting = useCallback((preset: LightingPresetId) => {
    setLighting(preset);
    sceneRef.current?.setLightingPreset(preset);
  }, []);

  const handleChangeViewMode = useCallback((mode: ViewModeId) => {
    setViewMode(mode);
    sceneRef.current?.setViewMode(mode);
  }, []);

  const handleToggleLabels = useCallback(() => {
    setShowLabels((prev) => {
      const next = !prev;
      sceneRef.current?.setShowLabels(next);
      return next;
    });
  }, []);

  const handleResetOverview = useCallback(() => {
    setSelectedId('overview');
    setDissection({ buildingId: null, mode: 'whole', activeFloorIndex: 0 });
    sceneRef.current?.flyToLandmark('overview');
  }, []);

  const handleOpenDispatchConsole = useCallback(() => {
    const defaultBuilding: DissectableBuildingId = isDissectableBuilding(selectedId)
      ? selectedId
      : activePing?.buildingId ?? 'learning-centre-2';
    const defaultFloor =
      dissection.buildingId === defaultBuilding
        ? dissection.activeFloorIndex
        : activePing?.floorIndex ?? 0;
    onOpenModal(
      unresolvedPingCount > 0 ? 'dispatch' : 'qr-codes',
      defaultBuilding,
      defaultFloor,
    );
  }, [selectedId, activePing, dissection, unresolvedPingCount, onOpenModal]);

  const registerLabelRef = useCallback(
    (id: LandmarkId, el: HTMLElement | null) => {
      if (el) {
        labelNodesRef.current.set(id, el);
      } else {
        labelNodesRef.current.delete(id);
      }
      sceneRef.current?.setLabelElement(id, el);
    },
    [],
  );

  const registerQrBeaconRef = useCallback(
    (beaconId: string, el: HTMLElement | null) => {
      if (el) {
        qrBeaconNodesRef.current.set(beaconId, el);
      } else {
        qrBeaconNodesRef.current.delete(beaconId);
      }
      sceneRef.current?.setQrBeaconElement(beaconId, el);
    },
    [],
  );

  const registerCompassRef = useCallback((el: HTMLElement | null) => {
    compassNodeRef.current = el;
    sceneRef.current?.setCompassElement(el);
  }, []);

  return (
    <main
      className="relative w-screen h-screen overflow-hidden bg-[#131a22] select-none"
      data-landmark={selectedId}
      data-lighting={lighting}
      data-view-mode={viewMode}
      data-hud-collapsed={String(hudCollapsed)}
      data-dissection-mode={dissection.mode}
      data-dissection-floor={String(dissection.activeFloorIndex)}
      data-active-ping={activePing?.beaconId ?? ''}
    >
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Interactive 3D architectural model of Alliance University Central Campus, Anekal"
      />

      {contextLost && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-6"
          style={{ backgroundColor: 'rgba(14, 19, 24, 0.94)' }}
        >
          <div className="max-w-md text-center space-y-3">
            <h2
              className="text-lg font-semibold text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              3D Viewport Paused
            </h2>
            <p className="text-sm text-slate-300">
              WebGL rendering context was interrupted. Reload the page or click below to restore the
              campus model.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-md bg-red-700 text-white text-sm font-medium hover:bg-red-600 transition-colors cursor-pointer"
            >
              Reload 3D Model
            </button>
          </div>
        </div>
      )}

      <CampusHUD
        selectedLandmark={selectedLandmark}
        hoveredId={hoveredId}
        lighting={lighting}
        viewMode={viewMode}
        showLabels={showLabels}
        hudCollapsed={hudCollapsed}
        dissection={dissection}
        visibleQrBeacons={visibleQrBeacons}
        activePing={activePing}
        unresolvedPingCount={unresolvedPingCount}
        onSelectLandmark={handleSelectLandmark}
        onStepLandmark={handleStepLandmark}
        onChangeLighting={handleChangeLighting}
        onChangeViewMode={handleChangeViewMode}
        onToggleLabels={handleToggleLabels}
        onToggleHud={() => setHudCollapsed((prev) => !prev)}
        onResetOverview={handleResetOverview}
        onSetFloorDissection={handleSetFloorDissection}
        onOpenQrModal={(bId, fIdx) => onOpenModal('qr-codes', bId, fIdx)}
        onOpenDispatchConsole={handleOpenDispatchConsole}
        onTriggerBeaconPing={(beacon, source) => {
          onTriggerBeaconPing(beacon, source);
          triggerRevealForBeacon(beacon);
        }}
        onFocusActivePing={() => {
          if (activeEmergencyBeacon) {
            triggerRevealForBeacon(activeEmergencyBeacon);
          } else if (activePing) {
            const b = getQRBeaconById(activePing.beaconId);
            if (b) {
              onSelectActivePingId(activePing.pingId);
              triggerRevealForBeacon(b);
            }
          }
        }}
        onDispatchPing={onDispatchPing}
        onResolvePing={onResolvePing}
        onBackToPortal={onBackToPortal}
        onOpenClientSos={() => onOpenClientSos()}
        onSignOut={onSignOut}
        registerLabelRef={registerLabelRef}
        registerQrBeaconRef={registerQrBeaconRef}
        registerCompassRef={registerCompassRef}
      />
    </main>
  );
}
