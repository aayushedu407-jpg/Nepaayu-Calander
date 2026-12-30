import { Capacitor } from '@capacitor/core';
import { SplashScreen as NativeSplashScreen } from '@capacitor/splash-screen';
import { useEffect, useRef, useState } from 'react';
import {
  hasAutostartParam,
  prefersReducedMotion,
  resolveSplashSchedule,
} from '../utils/motion';

interface SplashScreenProps {
  /** Called as the splash begins fading out so the app shell can cross-fade in cleanly. */
  onExitStart?: () => void;
  /** Called after the splash completes its final exit fade and unmounts. */
  onFinish: () => void;
}

const EMBLEM_SRC = '/nepaayu_inapp_logo_nobg.png';

/**
 * Animated launch splash for आयुषिक (Patan Heritage).
 *
 * Renders on warm-parchment (#FBF6EC) with the top heritage rule
 * (वि.सं. २०८३ · ने.सं. ११४७ / पाटन संस्करण) and a synchronized ~2.25s timeline:
 *   1. Emblem layers: outer lotus mandala blooms (0.08s), Patan pagoda & ridge rise (0.65s),
 *      Chandra-Surya glides up (1.30s), 10 base date markers tick (1.55s), and full emblem settles (1.85s).
 *   2. Calligraphic handwriting: आयुषिक in Rozha One (#3F010A) reveals stroke-by-stroke via
 *      SVG mask in natural Devanagari order (आ → यु → षि → क → शिरोरेखा) from 0.15s to 2.20s.
 *   3. Progress bar: hairline #B82925 bar fills across 2.25s before transitioning into Calendar Home.
 */
export function SplashScreen({ onExitStart, onFinish }: SplashScreenProps) {
  const [exiting, setExiting] = useState(false);
  const finishedRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);
  const reducedMotionRef = useRef(prefersReducedMotion());
  const scheduleRef = useRef(
    resolveSplashSchedule({
      reducedMotion: reducedMotionRef.current,
      autostart: hasAutostartParam(),
    }),
  );
  const onExitStartRef = useRef(onExitStart);
  const onFinishRef = useRef(onFinish);
  onExitStartRef.current = onExitStart;
  onFinishRef.current = onFinish;

  const triggerExit = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    setExiting(true);
    onExitStartRef.current?.();
    finishTimerRef.current = window.setTimeout(() => {
      onFinishRef.current();
    }, scheduleRef.current.exitMs);
  };

  useEffect(() => {
    // Immediately replace the native splash frame with our matching parchment surface.
    try {
      if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('SplashScreen')) {
        void NativeSplashScreen.hide({ fadeOutDuration: 0 }).catch(() => {
          // Ignore if already hidden
        });
      }
    } catch {
      // Non-native web environment
    }

    if (typeof document !== 'undefined') {
      document.getElementById('boot-splash')?.remove();
    }

    const schedule = scheduleRef.current;
    if (schedule.immediateSkip) {
      finishedRef.current = true;
      onExitStartRef.current?.();
      onFinishRef.current();
      return;
    }

    exitTimerRef.current = window.setTimeout(() => {
      triggerExit();
    }, schedule.settleMs);

    return () => {
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
      if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
    };
  }, []);

  const isPlaying = !reducedMotionRef.current;

  return (
    <div
      role="status"
      aria-label="Opening आयुषिक"
      data-testid="splash-screen"
      onClick={triggerExit}
      className={`splash-overlay fixed inset-0 z-[100] flex select-none justify-center overflow-hidden bg-[#FBF6EC] text-[#1D1C16] ${
        exiting ? 'splash-overlay--exit pointer-events-none' : 'pointer-events-auto'
      }`}
    >
      <div
        id="splash-root"
        className={`${
          isPlaying ? 'is-playing ' : ''
        }relative mx-auto flex min-h-[100dvh] w-full max-w-[393px] flex-col justify-between overflow-hidden border-t-4 border-t-[#3F010A] bg-[#FBF6EC] px-4 py-6`}
      >
        {/* Top Heritage Header Rule */}
        <header className="flex items-center justify-between border-b border-[#D8C9C3] pb-2">
          <span className="font-sans text-[12px] font-medium leading-[12px] tracking-[0.2px] text-[#544242] tabular-nums">
            वि.सं. २०८३ · ने.सं. ११४७
          </span>
          <span className="font-sans text-[12px] font-medium leading-[12px] tracking-[0.2px] text-[#3F010A]">
            पाटन संस्करण
          </span>
        </header>

        {/* Centerpiece: 5-Layer Emblem Reveal + Calligraphic Wordmark */}
        <main className="flex flex-1 flex-col items-center justify-center py-4">
          <div className="relative flex h-72 w-72 items-center justify-center sm:h-80 sm:w-80">
            {/* Layer 1: Outer Lotus Mandala & Seal Rings */}
            <img
              src={EMBLEM_SRC}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="anim-logo1-mandala logo1-mandala-layer pointer-events-none absolute inset-0 h-full w-full object-contain"
            />

            {/* Layer 2: Calendar Page, Patan Pagoda & Himalayan Ridge */}
            <img
              src={EMBLEM_SRC}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="anim-logo1-pagoda pointer-events-none absolute inset-0 h-full w-full object-contain"
            />

            {/* Layer 3: Chandra-Surya (Sun & Crescent Moon) */}
            <img
              src={EMBLEM_SRC}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="anim-logo1-chandra logo1-chandra-layer pointer-events-none absolute inset-0 h-full w-full object-contain"
            />

            {/* Layer 4: 10 Calendar Date Markers at Base */}
            <img
              src={EMBLEM_SRC}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="anim-logo1-markers pointer-events-none absolute inset-0 h-full w-full object-contain"
            />

            {/* Layer 5: Full Unclipped Settle of Patan Heritage Emblem */}
            <img
              src={EMBLEM_SRC}
              alt="आयुषिक Patan Heritage emblem"
              draggable={false}
              className="anim-logo1-complete relative h-full w-full object-contain"
            />
          </div>

          {/* Minimal Nepali Calligraphic Branding: आयुषिक */}
          <div className="mt-2 flex flex-col items-center justify-center">
            <svg
              viewBox="0 0 240 72"
              width="228"
              height="68"
              role="img"
              aria-label="आयुषिक"
              className="overflow-visible text-[#3F010A]"
            >
              <title>आयुषिक</title>
              <defs>
                <mask id="aayushik-write-mask" maskUnits="userSpaceOnUse">
                  <g
                    fill="none"
                    stroke="white"
                    strokeWidth="15"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {/* आ (x=57..95): opening upper & lower curve, middle bridge, two vertical stems */}
                    <path
                      pathLength={100}
                      className="write-stroke write-s1"
                      d="M 60 25 C 67 20, 74 24, 70 31 C 68 34, 64 35, 62 35 C 70 35, 75 40, 71 46 C 67 51, 59 49, 57 42"
                    />
                    <path pathLength={100} className="write-stroke write-s2" d="M 69 35 L 81 35" />
                    <path pathLength={100} className="write-stroke write-s3" d="M 81 21 L 81 49" />
                    <path pathLength={100} className="write-stroke write-s4" d="M 92 21 L 92 49" />

                    {/* यु (x=96..121): curved shoulder & loop, vertical stem, sweeping chhoto ukar */}
                    <path
                      pathLength={100}
                      className="write-stroke write-s5"
                      d="M 99 22 C 106 23, 108 29, 103 34 C 98 37, 96 40, 100 44 C 104 48, 111 45, 117 38"
                    />
                    <path pathLength={100} className="write-stroke write-s6" d="M 117 21 L 117 49" />
                    <path
                      pathLength={100}
                      className="write-stroke write-s7"
                      d="M 117 49 C 118 57, 112 62, 105 60 C 101 59, 100 55, 103 53"
                    />

                    {/* षि (x=122..155): ikar stem & top arch, ष belly, diagonal bar, vertical stem */}
                    <path pathLength={100} className="write-stroke write-s8" d="M 126 21 L 126 49" />
                    <path
                      pathLength={100}
                      className="write-stroke write-s9"
                      d="M 126 21 C 131 9, 148 9, 152 21"
                    />
                    <path
                      pathLength={100}
                      className="write-stroke write-s10"
                      d="M 136 21 L 136 35 C 136 42, 145 44, 152 38"
                    />
                    <path pathLength={100} className="write-stroke write-s11" d="M 137 28 L 151 38" />
                    <path pathLength={100} className="write-stroke write-s12" d="M 152 21 L 152 49" />

                    {/* क (x=156..184): central stem, left rounded loop, right downward tail */}
                    <path pathLength={100} className="write-stroke write-s13" d="M 171 21 L 171 49" />
                    <path
                      pathLength={100}
                      className="write-stroke write-s14"
                      d="M 171 34 C 165 26, 158 29, 158 37 C 158 44, 165 46, 171 38"
                    />
                    <path
                      pathLength={100}
                      className="write-stroke write-s15"
                      d="M 171 35 C 177 28, 184 31, 184 39 C 184 44, 180 46, 177 45"
                    />

                    {/* शिरोरेखा: continuous connecting headline */}
                    <path pathLength={100} className="write-stroke write-s16" d="M 56 21 L 185 21" />
                  </g>
                </mask>
              </defs>
              <g className="anim-ink-settle">
                <text
                  x="120"
                  y="47"
                  textAnchor="middle"
                  mask="url(#aayushik-write-mask)"
                  className="font-nepali-calligraphy fill-current"
                >
                  आयुषिक
                </text>
              </g>
            </svg>
          </div>
        </main>

        {/* Minimal Footer Progress Bar */}
        <footer className="anim-footer flex flex-col items-center gap-3 border-t border-[#D8C9C3] pt-3">
          <div
            className="h-0.5 w-40 overflow-hidden rounded-full bg-[#E7E2D8]"
            aria-hidden="true"
          >
            <div className="anim-progress h-full w-full rounded-full bg-[#B82925]" />
          </div>
        </footer>
      </div>
    </div>
  );
}
