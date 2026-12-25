import { Bell, Cake, CalendarDays, ChevronUp, Plus, Sparkles } from 'lucide-react';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import type { HapticIntensity, TabId } from '../types/calendar';
import { triggerHapticLight } from '../utils/haptics';
import {
  MOTION_DURATION_MS,
  MOTION_EASING,
  prefersReducedMotion,
} from '../utils/motion';
import { resolveNavScrollStage, type NavScrollStage } from '../utils/scrollStage';

interface BottomNavProps {
  activeTab: TabId;
  dueReminderCount: number;
  forceVisible?: boolean;
  hapticsEnabled?: boolean;
  hapticIntensity?: HapticIntensity;
  onSelectTab: (tab: TabId) => void;
  onAddBirthday: () => void;
}

const NAV_ITEMS: Array<{
  id: Exclude<TabId, 'settings' | 'yearly'>;
  label: string;
  icon: typeof CalendarDays;
}> = [
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'birthdays', label: 'Birthdays', icon: Cake },
  { id: 'holidays', label: 'Holidays', icon: Sparkles },
  { id: 'alerts', label: 'Alerts', icon: Bell },
];

const SETTLE_EASING = MOTION_EASING.standard;
const HIDE_EASING = MOTION_EASING.gentle;

function readNowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function readMaxScrollY(): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 0;
  const docEl = document.documentElement;
  const body = document.body;
  const scrollHeight = Math.max(docEl.scrollHeight, body?.scrollHeight ?? 0);
  return Math.max(0, scrollHeight - window.innerHeight);
}

export const BottomNav = memo(function BottomNav({
  activeTab,
  dueReminderCount,
  forceVisible = false,
  hapticsEnabled = true,
  hapticIntensity = 'medium',
  onSelectTab,
  onAddBirthday,
}: BottomNavProps) {
  const activeIndex = NAV_ITEMS.findIndex((item) => item.id === activeTab);
  const pillVisible = activeIndex >= 0;
  const safeIndex = pillVisible ? activeIndex : 0;

  const [scrollStage, setScrollStage] = useState<NavScrollStage>('expanded');
  const lastScrollYRef = useRef(0);
  const accumulatedDeltaRef = useRef(0);
  const lastTransitionAtRef = useRef(0);
  const stageRef = useRef<NavScrollStage>('expanded');
  const rafIdRef = useRef<number | null>(null);
  const maxScrollYRef = useRef(0);

  const syncMaxScrollY = useCallback(() => {
    maxScrollYRef.current = readMaxScrollY();
  }, []);

  const cancelPendingFrame = useCallback(() => {
    if (rafIdRef.current !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const expandNav = useCallback(
    (options?: { withHaptic?: boolean }) => {
      cancelPendingFrame();
      accumulatedDeltaRef.current = 0;
      lastTransitionAtRef.current = readNowMs();
      lastScrollYRef.current = typeof window !== 'undefined' ? Math.max(0, window.scrollY) : 0;
      syncMaxScrollY();
      if (stageRef.current !== 'expanded') {
        stageRef.current = 'expanded';
        setScrollStage('expanded');
      }
      if (options?.withHaptic) {
        triggerHapticLight(hapticsEnabled, hapticIntensity);
      }
    },
    [cancelPendingFrame, hapticsEnabled, hapticIntensity, syncMaxScrollY],
  );

  // Always expand cleanly and cancel queued scroll frames on tab switches or modal/sheet state changes.
  useEffect(() => {
    expandNav();
    if (typeof window === 'undefined') return;
    const measureId = window.requestAnimationFrame(syncMaxScrollY);
    return () => window.cancelAnimationFrame(measureId);
  }, [activeTab, forceVisible, expandNav, syncMaxScrollY]);

  // Flicker-proof 3-stage scroll choreography: expanded <-> compact <-> hidden (mobile viewports only).
  useEffect(() => {
    if (forceVisible) return;
    if (typeof window === 'undefined') return;

    if (prefersReducedMotion()) {
      expandNav();
      return;
    }

    const desktopQuery =
      typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 768px)') : null;
    let listening = false;
    let resizeObserver: ResizeObserver | null = null;

    const onScroll = () => {
      if (rafIdRef.current !== null) return;

      rafIdRef.current = window.requestAnimationFrame(() => {
        rafIdRef.current = null;
        const scrollY = window.scrollY;
        if (Math.abs(scrollY - lastScrollYRef.current) < 0.5 && scrollY > 8) {
          return;
        }
        const nowMs = readNowMs();
        const result = resolveNavScrollStage({
          scrollY,
          lastScrollY: lastScrollYRef.current,
          currentStage: stageRef.current,
          accumulatedDelta: accumulatedDeltaRef.current,
          maxScrollY: maxScrollYRef.current,
          nowMs,
          lastTransitionAtMs: lastTransitionAtRef.current,
        });

        lastScrollYRef.current = result.nextAnchorY;
        accumulatedDeltaRef.current = result.nextAccumulatedDelta;

        if (result.didTransition && result.stage !== stageRef.current) {
          stageRef.current = result.stage;
          lastTransitionAtRef.current = nowMs;
          setScrollStage(result.stage);
        }
      });
    };

    const syncViewportListener = () => {
      const isDesktop = desktopQuery?.matches ?? false;
      if (isDesktop && listening) {
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', syncMaxScrollY);
        resizeObserver?.disconnect();
        resizeObserver = null;
        cancelPendingFrame();
        listening = false;
      } else if (!isDesktop && !listening) {
        lastScrollYRef.current = Math.max(0, window.scrollY);
        accumulatedDeltaRef.current = 0;
        syncMaxScrollY();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', syncMaxScrollY, { passive: true });
        if (typeof ResizeObserver === 'function' && typeof document !== 'undefined') {
          resizeObserver = new ResizeObserver(syncMaxScrollY);
          resizeObserver.observe(document.documentElement);
          if (document.body) {
            resizeObserver.observe(document.body);
          }
        }
        listening = true;
      }
    };

    syncViewportListener();
    desktopQuery?.addEventListener('change', syncViewportListener);

    return () => {
      desktopQuery?.removeEventListener('change', syncViewportListener);
      if (listening) {
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', syncMaxScrollY);
      }
      resizeObserver?.disconnect();
      cancelPendingFrame();
    };
  }, [forceVisible, expandNav, cancelPendingFrame, syncMaxScrollY]);

  const effectiveStage: NavScrollStage = forceVisible ? 'expanded' : scrollStage;
  const hidden = effectiveStage === 'hidden';
  const compact = effectiveStage === 'compact';

  const wrapperTransform = hidden
    ? 'translate3d(0, calc(100% + 20px), 0) scale(0.92)'
    : compact
      ? 'translate3d(0, 4px, 0) scale(0.93)'
      : 'translate3d(0, 0, 0) scale(1)';
  const wrapperOpacity = hidden ? 0 : compact ? 0.96 : 1;
  const wrapperDuration = hidden
    ? `${MOTION_DURATION_MS.navHide + 20}ms, ${MOTION_DURATION_MS.navHide}ms`
    : compact
      ? `${MOTION_DURATION_MS.navCompact}ms, ${MOTION_DURATION_MS.ui}ms`
      : `${MOTION_DURATION_MS.navExpanded}ms, ${MOTION_DURATION_MS.navCompact}ms`;
  const wrapperEasing = hidden
    ? `${HIDE_EASING}, ${HIDE_EASING}`
    : `${SETTLE_EASING}, ${SETTLE_EASING}`;

  const handleTabClick = (tabId: TabId) => {
    expandNav();
    if (tabId !== activeTab) {
      onSelectTab(tabId);
    }
  };

  const handleQuickAddClick = () => {
    expandNav();
    onAddBirthday();
  };

  return (
    <>
      {/* Main floating translucent navigation capsule + integrated quick-add button */}
      <div
        style={{
          transitionProperty: 'transform, opacity',
          transitionDuration: wrapperDuration,
          transitionTimingFunction: wrapperEasing,
          transform: wrapperTransform,
          opacity: wrapperOpacity,
        }}
        data-scroll-stage={effectiveStage}
        data-scroll-hidden={hidden ? 'true' : 'false'}
        aria-hidden={hidden || undefined}
        onFocusCapture={() => {
          if (hidden) expandNav();
        }}
        className="safe-bottom-nav pointer-events-none fixed inset-x-0 z-40 flex items-center justify-center px-3 will-change-[transform,opacity] motion-reduce:!transform-none motion-reduce:!opacity-100 motion-reduce:!transition-none md:hidden"
      >
        <div
          className={`flex w-full max-w-[412px] items-center gap-2 ${
            hidden ? 'pointer-events-none' : 'pointer-events-auto'
          }`}
        >
          {/* Floating translucent capsule */}
          <nav
            aria-label="Mobile navigation"
            className="frosted-glass-bar relative flex h-[60px] min-w-0 flex-1 items-center rounded-full p-1.5"
          >
            {/* Gliding active selection pill — compositor-only transform + opacity */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-1.5 left-1.5 top-1.5 rounded-full bg-[var(--accent)] will-change-[transform,opacity] motion-reduce:!transition-none"
              style={{
                width: `calc((100% - 0.75rem) / ${NAV_ITEMS.length})`,
                opacity: pillVisible ? 1 : 0,
                transform: `translate3d(${safeIndex * 100}%, 0, 0) scale(${pillVisible ? 1 : 0.9})`,
                transitionProperty: 'transform, opacity',
                transitionDuration: '300ms, 200ms',
                transitionTimingFunction: `${SETTLE_EASING}, ${SETTLE_EASING}`,
                boxShadow: '0 4px 14px color-mix(in srgb, var(--accent) 28%, transparent)',
              }}
            />

            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const badge = item.id === 'alerts' ? dueReminderCount : 0;

              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  aria-label={badge > 0 ? `${item.label}, ${badge} due` : item.label}
                  tabIndex={hidden ? -1 : undefined}
                  onClick={() => handleTabClick(item.id)}
                  className={`pressable relative z-10 flex h-full min-h-[48px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-0.5 focus-visible:outline-2 focus-visible:outline-offset-1 ${
                    active
                      ? 'text-[var(--accent-contrast)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                  }`}
                >
                  <span
                    style={{
                      transform: compact
                        ? active
                          ? 'translate3d(0, 1px, 0) scale(1.04)'
                          : 'translate3d(0, 1px, 0) scale(1)'
                        : active
                          ? 'translate3d(0, -0.5px, 0) scale(1.04)'
                          : 'translate3d(0, 0, 0) scale(1)',
                      transitionProperty: 'transform',
                      transitionDuration: '240ms',
                      transitionTimingFunction: SETTLE_EASING,
                    }}
                    className="relative flex h-[20px] w-[20px] items-center justify-center motion-reduce:!transform-none motion-reduce:!transition-none"
                  >
                    <Icon
                      aria-hidden="true"
                      className="h-[20px] w-[20px]"
                      strokeWidth={active ? 2.2 : 1.75}
                    />
                    {badge > 0 && (
                      <span
                        aria-hidden="true"
                        className={`tabular-nums absolute -right-2.5 -top-1.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full px-1 text-[11px] font-bold leading-none ring-2 transition-colors duration-200 ${
                          active
                            ? 'bg-[var(--accent-contrast)] text-[var(--accent)] ring-[var(--accent)]'
                            : 'bg-[var(--danger)] text-[var(--danger-contrast)] ring-[var(--bg-surface)]'
                        }`}
                      >
                        {badge > 99 ? '99+' : badge}
                      </span>
                    )}
                  </span>
                  <span
                    style={{
                      opacity: compact ? (active ? 0.92 : 0.72) : active ? 1 : 0.84,
                      transform: compact ? 'scale(0.94)' : 'scale(1)',
                      transitionProperty: 'opacity, transform',
                      transitionDuration: '220ms',
                      transitionTimingFunction: SETTLE_EASING,
                    }}
                    className={`max-w-full truncate text-[12px] leading-none tracking-tight motion-reduce:!transform-none motion-reduce:!transition-none ${
                      active ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Integrated quick-add action button matching capsule height */}
          <button
            type="button"
            tabIndex={hidden ? -1 : undefined}
            onClick={handleQuickAddClick}
            aria-label="Add BS Birthday"
            className="frosted-glass-fab pressable flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full text-[var(--accent-contrast)] hover:brightness-[1.06] focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <Plus aria-hidden="true" className="h-[24px] w-[24px]" strokeWidth={2.3} />
          </button>
        </div>
      </div>

      {/* Subtle accessible restore pill shown only when the navigation bar is hidden */}
      <div
        className={`safe-bottom-nav pointer-events-none fixed inset-x-0 z-40 flex items-center justify-center md:hidden ${
          hidden ? '' : 'invisible'
        }`}
        aria-hidden={!hidden || undefined}
      >
        <button
          type="button"
          tabIndex={hidden ? 0 : -1}
          onClick={() => expandNav({ withHaptic: true })}
          aria-label="Show navigation"
          style={{
            transform: hidden ? 'translate3d(0, 0, 0) scale(1)' : 'translate3d(0, 14px, 0) scale(0.92)',
            opacity: hidden ? 1 : 0,
            transitionProperty: 'transform, opacity',
            transitionDuration: hidden ? '260ms, 220ms' : '180ms, 160ms',
            transitionTimingFunction: hidden
              ? `${SETTLE_EASING}, ${SETTLE_EASING}`
              : `${HIDE_EASING}, ${HIDE_EASING}`,
          }}
          className={`bottom-nav-restore-pill pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-[12px] font-semibold text-[var(--text-ink)] will-change-[transform,opacity] motion-reduce:!transform-none motion-reduce:!transition-none ${
            hidden ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <ChevronUp aria-hidden="true" className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={2.4} />
          <span>Menu</span>
        </button>
      </div>
    </>
  );
});
