import { Bell, Cake, CalendarDays, Plus, Sparkles } from 'lucide-react';
import type { TabId } from '../types/calendar';

interface BottomNavProps {
  activeTab: TabId;
  dueReminderCount: number;
  remindersOpen: boolean;
  onSelectTab: (tab: TabId) => void;
  onOpenReminders: () => void;
  onAddBirthday: () => void;
}

export function BottomNav({
  activeTab,
  dueReminderCount,
  remindersOpen,
  onSelectTab,
  onOpenReminders,
  onAddBirthday,
}: BottomNavProps) {
  const items: Array<{
    id: TabId | 'alerts';
    label: string;
    icon: typeof CalendarDays;
    active: boolean;
    onClick: () => void;
    badge?: number;
  }> = [
    {
      id: 'calendar',
      label: 'Calendar',
      icon: CalendarDays,
      active: !remindersOpen && activeTab === 'calendar',
      onClick: () => onSelectTab('calendar'),
    },
    {
      id: 'birthdays',
      label: 'Birthdays',
      icon: Cake,
      active: !remindersOpen && activeTab === 'birthdays',
      onClick: () => onSelectTab('birthdays'),
    },
    {
      id: 'holidays',
      label: 'Holidays',
      icon: Sparkles,
      active: !remindersOpen && activeTab === 'holidays',
      onClick: () => onSelectTab('holidays'),
    },
    {
      id: 'alerts',
      label: 'Alerts',
      icon: Bell,
      active: remindersOpen,
      onClick: onOpenReminders,
      badge: dueReminderCount,
    },
  ];

  const activeIndex = items.findIndex((i) => i.active);

  return (
    <div className="safe-bottom-nav pointer-events-none fixed inset-x-0 z-40 flex items-center justify-center px-3.5 md:hidden">
      <div className="pointer-events-auto flex w-full max-w-[410px] items-center gap-2.5">
        {/* Frosted glass floating capsule with sliding active indicator */}
        <nav
          aria-label="Mobile navigation"
          className="frosted-glass-bar relative flex flex-1 items-center rounded-full p-1.5"
        >
          {activeIndex >= 0 && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-1.5 left-1.5 top-1.5 rounded-full bg-[var(--accent-soft)] transition-transform duration-[380ms] ease-[cubic-bezier(0.22,1.12,0.36,1)] will-change-transform motion-reduce:transition-none"
              style={{
                width: `calc((100% - 0.75rem) / ${items.length})`,
                transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
              }}
            />
          )}

          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={item.active ? 'page' : undefined}
                onClick={item.onClick}
                className={`pressable relative z-10 flex min-h-[46px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1.5 ${
                  item.active
                    ? 'text-[var(--accent-ink)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                }`}
              >
                <span className="relative">
                  <Icon
                    className={`h-[19px] w-[19px] transition-transform duration-200 motion-reduce:transition-none ${
                      item.active ? 'scale-105' : 'scale-100'
                    }`}
                    strokeWidth={item.active ? 2.25 : 1.75}
                  />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      aria-hidden="true"
                      className="tabular-nums absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--holiday)] px-1 text-[9px] font-bold leading-none text-white ring-2 ring-[var(--bg-surface)]"
                    >
                      {item.badge}
                    </span>
                  )}
                </span>
                <span
                  className={`truncate text-[10px] leading-none tracking-tight ${
                    item.active ? 'font-bold' : 'font-medium'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Companion quick-add button */}
        <button
          type="button"
          onClick={onAddBirthday}
          aria-label="Add BS Birthday"
          className="frosted-glass-fab pressable flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-full text-[var(--accent-contrast)] hover:opacity-95"
        >
          <Plus className="h-6 w-6" strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
}
