import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { AnimatePresence, motion } from 'motion/react';
import {
  MODAL_TRANSITION,
  PANEL_TRANSITION,
  TAB_INDICATOR_SPRING,
} from '../motion/transitions';
import {
  CheckCircle2,
  Download,
  Layers,
  Lock,
  MapPin,
  QrCode,
  Radio,
  ShieldAlert,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  DISSECTABLE_BUILDINGS,
  DISSECTABLE_BUILDING_IDS,
  buildBeaconScanUrl,
  formatEta,
  getBeaconsForFloor,
  getEmergencyCategoryMeta,
  type DissectableBuildingId,
  type EmergencyPing,
  type QRBeacon,
} from '../campus/qrDispatch';

export type QRFModalTab = 'qr-codes' | 'dispatch';

interface QRCodeModalProps {
  open: boolean;
  initialTab: QRFModalTab;
  buildingId: DissectableBuildingId;
  floorIndex: number;
  pings: EmergencyPing[];
  activePingId: string | null;
  onClose: () => void;
  onChangeBuildingFloor: (buildingId: DissectableBuildingId, floorIndex: number) => void;
  onTriggerScan: (beacon: QRBeacon, source: EmergencyPing['source']) => void;
  onOpenClientSos?: (beaconId: string) => void;
  onFocusPing: (ping: EmergencyPing) => void;
  onDispatchPing: (pingId: string) => void;
  onResolvePing: (pingId: string) => void;
  onClearResolved: () => void;
  isQrfAuthenticated: boolean;
  onRequireQrfLogin: () => void;
}

export function QRCodeModal({
  open,
  initialTab,
  buildingId,
  floorIndex,
  pings,
  activePingId,
  onClose,
  onChangeBuildingFloor,
  onTriggerScan,
  onOpenClientSos,
  onFocusPing,
  onDispatchPing,
  onResolvePing,
  onClearResolved,
  isQrfAuthenticated,
  onRequireQrfLogin,
}: QRCodeModalProps) {
  const [tab, setTab] = useState<QRFModalTab>(initialTab);
  const [qrImages, setQrImages] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  const spec = DISSECTABLE_BUILDINGS[buildingId];
  const safeFloorIdx = Math.min(floorIndex, spec.floors.length - 1);
  const activeFloor = spec.floors[safeFloorIdx];
  const floorBeacons = getBeaconsForFloor(buildingId, safeFloorIdx);

  // Generate real scannable QR data URLs for the 4 corners/sides of the selected floor
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const baseUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://alliance-campus.local/';

    Promise.all(
      floorBeacons.map(async (b) => {
        const url = buildBeaconScanUrl(b.id, baseUrl);
        const dataUrl = await QRCode.toDataURL(url, {
          width: 220,
          margin: 1,
          errorCorrectionLevel: 'M',
          color: { dark: '#0f172a', light: '#ffffff' },
        });
        return [b.id, dataUrl] as const;
      }),
    )
      .then((pairs) => {
        if (cancelled) return;
        const map: Record<string, string> = {};
        for (const [id, src] of pairs) map[id] = src;
        setQrImages(map);
      })
      .catch(() => {
        // Ignore transient canvas errors during unmount
      });

    return () => {
      cancelled = true;
    };
  }, [open, buildingId, safeFloorIdx]);

  // Download printable emergency QR placard PNG
  const handleDownloadPlacard = async (beacon: QRBeacon) => {
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    const scanUrl = buildBeaconScanUrl(beacon.id, baseUrl);
    const qrCanvas = document.createElement('canvas');
    await QRCode.toCanvas(qrCanvas, scanUrl, {
      width: 340,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#0f172a', light: '#ffffff' },
    });

    const card = document.createElement('canvas');
    card.width = 460;
    card.height = 580;
    const ctx = card.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, card.width, card.height);
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(0, 0, card.width, 84);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ALLIANCE UNIVERSITY · QRF SOS QR', 230, 36);
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#fecaca';
    ctx.fillText('Scan to ping Campus Quick Reaction Force', 230, 62);

    ctx.drawImage(qrCanvas, 60, 102, 340, 340);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 26px monospace';
    ctx.fillText(beacon.id, 230, 478);
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(`${beacon.buildingName} · ${beacon.floorName}`, 230, 508);
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#475569';
    ctx.fillText(`${beacon.sideLabel} · ${beacon.nearestAccess}`, 230, 534);
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, card.width - 6, card.height - 6);

    const link = document.createElement('a');
    link.download = `${beacon.id}-QRF-Placard.png`;
    link.href = card.toDataURL('image/png');
    link.click();
  };

  const activeCount = pings.filter(
    (p) => p.status !== 'resolved' && p.status !== 'cancelled',
  ).length;
  const resolvedCount = pings.filter(
    (p) => p.status === 'resolved' || p.status === 'cancelled',
  ).length;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="qrf-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-5 backdrop-blur-[2px]"
          style={{ backgroundColor: 'rgba(8, 12, 17, 0.78)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Floor QR Beacons and Quick Reaction Force Dispatch Console"
        >
          <motion.div
            key="qrf-modal-dialog"
            initial={{ opacity: 0, scale: 0.982, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.986, y: 6 }}
            transition={MODAL_TRANSITION}
            className="w-full max-w-4xl max-h-[88vh] rounded-xl border border-white/15 shadow-2xl flex flex-col overflow-hidden"
            style={{ backgroundColor: '#0e1318' }}
          >
            {/* Modal Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-red-900/60 border border-red-500/40 flex items-center justify-center text-red-200 shrink-0">
                  <ShieldAlert className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2
                    className="text-sm sm:text-base font-semibold text-white leading-tight"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Campus Emergency QR &amp; QRF Dispatch
                  </h2>
                  <p className="text-xs text-slate-400">
                    4 floor-side QR beacons per story · Instant 3D floor dissection for Campus Quick Reaction Force
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center bg-white/5 p-0.5 rounded-lg border border-white/10" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'qr-codes'}
                    onClick={() => setTab('qr-codes')}
                    className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                      tab === 'qr-codes'
                        ? 'text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {tab === 'qr-codes' && (
                      <motion.span
                        layoutId="qrf-modal-tab-pill"
                        transition={TAB_INDICATOR_SPRING}
                        className="absolute inset-0 rounded-md bg-slate-100"
                        aria-hidden="true"
                      />
                    )}
                    <QrCode className="relative z-10 w-3.5 h-3.5" aria-hidden="true" />
                    <span className="relative z-10">Floor QR Codes</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'dispatch'}
                    onClick={() => setTab('dispatch')}
                    className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                      tab === 'dispatch'
                        ? 'text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {tab === 'dispatch' && (
                      <motion.span
                        layoutId="qrf-modal-tab-pill"
                        transition={TAB_INDICATOR_SPRING}
                        className="absolute inset-0 rounded-md bg-red-700"
                        aria-hidden="true"
                      />
                    )}
                    <Radio className="relative z-10 w-3.5 h-3.5" aria-hidden="true" />
                    <span className="relative z-10">QRF Dispatch ({activeCount})</span>
                  </button>
                </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close QR and QRF modal"
              className="p-2 rounded-md border border-white/12 text-slate-300 hover:text-white hover:border-white/30 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <AnimatePresence mode="wait" initial={false}>
            {tab === 'qr-codes' ? (
              <motion.div
                key="modal-tab-qr"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={PANEL_TRANSITION}
                className="space-y-4"
              >
              {/* Building & Floor Selector */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-white/10">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Select campus building">
                  {DISSECTABLE_BUILDING_IDS.map((bId) => {
                    const bSpec = DISSECTABLE_BUILDINGS[bId];
                    const active = bId === buildingId;
                    return (
                      <button
                        key={bId}
                        type="button"
                        onClick={() => onChangeBuildingFloor(bId, 0)}
                        aria-pressed={active}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                          active
                            ? 'bg-red-700 text-white'
                            : 'bg-white/6 text-slate-300 hover:text-white hover:bg-white/12'
                        }`}
                      >
                        {bSpec.displayName}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1 bg-white/5 p-1 rounded-lg border border-white/10 shrink-0" role="group" aria-label="Select building floor">
                  <span className="px-1.5 text-slate-400 inline-flex items-center">
                    <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                  {spec.floors.map((fl) => {
                    const active = fl.index === safeFloorIdx;
                    return (
                      <button
                        key={fl.code}
                        type="button"
                        onClick={() => onChangeBuildingFloor(buildingId, fl.index)}
                        aria-pressed={active}
                        className={`px-2.5 py-1 rounded text-xs font-mono font-semibold cursor-pointer transition-colors ${
                          active
                            ? 'bg-slate-100 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {fl.code}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Floor Summary */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                <div>
                  <span className="font-semibold text-white">
                    {spec.displayName} · {activeFloor.name}
                  </span>
                  <span className="text-slate-500 mx-2">|</span>
                  <span>{activeFloor.summary}</span>
                </div>
                <span className="font-mono text-slate-400">
                  4 Side/Corner QR Beacons
                </span>
              </div>

              {/* 2x2 Grid of Scannable QR Placards for this Floor */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {floorBeacons.map((beacon) => {
                  const qrSrc = qrImages[beacon.id];
                  const isAlertActive = pings.some(
                    (p) =>
                      p.beaconId === beacon.id &&
                      p.status !== 'resolved' &&
                      p.status !== 'cancelled',
                  );
                  return (
                    <div
                      key={beacon.id}
                      className={`rounded-lg border p-3.5 flex gap-3.5 items-start ${
                        isAlertActive
                          ? 'border-red-500/80 bg-red-950/35'
                          : 'border-white/12 bg-white/[0.03]'
                      }`}
                    >
                      {/* Scannable QR Code Matrix */}
                      <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-md bg-white p-1.5 shrink-0 flex items-center justify-center border border-slate-200">
                        {qrSrc ? (
                          <img
                            src={qrSrc}
                            alt={`Scannable emergency QR code for ${beacon.id}`}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <QrCode className="w-8 h-8 text-slate-400" aria-hidden="true" />
                        )}
                      </div>

                      {/* Beacon Metadata & Emergency Trigger Actions */}
                      <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-sm font-bold text-white tracking-wide">
                              {beacon.id}
                            </span>
                            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-slate-200">
                              {beacon.sideCode}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs font-medium text-slate-200">
                            {beacon.sideLabel}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-400 leading-snug">
                            Access: {beacon.nearestAccess}
                          </p>
                          <p className="mt-0.5 text-[10px] font-mono text-slate-500">
                            {beacon.gpsLat.toFixed(5)}°N, {beacon.gpsLng.toFixed(5)}°E
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              onTriggerScan(beacon, 'qr-scan');
                              onClose();
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-red-700 hover:bg-red-600 text-white text-xs font-medium cursor-pointer transition-colors"
                          >
                            <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Simulate QR Scan</span>
                          </button>

                          {onOpenClientSos && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenClientSos(beacon.id);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-white/15 text-slate-200 hover:text-white hover:border-white/35 text-xs cursor-pointer transition-colors"
                            >
                              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Client View</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleDownloadPlacard(beacon)}
                            aria-label={`Download printable QR placard for ${beacon.id}`}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-white/15 text-slate-300 hover:text-white hover:border-white/35 text-xs cursor-pointer transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>PNG</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          ) : (
            /* QRF Dispatch Console Tab */
            <motion.div
              key="modal-tab-dispatch"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -3 }}
              transition={PANEL_TRANSITION}
              className="space-y-4"
            >
              {!isQrfAuthenticated ? (
                <div className="rounded-lg border border-white/12 bg-white/[0.03] py-10 px-6 text-center space-y-3">
                  <div className="w-10 h-10 rounded-lg bg-white/8 text-slate-200 flex items-center justify-center mx-auto">
                    <Lock className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-semibold text-white">
                    QRF Officer Sign-In Required
                  </p>
                  <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                    Viewing live dispatch controls, dispatching response units, and resolving campus
                    alerts requires an authorized QRF Command session.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequireQrfLogin();
                    }}
                    className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-red-700 hover:bg-red-600 text-white text-xs font-medium cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sign In to QRF Command</span>
                  </button>
                </div>
              ) : (
                <>
              {/* QRF HQ Status Strip */}
              <div className="rounded-lg border border-white/12 bg-white/[0.03] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <MapPin className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
                  <div>
                    <div className="text-xs font-semibold text-white">
                      Stationed Unit: Alliance Campus Quick Reaction Force (QRF-01)
                    </div>
                    <div className="text-xs text-slate-400">
                      Base: Main Gate Security HQ · Rapid Response Buggy + Floor Breach Kit
                    </div>
                  </div>
                </div>
                {resolvedCount > 0 && (
                  <button
                    type="button"
                    onClick={onClearResolved}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-white/12 text-xs text-slate-300 hover:text-white hover:border-white/30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Clear Resolved ({resolvedCount})</span>
                  </button>
                )}
              </div>

              {pings.length === 0 ? (
                <div className="rounded-lg border border-dashed border-white/15 py-10 px-6 text-center space-y-2">
                  <p className="text-sm font-medium text-slate-200">
                    No emergency QR pings logged yet
                  </p>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Switch to the Floor QR Codes tab or click any corner QR beacon on a dissected floor to simulate an emergency scan and dispatch the QRF.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('qr-codes')}
                    className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-red-700 hover:bg-red-600 text-white text-xs font-medium cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open Floor QR Codes</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {pings.map((ping) => {
                    const isFocused = ping.pingId === activePingId;
                    const isTerminal = ping.status === 'resolved' || ping.status === 'cancelled';
                    const catLabel = getEmergencyCategoryMeta(ping.category ?? 'medical').shortLabel;
                    return (
                      <div
                        key={ping.pingId}
                        className={`rounded-lg border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isTerminal
                            ? 'border-white/10 bg-white/[0.02] opacity-75'
                            : isFocused
                              ? 'border-red-500/80 bg-red-950/35'
                              : 'border-red-500/40 bg-red-950/20'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-red-700/90 text-white">
                              {ping.beaconId}
                            </span>
                            <span className="text-xs font-semibold text-white">
                              {catLabel} · {ping.buildingName} · {ping.floorName} · {ping.sideLabel}
                            </span>
                            <span
                              className={`text-[11px] font-medium px-2 py-0.5 rounded ${
                                ping.status === 'incoming'
                                  ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                                  : ping.status === 'dispatched'
                                    ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40'
                                    : ping.status === 'cancelled'
                                      ? 'bg-slate-500/20 text-slate-300 border border-slate-500/40'
                                      : 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                              }`}
                            >
                              {ping.status === 'incoming'
                                ? 'Incoming SOS'
                                : ping.status === 'dispatched'
                                  ? 'QRF Dispatched'
                                  : ping.status === 'cancelled'
                                    ? 'Cancelled'
                                    : 'Resolved'}
                            </span>
                          </div>
                          <div className="text-xs text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                            <span>Access: {ping.nearestAccess}</span>
                            <span className="font-mono text-slate-400">
                              {ping.distanceMeters}m from QRF HQ · ETA ~{formatEta(ping.etaSeconds)}
                            </span>
                            <span className="font-mono text-slate-500">
                              {new Date(ping.timestampIso).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onFocusPing(ping);
                              onClose();
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-white/20 bg-white/10 text-white hover:bg-white/15 text-xs font-medium cursor-pointer"
                          >
                            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Dissect 3D Floor</span>
                          </button>

                          {ping.status === 'incoming' && (
                            <button
                              type="button"
                              onClick={() => onDispatchPing(ping.pingId)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-red-700 hover:bg-red-600 text-white text-xs font-medium cursor-pointer"
                            >
                              <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Dispatch QRF</span>
                            </button>
                          )}

                          {!isTerminal && (
                            <button
                              type="button"
                              onClick={() => onResolvePing(ping.pingId)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-emerald-500/40 bg-emerald-950/50 text-emerald-200 hover:bg-emerald-900/60 text-xs font-medium cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Resolve</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
                </>
              )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
