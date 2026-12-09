import { AnimatePresence, motion } from 'motion/react';
import { PANEL_TRANSITION } from '../motion/transitions';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  Layers,
  LogOut,
  QrCode,
  Radio,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Sun,
  X,
} from 'lucide-react';
import {
  CAMPUS_LANDMARKS,
  LIGHTING_PRESETS,
  VIEW_MODES,
  type CampusLandmark,
  type LandmarkId,
  type LightingPresetId,
  type ViewModeId,
} from '../campus/campusData';
import {
  DISSECTABLE_BUILDINGS,
  formatEta,
  getBeaconsForFloor,
  getEmergencyCategoryMeta,
  isDissectableBuilding,
  type DissectableBuildingId,
  type EmergencyPing,
  type FloorDissectionState,
  type QRBeacon,
} from '../campus/qrDispatch';

interface CampusHUDProps {
  selectedLandmark: CampusLandmark;
  hoveredId: LandmarkId | null;
  lighting: LightingPresetId;
  viewMode: ViewModeId;
  showLabels: boolean;
  hudCollapsed: boolean;
  dissection: FloorDissectionState;
  visibleQrBeacons: QRBeacon[];
  activePing: EmergencyPing | null;
  unresolvedPingCount: number;
  onSelectLandmark: (id: LandmarkId) => void;
  onStepLandmark: (dir: 1 | -1) => void;
  onChangeLighting: (preset: LightingPresetId) => void;
  onChangeViewMode: (mode: ViewModeId) => void;
  onToggleLabels: () => void;
  onToggleHud: () => void;
  onResetOverview: () => void;
  onSetFloorDissection: (
    buildingId: DissectableBuildingId,
    mode: FloorDissectionState['mode'],
    floorIndex: number,
  ) => void;
  onOpenQrModal: (buildingId: DissectableBuildingId, floorIndex: number) => void;
  onOpenDispatchConsole: () => void;
  onTriggerBeaconPing: (beacon: QRBeacon, source: EmergencyPing['source']) => void;
  onFocusActivePing: () => void;
  onDispatchPing: (pingId: string) => void;
  onResolvePing: (pingId: string) => void;
  onBackToPortal: () => void;
  onOpenClientSos: () => void;
  onSignOut: () => void;
  registerLabelRef: (id: LandmarkId, el: HTMLElement | null) => void;
  registerQrBeaconRef: (beaconId: string, el: HTMLElement | null) => void;
  registerCompassRef: (el: HTMLElement | null) => void;
}

const LIGHTING_ORDER: LightingPresetId[] = ['morning', 'noon', 'golden', 'dusk'];

export function CampusHUD({
  selectedLandmark,
  hoveredId,
  lighting,
  viewMode,
  showLabels,
  hudCollapsed,
  dissection,
  visibleQrBeacons,
  activePing,
  unresolvedPingCount,
  onSelectLandmark,
  onStepLandmark,
  onChangeLighting,
  onChangeViewMode,
  onToggleLabels,
  onToggleHud,
  onResetOverview,
  onSetFloorDissection,
  onOpenQrModal,
  onOpenDispatchConsole,
  onTriggerBeaconPing,
  onFocusActivePing,
  onDispatchPing,
  onResolvePing,
  onBackToPortal,
  onOpenClientSos,
  onSignOut,
  registerLabelRef,
  registerQrBeaconRef,
  registerCompassRef,
}: CampusHUDProps) {
  const isBuildingFocused =
    selectedLandmark.id !== 'overview' && selectedLandmark.id !== 'map-view';
  const activeLighting = LIGHTING_PRESETS[lighting];

  const dissectableId = isDissectableBuilding(selectedLandmark.id)
    ? selectedLandmark.id
    : null;
  const dissectSpec = dissectableId ? DISSECTABLE_BUILDINGS[dissectableId] : null;
  const isThisBuildingDissected =
    dissectableId !== null && dissection.buildingId === dissectableId;
  const currentFloorIdx = isThisBuildingDissected
    ? Math.min(dissection.activeFloorIndex, (dissectSpec?.floors.length ?? 1) - 1)
    : 0;
  const currentFloorSpec = dissectSpec ? dissectSpec.floors[currentFloorIdx] : null;
  const currentFloorBeacons = dissectableId
    ? getBeaconsForFloor(dissectableId, currentFloorIdx)
    : [];

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Top-left architectural identity block + Portal return + live North compass + QRF Dispatch trigger */}
      <header className="pointer-events-auto absolute top-4 left-4 sm:top-5 sm:left-6 max-w-[calc(100vw-2rem)] flex items-stretch gap-2">
        <button
          type="button"
          onClick={onBackToPortal}
          aria-label="Return to Alliance Safety Portal"
          title="Return to Safety Portal"
          className="px-3 rounded-lg border border-white/12 text-slate-200 hover:border-white/35 hover:text-white shadow-lg inline-flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          style={{ backgroundColor: 'rgba(14, 19, 24, 0.88)' }}
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Portal</span>
        </button>

        <div
          className="px-4 py-2.5 rounded-lg border border-white/12 shadow-lg"
          style={{ backgroundColor: 'rgba(14, 19, 24, 0.88)' }}
        >
          <h1
            className="text-base sm:text-lg font-semibold tracking-tight text-slate-50 leading-tight whitespace-nowrap"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Alliance QRF Command
          </h1>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-300 leading-snug">
            <span>Central Campus</span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span>Anekal, Bengaluru</span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span className="font-mono tabular-nums text-slate-300">
              {activeLighting.timeLabel}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSelectLandmark('map-view')}
          aria-label="Align North-Up Top-Down Map View"
          title="Top-Down North-Up Map View"
          className={`px-3 rounded-lg border shadow-lg flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            selectedLandmark.id === 'map-view'
              ? 'border-red-400/90 text-white'
              : 'border-white/12 text-slate-200 hover:border-white/35 hover:text-white'
          }`}
          style={{ backgroundColor: 'rgba(14, 19, 24, 0.88)' }}
        >
          <span
            ref={registerCompassRef}
            className="inline-flex items-center justify-center w-4 h-4"
            style={{ willChange: 'transform' }}
          >
            <svg
              viewBox="0 0 16 16"
              className="w-3.5 h-3.5"
              aria-hidden="true"
            >
              <polygon points="8,1.5 12.5,14 8,11 3.5,14" fill="#ef4444" />
            </svg>
          </span>
          <span className="text-[10px] font-mono font-semibold tracking-wider leading-none">
            N
          </span>
        </button>

        {/* Static QRF Emergency Console trigger (zero pulsating dots) */}
        <button
          type="button"
          onClick={onOpenDispatchConsole}
          aria-label={
            unresolvedPingCount > 0
              ? `Open QRF Dispatch Console (${unresolvedPingCount} active alerts)`
              : 'Open QRF Dispatch and Floor QR Console'
          }
          className={`px-3.5 rounded-lg border shadow-lg inline-flex items-center gap-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            unresolvedPingCount > 0
              ? 'border-red-400 text-white'
              : 'border-white/12 text-slate-200 hover:border-white/35 hover:text-white'
          }`}
          style={{
            backgroundColor:
              unresolvedPingCount > 0
                ? 'rgba(153, 27, 27, 0.94)'
                : 'rgba(14, 19, 24, 0.88)',
          }}
        >
          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">
            {unresolvedPingCount > 0
              ? `QRF Alert · ${unresolvedPingCount}`
              : 'QRF Dispatch'}
          </span>
          <span className="sm:hidden">
            {unresolvedPingCount > 0 ? `QRF (${unresolvedPingCount})` : 'QRF'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenClientSos}
          title="Open Client Emergency SOS screen"
          className="hidden md:inline-flex px-3 rounded-lg border border-white/12 text-slate-200 hover:border-white/35 hover:text-white shadow-lg items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          style={{ backgroundColor: 'rgba(14, 19, 24, 0.88)' }}
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Client SOS</span>
        </button>

        <button
          type="button"
          onClick={onSignOut}
          aria-label="Sign out of QRF Command"
          title="Lock QRF Command Console"
          className="px-3 rounded-lg border border-white/12 text-slate-300 hover:border-white/35 hover:text-white shadow-lg inline-flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          style={{ backgroundColor: 'rgba(14, 19, 24, 0.88)' }}
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden lg:inline">Sign Out</span>
        </button>
      </header>

      {/* Projected 3D Building Pin Markers (positioned directly via DOM transform refs) */}
      <div
        className="pointer-events-none absolute inset-0"
        aria-label="3D campus landmark markers"
      >
        {CAMPUS_LANDMARKS.filter(
          (lm) => lm.id !== 'overview' && lm.id !== 'map-view',
        ).map((lm) => {
          const isSelected = selectedLandmark.id === lm.id;
          const isHovered = hoveredId === lm.id;
          return (
            <button
              key={lm.id}
              ref={(el) => registerLabelRef(lm.id, el)}
              type="button"
              data-projected-marker="true"
              onClick={() => onSelectLandmark(lm.id)}
              aria-label={`Inspect ${lm.name}`}
              aria-pressed={isSelected}
              className={`absolute top-0 left-0 px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400 cursor-pointer ${
                isSelected
                  ? 'border-red-400/90 text-white shadow-md'
                  : isHovered
                    ? 'border-white/40 text-white'
                    : 'border-white/15 text-slate-100 hover:border-white/40'
              }`}
              style={{
                backgroundColor: isSelected
                  ? 'rgba(153, 27, 27, 0.94)'
                  : 'rgba(14, 19, 24, 0.84)',
                opacity: 0,
                willChange: 'transform, opacity',
              }}
            >
              {lm.shortName}
            </button>
          );
        })}
      </div>

      {/* Projected 3D QR Corner Beacon Chips on Active Dissected Floor / Active Alert */}
      <div
        className="pointer-events-none absolute inset-0"
        aria-label="Active floor QR beacons"
      >
        {visibleQrBeacons.map((beacon) => {
          const isAlerted =
            activePing !== null &&
            activePing.status !== 'resolved' &&
            activePing.beaconId === beacon.id;
          return (
            <button
              key={beacon.id}
              ref={(el) => registerQrBeaconRef(beacon.id, el)}
              type="button"
              data-projected-marker="true"
              onClick={() => onTriggerBeaconPing(beacon, '3d-beacon')}
              aria-label={`Trigger emergency QR ping at ${beacon.id} (${beacon.buildingName}, ${beacon.floorName}, ${beacon.sideLabel})`}
              className={`absolute top-0 left-0 px-2 py-1 rounded text-[11px] font-mono font-semibold whitespace-nowrap border shadow-lg inline-flex items-center gap-1 transition-colors cursor-pointer ${
                isAlerted
                  ? 'border-amber-300 text-white'
                  : 'border-white/30 text-slate-100 hover:border-red-400 hover:text-white'
              }`}
              style={{
                backgroundColor: isAlerted
                  ? 'rgba(185, 28, 28, 0.96)'
                  : 'rgba(15, 23, 42, 0.92)',
                opacity: 0,
                willChange: 'transform, opacity',
              }}
            >
              <QrCode className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{isAlerted ? `SOS · ${beacon.id}` : beacon.id}</span>
            </button>
          );
        })}
      </div>

      {/* Unified Collapsible Bottom Control Dock (Zero Mid-Viewport Occlusion) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-3 sm:bottom-4 flex justify-center px-3">
        <section
          aria-label="Campus 3D controls"
          className="pointer-events-none w-full max-w-[980px] flex flex-col items-center transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            transform: hudCollapsed
              ? 'translateY(calc(100% - 34px))'
              : 'translateY(0)',
          }}
        >
          {/* Collapse / Expand Handle attached cleanly to top edge of dock */}
          <button
            type="button"
            onClick={onToggleHud}
            aria-expanded={!hudCollapsed}
            aria-label={hudCollapsed ? 'Show Controls' : 'Hide Controls'}
            className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-t-md rounded-b-sm border border-white/15 text-xs font-medium text-slate-200 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400 cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'rgba(14, 19, 24, 0.92)' }}
          >
            {hudCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Show Controls</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hide Controls</span>
              </>
            )}
          </button>

          {/* Main Consolidated Bottom Dock Container */}
          <div
            className="pointer-events-auto w-full rounded-xl border border-white/14 shadow-2xl overflow-hidden"
            style={{ backgroundColor: 'rgba(14, 19, 24, 0.94)' }}
          >
            {/* Active QRF Emergency Alert Banner (cleanly docked on a single sleek row) */}
            <AnimatePresence initial={false}>
              {activePing &&
                activePing.status !== 'resolved' &&
                activePing.status !== 'cancelled' && (
                  <motion.div
                    key={`hud-alert-${activePing.pingId}`}
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={PANEL_TRANSITION}
                    className="overflow-hidden border-b border-red-500/40"
                    style={{ backgroundColor: 'rgba(127, 29, 29, 0.55)' }}
                    role="status"
                    aria-label="Active QRF Emergency Alert"
                  >
                    <div className="px-3.5 sm:px-4 py-1.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs min-w-0 truncate">
                        <span className="inline-flex items-center gap-1 font-mono font-bold text-white bg-red-700 px-2 py-0.5 rounded shrink-0">
                          <Radio className="w-3 h-3" aria-hidden="true" />
                          {activePing.beaconId}
                        </span>
                        <span className="font-semibold text-white truncate">
                          {getEmergencyCategoryMeta(activePing.category ?? 'medical').shortLabel} ·{' '}
                          {activePing.buildingName} · {activePing.floorName} · {activePing.sideLabel}
                        </span>
                        {activePing.note && (
                          <span className="hidden xl:inline text-red-100/85 truncate max-w-[220px]">
                            — {activePing.note}
                          </span>
                        )}
                        <span className="text-red-100/90 font-mono shrink-0">
                          ETA ~{formatEta(activePing.etaSeconds)} ({activePing.distanceMeters}m)
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={onFocusActivePing}
                          className="px-2.5 py-1 rounded border border-white/25 bg-white/10 text-white hover:bg-white/20 text-xs font-medium cursor-pointer"
                        >
                          Focus Floor
                        </button>
                        {activePing.status === 'incoming' ? (
                          <button
                            type="button"
                            onClick={() => onDispatchPing(activePing.pingId)}
                            className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
                          >
                            Dispatch QRF
                          </button>
                        ) : (
                          <span className="px-2 py-1 rounded bg-sky-500/25 border border-sky-400/50 text-sky-100 text-xs font-medium">
                            QRF En Route
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onResolvePing(activePing.pingId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-emerald-400/50 bg-emerald-950/60 text-emerald-100 hover:bg-emerald-900/80 text-xs font-medium cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Resolve</span>
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
            </AnimatePresence>

            {/* Integrated Architectural Landmark Spec + Multi-Floor Dissection Strip */}
            <AnimatePresence initial={false}>
              {isBuildingFocused && (
                <motion.div
                  key={`hud-spec-${selectedLandmark.id}`}
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={PANEL_TRANSITION}
                  className="overflow-hidden border-b border-white/10"
                >
                  <div className="px-3.5 sm:px-4 py-2.5 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <h2
                        className="text-sm sm:text-base font-semibold text-white truncate"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        {selectedLandmark.name}
                      </h2>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                        <span>{selectedLandmark.zone}</span>
                        <span aria-hidden="true">·</span>
                        <span>{selectedLandmark.floors}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {selectedLandmark.footprintSqm}
                        </span>
                      </div>
                    </div>
                    {!dissectSpec && (
                      <p className="mt-1 text-xs text-slate-300 leading-relaxed max-w-3xl line-clamp-2 sm:line-clamp-none">
                        {selectedLandmark.summary}
                      </p>
                    )}
                  </div>

                  {/* Next / Prev / Close controls */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onStepLandmark(-1)}
                      aria-label="Previous building"
                      className="p-1.5 rounded-md border border-white/12 text-slate-300 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStepLandmark(1)}
                      aria-label="Next building"
                      className="p-1.5 rounded-md border border-white/12 text-slate-300 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={onResetOverview}
                      aria-label="Close building details and return to overview"
                      className="p-1.5 rounded-md border border-white/12 text-slate-300 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Multi-Floor Dissection & 4-Corner QR Controls for the 5 Target Buildings */}
                {dissectSpec && dissectableId ? (
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {/* Floor Splitter Buttons */}
                      <div
                        className="flex flex-wrap items-center gap-1 bg-white/5 p-0.5 rounded-lg border border-white/10"
                        role="group"
                        aria-label={`Split floors for ${dissectSpec.displayName}`}
                      >
                        <span className="px-2 text-slate-400 inline-flex items-center gap-1 text-[11px] font-medium">
                          <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                          <span className="hidden sm:inline">Floors</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onSetFloorDissection(dissectableId, 'whole', 0)}
                          aria-pressed={!isThisBuildingDissected || dissection.mode === 'whole'}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                            !isThisBuildingDissected || dissection.mode === 'whole'
                              ? 'bg-slate-100 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          Whole
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSetFloorDissection(dissectableId, 'explode', currentFloorIdx)
                          }
                          aria-pressed={isThisBuildingDissected && dissection.mode === 'explode'}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                            isThisBuildingDissected && dissection.mode === 'explode'
                              ? 'bg-amber-400 text-slate-950 font-semibold'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          Explode All
                        </button>
                        {dissectSpec.floors.map((fl) => {
                          const active =
                            isThisBuildingDissected &&
                            dissection.mode === 'floor' &&
                            dissection.activeFloorIndex === fl.index;
                          return (
                            <button
                              key={fl.code}
                              type="button"
                              onClick={() =>
                                onSetFloorDissection(dissectableId, 'floor', fl.index)
                              }
                              aria-pressed={active}
                              aria-label={`Split open ${fl.name} (${fl.code})`}
                              className={`px-2.5 py-1 rounded-md text-xs font-mono font-semibold cursor-pointer transition-colors ${
                                active
                                  ? 'bg-red-700 text-white'
                                  : 'text-slate-300 hover:text-white hover:bg-white/10'
                              }`}
                            >
                              {fl.code}
                            </button>
                          );
                        })}
                      </div>

                      {/* Scannable Floor QR Codes + 4 Corner Quick-Ping Triggers */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenQrModal(dissectableId, currentFloorIdx)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-red-700 hover:bg-red-600 text-white text-xs font-medium cursor-pointer transition-colors"
                        >
                          <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {currentFloorSpec?.code ?? 'G'} QR Codes (4)
                          </span>
                        </button>

                        <div
                          className="hidden md:flex items-center gap-1"
                          role="group"
                          aria-label="Quick ping floor corner QR beacons"
                        >
                          {currentFloorBeacons.map((b) => {
                            const isPinged =
                              activePing?.status !== 'resolved' &&
                              activePing?.beaconId === b.id;
                            return (
                              <button
                                key={b.id}
                                type="button"
                                onClick={() => onTriggerBeaconPing(b, 'qr-scan')}
                                title={`Simulate scan at ${b.id} (${b.sideLabel})`}
                                className={`px-2 py-1 rounded border text-[11px] font-mono font-semibold cursor-pointer transition-colors ${
                                  isPinged
                                    ? 'border-red-400 bg-red-700 text-white'
                                    : 'border-white/15 bg-white/5 text-slate-200 hover:border-red-400/70 hover:text-white'
                                }`}
                              >
                                Ping {b.sideCode}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Active Floor Interior Summary & Zones */}
                    {currentFloorSpec && (
                      <div className="hidden sm:flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                        <span className="font-medium text-slate-200">
                          {currentFloorSpec.name}:
                        </span>
                        {currentFloorSpec.zones.map((zone, idx) => (
                          <span key={zone} className="inline-flex items-center gap-2">
                            {idx > 0 && (
                              <span aria-hidden="true" className="text-slate-600">
                                /
                              </span>
                            )}
                            <span className="text-slate-300">{zone}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  /* Non-dissectable landmark highlights */
                  <div className="hidden sm:flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
                    {selectedLandmark.highlights.map((item, idx) => (
                      <span key={item} className="inline-flex items-center gap-2.5">
                        {idx > 0 && (
                          <span aria-hidden="true" className="text-slate-600">
                            /
                          </span>
                        )}
                        <span className="text-slate-300">{item}</span>
                      </span>
                    ))}
                  </div>
                )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Row 1: Campus Landmarks Camera Presets */}
            <div className="px-3 pt-2.5 pb-2 border-b border-white/10">
              <nav
                aria-label="Campus landmarks"
                className="campus-scroll flex items-center gap-1.5 overflow-x-auto pb-1"
              >
                {CAMPUS_LANDMARKS.map((lm) => {
                  const active = selectedLandmark.id === lm.id;
                  return (
                    <button
                      key={lm.id}
                      type="button"
                      onClick={() => onSelectLandmark(lm.id)}
                      aria-pressed={active}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400 cursor-pointer ${
                        active
                          ? 'bg-red-700 text-white'
                          : 'text-slate-300 hover:text-white hover:bg-white/8'
                      }`}
                    >
                      {lm.shortName}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Row 2: Lighting Presets, Model View Modes & Viewport Utilities */}
            <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              {/* Time of Day / Lighting */}
              <div
                className="flex items-center gap-1 bg-white/5 p-0.5 rounded-lg"
                role="group"
                aria-label="Time of day lighting"
              >
                <span className="px-2 text-slate-400 hidden md:inline-flex items-center">
                  <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                {LIGHTING_ORDER.map((id) => {
                  const preset = LIGHTING_PRESETS[id];
                  const active = lighting === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onChangeLighting(id)}
                      aria-pressed={active}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-100 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Model Mode & Utilities */}
              <div className="flex items-center gap-2 flex-wrap">
                <div
                  className="flex items-center gap-1 bg-white/5 p-0.5 rounded-lg"
                  role="group"
                  aria-label="3D model display mode"
                >
                  {VIEW_MODES.map((m) => {
                    const active = viewMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onChangeViewMode(m.id)}
                        aria-pressed={active}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-100 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={onToggleLabels}
                  aria-pressed={showLabels}
                  aria-label={
                    showLabels ? 'Hide building labels' : 'Show building labels'
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    showLabels
                      ? 'border-white/25 text-white bg-white/10'
                      : 'border-white/12 text-slate-400 hover:text-white'
                  }`}
                >
                  {showLabels ? (
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Labels</span>
                </button>

                <button
                  type="button"
                  onClick={onResetOverview}
                  aria-label="Reset camera to aerial overview"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-white/12 text-xs font-medium text-slate-300 hover:text-white hover:border-white/30 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Reset</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
