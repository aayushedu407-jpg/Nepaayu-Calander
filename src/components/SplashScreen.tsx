import { Capacitor } from '@capacitor/core';
import { SplashScreen as NativeSplashScreen } from '@capacitor/splash-screen';
import { useEffect, useRef, useState } from 'react';

interface SplashScreenProps {
  /** Called as the splash begins fading out so the app shell can cross-fade in cleanly. */
  onExitStart?: () => void;
  /** Called after the splash completes its final exit fade and unmounts. */
  onFinish: () => void;
}

const TOTAL_SETTLE_MS = 1650;
const EXIT_FADE_MS = 320;
const REDUCED_HOLD_MS = 360;

/**
 * Pure vector launch splash for Nepaayu Calander.
 *
 * Starts fully opaque on warm cream (#FAF6EE) from frame 0 so the homepage never
 * flashes before the logo animation runs. On Android, hands off cleanly from the
 * native Capacitor SplashScreen once mounted.
 *
 * Timeline (~1.65s settle + 320ms cross-fade, compositor-only):
 *   1. 0ms         Opaque warm cream backdrop active immediately
 *   2. 80–600ms    Calendar icon scales smoothly from 90% -> 100%
 *   3. 420–1000ms  Curved forest-green underline draws via stroke-dashoffset
 *   4. 700–1180ms  Nepaayu wordmark fades and glides upward by 10px
 *   5. 980–1380ms  CALANDER subtitle fades in with calm letter-spacing
 *   6. 1380–1650ms Holds settled final logo, then softly cross-fades to the calendar
 */
export function SplashScreen({ onExitStart, onFinish }: SplashScreenProps) {
  const [exiting, setExiting] = useState(false);
  const finishedRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);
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
    }, EXIT_FADE_MS);
  };

  useEffect(() => {
    // Hand off seamlessly from the native Android splash screen once React has painted
    try {
      if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('SplashScreen')) {
        void NativeSplashScreen.hide({ fadeOutDuration: 120 }).catch(() => {
          // Ignore if already hidden
        });
      }
    } catch {
      // Non-native web environment
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const holdMs = prefersReducedMotion ? REDUCED_HOLD_MS : TOTAL_SETTLE_MS;

    exitTimerRef.current = window.setTimeout(() => {
      triggerExit();
    }, holdMs);

    return () => {
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
      if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
    };
  }, []);

  return (
    <div
      role="status"
      aria-label="Opening Nepaayu Calander"
      data-testid="splash-screen"
      onClick={triggerExit}
      className={`splash-overlay fixed inset-0 z-[100] flex select-none items-center justify-center ${
        exiting ? 'splash-overlay--exit pointer-events-none' : 'pointer-events-auto'
      }`}
    >
      {/* Subtle static ambient botanical wash (no animated blur/repaints) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(620px 360px at 50% 38%, rgba(212, 228, 194, 0.42) 0%, transparent 72%)',
        }}
      />

      <div className="relative flex flex-col items-center">
        {/* Stage 2: Pure vector calendar icon (scales smoothly 0.9 -> 1.0) */}
        <div className="splash-icon">
          <svg
            width="104"
            height="108"
            viewBox="0 0 104 108"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="block"
          >
            {/* Soft pure-vector grounding shadow (no CSS filter repaints) */}
            <ellipse cx="52" cy="98" rx="33" ry="4.5" fill="#123104" fillOpacity="0.09" />
            <ellipse cx="52" cy="98" rx="22" ry="2.5" fill="#123104" fillOpacity="0.07" />
            {/* Outer rounded calendar body */}
            <rect
              x="12"
              y="20"
              width="80"
              height="72"
              rx="22"
              fill="#FFFFFF"
              stroke="#DCE5D4"
              strokeWidth="2"
            />

            {/* Forest-green top header band */}
            <path
              d="M12 42C12 29.8497 21.8497 20 34 20H70C82.1503 20 92 29.8497 92 42V45H12V42Z"
              fill="#123104"
            />

            {/* Subtle top-edge highlight on header */}
            <path
              d="M34 22H70C80.5 22 89.2 30.1 89.95 40.5H14.05C14.8 30.1 23.5 22 34 22Z"
              fill="#1A4507"
              fillOpacity="0.45"
            />

            {/* Left binding ring */}
            <rect x="31" y="10" width="9" height="20" rx="4.5" fill="#123104" />
            <circle cx="35.5" cy="16" r="2.2" fill="#FAF6EE" />

            {/* Right binding ring */}
            <rect x="64" y="10" width="9" height="20" rx="4.5" fill="#123104" />
            <circle cx="68.5" cy="16" r="2.2" fill="#FAF6EE" />

            {/* Minimal clean header tick dots */}
            <rect x="31" y="34" width="16" height="3.5" rx="1.75" fill="#E6EFE0" fillOpacity="0.7" />
            <rect x="57" y="34" width="16" height="3.5" rx="1.75" fill="#E6EFE0" fillOpacity="0.45" />

            {/* Inner BS calendar grid tiles (row 1) */}
            <rect x="26" y="54" width="13" height="11" rx="3.5" fill="#EEF3E9" />
            <rect x="45.5" y="54" width="13" height="11" rx="3.5" fill="#123104" />
            <rect x="65" y="54" width="13" height="11" rx="3.5" fill="#FDE9EE" />
            <circle cx="71.5" cy="59.5" r="2.4" fill="#C82348" />

            {/* Inner BS calendar grid tiles (row 2) */}
            <rect x="26" y="70" width="13" height="11" rx="3.5" fill="#EEF3E9" />
            <rect x="45.5" y="70" width="13" height="11" rx="3.5" fill="#EEF3E9" />
            <rect x="65" y="70" width="13" height="11" rx="3.5" fill="#DCE8D4" />

            {/* Subtle cream dot inside highlighted active day tile */}
            <circle cx="52" cy="59.5" r="2.1" fill="#FAF6EE" />
          </svg>
        </div>

        {/* Stage 4: Wordmark ("Nepaayu") */}
        <h1 className="splash-wordmark font-display mt-5 text-[40px] font-extrabold leading-none tracking-[-0.03em] text-[#123104]">
          Nepaayu
        </h1>

        {/* Stage 3: Curved forest-green underline drawn via SVG stroke-dashoffset */}
        <svg
          width="176"
          height="20"
          viewBox="0 0 176 20"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="mt-2.5 block"
        >
          <path
            d="M14 14C56 3.5 120 3.5 162 13.5"
            pathLength="1"
            stroke="#123104"
            strokeWidth="4"
            strokeLinecap="round"
            className="splash-underline-path"
          />
        </svg>

        {/* Stage 5: Subtitle ("CALANDER") */}
        <p className="splash-subtitle mt-2.5 pl-[0.36em] text-[11px] font-semibold uppercase leading-none tracking-[0.36em] text-[#4C6144]">
          CALANDER
        </p>
      </div>
    </div>
  );
}
