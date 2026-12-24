import { Capacitor } from '@capacitor/core';
import { SplashScreen as NativeSplashScreen } from '@capacitor/splash-screen';
import { useEffect, useRef, useState } from 'react';
import { NepaayuLogo } from './NepaayuLogo';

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
 * Pure vector launch splash for Nepaayu Calendar.
 *
 * Uses the exact approved NepaayuLogo mark on warm cream (#FAF6EE) with subtle
 * sage-green ambient tint. On Android, hides the native Capacitor SplashScreen
 * immediately on first paint (0ms fade overlap) so there is never a flash or
 * duplicate logo.
 *
 * Timeline (~1.65s settle + 320ms cross-fade, compositor-only):
 *   1. 0ms         Opaque warm cream backdrop active immediately
 *   2. 80–600ms    Calendar icon settles gently into place
 *   3. 420–1000ms  Curved forest-green underline draws via stroke-dashoffset
 *   4. 700–1180ms  Nepaayu wordmark fades and glides upward by 10px
 *   5. 980–1380ms  CALENDAR subtitle fades in with calm letter-spacing
 *   6. 1380–1650ms Holds settled logo, then softly cross-fades to the calendar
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
    // Immediately replace the native splash frame with our matching cream surface
    // (fadeOutDuration: 0 prevents overlapping/duplicate logos during handoff).
    try {
      if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('SplashScreen')) {
        void NativeSplashScreen.hide({ fadeOutDuration: 0 }).catch(() => {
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
      aria-label="Opening Nepaayu Calendar"
      data-testid="splash-screen"
      onClick={triggerExit}
      className={`splash-overlay fixed inset-0 z-[100] flex select-none items-center justify-center ${
        exiting ? 'splash-overlay--exit pointer-events-none' : 'pointer-events-auto'
      }`}
    >
      {/* Subtle static ambient botanical sage wash (no animated blur/repaints) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(620px 360px at 50% 38%, rgba(212, 228, 194, 0.44) 0%, transparent 72%)',
        }}
      />

      <div className="relative flex flex-col items-center">
        {/* Stage 2: Exact approved Nepaayu calendar icon */}
        <div className="splash-icon">
          <NepaayuLogo size={104} showShadow />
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

        {/* Stage 5: Subtitle ("CALENDAR") */}
        <p className="splash-subtitle mt-2.5 pl-[0.36em] text-[11px] font-semibold uppercase leading-none tracking-[0.36em] text-[#4C6144]">
          CALENDAR
        </p>
      </div>
    </div>
  );
}
