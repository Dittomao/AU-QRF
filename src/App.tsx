import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { PAGE_TRANSITION } from './motion/transitions';
import {
  buildAppRouteUrl,
  createEmergencyPing,
  getQRBeaconById,
  parseAppRoute,
  transitionPingStatus,
  type AppViewMode,
  type DissectableBuildingId,
  type EmergencyCategory,
  type EmergencyPing,
  type QRBeacon,
} from './campus/qrDispatch';
import { ClientEmergencyPortal } from './components/ClientEmergencyPortal';
import { QRCodeModal, type QRFModalTab } from './components/QRCodeModal';
import { QRFCommandView } from './components/QRFCommandView';
import { QRFLoginGate } from './components/QRFLoginGate';
import { SafetyPortal } from './components/SafetyPortal';
import {
  clearResolvedEmergencies,
  fetchEmergencies,
  loadLocalPings,
  submitEmergency,
  subscribeEmergencies,
  updateEmergencyCategory,
  updateEmergencyNote,
  updateEmergencyStatus,
} from './services/emergencySync';
import {
  getQrfSession,
  logoutQrfOfficer,
  type QrfClientSession,
} from './services/qrfAuthClient';

interface RouteState {
  view: AppViewMode;
  qrBeacon: QRBeacon | null;
  isQrScannedEntry: boolean;
  focusBuildingId: DissectableBuildingId | null;
}

function readRouteFromWindow(): RouteState {
  if (typeof window === 'undefined') {
    return { view: 'portal', qrBeacon: null, isQrScannedEntry: false, focusBuildingId: null };
  }
  const parsed = parseAppRoute(window.location.search);
  return {
    view: parsed.view,
    qrBeacon: parsed.qrBeacon,
    isQrScannedEntry: Boolean(parsed.qrBeacon),
    focusBuildingId: parsed.focusBuildingId,
  };
}

export default function App() {
  const [route, setRoute] = useState<RouteState>(() => readRouteFromWindow());
  const [pings, setPings] = useState<EmergencyPing[]>(() => loadLocalPings());
  const [activePingId, setActivePingId] = useState<string | null>(() => {
    const initial = loadLocalPings();
    const firstActive = initial.find(
      (p) => p.status !== 'resolved' && p.status !== 'cancelled',
    );
    return firstActive?.pingId ?? null;
  });
  const [focusRequestBeacon, setFocusRequestBeacon] = useState<QRBeacon | null>(null);
  const [qrfSession, setQrfSession] = useState<QrfClientSession | null>(() => getQrfSession());

  const [modalState, setModalState] = useState<{
    open: boolean;
    tab: QRFModalTab;
    buildingId: DissectableBuildingId;
    floorIndex: number;
  }>({
    open: false,
    tab: 'qr-codes',
    buildingId: 'learning-centre-2',
    floorIndex: 3,
  });

  // Synchronize with browser Back / Forward navigation
  useEffect(() => {
    const onPopState = () => {
      setRoute(readRouteFromWindow());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Live cross-device sync via Express SSE / AWS DynamoDB adapter (+ local fallback)
  useEffect(() => {
    let mounted = true;
    const applyIncomingFeed = (incomingPings: EmergencyPing[]) => {
      if (!mounted) return;
      setPings(incomingPings);
      setActivePingId((prevActiveId) => {
        const newestActive = incomingPings.find(
          (p) => p.status !== 'resolved' && p.status !== 'cancelled',
        );
        if (!newestActive) return null;
        if (!prevActiveId) return newestActive.pingId;
        const prevStillActive = incomingPings.find(
          (p) =>
            p.pingId === prevActiveId &&
            p.status !== 'resolved' &&
            p.status !== 'cancelled',
        );
        // Automatically elevate a brand-new incoming alert to the top active slot
        if (newestActive.status === 'incoming' && newestActive.pingId !== prevActiveId) {
          return newestActive.pingId;
        }
        return prevStillActive ? prevStillActive.pingId : newestActive.pingId;
      });
    };

    fetchEmergencies().then((snap) => applyIncomingFeed(snap.pings));
    const unsubscribe = subscribeEmergencies((snap) => applyIncomingFeed(snap.pings));

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const navigate = useCallback(
    (
      view: AppViewMode,
      options?: {
        beaconId?: string | null;
        buildingId?: DissectableBuildingId | null;
        isQrScannedEntry?: boolean;
      },
    ) => {
      const nextUrl = buildAppRouteUrl(view, options);
      if (typeof window !== 'undefined') {
        window.history.pushState({}, '', nextUrl);
        if (view !== 'qrf') window.scrollTo({ top: 0, behavior: 'auto' });
      }
      const beacon = options?.beaconId ? getQRBeaconById(options.beaconId) : null;
      setRoute({
        view,
        qrBeacon: beacon,
        isQrScannedEntry: Boolean(options?.isQrScannedEntry),
        focusBuildingId: options?.buildingId ?? null,
      });
    },
    [],
  );

  const handleSubmitEmergency = useCallback(async (newPing: EmergencyPing) => {
    setPings((prev) => [newPing, ...prev.filter((p) => p.pingId !== newPing.pingId)].slice(0, 40));
    setActivePingId(newPing.pingId);
    await submitEmergency(newPing);
  }, []);

  const handleTriggerBeaconPing = useCallback(
    (beacon: QRBeacon, source: EmergencyPing['source'] = 'qr-scan') => {
      const newPing = createEmergencyPing(beacon, source);
      void handleSubmitEmergency(newPing);
      if (route.view !== 'qrf') {
        navigate('qrf', { buildingId: beacon.buildingId });
      }
      setFocusRequestBeacon(beacon);
    },
    [handleSubmitEmergency, navigate, route.view],
  );

  const handleDispatchPing = useCallback((pingId: string) => {
    setPings((prev) =>
      prev.map((p) => (p.pingId === pingId ? transitionPingStatus(p, 'dispatched') : p)),
    );
    void updateEmergencyStatus(pingId, 'dispatched');
  }, []);

  const handleResolvePing = useCallback(
    (pingId: string) => {
      setPings((prev) => {
        const next = prev.map((p) =>
          p.pingId === pingId ? transitionPingStatus(p, 'resolved') : p,
        );
        const nextUnresolved = next.find(
          (p) => p.status !== 'resolved' && p.status !== 'cancelled',
        );
        if (activePingId === pingId) {
          setActivePingId(nextUnresolved?.pingId ?? null);
        }
        return next;
      });
      void updateEmergencyStatus(pingId, 'resolved');
    },
    [activePingId],
  );

  const handleCancelPing = useCallback(
    async (pingId: string) => {
      setPings((prev) => {
        const next = prev.map((p) =>
          p.pingId === pingId ? transitionPingStatus(p, 'cancelled') : p,
        );
        const nextUnresolved = next.find(
          (p) => p.status !== 'resolved' && p.status !== 'cancelled',
        );
        if (activePingId === pingId) {
          setActivePingId(nextUnresolved?.pingId ?? null);
        }
        return next;
      });
      await updateEmergencyStatus(pingId, 'cancelled');
    },
    [activePingId],
  );

  const handleUpdateNote = useCallback(async (pingId: string, note: string) => {
    setPings((prev) =>
      prev.map((p) => (p.pingId === pingId ? { ...p, note } : p)),
    );
    await updateEmergencyNote(pingId, note);
  }, []);

  const handleUpdateCategory = useCallback(
    async (pingId: string, category: EmergencyCategory) => {
      setPings((prev) =>
        prev.map((p) => (p.pingId === pingId ? { ...p, category } : p)),
      );
      await updateEmergencyCategory(pingId, category);
    },
    [],
  );

  const handleClearResolved = useCallback(() => {
    setPings((prev) =>
      prev.filter((p) => p.status !== 'resolved' && p.status !== 'cancelled'),
    );
    void clearResolvedEmergencies();
  }, []);

  const handleOpenModal = useCallback(
    (tab: QRFModalTab, buildingId: DissectableBuildingId, floorIndex: number) => {
      setModalState({ open: true, tab, buildingId, floorIndex });
    },
    [],
  );

  const handleFocusPingFromModal = useCallback(
    (ping: EmergencyPing) => {
      const beacon = getQRBeaconById(ping.beaconId);
      setActivePingId(ping.pingId);
      if (route.view !== 'qrf') {
        navigate('qrf', { buildingId: ping.buildingId });
      }
      if (beacon) setFocusRequestBeacon(beacon);
    },
    [navigate, route.view],
  );

  const handleSignOutQrf = useCallback(async () => {
    setModalState((prev) => ({ ...prev, open: false }));
    setQrfSession(null);
    await logoutQrfOfficer();
  }, []);

  const activeUnresolvedCount = pings.filter(
    (p) => p.status !== 'resolved' && p.status !== 'cancelled',
  ).length;

  return (
    <MotionConfig reducedMotion="user">
      <div data-app-view={route.view}>
        <AnimatePresence mode="wait" initial={false}>
          {route.view === 'portal' && (
            <motion.div
              key="view-portal"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={PAGE_TRANSITION}
            >
              <SafetyPortal
                activePings={pings}
                onOpenQrfCommand={(buildingId) => navigate('qrf', { buildingId })}
                onOpenClientSos={(beaconId) =>
                  navigate('client', {
                    beaconId: beaconId ?? null,
                    isQrScannedEntry: Boolean(beaconId),
                  })
                }
                onOpenQrPlacards={(bId, fIdx) => handleOpenModal('qr-codes', bId, fIdx)}
              />
            </motion.div>
          )}

          {route.view === 'client' && (
            <motion.div
              key="view-client"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={PAGE_TRANSITION}
            >
              <ClientEmergencyPortal
                scannedBeacon={route.qrBeacon}
                isQrScannedEntry={route.isQrScannedEntry}
                pings={pings}
                onSubmitEmergency={handleSubmitEmergency}
                onUpdateCategory={handleUpdateCategory}
                onUpdateNote={handleUpdateNote}
                onCancelPing={handleCancelPing}
                onBeaconScanned={(beacon) =>
                  navigate('client', {
                    beaconId: beacon.id,
                    isQrScannedEntry: true,
                  })
                }
                onScanAnother={() =>
                  navigate('client', {
                    beaconId: null,
                    isQrScannedEntry: false,
                  })
                }
                onOpenQrPlacards={() => handleOpenModal('qr-codes', 'learning-centre-2', 3)}
                onBackToPortal={() => navigate('portal')}
                onOpenQrfDemo={(buildingId) => navigate('qrf', { buildingId })}
              />
            </motion.div>
          )}

          {route.view === 'qrf' && !qrfSession && (
            <motion.div
              key="view-qrf-login"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={PAGE_TRANSITION}
            >
              <QRFLoginGate
                activeAlertCount={activeUnresolvedCount}
                onAuthenticated={(session) => setQrfSession(session)}
                onBackToPortal={() => navigate('portal')}
                onOpenClientSos={() =>
                  navigate('client', { beaconId: null, isQrScannedEntry: false })
                }
              />
            </motion.div>
          )}

          {route.view === 'qrf' && qrfSession && (
            <motion.div
              key="view-qrf"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              <QRFCommandView
                pings={pings}
                activePingId={activePingId}
                initialFocusBuildingId={route.focusBuildingId}
                modalOpen={modalState.open}
                onSelectActivePingId={setActivePingId}
                onTriggerBeaconPing={handleTriggerBeaconPing}
                onDispatchPing={handleDispatchPing}
                onResolvePing={handleResolvePing}
                onOpenModal={handleOpenModal}
                onCloseModal={() => setModalState((prev) => ({ ...prev, open: false }))}
                onBackToPortal={() => navigate('portal')}
                onOpenClientSos={(beaconId) =>
                  navigate('client', {
                    beaconId: beaconId ?? null,
                    isQrScannedEntry: Boolean(beaconId),
                  })
                }
                onSignOut={() => void handleSignOutQrf()}
                focusRequestBeacon={focusRequestBeacon}
                onConsumeFocusRequest={() => setFocusRequestBeacon(null)}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Shared Floor QR Placards & QRF Dispatch Console Modal */}
        <QRCodeModal
          open={modalState.open}
          initialTab={modalState.tab}
          buildingId={modalState.buildingId}
          floorIndex={modalState.floorIndex}
          pings={pings}
          activePingId={activePingId}
          onClose={() => setModalState((prev) => ({ ...prev, open: false }))}
          onChangeBuildingFloor={(bId, fIdx) =>
            setModalState((prev) => ({
              ...prev,
              buildingId: bId,
              floorIndex: fIdx,
            }))
          }
          onTriggerScan={handleTriggerBeaconPing}
          onOpenClientSos={(beaconId) =>
            navigate('client', { beaconId, isQrScannedEntry: true })
          }
          onFocusPing={handleFocusPingFromModal}
          onDispatchPing={handleDispatchPing}
          onResolvePing={handleResolvePing}
          onClearResolved={handleClearResolved}
          isQrfAuthenticated={Boolean(qrfSession)}
          onRequireQrfLogin={() => navigate('qrf')}
        />
      </div>
    </MotionConfig>
  );
}
