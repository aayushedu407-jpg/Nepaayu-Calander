import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { getFocusableElements, getNextTrapFocusIndex } from './accessibility';
import { createScrollLockController } from './swipeDismiss';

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
  micro: 120,
  ui: 170,
  cell: 160,
  monthSlide: 240,
  monthSnap: 200,
  collapse: 200,
  viewEnter: 210,
  overlayEnter: 310,
  overlayExit: 220,
  toastExit: 180,
  navExpanded: 180,
  navCompact: 160,
  navHide: 160,
  splashSettle: 2450,
  splashExit: 260,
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

const openDialogFocusStack: number[] = [];
let nextDialogFocusId = 1;

export function isTopmostOverlayId(stack: readonly number[], id: number): boolean {
  return stack.length > 0 && stack[stack.length - 1] === id;
}

/**
 * Manages accessible dialog focus lifecycle:
 * - Captures the previously focused trigger element before opening
 * - Moves focus inside the dialog (preferring autofocus inputs, then first focusable control)
 * - Traps Tab / Shift+Tab cycling strictly inside the topmost open dialog
 * - Restores focus back to the trigger element when dismissed
 */
export function useDialogFocus(
  open: boolean,
  dialogRef: RefObject<HTMLElement | null>,
): void {
  const openerRef = useRef<HTMLElement | null>(null);
  const focusIdRef = useRef<number>(0);
  if (focusIdRef.current === 0) {
    focusIdRef.current = nextDialogFocusId++;
  }

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;

    const focusId = focusIdRef.current;
    openDialogFocusStack.push(focusId);

    const active = document.activeElement;
    openerRef.current = active instanceof HTMLElement ? active : null;

    const raf = window.requestAnimationFrame(() => {
      const container = dialogRef.current;
      if (!container || !isTopmostOverlayId(openDialogFocusStack, focusId)) return;
      if (container.contains(document.activeElement)) return;

      const preferred =
        container.querySelector<HTMLElement>('[data-autofocus], [autofocus]') ??
        getFocusableElements(container)[0] ??
        container;

      if (preferred === container && !container.hasAttribute('tabindex')) {
        container.setAttribute('tabindex', '-1');
      }
      preferred.focus({ preventScroll: true });
    });

    const handleTrapKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !isTopmostOverlayId(openDialogFocusStack, focusId)) return;
      const container = dialogRef.current;
      if (!container) return;
      const focusable = getFocusableElements(container);
      if (focusable.length === 0) {
        e.preventDefault();
        container.focus({ preventScroll: true });
        return;
      }

      const currentIdx = focusable.indexOf(document.activeElement as HTMLElement);
      const nextIdx = getNextTrapFocusIndex(currentIdx, focusable.length, e.shiftKey);
      if (nextIdx >= 0) {
        e.preventDefault();
        focusable[nextIdx]?.focus({ preventScroll: true });
      }
    };

    window.addEventListener('keydown', handleTrapKeyDown);
    return () => {
      const idx = openDialogFocusStack.lastIndexOf(focusId);
      if (idx !== -1) openDialogFocusStack.splice(idx, 1);
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', handleTrapKeyDown);
      const opener = openerRef.current;
      openerRef.current = null;
      if (opener && opener.isConnected) {
        window.requestAnimationFrame(() => {
          opener.focus({ preventScroll: true });
        });
      }
    };
  }, [open, dialogRef]);
}

const openOverlayEscapeStack: Array<{ id: number; onClose: () => void }> = [];
let nextOverlayEscapeId = 1;
let overlayEscapeListenerAttached = false;

function handleGlobalOverlayEscape(e: KeyboardEvent): void {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  const top = openOverlayEscapeStack[openOverlayEscapeStack.length - 1];
  if (!top) return;
  e.preventDefault();
  top.onClose();
}

function registerOverlayEscape(id: number, onClose: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const entry = { id, onClose };
  openOverlayEscapeStack.push(entry);
  if (!overlayEscapeListenerAttached) {
    window.addEventListener('keydown', handleGlobalOverlayEscape);
    overlayEscapeListenerAttached = true;
  }
  return () => {
    const idx = openOverlayEscapeStack.indexOf(entry);
    if (idx !== -1) openOverlayEscapeStack.splice(idx, 1);
    if (openOverlayEscapeStack.length === 0 && overlayEscapeListenerAttached) {
      window.removeEventListener('keydown', handleGlobalOverlayEscape);
      overlayEscapeListenerAttached = false;
    }
  };
}

let previousBodyOverflow = '';
let previousBodyOverscroll = '';
const bodyScrollLock = createScrollLockController(
  () => {
    if (typeof document === 'undefined') return;
    previousBodyOverflow = document.body.style.overflow;
    previousBodyOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'contain';
  },
  () => {
    if (typeof document === 'undefined') return;
    document.body.style.overflow = previousBodyOverflow;
    document.body.style.overscrollBehavior = previousBodyOverscroll;
  },
);

export function isTopmostActiveOverlay(id: number): boolean {
  if (openOverlayEscapeStack.length === 0) return true;
  return openOverlayEscapeStack[openOverlayEscapeStack.length - 1]?.id === id;
}

/**
 * Unified lifecycle hook for modals and bottom sheets:
 * manages exit presence, shared enter/exit classes, LIFO Escape dismissal,
 * ref-counted background scroll lock, and focus trapping.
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
  dialogRef: RefObject<HTMLDivElement | null>;
  overlayId: number;
} {
  const preset = kind === 'sheet' ? MOTION_PRESETS.bottomSheet : MOTION_PRESETS.modal;
  const { present, closing } = useExitPresence(open, durationMs ?? preset.exitMs);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const overlayIdRef = useRef<number>(0);
  if (overlayIdRef.current === 0) {
    overlayIdRef.current = nextOverlayEscapeId++;
  }

  useDialogFocus(open, dialogRef);

  useEffect(() => {
    if (!open) return;
    bodyScrollLock.acquire();
    const unregisterEscape = registerOverlayEscape(overlayIdRef.current, () => onCloseRef.current());
    return () => {
      unregisterEscape();
      bodyScrollLock.release();
    };
  }, [open]);

  const { backdropClass, panelClass } = getOverlayClasses(kind, closing);
  return { present, closing, backdropClass, panelClass, dialogRef, overlayId: overlayIdRef.current };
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

/**
 * Keeps `--app-vvh` synced to `window.visualViewport.height` so modals and bottom sheets
 * dynamically shrink above the Android/iOS soft keyboard without hiding pinned Save bars.
 */
export function useVisualViewportCssVar(): void {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const root = document.documentElement;

    const update = () => {
      const vv = window.visualViewport;
      const height = vv ? Math.round(vv.height) : window.innerHeight;
      root.style.setProperty('--app-vvh', `${height}px`);
      const keyboardOpen = vv ? window.innerHeight - vv.height > 130 : false;
      root.dataset.keyboardOpen = keyboardOpen ? 'true' : 'false';
    };

    update();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    return () => {
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);
}

/**
 * Ensures focused form fields inside scrollable modal containers scroll into view
 * smoothly after the Android software keyboard resizes the viewport.
 */
export function scrollFocusedFieldIntoView(target: EventTarget | null): void {
  if (typeof window === 'undefined' || !(target instanceof HTMLElement)) return;
  const tag = target.tagName;
  const isPickerTrigger = tag === 'BUTTON' && target.getAttribute('aria-haspopup') === 'listbox';
  if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !isPickerTrigger) return;
  window.setTimeout(() => {
    if (document.activeElement === target && target.isConnected) {
      target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, 120);
}

