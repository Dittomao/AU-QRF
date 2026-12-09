import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { PANEL_TRANSITION, TAB_INDICATOR_SPRING } from '../motion/transitions';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Flame,
  MapPin,
  Phone,
  QrCode,
  ScanLine,
  Shield,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import {
  DISSECTABLE_BUILDINGS,
  DISSECTABLE_BUILDING_IDS,
  EMERGENCY_CATEGORIES,
  computeQRFRoute,
  createEmergencyPing,
  formatEta,
  getBeaconsForFloor,
  getCornerFloorPlanCoords,
  getEmergencyCategoryMeta,
  getQRBeaconById,
  type DissectableBuildingId,
  type EmergencyCategory,
  type EmergencyPing,
  type QRBeacon,
} from '../campus/qrDispatch';
import { QrCameraScanner } from './QrCameraScanner';

const SESSION_AUTOPING_KEY = 'alliance_qrf_autoping_session_v1';

interface SessionAutoPingRecord {
  beaconId: string;
  pingId: string;
  sentAtMs: number;
}

function readSessionAutoPing(beaconId: string): string | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_AUTOPING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionAutoPingRecord;
    if (
      parsed &&
      parsed.beaconId === beaconId &&
      typeof parsed.pingId === 'string' &&
      Date.now() - Number(parsed.sentAtMs || 0) < 10 * 60 * 1000
    ) {
      return parsed.pingId;
    }
  } catch {
    // Ignore sessionStorage read issues
  }
  return null;
}

function writeSessionAutoPing(beaconId: string, pingId: string) {
  try {
    const record: SessionAutoPingRecord = {
      beaconId,
      pingId,
      sentAtMs: Date.now(),
    };
    window.sessionStorage.setItem(SESSION_AUTOPING_KEY, JSON.stringify(record));
  } catch {
    // Ignore sessionStorage write issues
  }
}

function clearSessionAutoPing() {
  try {
    window.sessionStorage.removeItem(SESSION_AUTOPING_KEY);
  } catch {
    // Ignore sessionStorage clear issues
  }
}

export interface ClientEmergencyPortalProps {
  /** Verified corner decoded from a scanned QR code (`?qr=...`), or null to open QR Scanner / Manual mode */
  scannedBeacon: QRBeacon | null;
  /** True when user arrived directly from scanning a QR code URL (?qr=...) */
  isQrScannedEntry: boolean;
  pings: EmergencyPing[];
  onSubmitEmergency: (ping: EmergencyPing) => Promise<void>;
  onUpdateCategory: (pingId: string, category: EmergencyCategory) => Promise<void>;
  onUpdateNote: (pingId: string, note: string) => Promise<void>;
  onCancelPing: (pingId: string) => Promise<void>;
  onBeaconScanned: (beacon: QRBeacon) => void;
  onScanAnother: () => void;
  onOpenQrPlacards: () => void;
  onBackToPortal: () => void;
  onOpenQrfDemo: (buildingId?: DissectableBuildingId) => void;
}

function CategoryIcon({ category }: { category: EmergencyCategory }) {
  switch (category) {
    case 'medical':
      return <Activity className="w-4 h-4" aria-hidden="true" />;
    case 'security':
      return <ShieldAlert className="w-4 h-4" aria-hidden="true" />;
    case 'fire':
      return <Flame className="w-4 h-4" aria-hidden="true" />;
    case 'safety':
      return <UserCheck className="w-4 h-4" aria-hidden="true" />;
  }
}

function getOuterLabelPlacement(sideCode: string): {
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
} {
  switch (sideCode) {
    case 'NW':
      return { x: 16, y: 1, anchor: 'middle' };
    case 'NE':
      return { x: 84, y: 1, anchor: 'middle' };
    case 'SW':
      return { x: 16, y: 103.5, anchor: 'middle' };
    case 'SE':
      return { x: 84, y: 103.5, anchor: 'middle' };
    case 'N':
      return { x: 50, y: 1, anchor: 'middle' };
    case 'S':
      return { x: 50, y: 103.5, anchor: 'middle' };
    case 'W':
      return { x: 2, y: 52, anchor: 'end' };
    case 'E':
      return { x: 98, y: 52, anchor: 'start' };
    default:
      return { x: 50, y: 1, anchor: 'middle' };
  }
}

/** Lightweight zero-3D SVG floor plan schematic pinpointing the active corner & stairwell */
function FloorCornerSchematic({
  beacon,
  captionPrefix = 'Scanned location',
}: {
  beacon: QRBeacon;
  captionPrefix?: string;
}) {
  const floorBeacons = getBeaconsForFloor(beacon.buildingId, beacon.floorIndex);

  return (
    <div className="bg-[#F7F6F3] border border-[#DDD9D0] rounded-md p-3.5 sm:p-4">
      <div className="flex items-center justify-between gap-2 text-xs text-[#525862] mb-2.5">
        <span className="font-medium text-[#B91C1C]">
          {captionPrefix} · {beacon.sideCode} corner
        </span>
        <span className="font-mono tabular-nums">N ↑</span>
      </div>

      <svg
        viewBox="-10 -8 120 118"
        className="w-full max-w-[184px] sm:max-w-[228px] mx-auto block"
        role="img"
        aria-label={`Floor plan showing ${beacon.sideLabel} on ${beacon.floorName} of ${beacon.buildingName}`}
      >
        <rect
          x="6"
          y="6"
          width="88"
          height="88"
          rx="2"
          fill="#FFFFFF"
          stroke="#DDD9D0"
          strokeWidth="0.9"
        />

        {beacon.buildingId === 'learning-centre-2' && (
          <>
            <rect x="16" y="16" width="68" height="68" fill="#EFECE6" stroke="#8C877C" strokeWidth="1.2" />
            <rect x="28" y="28" width="18" height="44" fill="#F7F6F3" stroke="#B8B3A8" strokeWidth="0.9" />
            <rect x="54" y="28" width="18" height="44" fill="#F7F6F3" stroke="#B8B3A8" strokeWidth="0.9" />
          </>
        )}
        {beacon.buildingId === 'admin-block' && (
          <path
            d="M16 18 H84 V82 H64 V40 H36 V82 H16 Z"
            fill="#EFECE6"
            stroke="#8C877C"
            strokeWidth="1.2"
          />
        )}
        {beacon.buildingId === 'central-library' && (
          <>
            <rect x="16" y="16" width="68" height="44" fill="#EFECE6" stroke="#8C877C" strokeWidth="1.2" />
            <circle cx="50" cy="66" r="18" fill="#EFECE6" stroke="#8C877C" strokeWidth="1.2" />
          </>
        )}
        {beacon.buildingId === 'cricket-ground' && (
          <>
            <ellipse cx="50" cy="52" rx="36" ry="30" fill="#E8EFE4" stroke="#8C9984" strokeWidth="1.2" />
            <rect x="46" y="42" width="8" height="20" fill="#DDD2BC" stroke="#B4A68D" strokeWidth="0.7" />
            <rect x="64" y="15" width="20" height="12" fill="#EFECE6" stroke="#8C877C" strokeWidth="1.1" />
          </>
        )}
        {beacon.buildingId === 'learning-centre-1' && (
          <>
            <polygon
              points="50,14 82,32 82,68 50,86 18,68 18,32"
              fill="#EFECE6"
              stroke="#8C877C"
              strokeWidth="1.2"
            />
            <circle cx="50" cy="50" r="14" fill="#DCECEF" stroke="#89AAB2" strokeWidth="0.9" />
          </>
        )}

        {floorBeacons.map((b) => {
          const c = getCornerFloorPlanCoords(b);
          const lbl = getOuterLabelPlacement(b.sideCode);
          const isActive = b.id === beacon.id;
          return (
            <g key={b.id}>
              {isActive && (
                <>
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r="8.5"
                    fill="#B91C1C"
                    fillOpacity="0.16"
                    stroke="#B91C1C"
                    strokeWidth="1.1"
                  />
                  <line x1={c.x - 11.5} y1={c.y} x2={c.x - 6} y2={c.y} stroke="#B91C1C" strokeWidth="0.8" />
                  <line x1={c.x + 6} y1={c.y} x2={c.x + 11.5} y2={c.y} stroke="#B91C1C" strokeWidth="0.8" />
                  <line x1={c.x} y1={c.y - 11.5} x2={c.x} y2={c.y - 6} stroke="#B91C1C" strokeWidth="0.8" />
                  <line x1={c.x} y1={c.y + 6} x2={c.x} y2={c.y + 11.5} stroke="#B91C1C" strokeWidth="0.8" />
                </>
              )}
              <circle
                cx={c.x}
                cy={c.y}
                r={isActive ? 4 : 2.6}
                fill={isActive ? '#B91C1C' : '#636A73'}
                stroke="#FFFFFF"
                strokeWidth="1"
              />
              <text
                x={lbl.x}
                y={lbl.y}
                textAnchor={lbl.anchor}
                fontSize="6.4"
                fontFamily="IBM Plex Mono, monospace"
                fontWeight={isActive ? '700' : '500'}
                fill={isActive ? '#991B1B' : '#525862'}
              >
                {b.sideCode}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="mt-2.5 pt-2.5 border-t border-[#DDD9D0] flex items-center justify-between gap-2 text-xs text-[#525862]">
        <span>Nearest stairwell</span>
        <span className="font-medium text-[#14171A] text-right">{beacon.nearestAccess}</span>
      </div>
    </div>
  );
}

export function ClientEmergencyPortal({
  scannedBeacon,
  isQrScannedEntry,
  pings,
  onSubmitEmergency,
  onUpdateCategory,
  onUpdateNote,
  onCancelPing,
  onBeaconScanned,
  onScanAnother,
  onOpenQrPlacards,
  onBackToPortal,
  onOpenQrfDemo,
}: ClientEmergencyPortalProps) {
  const [entryTab, setEntryTab] = useState<'qr' | 'manual'>('qr');
  const [manualBeacon, setManualBeacon] = useState<QRBeacon>(
    () => getQRBeaconById('ENG-3F-NW')!,
  );
  const [manualCategory, setManualCategory] = useState<EmergencyCategory>('medical');
  const [manualNote, setManualNote] = useState('');
  const [submittingManual, setSubmittingManual] = useState(false);

  // Active beacon once either a QR was scanned (auto-pinged) OR manual SOS was submitted
  const [manualSubmittedBeacon, setManualSubmittedBeacon] = useState<QRBeacon | null>(null);
  const [trackedPingId, setTrackedPingId] = useState<string | null>(null);
  const [optimisticPing, setOptimisticPing] = useState<EmergencyPing | null>(null);
  const [editNoteDraft, setEditNoteDraft] = useState('');
  const [noteSavedToast, setNoteSavedToast] = useState(false);
  const [categorySavedToast, setCategorySavedToast] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const autoPingFiredForBeaconRef = useRef<string | null>(null);

  const activeAlertBeacon = scannedBeacon ?? manualSubmittedBeacon;

  const activeRoute = useMemo(
    () => (activeAlertBeacon ? computeQRFRoute(activeAlertBeacon) : null),
    [activeAlertBeacon],
  );

  const manualRoute = useMemo(() => computeQRFRoute(manualBeacon), [manualBeacon]);
  const manualBuildingSpec = DISSECTABLE_BUILDINGS[manualBeacon.buildingId];
  const manualFloorBeacons = useMemo(
    () => getBeaconsForFloor(manualBeacon.buildingId, manualBeacon.floorIndex),
    [manualBeacon],
  );

  // Automatic instant QRF ping whenever a corner QR code is scanned or opened via ?qr=...
  useEffect(() => {
    if (!scannedBeacon) {
      autoPingFiredForBeaconRef.current = null;
      return;
    }

    if (autoPingFiredForBeaconRef.current === scannedBeacon.id) return;
    autoPingFiredForBeaconRef.current = scannedBeacon.id;
    setManualSubmittedBeacon(null);

    const sessionPingId = readSessionAutoPing(scannedBeacon.id);
    if (sessionPingId) {
      const stillActive = pings.find(
        (p) =>
          p.pingId === sessionPingId &&
          p.status !== 'resolved' &&
          p.status !== 'cancelled',
      );
      if (stillActive) {
        setTrackedPingId(stillActive.pingId);
        setOptimisticPing(stillActive);
        setEditNoteDraft(stillActive.note);
        return;
      }
    }

    const autoPing = createEmergencyPing(
      scannedBeacon,
      isQrScannedEntry ? 'deep-link' : 'qr-scan',
      `QR ${scannedBeacon.id} scanned at ${scannedBeacon.buildingName}, ${scannedBeacon.floorName} (${scannedBeacon.sideLabel}) — immediate QRF assistance requested`,
      'safety',
    );
    writeSessionAutoPing(scannedBeacon.id, autoPing.pingId);
    setTrackedPingId(autoPing.pingId);
    setOptimisticPing(autoPing);
    setEditNoteDraft('');
    void onSubmitEmergency(autoPing);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scannedBeacon?.id]);

  // Prefer the live synced feed item once present; fall back to optimistic ping immediately
  const trackedPing = useMemo(() => {
    if (!trackedPingId) return null;
    const synced = pings.find((p) => p.pingId === trackedPingId);
    if (synced) return synced;
    if (optimisticPing && optimisticPing.pingId === trackedPingId) return optimisticPing;
    return null;
  }, [pings, trackedPingId, optimisticPing]);

  // Live 1-second ETA countdown tick once QRF is dispatched
  useEffect(() => {
    if (!trackedPing || trackedPing.status !== 'dispatched') return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [trackedPing]);

  const remainingEtaSeconds = useMemo(() => {
    if (!trackedPing) return activeRoute?.etaSeconds ?? 90;
    if (trackedPing.status === 'resolved') return 0;
    if (trackedPing.status === 'dispatched') {
      const startMs = Date.parse(trackedPing.dispatchedAtIso ?? trackedPing.timestampIso);
      if (Number.isFinite(startMs)) {
        const elapsed = Math.max(0, Math.floor((nowMs - startMs) / 1000));
        return Math.max(10, trackedPing.etaSeconds - elapsed);
      }
    }
    return trackedPing.etaSeconds;
  }, [trackedPing, activeRoute?.etaSeconds, nowMs]);

  const handleManualBuildingChange = (bId: DissectableBuildingId) => {
    const spec = DISSECTABLE_BUILDINGS[bId];
    const targetFloor = Math.min(manualBeacon.floorIndex, spec.floors.length - 1);
    const nextBeacons = getBeaconsForFloor(bId, targetFloor);
    if (nextBeacons[0]) setManualBeacon(nextBeacons[0]);
  };

  const handleManualFloorChange = (fIdx: number) => {
    const nextBeacons = getBeaconsForFloor(manualBeacon.buildingId, fIdx);
    const sameCorner = nextBeacons.find((b) => b.sideCode === manualBeacon.sideCode);
    if (sameCorner ?? nextBeacons[0]) {
      setManualBeacon(sameCorner ?? nextBeacons[0]);
    }
  };

  const handleSubmitManualSos = async () => {
    if (submittingManual) return;
    setSubmittingManual(true);
    try {
      const catMeta = getEmergencyCategoryMeta(manualCategory);
      const finalNote =
        manualNote.trim() || `${catMeta.label} reported manually at ${manualBeacon.sideLabel}`;
      const newPing = createEmergencyPing(
        manualBeacon,
        'client-sos',
        finalNote,
        manualCategory,
      );
      writeSessionAutoPing(manualBeacon.id, newPing.pingId);
      setManualSubmittedBeacon(manualBeacon);
      setTrackedPingId(newPing.pingId);
      setOptimisticPing(newPing);
      setEditNoteDraft(manualNote.trim());
      await onSubmitEmergency(newPing);
    } finally {
      setSubmittingManual(false);
    }
  };

  const handleSelectCategory = async (category: EmergencyCategory) => {
    if (!trackedPing || trackedPing.status === 'resolved' || trackedPing.status === 'cancelled') {
      return;
    }
    setOptimisticPing((prev) => (prev ? { ...prev, category } : prev));
    await onUpdateCategory(trackedPing.pingId, category);
    setCategorySavedToast(true);
    window.setTimeout(() => setCategorySavedToast(false), 2000);
  };

  const handleSaveNoteUpdate = async () => {
    if (!trackedPing || !editNoteDraft.trim()) return;
    const trimmed = editNoteDraft.trim();
    setOptimisticPing((prev) => (prev ? { ...prev, note: trimmed } : prev));
    await onUpdateNote(trackedPing.pingId, trimmed);
    setNoteSavedToast(true);
    window.setTimeout(() => setNoteSavedToast(false), 2400);
  };

  const handleCancelActivePing = async () => {
    if (!trackedPing) return;
    clearSessionAutoPing();
    setOptimisticPing((prev) => (prev ? { ...prev, status: 'cancelled' } : prev));
    await onCancelPing(trackedPing.pingId);
  };

  const handleResetToEntry = (targetTab: 'qr' | 'manual' = 'qr') => {
    clearSessionAutoPing();
    autoPingFiredForBeaconRef.current = null;
    setManualSubmittedBeacon(null);
    setTrackedPingId(null);
    setOptimisticPing(null);
    setManualNote('');
    setEntryTab(targetTab);
    onScanAnother();
  };

  const activeCategoryMeta = getEmergencyCategoryMeta(trackedPing?.category ?? 'safety');
  const manualCategoryMeta = getEmergencyCategoryMeta(manualCategory);

  const clientModeAttr = activeAlertBeacon
    ? scannedBeacon
      ? 'auto-pinged'
      : 'manual-pinged'
    : entryTab === 'qr'
      ? 'scanner'
      : 'manual-form';

  return (
    <div
      className="min-h-screen bg-[#F7F6F3] text-[#14171A] flex flex-col"
      data-client-beacon={activeAlertBeacon?.id ?? (entryTab === 'manual' ? manualBeacon.id : '')}
      data-client-mode={clientModeAttr}
      data-client-status={
        trackedPing?.status ?? (activeAlertBeacon ? 'sending' : 'awaiting-input')
      }
    >
      {/* Compact 52px Mobile-Safe Top App Bar */}
      <header className="sticky top-0 z-30 h-[52px] bg-white border-b border-[#DDD9D0]">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToPortal}
            className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-medium text-[#3F454E] hover:text-[#14171A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Portal</span>
          </button>

          <span
            className="text-sm sm:text-base font-semibold text-[#14171A] truncate"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Alliance Emergency SOS
          </span>

          <span className="font-mono text-xs sm:text-sm font-medium text-[#B91C1C] tabular-nums whitespace-nowrap shrink-0">
            {activeAlertBeacon
              ? activeAlertBeacon.id
              : entryTab === 'manual'
                ? manualBeacon.id
                : 'QR SCAN'}
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-9">
        <AnimatePresence mode="wait" initial={false}>
          {!activeAlertBeacon ? (
            /* ENTRY VIEW: Clean Toggle between Instant Corner QR Scan (default) & Camera-Free Manual Location */
            <motion.div
              key="client-entry-shell"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={PANEL_TRANSITION}
              className="space-y-5"
            >
              {/* Segmented Mode Switcher with Physical Sliding Indicator */}
              <div
                role="tablist"
                aria-label="Emergency reporting method"
                className="grid grid-cols-2 w-full sm:inline-flex sm:w-auto p-1 rounded-lg bg-[#EAE6DE] border border-[#DDD9D0]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={entryTab === 'qr'}
                  data-testid="tab-qr-scan"
                  onClick={() => setEntryTab('qr')}
                  className={`relative min-h-[44px] px-2.5 sm:px-4 py-2 rounded-md text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap cursor-pointer ${
                    entryTab === 'qr'
                      ? 'text-[#14171A]'
                      : 'text-[#525862] hover:text-[#14171A]'
                  }`}
                >
                  {entryTab === 'qr' && (
                    <motion.span
                      layoutId="client-entry-tab-pill"
                      transition={TAB_INDICATOR_SPRING}
                      className="absolute inset-0 rounded-md bg-white shadow-xs"
                      aria-hidden="true"
                    />
                  )}
                  <ScanLine className="relative z-10 w-4 h-4 text-[#B91C1C] shrink-0" aria-hidden="true" />
                  <span className="relative z-10 sm:hidden">Scan QR</span>
                  <span className="relative z-10 hidden sm:inline">Scan Corner QR (Auto-Ping)</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={entryTab === 'manual'}
                  data-testid="tab-manual-location"
                  onClick={() => setEntryTab('manual')}
                  className={`relative min-h-[44px] px-2.5 sm:px-4 py-2 rounded-md text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap cursor-pointer ${
                    entryTab === 'manual'
                      ? 'text-[#14171A]'
                      : 'text-[#525862] hover:text-[#14171A]'
                  }`}
                >
                  {entryTab === 'manual' && (
                    <motion.span
                      layoutId="client-entry-tab-pill"
                      transition={TAB_INDICATOR_SPRING}
                      className="absolute inset-0 rounded-md bg-white shadow-xs"
                      aria-hidden="true"
                    />
                  )}
                  <MapPin className="relative z-10 w-4 h-4 text-[#525862] shrink-0" aria-hidden="true" />
                  <span className="relative z-10">Manual Location</span>
                </button>
              </div>

              <AnimatePresence mode="wait" initial={false}>
                {entryTab === 'qr' ? (
                  /* TAB 1: Live Camera QR Scanner (Instant Auto-Ping) */
                  <motion.div
                    key="client-tab-qr"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={PANEL_TRANSITION}
                    className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start"
                  >
                <section className="lg:col-span-7 bg-white border border-[#DDD9D0] rounded-lg p-5 sm:p-6 space-y-4">
                  <div className="space-y-1">
                    <h1
                      className="text-2xl font-semibold tracking-tight text-[#14171A]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Scan the nearest floor corner QR code
                    </h1>
                    <p className="text-sm text-[#525862]">
                      Every corridor placard encodes your exact building, floor, and corner and
                      automatically pings QRF HQ the moment it scans.
                    </p>
                  </div>

                  <QrCameraScanner
                    onScanBeacon={onBeaconScanned}
                    onSwitchToManual={() => setEntryTab('manual')}
                  />
                </section>

                <aside className="lg:col-span-5 bg-white border border-[#DDD9D0] rounded-lg p-5 sm:p-6 space-y-5">
                  <div className="space-y-1">
                    <h2
                      className="text-lg font-semibold text-[#14171A]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Can&apos;t use your camera right now?
                    </h2>
                    <p className="text-xs text-[#525862] leading-relaxed">
                      Switch to Manual Location to pick your building, floor, and corner without a
                      camera, or open printable floor QR placards below.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setEntryTab('manual')}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <MapPin className="w-4 h-4" aria-hidden="true" />
                    <span>Enter Building &amp; Floor Manually</span>
                  </button>

                  <ol className="divide-y divide-[#E6E2D9] border-t border-b border-[#E6E2D9] text-sm">
                    <li className="py-3 flex items-start gap-3">
                      <span className="font-mono text-xs text-[#B91C1C] mt-0.5 tabular-nums">01.</span>
                      <div className="space-y-0.5">
                        <div className="font-medium text-[#14171A]">Corner location decoded</div>
                        <div className="text-xs text-[#525862]">
                          Building, floor level, corner wing, and nearest stairwell lock automatically.
                        </div>
                      </div>
                    </li>
                    <li className="py-3 flex items-start gap-3">
                      <span className="font-mono text-xs text-[#B91C1C] mt-0.5 tabular-nums">02.</span>
                      <div className="space-y-0.5">
                        <div className="font-medium text-[#14171A]">QRF Command pinged immediately</div>
                        <div className="text-xs text-[#525862]">
                          Main Gate QRF receives the alert live and splits open your exact 3D floor.
                        </div>
                      </div>
                    </li>
                  </ol>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={onOpenQrPlacards}
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#14171A] hover:bg-[#2A3038] text-white text-xs font-medium transition-colors cursor-pointer"
                    >
                      <QrCode className="w-4 h-4" aria-hidden="true" />
                      <span>Open Printable Floor QR Placards</span>
                    </button>

                    <a
                      href="tel:+918046199000"
                      className="btn-tactile w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-[#CCC7BC] bg-white hover:bg-[#EFECE6] text-xs font-medium text-[#14171A]"
                    >
                      <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Call Campus Security Desk Directly</span>
                    </a>
                  </div>
                </aside>
                  </motion.div>
                ) : (
                  /* TAB 2: Camera-Free Manual Location & One-Tap SOS Form */
                  <motion.div
                    key="client-tab-manual"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={PANEL_TRANSITION}
                    className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start"
                    data-testid="manual-sos-form"
                  >
                {/* Left Column: Manual Building / Floor / Corner Selector + Live 2D Schematic */}
                <section className="lg:col-span-5 bg-white border border-[#DDD9D0] rounded-lg p-5 sm:p-6 space-y-5">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#14171A]">
                      <MapPin className="w-3.5 h-3.5 text-[#B91C1C]" aria-hidden="true" />
                      <span>Manual Location Fallback</span>
                    </span>
                    <h1
                      className="text-2xl font-semibold tracking-tight text-[#14171A]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {manualBeacon.buildingName}
                    </h1>
                    <p className="text-sm text-[#3F454E]">
                      <span>{manualBeacon.floorName}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-medium text-[#14171A]">{manualBeacon.sideLabel}</span>
                    </p>
                    <p className="text-xs text-[#525862] font-mono tabular-nums">
                      Code {manualBeacon.id} · {manualRoute.distanceMeters}m from QRF HQ · Est. ~
                      {formatEta(manualRoute.etaSeconds)}
                    </p>
                  </div>

                  {/* Building / Floor / Corner Controls */}
                  <div className="pt-4 border-t border-[#E6E2D9] space-y-3.5">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="manual-building-select"
                        className="block text-xs font-medium text-[#525862]"
                      >
                        Building
                      </label>
                      <select
                        id="manual-building-select"
                        value={manualBeacon.buildingId}
                        onChange={(e) =>
                          handleManualBuildingChange(e.target.value as DissectableBuildingId)
                        }
                        className="w-full min-h-[44px] px-3 rounded-md border border-[#CCC7BC] bg-[#F7F6F3] text-sm text-[#14171A] focus:outline-2 focus:outline-[#B91C1C]"
                      >
                        {DISSECTABLE_BUILDING_IDS.map((bId) => (
                          <option key={bId} value={bId}>
                            {DISSECTABLE_BUILDINGS[bId].displayName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <span className="block text-xs font-medium text-[#525862]">Floor</span>
                        <div className="flex flex-wrap gap-1.5">
                          {manualBuildingSpec.floors.map((fl) => (
                            <button
                              key={fl.code}
                              type="button"
                              onClick={() => handleManualFloorChange(fl.index)}
                              className={`min-h-[38px] px-2.5 text-xs font-mono font-medium rounded-md border transition-colors cursor-pointer ${
                                fl.index === manualBeacon.floorIndex
                                  ? 'bg-[#14171A] text-white border-[#14171A]'
                                  : 'bg-white text-[#3F454E] border-[#CCC7BC] hover:bg-[#EFECE6]'
                              }`}
                            >
                              {fl.code}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <span className="block text-xs font-medium text-[#525862]">Corner / Side</span>
                        <div className="flex flex-wrap gap-1.5">
                          {manualFloorBeacons.map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => setManualBeacon(b)}
                              className={`min-h-[38px] px-2.5 text-xs font-mono font-medium rounded-md border transition-colors cursor-pointer ${
                                b.id === manualBeacon.id
                                  ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                                  : 'bg-white text-[#3F454E] border-[#CCC7BC] hover:bg-[#EFECE6]'
                              }`}
                            >
                              {b.sideCode}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <FloorCornerSchematic beacon={manualBeacon} captionPrefix="Selected location" />
                </section>

                {/* Right Column: Emergency Type Picker + Optional Note + One-Tap SOS */}
                <section className="lg:col-span-7 bg-white border border-[#DDD9D0] rounded-lg p-5 sm:p-6 space-y-6">
                  <div className="space-y-1">
                    <h2
                      className="text-xl font-semibold text-[#14171A]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      1. Select emergency type
                    </h2>
                    <p className="text-sm text-[#525862]">
                      Quick Reaction Force officers at Main Gate receive your selected floor and
                      corner immediately.
                    </p>
                  </div>

                  <div
                    role="radiogroup"
                    aria-label="Emergency type"
                    className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                  >
                    {EMERGENCY_CATEGORIES.map((cat) => {
                      const active = manualCategory === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setManualCategory(cat.id)}
                          className={`min-h-[72px] p-4 rounded-md border text-left transition-colors cursor-pointer flex items-start gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C] ${
                            active
                              ? 'bg-[#FEF2F2] border-[#B91C1C] text-[#14171A]'
                              : 'bg-[#F7F6F3] border-[#DDD9D0] text-[#14171A] hover:bg-[#EFECE6]'
                          }`}
                        >
                          <span
                            className={`mt-0.5 shrink-0 ${
                              active ? 'text-[#B91C1C]' : 'text-[#525862]'
                            }`}
                          >
                            <CategoryIcon category={cat.id} />
                          </span>
                          <span className="space-y-0.5">
                            <span className="block text-sm font-semibold">{cat.label}</span>
                            <span className="block text-xs text-[#525862] leading-snug">
                              {cat.description}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="manual-sos-note" className="font-medium text-[#14171A]">
                        2. Optional room or situation note
                      </label>
                      <span className="font-mono text-[#636A73] tabular-nums">
                        {manualNote.length}/280
                      </span>
                    </div>
                    <textarea
                      id="manual-sos-note"
                      rows={2}
                      maxLength={280}
                      value={manualNote}
                      onChange={(e) => setManualNote(e.target.value)}
                      placeholder="Example: Student fainted outside Robotics Lab 304, conscious"
                      className="w-full px-3.5 py-2.5 text-sm text-[#14171A] placeholder:text-[#848B94] bg-[#F7F6F3] border border-[#CCC7BC] rounded-md focus:bg-white focus:outline-2 focus:outline-[#B91C1C]"
                    />
                  </div>

                  <div className="pt-1 space-y-3">
                    <button
                      type="button"
                      disabled={submittingManual}
                      onClick={handleSubmitManualSos}
                      data-testid="manual-send-sos-btn"
                      className="w-full min-h-[56px] px-5 py-3.5 rounded-md bg-[#B91C1C] hover:bg-[#991B1B] active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-base transition-all cursor-pointer flex items-center justify-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C]"
                    >
                      <ShieldAlert className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>
                        {submittingManual
                          ? 'Sending SOS to QRF HQ...'
                          : `Send ${manualCategoryMeta.shortLabel} SOS (${manualBeacon.id})`}
                      </span>
                    </button>

                    <p className="text-xs text-[#525862] text-center">
                      No camera required. Alerts Main Gate QRF HQ directly with location{' '}
                      <span className="font-mono text-[#14171A]">{manualBeacon.id}</span>.
                    </p>
                  </div>
                </section>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          ) : (
            /* ACTIVE TRACKER VIEW: Auto-Pinged from QR OR Submitted Manually */
            <motion.div
              key={`client-tracker-${activeAlertBeacon.id}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={PANEL_TRANSITION}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start"
            >
            {/* Left Column (5 cols): Verified Location + Zero-3D 2D Corner Schematic */}
            <section className="lg:col-span-5 bg-white border border-[#DDD9D0] rounded-lg p-5 sm:p-6 space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-[#525862]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#14171A]">
                    <MapPin className="w-3.5 h-3.5 text-[#B91C1C]" aria-hidden="true" />
                    <span>{scannedBeacon ? 'Verified QR Beacon' : 'Reported Location'}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleResetToEntry(scannedBeacon ? 'qr' : 'manual')}
                    className="text-[#525862] hover:text-[#14171A] underline underline-offset-4 cursor-pointer"
                  >
                    {scannedBeacon ? 'Scan another QR' : 'New report'}
                  </button>
                </div>

                <h1
                  className="text-2xl font-semibold tracking-tight text-[#14171A]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {activeAlertBeacon.buildingName}
                </h1>

                <p className="text-sm text-[#3F454E]">
                  <span>{activeAlertBeacon.floorName}</span>
                  <span aria-hidden="true"> · </span>
                  <span className="font-medium text-[#14171A]">{activeAlertBeacon.sideLabel}</span>
                </p>

                {activeRoute && (
                  <p className="text-xs text-[#525862] font-mono tabular-nums">
                    Code {activeAlertBeacon.id} · {activeRoute.distanceMeters}m from QRF HQ · Est. ~
                    {formatEta(activeRoute.etaSeconds)}
                  </p>
                )}
              </div>

              <FloorCornerSchematic
                beacon={activeAlertBeacon}
                captionPrefix={scannedBeacon ? 'Scanned location' : 'Reported location'}
              />
            </section>

            {/* Right Column (7 cols): Live QRF Response & ETA Tracker */}
            <section className="lg:col-span-7 bg-white border border-[#DDD9D0] rounded-lg p-5 sm:p-6">
              {trackedPing && (
                <div className="space-y-5" data-testid="client-live-tracker">
                  <div
                    className={`p-4 rounded-md border flex flex-wrap items-center justify-between gap-3 ${
                      trackedPing.status === 'resolved'
                        ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#14532D]'
                        : trackedPing.status === 'cancelled'
                          ? 'bg-[#F3F4F6] border-[#D1D5DB] text-[#374151]'
                          : trackedPing.status === 'dispatched'
                            ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#78350F]'
                            : 'bg-[#FEF2F2] border-[#FECACA] text-[#7F1D1D]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {trackedPing.status === 'resolved' ? (
                        <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Shield className="w-5 h-5 shrink-0" aria-hidden="true" />
                      )}
                      <div>
                        <div className="text-sm font-semibold">
                          {trackedPing.status === 'incoming' &&
                            (scannedBeacon ? 'SOS Auto-Sent to QRF HQ' : 'SOS Received at QRF HQ')}
                          {trackedPing.status === 'dispatched' && 'QRF Unit Dispatched — En Route'}
                          {trackedPing.status === 'resolved' && 'Emergency Marked Resolved'}
                          {trackedPing.status === 'cancelled' && 'Alert Cancelled by Requester'}
                        </div>
                        <div className="text-xs opacity-90">
                          {activeCategoryMeta.label} · Ticket{' '}
                          <span className="font-mono">{trackedPing.pingId}</span>
                        </div>
                      </div>
                    </div>

                    {(trackedPing.status === 'incoming' || trackedPing.status === 'dispatched') && (
                      <div className="text-right">
                        <div className="text-xs opacity-80">Estimated Arrival</div>
                        <div className="text-xl font-semibold font-mono tabular-nums">
                          ~{formatEta(remainingEtaSeconds)}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Optional 1-Tap Live Emergency Type Tagging */}
                  {trackedPing.status !== 'resolved' && trackedPing.status !== 'cancelled' && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#14171A]">
                          Optional: Specify emergency type (updates QRF live)
                        </span>
                        {categorySavedToast && (
                          <span className="font-mono text-[#15803D]">Updated QRF</span>
                        )}
                      </div>

                      <div
                        role="radiogroup"
                        aria-label="Refine emergency type"
                        className="grid grid-cols-2 gap-2.5"
                      >
                        {EMERGENCY_CATEGORIES.map((cat) => {
                          const active = trackedPing.category === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              data-testid={`client-category-${cat.id}`}
                              onClick={() => handleSelectCategory(cat.id)}
                              className={`min-h-[54px] px-3 py-2.5 rounded-md border text-left transition-colors cursor-pointer flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C] ${
                                active
                                  ? 'bg-[#FEF2F2] border-[#B91C1C] text-[#14171A]'
                                  : 'bg-[#F7F6F3] border-[#DDD9D0] text-[#14171A] hover:bg-[#EFECE6]'
                              }`}
                            >
                              <span
                                className={`shrink-0 ${
                                  active ? 'text-[#B91C1C]' : 'text-[#525862]'
                                }`}
                              >
                                <CategoryIcon category={cat.id} />
                              </span>
                              <span className="text-xs sm:text-sm font-semibold leading-tight">
                                {cat.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 3-Step Live Response Progression */}
                  <ol className="divide-y divide-[#E6E2D9] border-t border-b border-[#E6E2D9]">
                    {[
                      {
                        step: '01',
                        title: scannedBeacon
                          ? 'QR auto-ping received at Main Gate HQ'
                          : 'SOS alert received at Main Gate HQ',
                        detail: `Location locked to ${trackedPing.buildingName} · ${trackedPing.floorName} · ${trackedPing.sideLabel}`,
                        done: true,
                      },
                      {
                        step: '02',
                        title: 'Quick Reaction Force dispatched',
                        detail:
                          trackedPing.status === 'dispatched' || trackedPing.status === 'resolved'
                            ? `Responders en route (${trackedPing.distanceMeters}m) via ${trackedPing.nearestAccess}`
                            : 'Dispatch officer viewing your 3D floor cutaway and assigning nearest unit',
                        done:
                          trackedPing.status === 'dispatched' || trackedPing.status === 'resolved',
                      },
                      {
                        step: '03',
                        title: 'Responder on site & resolved',
                        detail:
                          trackedPing.status === 'resolved'
                            ? 'Incident closed by QRF Command'
                            : 'Waiting for QRF arrival at your floor corner',
                        done: trackedPing.status === 'resolved',
                      },
                    ].map((row) => (
                      <li key={row.step} className="py-3 flex items-start gap-3">
                        <span
                          className={`font-mono text-xs mt-0.5 tabular-nums ${
                            row.done ? 'text-[#15803D] font-semibold' : 'text-[#848B94]'
                          }`}
                        >
                          {row.done ? 'DONE' : row.step}
                        </span>
                        <div className="space-y-0.5">
                          <div
                            className={`text-sm font-medium ${
                              row.done ? 'text-[#14171A]' : 'text-[#525862]'
                            }`}
                          >
                            {row.title}
                          </div>
                          <div className="text-xs text-[#525862]">{row.detail}</div>
                        </div>
                      </li>
                    ))}
                  </ol>

                  {trackedPing.status !== 'resolved' && trackedPing.status !== 'cancelled' && (
                    <div className="p-3.5 rounded-md bg-[#F7F6F3] border border-[#DDD9D0] space-y-1">
                      <div className="text-xs font-semibold text-[#14171A]">
                        While QRF is en route
                      </div>
                      <p className="text-sm text-[#3F454E] leading-relaxed">
                        {activeCategoryMeta.guidance}
                      </p>
                    </div>
                  )}

                  {trackedPing.status !== 'resolved' && trackedPing.status !== 'cancelled' && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="live-note-edit"
                        className="block text-xs font-medium text-[#525862]"
                      >
                        Optional room or situation note for responding officers
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          id="live-note-edit"
                          type="text"
                          maxLength={280}
                          value={editNoteDraft}
                          onChange={(e) => setEditNoteDraft(e.target.value)}
                          placeholder="Example: Outside Lab 304, student fainted"
                          className="flex-1 min-h-[44px] px-3.5 rounded-md border border-[#CCC7BC] bg-[#F7F6F3] text-sm text-[#14171A] placeholder:text-[#848B94] focus:bg-white focus:outline-2 focus:outline-[#B91C1C]"
                        />
                        <button
                          type="button"
                          onClick={handleSaveNoteUpdate}
                          className="min-h-[44px] px-4 rounded-md bg-[#14171A] hover:bg-[#2A3038] text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {noteSavedToast ? 'Note Sent' : 'Send Update'}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E2D9]">
                    <div className="flex flex-wrap items-center gap-2.5">
                      {trackedPing.status !== 'resolved' && trackedPing.status !== 'cancelled' ? (
                        <button
                          type="button"
                          onClick={handleCancelActivePing}
                          className="min-h-[44px] px-4 py-2 rounded-md border border-[#CCC7BC] bg-white hover:bg-[#EFECE6] text-xs font-medium text-[#14171A] whitespace-nowrap cursor-pointer"
                        >
                          False Alarm · Cancel Alert
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleResetToEntry('qr')}
                          className="min-h-[44px] px-4 py-2 rounded-md bg-[#B91C1C] hover:bg-[#991B1B] text-xs font-medium text-white whitespace-nowrap cursor-pointer"
                        >
                          Send Another Alert
                        </button>
                      )}

                      <a
                        href="tel:+918046199000"
                        className="btn-tactile min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-[#CCC7BC] bg-white hover:bg-[#EFECE6] text-xs font-medium text-[#14171A] whitespace-nowrap"
                      >
                        <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Call Security Desk</span>
                      </a>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenQrfDemo(activeAlertBeacon.buildingId)}
                      className="min-h-[44px] text-xs font-medium text-[#B91C1C] hover:text-[#991B1B] underline underline-offset-4 whitespace-nowrap cursor-pointer"
                    >
                      See this alert in QRF 3D Command
                    </button>
                  </div>
                </div>
              )}
            </section>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
