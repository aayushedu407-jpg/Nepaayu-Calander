import { Cake, CalendarDays, Plus, Search, Sparkles } from 'lucide-react';
import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import type { HapticIntensity, TabId } from '../types/calendar';
import { useLongPress } from '../hooks/useLongPress';
import { useScrollNavStage } from '../hooks/useScrollNavStage';
import { triggerHapticLight } from '../utils/haptics';
import { MOTION_DURATION_MS, MOTION_EASING } from '../utils/motion';
import type { NavScrollStage } from '../utils/scrollStage';
import { AnimatedNavIcon, type NavIconVariant } from './AnimatedNavIcon';
import { LongPressShortcutMenu, type TabShortcutItem } from './LongPressShortcutMenu';

export type PrimaryTabId = Exclude<TabId, 'settings' | 'yearly' | 'alerts'>;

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
  onOpenSearch?: () => void;
  actionMenuOpen?: boolean;
  onToggleActionMenu?: () => void;
  fabRef?: RefObject<HTMLButtonElement | null>;
  tabShortcuts?: Partial<Record<PrimaryTabId, TabShortcutItem[]>>;
  shortcutMenuOpen?: boolean;
  onShortcutMenuOpenChange?: (open: boolean) => void;
  isHomepage?: boolean;
}

const NAV_ITEMS: Array<{
  id: PrimaryTabId;
  label: string;
  icon: typeof CalendarDays;
  variant: NavIconVariant;
}> = [
  { id: 'calendar', label: 'Calendar', icon: CalendarDays, variant: 'calendar' },
  { id: 'birthdays', label: 'Birthdays', icon: Cake, variant: 'birthdays' },
  { id: 'holidays', label: 'Holidays', icon: Sparkles, variant: 'holidays' },
];

// Crisp OxygenOS deceleration curves within the 150-400ms animation budget.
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
  onOpenSearch,
  actionMenuOpen = false,
  onToggleActionMenu,
  fabRef: externalFabRef,
  tabShortcuts,
  shortcutMenuOpen,
  onShortcutMenuOpenChange,
  isHomepage = false,
}: BottomNavProps) {
  const activeIndex = NAV_ITEMS.findIndex((item) => item.id === activeTab);
  const pillVisible = activeIndex >= 0;
  const safeIndex = pillVisible ? activeIndex : 0;

  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [dragProgress, setDragProgress] = useState<number | null>(null);
  const [pulseKeys, setPulseKeys] = useState<Record<PrimaryTabId, number>>({
    calendar: 0,
    birthdays: 0,
    holidays: 0,
  });
  const [shortcutState, setShortcutState] = useState<{
    tab: PrimaryTabId;
    title: string;
    anchorRect: { left: number; width: number; top: number };
  } | null>(null);

  const navRef = useRef<HTMLElement | null>(null);
  const internalFabRef = useRef<HTMLButtonElement | null>(null);
  const fabButtonRef = externalFabRef ?? internalFabRef;
  const tabBtnRefs = useRef<Partial<Record<PrimaryTabId, HTMLButtonElement | null>>>({});
  const suppressClickRef = useRef(false);
  const suppressResetTimerRef = useRef<number | null>(null);
  const pointerStateRef = useRef<{
    pointerId: number;
    startX: number;
    dragging: boolean;
    lastIndex: number;
  } | null>(null);

  const closeShortcutMenu = useCallback(() => {
    setShortcutState(null);
    onShortcutMenuOpenChange?.(false);
  }, [onShortcutMenuOpenChange]);

  // Allow parent Back-button handler to dismiss the open shortcut popover cleanly.
  useEffect(() => {
    if (shortcutMenuOpen === false && shortcutState !== null) {
      setShortcutState(null);
    }
  }, [shortcutMenuOpen, shortcutState]);

  const { scrollStage } = useScrollNavStage({
    activeTab,
    forceVisible,
    paused:
      hiddenForOverlay ||
      keyboardOpen ||
      forceVisible ||
      actionMenuOpen ||
      shortcutState !== null ||
      dragProgress !== null,
  });

  const triggerTabPulse = useCallback((tabId: PrimaryTabId) => {
    setPulseKeys((prev) => ({ ...prev, [tabId]: prev[tabId] + 1 }));
  }, []);

  const longPress = useLongPress({
    delayMs: 420,
    cancelDistancePx: DRAG_ACTIVATION_PX,
    onLongPress: ({ key }) => {
      const tabId = key as PrimaryTabId;
      const items = tabShortcuts?.[tabId];
      if (!items || items.length === 0) return;
      const btn = tabBtnRefs.current[tabId];
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const meta = NAV_ITEMS.find((n) => n.id === tabId);
      pointerStateRef.current = null;
      setDragProgress(null);
      suppressClickRef.current = true;
      triggerHapticLight(hapticsEnabled, hapticIntensity);
      setShortcutState({
        tab: tabId,
        title: meta?.label ?? tabId,
        anchorRect: { left: rect.left, width: rect.width, top: rect.top },
      });
      onShortcutMenuOpenChange?.(true);
    },
  });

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

  // Reset transient drag/menu state on tab switch.
  useEffect(() => {
    pointerStateRef.current = null;
    setDragProgress(null);
    longPress.cancel();
    if (shortcutState !== null) {
      closeShortcutMenu();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const forceStayExpanded = forceVisible || actionMenuOpen || shortcutState !== null;
  const hidden = hiddenForOverlay || keyboardOpen || (!forceStayExpanded && scrollStage === 'hidden');
  // Stay compact while hidden so labels never flash open during drop-down or rise-up glides.
  const compact = !forceStayExpanded && (scrollStage === 'compact' || scrollStage === 'hidden');
  const effectiveStage: NavScrollStage = hidden ? 'hidden' : compact ? 'compact' : 'expanded';

  const isDragging = dragProgress !== null;
  const displayIndex = isDragging ? dragProgress : safeIndex;

  // Symmetric floating layout: Search circle (left) + 3-tab center pill + `+` FAB (right).
  const sideSize = compact ? 42 : isHomepage ? 50 : 48;
  const rowGapPx = 8;
  const sideBudget = onOpenSearch ? (sideSize + rowGapPx) * 2 : sideSize + rowGapPx;
  const expandedNavWidth = `calc(100% - ${sideBudget}px)`;
  const navWidth = compact ? '176px' : expandedNavWidth;
  const navHeight = compact ? 42 : isHomepage ? 52 : 50;
  const iconSizeClass = compact
    ? 'h-[19px] w-[19px]'
    : isHomepage
      ? 'h-[20px] w-[20px]'
      : 'h-[19px] w-[19px]';

  // Choreographed sequential timing (150-400ms OxygenOS deceleration):
  // Collapse: labels fade/collapse FIRST (0ms) -> pill width/height & side circles shrink (110ms delay) -> drop & fade.
  // Expand: pill width/height & side circles grow FIRST (0ms) -> labels fade/rise back in (130ms delay).
  const sizeDelayMs = compact ? 110 : 0;
  const sizeWidthDurationMs = compact ? 260 : 280;
  const sizeHeightDurationMs = compact ? 240 : 260;

  const labelOpacityDurationMs = compact ? 160 : 220;
  const labelOpacityDelayMs = compact ? 0 : 130;
  const labelBoxDurationMs = compact ? 180 : 230;
  const labelBoxDelayMs = compact ? 20 : 110;

  const wrapperTransformDurationMs = hidden ? 320 : 320;
  const wrapperOpacityDurationMs = hidden ? 260 : 260;
  const wrapperOpacityDelayMs = hidden ? 40 : 0;
  const wrapperTransformEasing = hidden ? OXYGEN_EXIT_EASING : OXYGEN_FLOW_EASING;
  const wrapperOpacityEasing = hidden ? OXYGEN_FADE_EASING : OXYGEN_FLOW_EASING;

  const slotPct = 100 / NAV_ITEMS.length;
  const clipLeftPct = displayIndex * slotPct;
  const clipRightPct = (NAV_ITEMS.length - 1 - displayIndex) * slotPct;
  const pillActive = pillVisible || isDragging;
  const pillTransformDuration = isDragging ? '0ms' : '280ms';

  const labelStyle = {
    opacity: compact ? 0 : 1,
    maxHeight: compact ? '0px' : '14px',
    marginTop: compact ? '0px' : '2px',
    transform: compact ? 'translate3d(0, 4px, 0) scale(0.86)' : 'translate3d(0, 0, 0) scale(1)',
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
    }, 100);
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

    const tabEl = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-nav-tab]');
    const tabId = tabEl?.dataset.navTab as PrimaryTabId | undefined;
    if (tabId && tabShortcuts?.[tabId]?.length) {
      longPress.start(tabId, event.pointerId, event.clientX, event.clientY);
    }
  };

  const handleNavPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    longPress.checkMove(event.pointerId, event.clientX, event.clientY);

    const state = pointerStateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;

    if (!state.dragging) {
      if (Math.abs(event.clientX - state.startX) < DRAG_ACTIVATION_PX) return;
      longPress.cancel();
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
    longPress.cancel();
    if (longPress.consumeTriggered()) {
      pointerStateRef.current = null;
      setDragProgress(null);
      scheduleClearSuppressClick();
      return;
    }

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
        if (target) {
          triggerTabPulse(target.id);
          if (target.id !== activeTab) {
            onSelectTab(target.id);
          }
        }
      }
    }
  };

  const handleTabClick = (tabId: PrimaryTabId) => {
    if (suppressClickRef.current || longPress.consumeTriggered()) {
      suppressClickRef.current = false;
      return;
    }
    triggerHapticLight(hapticsEnabled, hapticIntensity);
    triggerTabPulse(tabId);
    // Delegate both switches and same-tab retaps to App/useNavigation (supports scroll-to-top + Jump Today).
    onSelectTab(tabId);
  };

  const handleSearchClick = () => {
    if (!onOpenSearch) return;
    triggerHapticLight(hapticsEnabled, hapticIntensity);
    onOpenSearch();
  };

  const handleQuickAddClick = () => {
    triggerHapticLight(hapticsEnabled, hapticIntensity);
    if (onToggleActionMenu) {
      onToggleActionMenu();
    } else {
      (onOpenCreate ?? onAddBirthday)();
    }
  };

  return (
    <>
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
        className="floating-nav-wrap pointer-events-none fixed inset-x-0 bottom-0 z-40 will-change-[transform,opacity] motion-reduce:!transform-none motion-reduce:!transition-none md:hidden"
      >
        <div
          style={{
            gap: `${rowGapPx}px`,
            transition: `gap ${sizeHeightDurationMs}ms ${OXYGEN_FLOW_EASING} ${sizeDelayMs}ms`,
          }}
          className={`mx-auto flex w-full max-w-[440px] items-center justify-center px-3 pt-2 motion-reduce:!transition-none ${
            hidden ? 'pointer-events-none' : 'pointer-events-auto'
          }`}
        >
          {/* Thumb-reachable circular Search button (bottom-left mirror of `+` FAB) */}
          {onOpenSearch && (
            <button
              type="button"
              data-testid="bottom-nav-search-btn"
              tabIndex={hidden ? -1 : undefined}
              onClick={handleSearchClick}
              aria-label="Search calendar"
              style={{
                width: `${sideSize}px`,
                height: `${sideSize}px`,
                transitionProperty: 'width, height, transform',
                transitionDuration: `${sizeHeightDurationMs}ms, ${sizeHeightDurationMs}ms, ${MOTION_DURATION_MS.micro}ms`,
                transitionDelay: `${sizeDelayMs}ms, ${sizeDelayMs}ms, 0ms`,
                transitionTimingFunction: `${OXYGEN_FLOW_EASING}, ${OXYGEN_FLOW_EASING}, ${MOTION_EASING.micro}`,
              }}
              className="floating-nav-search pressable flex shrink-0 items-center justify-center rounded-full text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] motion-reduce:!transition-none"
            >
              <Search
                aria-hidden="true"
                className={compact ? 'h-[18px] w-[18px]' : 'h-[19px] w-[19px]'}
                strokeWidth={2}
              />
            </button>
          )}

          {/* Unified 3-tab floating pill */}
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
            className="floating-nav-bar relative flex shrink-0 touch-none select-none items-center rounded-full p-1 will-change-[width,height] motion-reduce:!transition-none"
          >
            {/* Gliding active selection pill — Patan Parchment blush fill with sindoor hairline */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-1 left-1 top-1 rounded-full border border-[var(--sindoor)]/20 bg-[var(--accent-soft)] will-change-[transform,opacity] motion-reduce:!transition-none"
              style={{
                width: `calc((100% - 0.5rem) / ${NAV_ITEMS.length})`,
                opacity: pillActive ? 1 : 0,
                transform: `translate3d(${displayIndex * 100}%, 0, 0)`,
                boxShadow: isDragging ? '0 3px 10px rgba(63, 1, 10, 0.14)' : 'none',
                transitionProperty: 'transform, opacity, box-shadow',
                transitionDuration: `${pillTransformDuration}, ${MOTION_DURATION_MS.micro}ms, 220ms`,
                transitionTimingFunction: `${OXYGEN_SETTLE_EASING}, ${OXYGEN_SETTLE_EASING}, ${OXYGEN_SETTLE_EASING}`,
              }}
            />

            {/* Base interactive buttons (muted ink outside the active pill) */}
            {NAV_ITEMS.map((item, idx) => {
              const active = activeTab === item.id;
              const coveredByPill = pillActive && !isDragging && idx === safeIndex;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    tabBtnRefs.current[item.id] = el;
                  }}
                  type="button"
                  data-nav-tab={item.id}
                  aria-current={active ? 'page' : undefined}
                  aria-label={item.label}
                  tabIndex={hidden ? -1 : undefined}
                  onContextMenu={(e) => {
                    if (tabShortcuts?.[item.id]?.length) {
                      e.preventDefault();
                    }
                  }}
                  onClick={() => handleTabClick(item.id)}
                  className={`relative z-10 flex h-full min-w-0 flex-1 select-none flex-col items-center justify-center rounded-full px-0.5 text-[var(--text-muted)] transition-colors duration-200 hover:text-[var(--text-ink)] focus-visible:outline-2 focus-visible:outline-offset-1 ${
                    compact ? 'min-h-[34px]' : 'min-h-[42px]'
                  } ${isDragging ? 'cursor-grabbing' : 'pressable'}`}
                >
                  <span
                    className={`relative flex h-[20px] w-[20px] items-center justify-center transition-opacity duration-150 ${
                      coveredByPill ? 'opacity-0' : 'opacity-100'
                    }`}
                  >
                    <AnimatedNavIcon
                      icon={item.icon}
                      variant={item.variant}
                      pulseKey={pulseKeys[item.id]}
                      strokeWidth={2}
                      className={iconSizeClass}
                    />
                  </span>
                  <span
                    style={{
                      ...labelStyle,
                      opacity: coveredByPill ? 0 : labelStyle.opacity,
                    }}
                    aria-hidden={compact || undefined}
                    className="max-w-full overflow-hidden truncate text-[10.5px] font-semibold leading-none tracking-tight will-change-[opacity,transform] motion-reduce:!transition-none"
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}

            {/* Foreground contrast layer clipped 1:1 to the gliding pill so partial letters stay razor-crisp */}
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
              {NAV_ITEMS.map((item) => {
                return (
                  <div
                    key={item.id}
                    className="flex h-full min-w-0 flex-1 flex-col items-center justify-center px-0.5 text-[var(--sindoor)]"
                  >
                    <span className="relative flex h-[20px] w-[20px] items-center justify-center">
                      <AnimatedNavIcon
                        icon={item.icon}
                        variant={item.variant}
                        pulseKey={pulseKeys[item.id]}
                        strokeWidth={2}
                        className={iconSizeClass}
                      />
                    </span>
                    <span
                      style={labelStyle}
                      className="max-w-full overflow-hidden truncate text-[10.5px] font-semibold leading-none tracking-tight will-change-[opacity,transform] motion-reduce:!transition-none"
                    >
                      {item.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </nav>

          {/* Integrated quick-add action button; rotates into × when ExpandableActionMenu is open */}
          <button
            ref={fabButtonRef}
            type="button"
            data-testid="bottom-nav-create-btn"
            tabIndex={hidden ? -1 : undefined}
            onClick={handleQuickAddClick}
            aria-expanded={onToggleActionMenu ? actionMenuOpen : undefined}
            aria-haspopup={onToggleActionMenu ? 'menu' : undefined}
            aria-label={
              actionMenuOpen ? 'Close quick create menu' : 'Create birthday, reminder, or event'
            }
            style={{
              width: `${sideSize}px`,
              height: `${sideSize}px`,
              transitionProperty: 'width, height, transform',
              transitionDuration: `${sizeHeightDurationMs}ms, ${sizeHeightDurationMs}ms, ${MOTION_DURATION_MS.micro}ms`,
              transitionDelay: `${sizeDelayMs}ms, ${sizeDelayMs}ms, 0ms`,
              transitionTimingFunction: `${OXYGEN_FLOW_EASING}, ${OXYGEN_FLOW_EASING}, ${MOTION_EASING.micro}`,
            }}
            className="floating-nav-fab pressable flex shrink-0 items-center justify-center rounded-full text-[var(--accent-contrast)] hover:brightness-[1.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] motion-reduce:!transition-none"
          >
            <Plus
              aria-hidden="true"
              style={{
                transform: actionMenuOpen ? 'rotate(45deg)' : 'rotate(0deg)',
                transition: `transform 240ms ${OXYGEN_FLOW_EASING}`,
              }}
              className={`${compact ? 'h-5 w-5' : 'h-[22px] w-[22px]'} motion-reduce:!transition-none`}
              strokeWidth={2.35}
            />
          </button>
        </div>
      </div>

      {/* Long-press contextual shortcut popover */}
      <LongPressShortcutMenu
        open={shortcutState !== null}
        anchorRect={shortcutState?.anchorRect ?? null}
        title={shortcutState?.title ?? ''}
        shortcuts={shortcutState ? tabShortcuts?.[shortcutState.tab] ?? [] : []}
        onClose={closeShortcutMenu}
        hapticsEnabled={hapticsEnabled}
        hapticIntensity={hapticIntensity}
      />
    </>
  );
});
