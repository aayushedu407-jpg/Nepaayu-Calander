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

  return (
    <div className="safe-bottom-nav pointer-events-none fixed inset-x-0 z-40 flex items-center justify-center px-3.5 md:hidden">
      <div className="pointer-events-auto flex w-full max-w-[410px] items-center gap-2.5">
        {/* iOS-inspired frosted liquid glass navigation capsule */}
        <nav
          aria-label="Mobile navigation"
          className="frosted-glass-bar flex flex-1 items-center justify-between rounded-full p-1.5"
        >
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={item.active ? 'page' : undefined}
                onClick={item.onClick}
                className={`relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-2 transition-all duration-200 active:scale-95 ${
                  item.active
                    ? 'bg-[#123104]/[0.10] text-[#123104]'
                    : 'text-[#566450] hover:text-[#123104]'
                }`}
              >
                <span className="relative">
                  <Icon
                    className="h-[19px] w-[19px]"
                    strokeWidth={item.active ? 2.25 : 1.75}
                  />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      aria-hidden="true"
                      className="tabular-nums absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C82348] px-1 text-[9px] font-bold leading-none text-white ring-2 ring-white"
                    >
                      {item.badge}
                    </span>
                  )}
                </span>
                <span
                  className={`truncate text-[10px] leading-none tracking-tight ${
                    item.active ? 'font-bold text-[#123104]' : 'font-medium text-[#566450]'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Companion deep forest quick-add button (easy one-thumb reach on Redmi Note 12 4G) */}
        <button
          type="button"
          onClick={onAddBirthday}
          aria-label="Add BS Birthday"
          className="frosted-glass-fab flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-full text-white transition-transform duration-150 hover:bg-[#1D460B] active:scale-95"
        >
          <Plus className="h-6 w-6" strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
}
