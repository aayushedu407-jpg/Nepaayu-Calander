import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Unified Nepaayu Calendar Motion System.
 * Single source of truth for easing curves, durations, class presets,
 * splash scheduling, overlay presence, Escape handling, and list collapse.
 */

export const MOTION_EASING = {
  /** Calm deceleration without distracting overshoot bounce. */
  standard: 'cubic-bezier(0.22, 1, 0.36, 1)',
  /** Smooth exit acceleration for dismissing modals, sheets, and toasts. */
  exit: 'cubic-bezier(0.4, 0, 1, 1)',
  /** Symmetric easing for fades, hides, and floating nav collapse. */
  gentle: 'cubic-bezier(0.4, 0, 0.2, 1)',
  /** Crisp response for tactile press feedback. */
  micro: 'cubic-bezier(0.2, 0, 0, 1)',
} as const;

export const MOTION_DURATION_MS = {
  micro: 140,
  ui: 220,
  cell: 190,
  monthSlide: 260,
  monthSnap: 200,
  collapse: 240,
  viewEnter: 320,
  overlayEnter: 300,
  overlayExit: 240,
  toastExit: 220,
  navExpanded: 280,
  navCompact: 240,
  navHide: 220,
  splashSettle: 880,
  splashExit: 220,
  splashReduced: 120,
} as const;

export const MOTION_PRESETS = {
  pageTransition: {
    enterClass: 'animate-view-enter',
    durationMs: MOTION_DURATION_MS.viewEnter,
  },
  monthTransition: {
    slideDurationMs: MOTION_DURATION_MS.monthSlide,
    snapDurationMs: MOTION_DURATION_MS.monthSnap,
    easing: MOTION_EASING.standard,
    headerNextClass: 'animate-month-next',
    headerPrevClass: 'animate-month-prev',
  },
  modal: {
    backdropEnterClass: 'animate-backdrop-enter',
    backdropExitClass: 'animate-backdrop-exit pointer-events-none',
    panelEnterClass: 'animate-modal-enter',
    panelExitClass: 'animate-modal-exit',
    enterMs: MOTION_DURATION_MS.overlayEnter,
    exitMs: MOTION_DURATION_MS.overlayExit,
  },
  bottomSheet: {
    backdropEnterClass: 'animate-backdrop-enter',
    backdropExitClass: 'animate-backdrop-exit pointer-events-none',
    panelEnterClass: 'animate-sheet-enter',
    panelExitClass: 'animate-sheet-exit',
    enterMs: MOTION_DURATION_MS.overlayEnter,
    exitMs: MOTION_DURATION_MS.overlayExit,
  },
  toast: {
    enterClass: 'animate-fade-slide',
    exitClass: 'animate-toast-exit pointer-events-none',
    exitMs: MOTION_DURATION_MS.toastExit,
  },
  dateSelection: {
    cellClass: 'animate-cell-pop',
    checkInClass: 'animate-selection-in',
    contentClass: 'animate-fade-slide',
  },
  tabSwitch: {
    viewEnterClass: 'animate-view-enter',
    indicatorTransition: `transform ${MOTION_DURATION_MS.ui}ms ${MOTION_EASING.standard}, opacity ${MOTION_DURATION_MS.micro}ms ${MOTION_EASING.gentle}`,
  },
  floatingNav: {
    settleEasing: MOTION_EASING.standard,
    hideEasing: MOTION_EASING.gentle,
    expandDurationMs: MOTION_DURATION_MS.navExpanded,
    compactDurationMs: MOTION_DURATION_MS.navCompact,
    hideDurationMs: MOTION_DURATION_MS.navHide,
  },
  button: {
    pressableClass: 'pressable',
  },
  listCollapse: {
    rowClass: 'collapse-row',
    innerClass: 'collapse-row-inner',
    durationMs: MOTION_DURATION_MS.collapse,
  },
} as const;

export type OverlayMotionKind = 'modal' | 'sheet';

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function hasAutostartParam(search?: string): boolean {
  try {
    const query =
      typeof search === 'string'
        ? search
        : typeof window !== 'undefined'
          ? window.location.search
          : '';
    return new URLSearchParams(query).get('autostart') === '1';
  } catch {
    return false;
  }
}

export interface SplashSchedule {
  immediateSkip: boolean;
  settleMs: number;
  exitMs: number;
}

/**
 * Pure launch splash schedule calculation.
 * Keeps standard launch brisk (~880ms mark reveal + 220ms exit fade), honors
 * reduced-motion preferences, and skips immediately when `?autostart=1`.
 */
export function resolveSplashSchedule(options: {
  reducedMotion: boolean;
  autostart: boolean;
}): SplashSchedule {
  if (options.autostart) {
    return {
      immediateSkip: true,
      settleMs: 0,
      exitMs: 0,
    };
  }
  if (options.reducedMotion) {
    return {
      immediateSkip: false,
      settleMs: MOTION_DURATION_MS.splashReduced,
      exitMs: MOTION_DURATION_MS.splashReduced,
    };
  }
  return {
    immediateSkip: false,
    settleMs: MOTION_DURATION_MS.splashSettle,
    exitMs: MOTION_DURATION_MS.splashExit,
  };
}

export function getOverlayClasses(
  kind: OverlayMotionKind,
  closing: boolean,
): { backdropClass: string; panelClass: string } {
  const preset = kind === 'sheet' ? MOTION_PRESETS.bottomSheet : MOTION_PRESETS.modal;
  return {
    backdropClass: closing ? preset.backdropExitClass : preset.backdropEnterClass,
    panelClass: closing ? preset.panelExitClass : preset.panelEnterClass,
  };
}

/**
 * Keeps a mounting/unmounting overlay in the DOM while its exit animation plays,
 * safely cancelling stale exit timers if quickly re-opened.
 */
export function useExitPresence(
  open: boolean,
  durationMs: number = MOTION_DURATION_MS.overlayExit,
): { present: boolean; closing: boolean } {
  const [present, setPresent] = useState(open);

  useEffect(() => {
    if (open) {
      setPresent(true);
      return;
    }
    if (!present) return;

    if (prefersReducedMotion()) {
      setPresent(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setPresent(false);
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [open, present, durationMs]);

  return {
    present: open || present,
    closing: !open && present,
  };
}

/**
 * Unified lifecycle hook for modals and bottom sheets:
 * manages exit presence, shared enter/exit classes, and Escape dismissal.
 */
export function useOverlayPresence(
  open: boolean,
  onClose: () => void,
  kind: OverlayMotionKind = 'modal',
  durationMs?: number,
): {
  present: boolean;
  closing: boolean;
  backdropClass: string;
  panelClass: string;
} {
  const preset = kind === 'sheet' ? MOTION_PRESETS.bottomSheet : MOTION_PRESETS.modal;
  const { present, closing } = useExitPresence(open, durationMs ?? preset.exitMs);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const { backdropClass, panelClass } = getOverlayClasses(kind, closing);
  return { present, closing, backdropClass, panelClass };
}

/**
 * Preserves the last non-null entity while a modal/sheet is playing its exit animation.
 */
export function useLatchedValue<T>(open: boolean, value: T | null): T | null {
  const lastRef = useRef<T | null>(value);
  if (open && value !== null) {
    lastRef.current = value;
  }
  return value ?? lastRef.current;
}

/**
 * Smooth grid-row collapse helper prior to committing item deletion.
 */
export function useCollapseRemoval<TItem extends { id: string }>(
  onCommitDelete: (item: TItem) => void,
  durationMs: number = MOTION_DURATION_MS.collapse,
): {
  removingIds: ReadonlySet<string>;
  triggerRemoval: (item: TItem) => void;
} {
  const [removingIds, setRemovingIds] = useState<Set<string>>(() => new Set());
  const timersRef = useRef<Map<string, number>>(new Map());
  const onCommitRef = useRef(onCommitDelete);
  onCommitRef.current = onCommitDelete;

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const triggerRemoval = useCallback(
    (item: TItem) => {
      if (prefersReducedMotion()) {
        onCommitRef.current(item);
        return;
      }
      if (timersRef.current.has(item.id)) return;
      setRemovingIds((prev) => {
        const next = new Set(prev);
        next.add(item.id);
        return next;
      });
      const timer = window.setTimeout(() => {
        timersRef.current.delete(item.id);
        setRemovingIds((prev) => {
          const next = new Set(prev);
          next.delete(item.id);
          return next;
        });
        onCommitRef.current(item);
      }, durationMs);
      timersRef.current.set(item.id, timer);
    },
    [durationMs],
  );

  return { removingIds, triggerRemoval };
}
