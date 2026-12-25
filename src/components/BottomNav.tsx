import { Bell, Cake, CalendarDays, Plus, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { TabId } from '../types/calendar';
import { resolveNavScrollStage, type NavScrollStage } from '../utils/scrollStage';

interface BottomNavProps {
  activeTab: TabId;
  dueReminderCount: number;
  forceVisible?: boolean;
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

export function BottomNav({
  activeTab,
  dueReminderCount,
  forceVisible = false,
  onSelectTab,
  onAddBirthday,
}: BottomNavProps) {
  const activeIndex = NAV_ITEMS.findIndex((item) => item.id === activeTab);
  const pillVisible = activeIndex >= 0;
  const safeIndex = pillVisible ? activeIndex : 0;

  const [scrollStage, setScrollStage] = useState<NavScrollStage>('expanded');
  const lastScrollYRef = useRef(0);
  const stageRef = useRef<NavScrollStage>('expanded');
  const tickingRef = useRef(false);

  // Always expand smoothly when switching tabs or opening a modal/sheet.
  useEffect(() => {
    stageRef.current = 'expanded';
    setScrollStage('expanded');
    lastScrollYRef.current = typeof window !== 'undefined' ? window.scrollY : 0;
  }, [activeTab, forceVisible]);

  // 3-stage scroll choreography: expanded -> compact (small scroll) -> fade out (deeper scroll).
  useEffect(() => {
    if (forceVisible) return;
    if (typeof window === 'undefined') return;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      stageRef.current = 'expanded';
      setScrollStage('expanded');
      return;
    }

    lastScrollYRef.current = window.scrollY;

    const onScroll = () => {
      if (tickingRef.current) return;
      tickingRef.current = true;

      window.requestAnimationFrame(() => {
        const { stage, nextAnchorY } = resolveNavScrollStage({
          scrollY: window.scrollY,
          lastScrollY: lastScrollYRef.current,
          currentStage: stageRef.current,
        });
        lastScrollYRef.current = nextAnchorY;
        if (stage !== stageRef.current) {
          stageRef.current = stage;
          setScrollStage(stage);
        }
        tickingRef.current = false;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [forceVisible]);

  const effectiveStage: NavScrollStage = forceVisible ? 'expanded' : scrollStage;
  const hidden = effectiveStage === 'hidden';
  const compact = effectiveStage === 'compact';

  const wrapperTransform = hidden
    ? 'translate3d(0, 26px, 0) scale(0.8)'
    : compact
      ? 'translate3d(0, 6px, 0) scale(0.86)'
      : 'translate3d(0, 0, 0) scale(1)';
  const wrapperOpacity = hidden ? 0 : compact ? 0.94 : 1;
  const transitionDuration = hidden
    ? '700ms, 620ms'
    : compact
      ? '500ms, 460ms'
      : '560ms, 520ms';
  const transitionTiming = hidden
    ? 'cubic-bezier(0.4, 0, 0.2, 1), cubic-bezier(0.22, 1, 0.36, 1)'
    : 'cubic-bezier(0.16, 1, 0.3, 1), cubic-bezier(0.22, 1, 0.36, 1)';

  return (
    <div
      style={{
        transitionProperty: 'opacity, transform',
        transitionDuration,
        transitionTimingFunction: transitionTiming,
        transform: wrapperTransform,
        opacity: wrapperOpacity,
      }}
      data-scroll-stage={effectiveStage}
      data-scroll-hidden={hidden ? 'true' : 'false'}
      className="safe-bottom-nav pointer-events-none fixed inset-x-0 z-40 flex items-center justify-center px-3.5 will-change-[opacity,transform] motion-reduce:!transform-none motion-reduce:!opacity-100 motion-reduce:!transition-none md:hidden"
    >
      <div
        className={`flex w-full max-w-[404px] items-center gap-2.5 ${
          hidden ? 'pointer-events-none' : 'pointer-events-auto'
        }`}
      >
        {/* Shared Mochy-inspired floating frosted capsule */}
        <nav
          aria-label="Mobile navigation"
          className="frosted-glass-bar relative flex flex-1 items-center rounded-full p-1.5 ring-1 ring-black/[0.025] dark:ring-white/[0.035]"
        >
          {/* Gliding active selection pill — compositor-only transform + opacity */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1.5 left-1.5 top-1.5 rounded-full bg-[var(--accent)] shadow-[0_5px_16px_rgba(18,49,4,0.20)] transition-[transform,opacity] duration-[420ms] ease-[cubic-bezier(0.2,0.85,0.25,1)] will-change-transform motion-reduce:transition-none"
            style={{
              width: `calc((100% - 0.75rem) / ${NAV_ITEMS.length})`,
              opacity: pillVisible ? 1 : 0,
              transform: `translate3d(${safeIndex * 100}%, 0, 0) scale(${pillVisible ? 1 : 0.88})`,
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
                tabIndex={hidden ? -1 : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`pressable relative z-10 flex min-h-[48px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-0.5 py-1.5 focus-visible:outline-2 focus-visible:outline-offset-1 ${
                  active
                    ? 'text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                }`}
              >
                <span
                  className={`relative transition-transform duration-[320ms] ease-[cubic-bezier(0.22,1.08,0.36,1)] motion-reduce:transition-none ${
                    active ? '-translate-y-[1px] scale-[1.06]' : 'translate-y-0 scale-100'
                  }`}
                >
                  <Icon
                    className="h-[19px] w-[19px]"
                    strokeWidth={active ? 2.25 : 1.8}
                  />
                  {badge > 0 && (
                    <span
                      aria-hidden="true"
                      className={`tabular-nums absolute -right-2.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[12px] font-bold leading-none ring-2 transition-colors duration-200 ${
                        active
                          ? 'bg-[var(--accent-contrast)] text-[var(--accent)] ring-[var(--accent)]'
                          : 'bg-[var(--holiday)] text-white ring-[var(--bg-surface)]'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </span>
                <span
                  className={`max-w-full truncate text-[12px] leading-none tracking-tight transition-[opacity,transform] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                    active
                      ? 'translate-y-0 font-bold opacity-100'
                      : 'translate-y-[1px] font-medium opacity-75'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Separate quick-add floating action button */}
        <button
          type="button"
          tabIndex={hidden ? -1 : undefined}
          onClick={onAddBirthday}
          aria-label="Add BS Birthday"
          className="frosted-glass-fab pressable flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-full text-[var(--accent-contrast)] shadow-[0_8px_22px_rgba(18,49,4,0.24)] hover:brightness-[1.04] focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <Plus className="h-6 w-6" strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
}
