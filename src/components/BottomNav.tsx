import { Bell, Cake, CalendarDays, Plus, Sparkles } from 'lucide-react';
import type { TabId } from '../types/calendar';

interface BottomNavProps {
  activeTab: TabId;
  dueReminderCount: number;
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
  onSelectTab,
  onAddBirthday,
}: BottomNavProps) {
  const activeIndex = NAV_ITEMS.findIndex((item) => item.id === activeTab);
  const pillVisible = activeIndex >= 0;
  const safeIndex = pillVisible ? activeIndex : 0;

  return (
    <div className="safe-bottom-nav pointer-events-none fixed inset-x-0 z-40 flex items-center justify-center px-3.5 md:hidden">
      <div className="pointer-events-auto flex w-full max-w-[404px] items-center gap-2.5">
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

