import { Capacitor } from '@capacitor/core';
import { SplashScreen as NativeSplashScreen } from '@capacitor/splash-screen';
import { useEffect, useRef, useState } from 'react';
import { NepaayuLogo } from './NepaayuLogo';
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

/**
 * Pure vector launch splash for Nepaayu Calendar.
 *
 * Uses the exact approved NepaayuLogo mark on warm cream (#FAF6EE) with subtle
 * sage-green ambient tint. On Android, hides the native Capacitor SplashScreen
 * immediately on first paint (0ms fade overlap) so there is never a flash or
 * duplicate logo.
 *
 * Timeline (~880ms settle + 220ms exit fade, compositor-only):
 *   1. 0ms        Opaque warm cream backdrop active from index.html #boot-splash
 *   2. 0–340ms    Calendar icon settles gently into place
 *   3. 140–520ms  Curved forest-green underline draws via stroke-dashoffset
 *   4. 260–600ms  Nepaayu wordmark fades and glides upward cleanly
 *   5. 420–720ms  CALENDAR subtitle fades in, brief hold, then reveals homepage
 */
export function SplashScreen({ onExitStart, onFinish }: SplashScreenProps) {
  const [exiting, setExiting] = useState(false);
  const finishedRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);
  const scheduleRef = useRef(
    resolveSplashSchedule({
      reducedMotion: prefersReducedMotion(),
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

    // Remove the pre-paint #boot-splash veil now that React has painted the real vector splash.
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
        className="splash-glow pointer-events-none absolute inset-0"
      />

      <div className="relative flex items-center justify-center">
        {/* Stage 2: Exact approved Nepaayu calendar icon locked dead-center */}
        <div className="splash-icon">
          <NepaayuLogo size={104} showShadow />
        </div>

        {/* Wordmark, underline, and subtitle positioned below the stationary centered logo */}
        <div className="pointer-events-none absolute left-1/2 top-full mt-5 flex -translate-x-1/2 flex-col items-center whitespace-nowrap">
          {/* Stage 4: Wordmark ("Nepaayu") */}
          <h1 className="splash-wordmark font-display text-[40px] font-extrabold leading-none tracking-[-0.03em]">
            Nepaayu
          </h1>

          {/* Stage 3: Curved underline drawn via SVG stroke-dashoffset */}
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
              strokeWidth="4"
              strokeLinecap="round"
              className="splash-underline-path"
            />
          </svg>

          {/* Stage 5: Subtitle ("CALENDAR") */}
          <p className="splash-subtitle mt-2.5 pl-[0.36em] text-[11px] font-semibold uppercase leading-none tracking-[0.36em]">
            CALENDAR
          </p>
        </div>
      </div>
    </div>
  );
}
