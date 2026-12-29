import { useCallback, useEffect, useRef, useState } from 'react';
import type { TabId } from '../types/calendar';
import { resolveNavScrollStage, type NavScrollStage } from '../utils/scrollStage';

export interface UseScrollNavStageParams {
  activeTab: TabId;
  forceVisible?: boolean;
  /** True while overlays, keyboard, or active pill dragging should pause scroll transitions. */
  paused?: boolean;
}

export function useScrollNavStage({
  activeTab,
  forceVisible = false,
  paused = false,
}: UseScrollNavStageParams): {
  scrollStage: NavScrollStage;
  resetStage: () => void;
} {
  const [scrollStage, setScrollStage] = useState<NavScrollStage>('expanded');
  const stageRef = useRef<NavScrollStage>('expanded');
  const lastScrollYRef = useRef(0);
  const accumulatedDeltaRef = useRef(0);
  const lastTransitionAtRef = useRef(0);
  const ignoreUntilRef = useRef(0);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const resetStage = useCallback(() => {
    stageRef.current = 'expanded';
    lastScrollYRef.current = typeof window !== 'undefined' ? window.scrollY : 0;
    accumulatedDeltaRef.current = 0;
    lastTransitionAtRef.current = 0;
    ignoreUntilRef.current = typeof performance !== 'undefined' ? performance.now() + 160 : 0;
    setScrollStage('expanded');
  }, []);

  useEffect(() => {
    resetStage();
  }, [activeTab, forceVisible, resetStage]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let rafId = 0;
    lastScrollYRef.current = window.scrollY;

    const update = () => {
      rafId = 0;
      if (pausedRef.current) return;
      const nowMs = performance.now();
      if (nowMs < ignoreUntilRef.current) {
        lastScrollYRef.current = window.scrollY;
        accumulatedDeltaRef.current = 0;
        return;
      }

      const maxScrollY = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const result = resolveNavScrollStage({
        scrollY: window.scrollY,
        lastScrollY: lastScrollYRef.current,
        currentStage: stageRef.current,
        accumulatedDelta: accumulatedDeltaRef.current,
        maxScrollY,
        nowMs,
        lastTransitionAtMs: lastTransitionAtRef.current,
      });

      lastScrollYRef.current = result.nextAnchorY;
      accumulatedDeltaRef.current = result.nextAccumulatedDelta;

      if (result.didTransition) {
        stageRef.current = result.stage;
        lastTransitionAtRef.current = nowMs;
        setScrollStage(result.stage);
      }
    };

    const schedule = () => {
      if (rafId === 0) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);

  return { scrollStage, resetStage };
}
