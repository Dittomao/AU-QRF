import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, QrCode, ShieldAlert } from 'lucide-react';
import {
  HERO_ITEM_TRANSITION,
  PANEL_TRANSITION,
} from '../motion/transitions';
import {
  ALL_QR_BEACONS,
  DISSECTABLE_BUILDINGS,
  DISSECTABLE_BUILDING_IDS,
  computeQRFRoute,
  formatEta,
  getBeaconsForFloor,
  type DissectableBuildingId,
  type EmergencyPing,
} from '../campus/qrDispatch';

const HERO_IMG_SRC = '/assets/aistudio/DJI_0125-2-scaled_f989ce1c.jpg';
const PLACARD_IMG_SRC = '/src/assets/images/qr_corridor_placard_1796847521174.jpg';

export interface SafetyPortalProps {
  activePings: EmergencyPing[];
  onOpenQrfCommand: (buildingId?: DissectableBuildingId) => void;
  onOpenClientSos: (beaconId?: string) => void;
  onOpenQrPlacards: (buildingId: DissectableBuildingId, floorIndex: number) => void;
}

export function SafetyPortal({
  activePings,
  onOpenQrfCommand,
  onOpenClientSos,
  onOpenQrPlacards,
}: SafetyPortalProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [placardImgFailed, setPlacardImgFailed] = useState(false);

  const unresolvedCount = activePings.filter(
    (p) => p.status !== 'resolved' && p.status !== 'cancelled',
  ).length;
  const totalFloors = DISSECTABLE_BUILDING_IDS.reduce(
    (sum, id) => sum + DISSECTABLE_BUILDINGS[id].floors.length,
    0,
  );

  return (
    <div className="min-h-screen bg-[#F7F6F3] text-[#14171A] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#F7F6F3]/95 border-b border-[#DDD9D0]">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="text-lg font-semibold tracking-tight text-[#14171A] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Alliance Safety
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#525862]"
          >
            <a
              href="#how-it-works"
              className="hover:text-[#14171A] underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#coverage"
              className="hover:text-[#14171A] underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0"
            >
              Campus Zones
            </a>
            <button
              type="button"
              onClick={() => onOpenQrPlacards('learning-centre-2', 3)}
              className="hover:text-[#14171A] underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              QR Placards
            </button>
            <button
              type="button"
              onClick={() => onOpenClientSos()}
              className="hover:text-[#14171A] underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Scan QR (SOS)
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onOpenQrfCommand()}
              className="px-4 py-2.5 text-sm font-medium text-white bg-[#14171A] hover:bg-[#2A3038] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C]"
            >
              Open QRF Command
            </button>
          </div>
        </div>
      </header>

      {/* Active Alert Strip (only shown when a real unresolved SOS exists) */}
      <AnimatePresence initial={false}>
        {unresolvedCount > 0 && (
          <motion.div
            key="portal-alert-strip"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={PANEL_TRANSITION}
            className="bg-[#991B1B] text-white border-b border-[#7F1D1D] overflow-hidden"
          >
            <div className="max-w-[1200px] mx-auto px-6 py-2.5 flex flex-wrap items-center justify-between gap-4 text-sm">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="font-medium">
                  {unresolvedCount} active campus emergency{' '}
                  {unresolvedCount === 1 ? 'alert' : 'alerts'} awaiting Quick Reaction Force attention
                </span>
              </div>
              <button
                type="button"
                onClick={() => onOpenQrfCommand()}
                className="font-medium underline underline-offset-4 hover:text-red-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Inspect in 3D Command
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="flex-1">
        {/* Dominant Editorial Hero (2-Column items-stretch) */}
        <section className="max-w-[1200px] mx-auto px-6 pt-12 pb-14 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={HERO_ITEM_TRANSITION(0)}
              className="lg:col-span-6 flex flex-col justify-between py-1"
            >
              <div className="space-y-6">
                <p className="text-sm text-[#525862]">
                  Alliance University · Central Campus, Anekal · Quick Reaction Force
                </p>

                <h1
                  className="text-4xl sm:text-5xl lg:text-[52px] font-semibold tracking-tight text-[#14171A] leading-[1.08]"
                  style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
                >
                  Scan any floor corner QR. Reach QRF in seconds.
                </h1>

                <p className="text-base sm:text-[17px] text-[#3F454E] leading-relaxed max-w-[54ch]">
                  Students and staff never type their location or wait for a 3D map to load.
                  Scanning any corridor corner QR placard decodes the exact building, floor, and
                  stairwell and automatically pings Main Gate QRF immediately.
                </p>
              </div>

              <div className="pt-8 mt-8 border-t border-[#DDD9D0] flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onOpenClientSos()}
                  className="group inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] hover:shadow-sm rounded-md whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C]"
                >
                  <span>Scan Corner QR (SOS)</span>
                  <ArrowUpRight
                    className="w-4 h-4 transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => onOpenQrfCommand()}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-[#14171A] bg-white hover:bg-[#EFECE6] hover:border-[#ABA599] border border-[#CCC7BC] rounded-md whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14171A]"
                >
                  <span>Launch 3D QRF Command</span>
                </button>
              </div>
            </motion.div>

            {/* Hero Architectural Photograph */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={HERO_ITEM_TRANSITION(0.05)}
              className="lg:col-span-6"
            >
              <figure className="h-full flex flex-col">
                <div className="relative w-full aspect-[16/10] lg:aspect-auto lg:flex-1 rounded-md overflow-hidden border border-[#DDD9D0] bg-[#E8E4DC]">
                  {!heroImgFailed ? (
                    <img
                      src={HERO_IMG_SRC}
                      alt="Aerial view of Alliance University Central Campus in Anekal showing the domed Chancellery, Central Library, Engineering Block, and landscaped grounds"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full h-full object-cover object-center"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#EAE6DE] to-[#DDD8CE]">
                      <span
                        className="text-lg font-semibold text-[#14171A]"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        Alliance University Central Campus
                      </span>
                      <span className="text-sm text-[#525862] mt-1">
                        Anekal, Bengaluru · 55-Acre Academic & Residential Enclave
                      </span>
                    </div>
                  )}
                </div>
                <figcaption className="mt-2.5 text-xs text-[#636A73] flex items-center justify-between gap-4">
                  <span>Alliance University Central Campus, Anekal — Aerial View</span>
                  <span className="font-mono tabular-nums">12.7305° N, 77.7094° E</span>
                </figcaption>
              </figure>
            </motion.div>
          </div>

          {/* Full-Width Operational Metrics Strip (Clean Unboxed Hairline Grid) */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={HERO_ITEM_TRANSITION(0.09)}
            className="mt-14 pt-8 border-t border-[#DDD9D0] grid grid-cols-2 md:grid-cols-4 gap-8"
          >
            <div>
              <div
                className="text-3xl font-semibold text-[#14171A] font-mono tabular-nums"
              >
                {DISSECTABLE_BUILDING_IDS.length}
              </div>
              <div className="text-sm text-[#525862] mt-1">Mapped campus structures</div>
            </div>
            <div>
              <div
                className="text-3xl font-semibold text-[#14171A] font-mono tabular-nums"
              >
                {totalFloors}
              </div>
              <div className="text-sm text-[#525862] mt-1">Individual dissected floors</div>
            </div>
            <div>
              <div
                className="text-3xl font-semibold text-[#14171A] font-mono tabular-nums"
              >
                {ALL_QR_BEACONS.length}
              </div>
              <div className="text-sm text-[#525862] mt-1">Corner QR access points</div>
            </div>
            <div>
              <div
                className="text-3xl font-semibold text-[#B91C1C] font-mono tabular-nums"
              >
                &lt; 2m
              </div>
              <div className="text-sm text-[#525862] mt-1">Target QRF response window</div>
            </div>
          </motion.div>
        </section>

        {/* Section 1: How Dual-Interface Response Works */}
        <section
          id="how-it-works"
          className="border-t border-[#DDD9D0] bg-white"
        >
          <div className="max-w-[1200px] mx-auto px-6 py-16 lg:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
              <div className="lg:col-span-7 space-y-10">
                <div className="space-y-3">
                  <p className="text-sm text-[#525862]">Two specialized interfaces</p>
                  <h2
                    className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#14171A]"
                    style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
                  >
                    Built separately for the person asking for help and the team responding.
                  </h2>
                </div>

                <div className="divide-y divide-[#E6E2D9] border-t border-b border-[#E6E2D9]">
                  <div className="py-6 grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-2 font-mono text-sm text-[#B91C1C] tabular-nums">
                      01.
                    </div>
                    <div className="sm:col-span-10 space-y-1.5">
                      <h3
                        className="text-lg font-semibold text-[#14171A]"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        Scan the nearest floor corner plaque
                      </h3>
                      <p className="text-[15px] text-[#4B515B] leading-relaxed">
                        Every floor across Engineering, Admin, Central Library, Learning Centre 1,
                        and the Cricket Pavilion carries four corner QR markers. Scanning locks your
                        exact wing, level, and stairwell automatically—no typing addresses or loading
                        heavy 3D graphics.
                      </p>
                    </div>
                  </div>

                  <div className="py-6 grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-2 font-mono text-sm text-[#B91C1C] tabular-nums">
                      02.
                    </div>
                    <div className="sm:col-span-10 space-y-1.5">
                      <h3
                        className="text-lg font-semibold text-[#14171A]"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        QRF is pinged automatically — refine details live
                      </h3>
                      <p className="text-[15px] text-[#4B515B] leading-relaxed">
                        The instant the QR decodes, an alert is dispatched to QRF HQ with zero extra
                        taps. Your phone opens a calm live ETA tracker where you can optionally tag
                        Medical, Security, or Fire or add a room note.
                      </p>
                    </div>
                  </div>

                  <div className="py-6 grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-2 font-mono text-sm text-[#B91C1C] tabular-nums">
                      03.
                    </div>
                    <div className="sm:col-span-10 space-y-1.5">
                      <h3
                        className="text-lg font-semibold text-[#14171A]"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        QRF Command splits the 3D building automatically
                      </h3>
                      <p className="text-[15px] text-[#4B515B] leading-relaxed">
                        At Main Gate Security HQ, the 3D campus viewport glides toward the alerted
                        wing, peels away upper stories, highlights the warning corner, and plots the
                        fastest stairwell entry route for responders.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5">
                <figure>
                  <div className="aspect-[4/3] rounded-md overflow-hidden border border-[#DDD9D0] bg-[#EFECE6]">
                    {!placardImgFailed ? (
                      <img
                        src={PLACARD_IMG_SRC}
                        alt="Emergency wall placard mounted beside a modern university concrete and glass stairwell"
                        referrerPolicy="no-referrer"
                        onError={() => setPlacardImgFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center p-8 text-center text-sm text-[#525862]">
                        Corridor emergency QR access point beside stairwell core
                      </div>
                    )}
                  </div>
                  <figcaption className="mt-3 text-xs text-[#636A73] leading-relaxed">
                    Fig. 1 — Emergency access signage mounted at stairwell landings on all four
                    corners of each floor.
                  </figcaption>
                </figure>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Campus Coverage Directory */}
        <section id="coverage" className="border-t border-[#DDD9D0] bg-[#F7F6F3]">
          <div className="max-w-[1200px] mx-auto px-6 py-16 lg:py-24">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-[#DDD9D0]">
              <div className="space-y-2">
                <p className="text-sm text-[#525862]">Active QR & 3D floor coverage</p>
                <h2
                  className="text-3xl font-semibold tracking-tight text-[#14171A]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Five campus structures, 60 corner beacons.
                </h2>
              </div>
              <p className="text-sm text-[#525862] max-w-[44ch]">
                Test any building&apos;s client SOS screen directly, print its floor QR placards, or
                open it in the 3D QRF Command console.
              </p>
            </div>

            <div className="divide-y divide-[#DDD9D0]">
              {DISSECTABLE_BUILDING_IDS.map((bId) => {
                const spec = DISSECTABLE_BUILDINGS[bId];
                const topFloorIdx = spec.floors.length - 1;
                const sampleBeacons = getBeaconsForFloor(bId, topFloorIdx);
                const sampleBeacon = sampleBeacons[0];
                const route = sampleBeacon ? computeQRFRoute(sampleBeacon) : null;
                const totalBeacons = spec.floors.length * 4;

                return (
                  <div
                    key={bId}
                    className="py-6 -mx-3 px-3 rounded-md grid grid-cols-1 lg:grid-cols-12 gap-4 items-center transition-colors duration-150 hover:bg-white/75"
                  >
                    <div className="lg:col-span-5">
                      <h3
                        className="text-lg font-semibold text-[#14171A]"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        {spec.displayName}
                      </h3>
                      <p className="text-sm text-[#525862] mt-0.5">
                        <span>{spec.floors.length} floors</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">{totalBeacons} QR codes</span>
                        {route && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono tabular-nums">
                              Top floor ETA ~{formatEta(route.etaSeconds)}
                            </span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="lg:col-span-3 text-sm text-[#525862] font-mono tabular-nums">
                      {spec.floors.map((f) => f.code).join(' / ')}
                    </div>

                    <div className="lg:col-span-4 flex flex-wrap items-center lg:justify-end gap-2.5">
                      {sampleBeacon && (
                        <button
                          type="button"
                          onClick={() => onOpenClientSos(sampleBeacon.id)}
                          className="px-3.5 py-2 text-xs font-medium text-[#B91C1C] bg-white hover:bg-[#FEF2F2] border border-[#E5C5C5] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Test {sampleBeacon.id}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenQrPlacards(bId, topFloorIdx)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#14171A] bg-white hover:bg-[#EFECE6] border border-[#CCC7BC] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>QR Placards</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenQrfCommand(bId)}
                        className="px-3.5 py-2 text-xs font-medium text-white bg-[#14171A] hover:bg-[#2A3038] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        3D View
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Institutional Footer */}
      <footer className="border-t border-[#DDD9D0] bg-white">
        <div className="max-w-[1200px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-[#525862]">
          <div>
            <span
              className="font-semibold text-[#14171A]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Alliance Safety
            </span>
            <span aria-hidden="true"> · </span>
            <span>Chikkahagade Cross, Chandapura–Anekal Main Road, Bengaluru</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onOpenClientSos()}
              className="hover:text-[#14171A] transition-colors whitespace-nowrap cursor-pointer"
            >
              Scan Corner QR (SOS)
            </button>
            <button
              type="button"
              onClick={() => onOpenQrfCommand()}
              className="hover:text-[#14171A] transition-colors whitespace-nowrap cursor-pointer"
            >
              QRF 3D Command
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
