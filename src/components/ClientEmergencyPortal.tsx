import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Flame,
  MapPin,
  Phone,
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

export interface ClientEmergencyPortalProps {
  initialBeacon: QRBeacon;
  /** True when user arrived directly from scanning a QR code URL (?qr=...) */
  isQrScannedEntry: boolean;
  pings: EmergencyPing[];
  onSubmitEmergency: (ping: EmergencyPing) => Promise<void>;
  onUpdateNote: (pingId: string, note: string) => Promise<void>;
  onCancelPing: (pingId: string) => Promise<void>;
  onChangeBeacon: (beacon: QRBeacon) => void;
  onBackToPortal: () => void;
  onOpenQrfDemo: (buildingId: DissectableBuildingId) => void;
}

function CategoryIcon({ category }: { category: EmergencyCategory }) {
  switch (category) {
    case 'medical':
      return <Activity className="w-5 h-5" aria-hidden="true" />;
    case 'security':
      return <ShieldAlert className="w-5 h-5" aria-hidden="true" />;
    case 'fire':
      return <Flame className="w-5 h-5" aria-hidden="true" />;
    case 'safety':
      return <UserCheck className="w-5 h-5" aria-hidden="true" />;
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

/** Lightweight zero-3D SVG floor plan schematic pinpointing the scanned corner & stairwell */
function FloorCornerSchematic({ beacon }: { beacon: QRBeacon }) {
  const floorBeacons = getBeaconsForFloor(beacon.buildingId, beacon.floorIndex);

  return (
    <div className="bg-[#F7F6F3] border border-[#DDD9D0] rounded-md p-3.5 sm:p-4">
      <div className="flex items-center justify-between gap-2 text-xs text-[#525862] mb-2.5">
        <span className="font-medium text-[#B91C1C]">
          You are here · {beacon.sideCode} corner
        </span>
        <span className="font-mono tabular-nums">N ↑</span>
      </div>

      <svg
        viewBox="-10 -8 120 118"
        className="w-full max-w-[184px] sm:max-w-[228px] mx-auto block"
        role="img"
        aria-label={`Floor plan showing ${beacon.sideLabel} on ${beacon.floorName} of ${beacon.buildingName}`}
      >
        {/* Subtle architectural frame */}
        <rect x="6" y="6" width="88" height="88" rx="2" fill="#FFFFFF" stroke="#DDD9D0" strokeWidth="0.9" />

        {/* Architectural building outline tailored per structure */}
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

        {/* All 4 corner QR nodes with non-overlapping outer margin labels */}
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
                  <line
                    x1={c.x - 11.5}
                    y1={c.y}
                    x2={c.x - 6}
                    y2={c.y}
                    stroke="#B91C1C"
                    strokeWidth="0.8"
                  />
                  <line
                    x1={c.x + 6}
                    y1={c.y}
                    x2={c.x + 11.5}
                    y2={c.y}
                    stroke="#B91C1C"
                    strokeWidth="0.8"
                  />
                  <line
                    x1={c.x}
                    y1={c.y - 11.5}
                    x2={c.x}
                    y2={c.y - 6}
                    stroke="#B91C1C"
                    strokeWidth="0.8"
                  />
                  <line
                    x1={c.x}
                    y1={c.y + 6}
                    x2={c.x}
                    y2={c.y + 11.5}
                    stroke="#B91C1C"
                    strokeWidth="0.8"
                  />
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
  initialBeacon,
  isQrScannedEntry,
  pings,
  onSubmitEmergency,
  onUpdateNote,
  onCancelPing,
  onChangeBeacon,
  onBackToPortal,
  onOpenQrfDemo,
}: ClientEmergencyPortalProps) {
  const [selectedCategory, setSelectedCategory] = useState<EmergencyCategory>('medical');
  const [noteInput, setNoteInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [trackedPingId, setTrackedPingId] = useState<string | null>(null);
  const [editNoteDraft, setEditNoteDraft] = useState('');
  const [noteSavedToast, setNoteSavedToast] = useState(false);
  const [showLocationPicker, setShowLocationPicker] = useState(!isQrScannedEntry);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const route = useMemo(() => computeQRFRoute(initialBeacon), [initialBeacon]);
  const buildingSpec = DISSECTABLE_BUILDINGS[initialBeacon.buildingId];
  const floorBeacons = useMemo(
    () => getBeaconsForFloor(initialBeacon.buildingId, initialBeacon.floorIndex),
    [initialBeacon],
  );

  // Locate the tracked ping in the live synced feed
  const trackedPing = useMemo(
    () => (trackedPingId ? pings.find((p) => p.pingId === trackedPingId) ?? null : null),
    [pings, trackedPingId],
  );

  // Live 1-second ETA countdown tick once QRF is dispatched
  useEffect(() => {
    if (!trackedPing || trackedPing.status !== 'dispatched') return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [trackedPing]);

  const remainingEtaSeconds = useMemo(() => {
    if (!trackedPing) return route.etaSeconds;
    if (trackedPing.status === 'resolved') return 0;
    if (trackedPing.status === 'dispatched') {
      const startMs = Date.parse(trackedPing.dispatchedAtIso ?? trackedPing.timestampIso);
      if (Number.isFinite(startMs)) {
        const elapsed = Math.max(0, Math.floor((nowMs - startMs) / 1000));
        return Math.max(10, trackedPing.etaSeconds - elapsed);
      }
    }
    return trackedPing.etaSeconds;
  }, [trackedPing, route.etaSeconds, nowMs]);

  const handleSendSos = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const catMeta = getEmergencyCategoryMeta(selectedCategory);
      const finalNote =
        noteInput.trim() || `${catMeta.label} reported at ${initialBeacon.sideLabel}`;
      const newPing = createEmergencyPing(
        initialBeacon,
        isQrScannedEntry ? 'deep-link' : 'client-sos',
        finalNote,
        selectedCategory,
      );
      setTrackedPingId(newPing.pingId);
      setEditNoteDraft(newPing.note);
      await onSubmitEmergency(newPing);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveNoteUpdate = async () => {
    if (!trackedPing || !editNoteDraft.trim()) return;
    await onUpdateNote(trackedPing.pingId, editNoteDraft);
    setNoteSavedToast(true);
    window.setTimeout(() => setNoteSavedToast(false), 2400);
  };

  const handleSelectBuilding = (bId: DissectableBuildingId) => {
    const spec = DISSECTABLE_BUILDINGS[bId];
    const targetFloor = Math.min(initialBeacon.floorIndex, spec.floors.length - 1);
    const nextBeacons = getBeaconsForFloor(bId, targetFloor);
    if (nextBeacons[0]) onChangeBeacon(nextBeacons[0]);
  };

  const handleSelectFloor = (fIdx: number) => {
    const nextBeacons = getBeaconsForFloor(initialBeacon.buildingId, fIdx);
    const sameCorner = nextBeacons.find((b) => b.sideCode === initialBeacon.sideCode);
    if (sameCorner ?? nextBeacons[0]) {
      onChangeBeacon(sameCorner ?? nextBeacons[0]);
    }
  };

  const activeCategoryMeta = getEmergencyCategoryMeta(
    trackedPing?.category ?? selectedCategory,
  );

  return (
    <div
      className="min-h-screen bg-[#F7F6F3] text-[#14171A] flex flex-col"
      data-client-beacon={initialBeacon.id}
      data-client-status={trackedPing?.status ?? 'ready'}
    >
      {/* Compact 52px Mobile-Safe Top App Bar (<= 15% mobile sticky cap) */}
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
            {initialBeacon.id}
          </span>
        </div>
      </header>

      {/* Main Content: Single column on mobile, balanced 12-col architectural split on desktop */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Column (5 cols): Verified Scanned Location + Zero-3D 2D Corner Schematic */}
          <section className="lg:col-span-5 bg-white border border-[#DDD9D0] rounded-lg p-5 sm:p-6 space-y-5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs text-[#525862]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#14171A]">
                  <MapPin className="w-3.5 h-3.5 text-[#B91C1C]" aria-hidden="true" />
                  <span>{isQrScannedEntry ? 'Verified QR Location' : 'Selected QR Corner'}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowLocationPicker((prev) => !prev)}
                  className="text-[#525862] hover:text-[#14171A] underline underline-offset-4 cursor-pointer"
                >
                  {showLocationPicker ? 'Hide picker' : 'Change corner'}
                </button>
              </div>

              <h1
                className="text-2xl font-semibold tracking-tight text-[#14171A]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {initialBeacon.buildingName}
              </h1>

              <p className="text-sm text-[#3F454E]">
                <span>{initialBeacon.floorName}</span>
                <span aria-hidden="true"> · </span>
                <span className="font-medium text-[#14171A]">{initialBeacon.sideLabel}</span>
              </p>

              <p className="text-xs text-[#525862] font-mono tabular-nums">
                Code {initialBeacon.id} · {route.distanceMeters}m from QRF HQ · Est. ~
                {formatEta(route.etaSeconds)}
              </p>
            </div>

            {/* Optional Test Scan Corner Switcher (cleanly tucked when arriving via real QR scan) */}
            {showLocationPicker && !trackedPing && (
              <div className="pt-4 border-t border-[#E6E2D9] space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="client-building-select"
                    className="block text-xs font-medium text-[#525862]"
                  >
                    Building
                  </label>
                  <select
                    id="client-building-select"
                    value={initialBeacon.buildingId}
                    onChange={(e) =>
                      handleSelectBuilding(e.target.value as DissectableBuildingId)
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
                      {buildingSpec.floors.map((fl) => (
                        <button
                          key={fl.code}
                          type="button"
                          onClick={() => handleSelectFloor(fl.index)}
                          className={`min-h-[38px] px-2.5 text-xs font-mono font-medium rounded-md border transition-colors cursor-pointer ${
                            fl.index === initialBeacon.floorIndex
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
                    <span className="block text-xs font-medium text-[#525862]">Corner QR</span>
                    <div className="flex flex-wrap gap-1.5">
                      {floorBeacons.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => onChangeBeacon(b)}
                          className={`min-h-[38px] px-2.5 text-xs font-mono font-medium rounded-md border transition-colors cursor-pointer ${
                            b.id === initialBeacon.id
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
            )}

            <FloorCornerSchematic beacon={initialBeacon} />
          </section>

          {/* Right Column (7 cols): Emergency Type Picker & SOS CTA OR Live QRF Response Tracker */}
          <section className="lg:col-span-7 bg-white border border-[#DDD9D0] rounded-lg p-5 sm:p-6">
            {!trackedPing ? (
              <div className="space-y-6">
                <div className="space-y-1">
                  <h2
                    className="text-xl font-semibold text-[#14171A]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    1. Select emergency type
                  </h2>
                  <p className="text-sm text-[#525862]">
                    Quick Reaction Force officers at Main Gate receive your exact floor and corner
                    immediately.
                  </p>
                </div>

                {/* 2x2 Tactile Category Picker (>= 68px touch height) */}
                <div
                  role="radiogroup"
                  aria-label="Emergency type"
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                >
                  {EMERGENCY_CATEGORIES.map((cat) => {
                    const active = selectedCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`min-h-[76px] p-4 rounded-md border text-left transition-colors cursor-pointer flex items-start gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C] ${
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

                {/* Optional Brief Context Note */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="sos-note-input" className="font-medium text-[#14171A]">
                      2. Optional room or situation note
                    </label>
                    <span className="font-mono text-[#636A73] tabular-nums">
                      {noteInput.length}/280
                    </span>
                  </div>
                  <textarea
                    id="sos-note-input"
                    rows={2}
                    maxLength={280}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Example: Student fainted outside Robotics Lab 304, conscious"
                    className="w-full px-3.5 py-2.5 text-sm text-[#14171A] placeholder:text-[#848B94] bg-[#F7F6F3] border border-[#CCC7BC] rounded-md focus:bg-white focus:outline-2 focus:outline-[#B91C1C]"
                  />
                </div>

                {/* Primary Thumb-Reach SOS CTA */}
                <div className="pt-2 space-y-3">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSendSos}
                    data-testid="client-send-sos-btn"
                    className="w-full min-h-[56px] px-5 py-3.5 rounded-md bg-[#B91C1C] hover:bg-[#991B1B] active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-base transition-all cursor-pointer flex items-center justify-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C]"
                  >
                    <ShieldAlert className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span>
                      {submitting
                        ? 'Sending SOS to QRF HQ...'
                        : `Send ${activeCategoryMeta.shortLabel} SOS to QRF`}
                    </span>
                  </button>

                  <p className="text-xs text-[#525862] text-center">
                    Alerts Main Gate QRF HQ directly with your verified beacon{' '}
                    <span className="font-mono text-[#14171A]">{initialBeacon.id}</span>. No 3D map
                    download required.
                  </p>
                </div>
              </div>
            ) : (
              /* Live QRF Response & ETA Tracker */
              <div className="space-y-6" data-testid="client-live-tracker">
                {/* Explicit Status Banner (Color + Text + Icon) */}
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
                        {trackedPing.status === 'incoming' && 'SOS Received at QRF HQ'}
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

                {/* 3-Step Live Response Progression */}
                <ol className="divide-y divide-[#E6E2D9] border-t border-b border-[#E6E2D9]">
                  {[
                    {
                      step: '01',
                      title: 'Alert received at Main Gate HQ',
                      detail: `Location locked to ${trackedPing.buildingName} · ${trackedPing.floorName} · ${trackedPing.sideLabel}`,
                      done: true,
                    },
                    {
                      step: '02',
                      title: 'Quick Reaction Force dispatched',
                      detail:
                        trackedPing.status === 'dispatched' || trackedPing.status === 'resolved'
                          ? `Responders en route (${trackedPing.distanceMeters}m) via ${trackedPing.nearestAccess}`
                          : 'Dispatch officer reviewing alert and assigning nearest campus unit',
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
                    <li key={row.step} className="py-3.5 flex items-start gap-3">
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

                {/* Calm Guidance While Waiting */}
                {trackedPing.status !== 'resolved' && trackedPing.status !== 'cancelled' && (
                  <div className="p-4 rounded-md bg-[#F7F6F3] border border-[#DDD9D0] space-y-1">
                    <div className="text-xs font-semibold text-[#14171A]">While QRF is en route</div>
                    <p className="text-sm text-[#3F454E] leading-relaxed">
                      {activeCategoryMeta.guidance}
                    </p>
                  </div>
                )}

                {/* Live Note Update (while active) */}
                {trackedPing.status !== 'resolved' && trackedPing.status !== 'cancelled' && (
                  <div className="space-y-2">
                    <label htmlFor="live-note-edit" className="block text-xs font-medium text-[#525862]">
                      Update details for responding officers
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        id="live-note-edit"
                        type="text"
                        maxLength={280}
                        value={editNoteDraft}
                        onChange={(e) => setEditNoteDraft(e.target.value)}
                        className="flex-1 min-h-[44px] px-3.5 rounded-md border border-[#CCC7BC] bg-[#F7F6F3] text-sm text-[#14171A] focus:bg-white focus:outline-2 focus:outline-[#B91C1C]"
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

                {/* Secondary Actions */}
                <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E2D9]">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {trackedPing.status !== 'resolved' && trackedPing.status !== 'cancelled' ? (
                      <button
                        type="button"
                        onClick={() => onCancelPing(trackedPing.pingId)}
                        className="min-h-[44px] px-4 py-2 rounded-md border border-[#CCC7BC] bg-white hover:bg-[#EFECE6] text-xs font-medium text-[#14171A] whitespace-nowrap cursor-pointer"
                      >
                        Mark Safe &amp; Cancel
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setTrackedPingId(null);
                          setNoteInput('');
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-md bg-[#B91C1C] hover:bg-[#991B1B] text-xs font-medium text-white whitespace-nowrap cursor-pointer"
                      >
                        Send Another Alert
                      </button>
                    )}

                    <a
                      href="tel:+918046199000"
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-[#CCC7BC] bg-white hover:bg-[#EFECE6] text-xs font-medium text-[#14171A] whitespace-nowrap"
                    >
                      <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Call Security Desk</span>
                    </a>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenQrfDemo(initialBeacon.buildingId)}
                    className="min-h-[44px] text-xs font-medium text-[#B91C1C] hover:text-[#991B1B] underline underline-offset-4 whitespace-nowrap cursor-pointer"
                  >
                    See this alert in QRF 3D Command
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

/** Resolve initial beacon safely when opening Client SOS without a QR param */
export function resolveDefaultClientBeacon(qrBeacon: QRBeacon | null): QRBeacon {
  return qrBeacon ?? getQRBeaconById('ENG-3F-NW')!;
}
