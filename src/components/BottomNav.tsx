import { Bell, Cake, CalendarDays, Plus, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { TabId } from '../types/calendar';

interface BottomNavProps {
  activeTab: TabId;
  dueReminderCount: number;
  forceVisible?: boolean;
  onSelectTab: (tab: TabId) => void;
  onAddBirthday: () => void;
}

const NAV_ITEMS: Array<{
  id: Exclude<TabId, 'settings'>;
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

  const [autoHidden, setAutoHidden] = useState(false);
  const lastScrollYRef = useRef(0);
  const tickingRef = useRef(false);

  // Always reveal immediately when switching tabs or opening a modal/sheet.
  useEffect(() => {
    setAutoHidden(false);
    lastScrollYRef.current = typeof window !== 'undefined' ? window.scrollY : 0;
  }, [activeTab, forceVisible]);

  // Smooth scroll-direction auto-hide with hysteresis threshold (zero flicker).
  useEffect(() => {
    if (forceVisible) return;
    if (typeof window === 'undefined') return;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setAutoHidden(false);
      return;
    }

    lastScrollYRef.current = window.scrollY;

    const onScroll = () => {
      if (tickingRef.current) return;
      tickingRef.current = true;

      window.requestAnimationFrame(() => {
        const y = window.scrollY;
        const delta = y - lastScrollYRef.current;

        if (y < 48) {
          setAutoHidden(false);
          lastScrollYRef.current = y;
        } else if (delta > 12 && y > 80) {
          setAutoHidden(true);
          lastScrollYRef.current = y;
        } else if (delta < -10) {
          setAutoHidden(false);
          lastScrollYRef.current = y;
        }

        tickingRef.current = false;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [forceVisible]);

  const hidden = !forceVisible && autoHidden;

  return (
    <div
      className={`safe-bottom-nav fixed inset-x-0 z-40 flex items-center justify-center px-3.5 transition-[transform,opacity] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none md:hidden ${
        hidden
          ? 'pointer-events-none translate-y-[125%] opacity-0'
          : 'pointer-events-none translate-y-0 opacity-100'
      }`}
    >
      <div
        className={`flex w-full max-w-[404px] items-center gap-2.5 ${
          hidden ? 'pointer-events-none' : 'pointer-events-auto'
        }`}
      >
        {/* Shared Mochy-inspired floating frosted capsule */}
        <nav
          aria-label="Mobile navigation"
          className="frosted-glass-bar relative flex flex-1 items-center rounded-full p-1.5"
        >
          {/* Gliding active selection pill — compositor-only transform + opacity */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1.5 left-1.5 top-1.5 rounded-full bg-[var(--accent)] shadow-[0_4px_14px_rgba(18,49,4,0.22)] transition-[transform,opacity] duration-[400ms] ease-[cubic-bezier(0.22,1.08,0.36,1)] will-change-transform motion-reduce:transition-none"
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
                className={`pressable relative z-10 flex min-h-[48px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1.5 focus-visible:outline-2 focus-visible:outline-offset-1 ${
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
                      className={`tabular-nums absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold leading-none ring-2 transition-colors duration-200 ${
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
                  className={`truncate text-[10px] leading-none tracking-tight transition-[opacity,transform] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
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
          className="frosted-glass-fab pressable flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-full text-[var(--accent-contrast)] hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <Plus className="h-6 w-6" strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
}
