import { Cake, CalendarDays, Plus, Sparkles } from 'lucide-react';
import { memo, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { HapticIntensity, TabId } from '../types/calendar';
import { triggerHapticLight } from '../utils/haptics';
import { MOTION_DURATION_MS, MOTION_EASING } from '../utils/motion';
import { resolveNavScrollStage, type NavScrollStage } from '../utils/scrollStage';

interface BottomNavProps {
  activeTab: TabId;
  /** Forces the floating navigation bar back to expanded state when set. */
  forceVisible?: boolean;
  hiddenForOverlay?: boolean;
  hapticsEnabled?: boolean;
  hapticIntensity?: HapticIntensity;
  onSelectTab: (tab: TabId) => void;
  onAddBirthday: () => void;
  onOpenCreate?: () => void;
  isHomepage?: boolean;
}

const NAV_ITEMS: Array<{
  id: Exclude<TabId, 'settings' | 'yearly' | 'alerts'>;
  label: string;
  icon: typeof CalendarDays;
}> = [
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'birthdays', label: 'Birthdays', icon: Cake },
  { id: 'holidays', label: 'Holidays', icon: Sparkles },
];

// Relaxed OxygenOS-style curves for unhurried, fluid pill transitions.
const OXYGEN_FLOW_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const OXYGEN_SETTLE_EASING = 'cubic-bezier(0.25, 1, 0.5, 1)';
const OXYGEN_EXIT_EASING = 'cubic-bezier(0.4, 0, 0.2, 1)';
const OXYGEN_FADE_EASING = 'cubic-bezier(0.32, 0, 0.2, 1)';

const DRAG_ACTIVATION_PX = 6;
const NAV_TRACK_PADDING_PX = 4;

function isEditableElementFocused(): boolean {
  if (typeof document === 'undefined') return false;
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return false;
  const tag = active.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return active.isContentEditable;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export const BottomNav = memo(function BottomNav({
  activeTab,
  forceVisible = false,
  hiddenForOverlay = false,
  hapticsEnabled = true,
  hapticIntensity = 'medium',
  onSelectTab,
  onAddBirthday,
  onOpenCreate,
  isHomepage = false,
}: BottomNavProps) {
  const activeIndex = NAV_ITEMS.findIndex((item) => item.id === activeTab);
  const pillVisible = activeIndex >= 0;
  const safeIndex = pillVisible ? activeIndex : 0;

  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [scrollStage, setScrollStage] = useState<NavScrollStage>('expanded');
  const [dragProgress, setDragProgress] = useState<number | null>(null);

  const navRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<NavScrollStage>('expanded');
  const lastScrollYRef = useRef(0);
  const accumulatedDeltaRef = useRef(0);
  const lastTransitionAtRef = useRef(0);
  const overlayOrKeyboardRef = useRef(false);
  const suppressClickRef = useRef(false);
  const suppressResetTimerRef = useRef<number | null>(null);
  const pointerStateRef = useRef<{
    pointerId: number;
    startX: number;
    dragging: boolean;
    lastIndex: number;
  } | null>(null);

  // Tuck bottom navigation cleanly when the software keyboard is open so it never floats over inputs.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vv = window.visualViewport;
    let baselineHeight = window.innerHeight;

    const syncKeyboardState = () => {
      if (window.innerHeight > baselineHeight) {
        baselineHeight = window.innerHeight;
      }
      const viewportHeight = vv ? vv.height : window.innerHeight;
      const heightCompressed = baselineHeight - viewportHeight > 130;
      setKeyboardOpen(heightCompressed && isEditableElementFocused());
    };

    const onFocusChange = () => {
      window.setTimeout(syncKeyboardState, 60);
    };

    vv?.addEventListener('resize', syncKeyboardState);
    window.addEventListener('resize', syncKeyboardState, { passive: true });
    document.addEventListener('focusin', onFocusChange);
    document.addEventListener('focusout', onFocusChange);

    return () => {
      vv?.removeEventListener('resize', syncKeyboardState);
      window.removeEventListener('resize', syncKeyboardState);
      document.removeEventListener('focusin', onFocusChange);
      document.removeEventListener('focusout', onFocusChange);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (suppressResetTimerRef.current !== null) {
        window.clearTimeout(suppressResetTimerRef.current);
      }
    };
  }, []);

  overlayOrKeyboardRef.current = hiddenForOverlay || keyboardOpen || forceVisible;

  // Reset to expanded whenever switching tabs or forcing visibility.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    stageRef.current = 'expanded';
    lastScrollYRef.current = window.scrollY;
    accumulatedDeltaRef.current = 0;
    lastTransitionAtRef.current = 0;
    pointerStateRef.current = null;
    setDragProgress(null);
    setScrollStage('expanded');
  }, [activeTab, forceVisible]);

  // Progressive 3-stage scroll animation:
  // expanded -> compact (labels fade first, then pill shrinks in length & breadth) -> hidden (relaxed drop & fade).
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let rafId = 0;
    lastScrollYRef.current = window.scrollY;

    const update = () => {
      rafId = 0;
      if (overlayOrKeyboardRef.current || pointerStateRef.current?.dragging) return;

      const maxScrollY = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const nowMs = performance.now();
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

    const onScroll = () => {
      if (rafId === 0) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    const onResize = () => {
      if (rafId === 0) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const hidden = hiddenForOverlay || keyboardOpen || (!forceVisible && scrollStage === 'hidden');
  // Stay compact while hidden so labels never flash open during drop-down or rise-up glides.
  const compact = !forceVisible && (scrollStage === 'compact' || scrollStage === 'hidden');
  const effectiveStage: NavScrollStage = hidden ? 'hidden' : compact ? 'compact' : 'expanded';

  const isDragging = dragProgress !== null;
  const displayIndex = isDragging ? dragProgress : safeIndex;
  const visualActiveIndex = isDragging
    ? Math.round(dragProgress)
    : pillVisible
      ? activeIndex
      : -1;

  // Dimensions shrink visibly in BOTH length (width) and breadth (height) when compact.
  const fabSize = compact ? 42 : isHomepage ? 54 : 50;
  const rowGapPx = compact ? 8 : isHomepage ? 10 : 8;
  const expandedNavWidth = `calc(100% - ${fabSize + rowGapPx}px)`;
  const navWidth = compact ? '196px' : expandedNavWidth;
  const navHeight = compact ? 42 : isHomepage ? 56 : 52;
  const iconSizeClass = compact
    ? 'h-[19px] w-[19px]'
    : isHomepage
      ? 'h-[20px] w-[20px]'
      : 'h-[18px] w-[18px]';

  // Choreographed sequential delays (OxygenOS relaxed feel):
  // Collapse: labels fade/collapse FIRST (0ms), then pill shrinks in length & breadth (230ms delay).
  // Expand: pill grows in length & breadth FIRST (0ms), then labels fade/rise back in (260ms delay).
  const sizeDelayMs = compact ? 230 : 0;
  const sizeWidthDurationMs = compact ? 540 : 520;
  const sizeHeightDurationMs = compact ? 480 : 480;

  const labelOpacityDurationMs = compact ? 240 : 360;
  const labelOpacityDelayMs = compact ? 0 : 260;
  const labelBoxDurationMs = compact ? 280 : 380;
  const labelBoxDelayMs = compact ? 30 : 220;

  const wrapperTransformDurationMs = hidden ? 600 : 560;
  const wrapperOpacityDurationMs = hidden ? 500 : 460;
  const wrapperOpacityDelayMs = hidden ? 60 : 0;
  const wrapperTransformEasing = hidden ? OXYGEN_EXIT_EASING : OXYGEN_FLOW_EASING;
  const wrapperOpacityEasing = hidden ? OXYGEN_FADE_EASING : OXYGEN_FLOW_EASING;

  const slotPct = 100 / NAV_ITEMS.length;
  const clipLeftPct = displayIndex * slotPct;
  const clipRightPct = (NAV_ITEMS.length - 1 - displayIndex) * slotPct;
  const pillActive = pillVisible || isDragging;
  const pillTransformDuration = isDragging ? '0ms' : '440ms';
  const labelStyle = {
    opacity: compact ? 0 : 1,
    maxHeight: compact ? '0px' : '14px',
    marginTop: compact ? '0px' : isHomepage ? '3px' : '2px',
    transform: compact ? 'translate3d(0, 4px, 0) scale(0.84)' : 'translate3d(0, 0, 0) scale(1)',
    transitionProperty: 'opacity, max-height, margin-top, transform',
    transitionDuration: `${labelOpacityDurationMs}ms, ${labelBoxDurationMs}ms, ${labelBoxDurationMs}ms, ${labelBoxDurationMs}ms`,
    transitionDelay: `${labelOpacityDelayMs}ms, ${labelBoxDelayMs}ms, ${labelBoxDelayMs}ms, ${labelBoxDelayMs}ms`,
    transitionTimingFunction: `${OXYGEN_FLOW_EASING}, ${OXYGEN_FLOW_EASING}, ${OXYGEN_FLOW_EASING}, ${OXYGEN_FLOW_EASING}`,
  };

  const computeProgressFromClientX = (clientX: number): number => {
    const rect = navRef.current?.getBoundingClientRect();
    if (!rect) return safeIndex;
    const trackLeft = rect.left + NAV_TRACK_PADDING_PX;
    const trackWidth = Math.max(1, rect.width - NAV_TRACK_PADDING_PX * 2);
    const slotWidth = trackWidth / NAV_ITEMS.length;
    const raw = (clientX - trackLeft - slotWidth / 2) / slotWidth;
    return clamp(raw, 0, NAV_ITEMS.length - 1);
  };

  const scheduleClearSuppressClick = () => {
    if (suppressResetTimerRef.current !== null) {
      window.clearTimeout(suppressResetTimerRef.current);
    }
    suppressResetTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
      suppressResetTimerRef.current = null;
    }, 80);
  };

  const handleNavPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (hidden) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    suppressClickRef.current = false;
    pointerStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      dragging: false,
      lastIndex: safeIndex,
    };
  };

  const handleNavPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const state = pointerStateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;

    if (!state.dragging) {
      if (Math.abs(event.clientX - state.startX) < DRAG_ACTIVATION_PX) return;
      state.dragging = true;
      suppressClickRef.current = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }

    const progress = computeProgressFromClientX(event.clientX);
    setDragProgress(progress);

    const hoveredIndex = Math.round(progress);
    if (hoveredIndex !== state.lastIndex) {
      state.lastIndex = hoveredIndex;
      triggerHapticLight(hapticsEnabled, hapticIntensity);
    }
  };

  const finishNavPointer = (event: ReactPointerEvent<HTMLElement>, commitTab: boolean) => {
    const state = pointerStateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;

    const wasDragging = state.dragging;
    const finalIndex = Math.round(computeProgressFromClientX(event.clientX));
    if (wasDragging) {
      try {
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      } catch {
        // Ignore if capture was already released by the browser.
      }
    }

    pointerStateRef.current = null;
    setDragProgress(null);

    if (wasDragging) {
      scheduleClearSuppressClick();
      if (commitTab) {
        const target = NAV_ITEMS[finalIndex];
        if (target && target.id !== activeTab) {
          onSelectTab(target.id);
        }
      }
    }
  };

  const handleTabClick = (tabId: TabId) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    triggerHapticLight(hapticsEnabled, hapticIntensity);
    if (tabId !== activeTab) {
      onSelectTab(tabId);
    }
  };

  const handleQuickAddClick = () => {
    triggerHapticLight(hapticsEnabled, hapticIntensity);
    (onOpenCreate ?? onAddBirthday)();
  };

  return (
    <div
      style={{
        transform: hidden ? 'translate3d(0, 128%, 0)' : 'translate3d(0, 0, 0)',
        opacity: hidden ? 0 : 1,
        transitionProperty: 'transform, opacity',
        transitionDuration: `${wrapperTransformDurationMs}ms, ${wrapperOpacityDurationMs}ms`,
        transitionDelay: `0ms, ${wrapperOpacityDelayMs}ms`,
        transitionTimingFunction: `${wrapperTransformEasing}, ${wrapperOpacityEasing}`,
      }}
      data-scroll-stage={effectiveStage}
      data-scroll-hidden={hidden ? 'true' : 'false'}
      data-home-nav={isHomepage ? 'true' : undefined}
      data-nav-dragging={isDragging ? 'true' : 'false'}
      aria-hidden={hidden || undefined}
      className={`fixed inset-x-0 bottom-0 z-40 will-change-[transform,opacity] motion-reduce:!transform-none motion-reduce:!transition-none md:hidden ${
        isHomepage ? 'home-bottom-nav-wrap pointer-events-none' : 'frosted-glass-bar safe-bottom-nav'
      } ${!isHomepage && hidden ? 'pointer-events-none' : !isHomepage ? 'pointer-events-auto' : ''}`}
    >
      <div
        style={{
          gap: `${rowGapPx}px`,
          transition: `gap ${sizeHeightDurationMs}ms ${OXYGEN_FLOW_EASING} ${sizeDelayMs}ms`,
        }}
        className={`mx-auto flex w-full items-center justify-center motion-reduce:!transition-none ${
          isHomepage
            ? `max-w-[440px] px-3.5 pt-2 ${hidden ? 'pointer-events-none' : 'pointer-events-auto'}`
            : `max-w-[460px] px-3 pt-1.5 ${hidden ? 'pointer-events-none' : 'pointer-events-auto'}`
        }`}
      >
        <nav
          ref={navRef}
          aria-label="Mobile navigation"
          onPointerDown={handleNavPointerDown}
          onPointerMove={handleNavPointerMove}
          onPointerUp={(event) => finishNavPointer(event, true)}
          onPointerCancel={(event) => finishNavPointer(event, false)}
          style={{
            width: navWidth,
            height: `${navHeight}px`,
            transitionProperty: 'width, height',
            transitionDuration: `${sizeWidthDurationMs}ms, ${sizeHeightDurationMs}ms`,
            transitionDelay: `${sizeDelayMs}ms, ${sizeDelayMs}ms`,
            transitionTimingFunction: `${OXYGEN_FLOW_EASING}, ${OXYGEN_FLOW_EASING}`,
          }}
          className={`relative flex shrink-0 touch-none select-none items-center rounded-full p-1 will-change-[width,height] motion-reduce:!transition-none ${
            isHomepage ? 'home-bottom-nav-bar' : 'bg-[var(--bg-secondary)]'
          }`}
        >
          {/* Gliding active selection pill — follows pointer 1:1 while press-sliding */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1 left-1 top-1 rounded-full bg-[var(--accent)] will-change-[transform,opacity] motion-reduce:!transition-none"
            style={{
              width: `calc((100% - 0.5rem) / ${NAV_ITEMS.length})`,
              opacity: pillActive ? 1 : 0,
              transform: `translate3d(${displayIndex * 100}%, 0, 0)`,
              boxShadow: isDragging ? '0 3px 12px rgba(18, 49, 4, 0.24)' : 'none',
              transitionProperty: 'transform, opacity, box-shadow',
              transitionDuration: `${pillTransformDuration}, ${MOTION_DURATION_MS.micro}ms, 260ms`,
              transitionTimingFunction: `${OXYGEN_SETTLE_EASING}, ${OXYGEN_SETTLE_EASING}, ${OXYGEN_SETTLE_EASING}`,
            }}
          />

          {/* Base interactive buttons (dark/muted ink for everything outside the active pill) */}
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                aria-label={item.label}
                tabIndex={hidden ? -1 : undefined}
                onClick={() => handleTabClick(item.id)}
                className={`relative z-10 flex h-full min-w-0 flex-1 select-none flex-col items-center justify-center rounded-full px-0.5 text-[var(--text-muted)] transition-colors duration-200 hover:text-[var(--text-ink)] focus-visible:outline-2 focus-visible:outline-offset-1 ${
                  compact ? 'min-h-[34px]' : 'min-h-[44px]'
                } ${isDragging ? 'cursor-grabbing' : 'pressable'}`}
              >
                <span className="relative flex h-[20px] w-[20px] items-center justify-center">
                  <Icon aria-hidden="true" className={iconSizeClass} strokeWidth={1.8} />
                </span>
                <span
                  style={labelStyle}
                  aria-hidden={compact || undefined}
                  className={`max-w-full overflow-hidden truncate leading-none tracking-tight will-change-[opacity,transform] motion-reduce:!transition-none ${
                    isHomepage ? 'text-[10.5px]' : 'text-[11px]'
                  } font-medium`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}

          {/* Foreground contrast layer clipped 1:1 to the gliding pill so partial letters stay razor-crisp while sliding */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-1 z-20 flex items-center will-change-[clip-path,opacity] motion-reduce:!transition-none"
            style={{
              opacity: pillActive ? 1 : 0,
              clipPath: `inset(0% ${clipRightPct}% 0% ${clipLeftPct}% round 9999px)`,
              transitionProperty: 'clip-path, opacity',
              transitionDuration: `${pillTransformDuration}, ${MOTION_DURATION_MS.micro}ms`,
              transitionTimingFunction: `${OXYGEN_SETTLE_EASING}, ${OXYGEN_SETTLE_EASING}`,
            }}
          >
            {NAV_ITEMS.map((item, idx) => {
              const Icon = item.icon;
              const visuallyActive = idx === visualActiveIndex;
              return (
                <div
                  key={item.id}
                  className="flex h-full min-w-0 flex-1 flex-col items-center justify-center px-0.5 text-[var(--accent-contrast)]"
                >
                  <span className="relative flex h-[20px] w-[20px] items-center justify-center">
                    <Icon
                      aria-hidden="true"
                      className={iconSizeClass}
                      strokeWidth={visuallyActive ? 2.2 : 1.9}
                    />
                  </span>
                  <span
                    style={labelStyle}
                    className={`max-w-full overflow-hidden truncate leading-none tracking-tight will-change-[opacity,transform] motion-reduce:!transition-none ${
                      isHomepage ? 'text-[10.5px]' : 'text-[11px]'
                    } font-bold`}
                  >
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>
        </nav>

        {/* Integrated quick-add action button matching floating bar height */}
        <button
          type="button"
          data-testid="bottom-nav-create-btn"
          tabIndex={hidden ? -1 : undefined}
          onClick={handleQuickAddClick}
          aria-label="Create birthday, reminder, or event"
          style={{
            width: `${fabSize}px`,
            height: `${fabSize}px`,
            transitionProperty: 'width, height, transform',
            transitionDuration: `${sizeHeightDurationMs}ms, ${sizeHeightDurationMs}ms, ${MOTION_DURATION_MS.micro}ms`,
            transitionDelay: `${sizeDelayMs}ms, ${sizeDelayMs}ms, 0ms`,
            transitionTimingFunction: `${OXYGEN_FLOW_EASING}, ${OXYGEN_FLOW_EASING}, ${MOTION_EASING.micro}`,
          }}
          className={`pressable flex shrink-0 items-center justify-center rounded-full text-[var(--accent-contrast)] hover:brightness-[1.06] focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:!transition-none ${
            isHomepage ? 'home-bottom-nav-fab' : 'frosted-glass-fab'
          }`}
        >
          <Plus
            aria-hidden="true"
            className={compact ? 'h-5 w-5' : isHomepage ? 'h-6 w-6' : 'h-[22px] w-[22px]'}
            strokeWidth={2.3}
          />
        </button>
      </div>
    </div>
  );
});
