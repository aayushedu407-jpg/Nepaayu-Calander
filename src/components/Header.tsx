import { Bell, Plus, Search, Settings } from 'lucide-react';
import type { TabId } from '../types/calendar';
import { NepaayuLogo } from './NepaayuLogo';

interface HeaderProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  dueReminderCount: number;
  onOpenSearch: () => void;
  onOpenReminders: () => void;
  onAddBirthday: () => void;
}

const NAV_ITEMS: Array<{ id: TabId; label: string }> = [
  { id: 'calendar', label: 'Calendar' },
  { id: 'yearly', label: 'Year' },
  { id: 'birthdays', label: 'Birthdays' },
  { id: 'holidays', label: 'Holidays' },
  { id: 'alerts', label: 'Alerts' },
  { id: 'settings', label: 'Settings' },
];

export function Header({
  activeTab,
  onSelectTab,
  dueReminderCount,
  onOpenSearch,
  onOpenReminders,
  onAddBirthday,
}: HeaderProps) {
  return (
    <header className="safe-top header-surface sticky top-0 z-30">
      <div className="mx-auto flex h-[52px] max-w-6xl items-center justify-between gap-2.5 px-4 sm:h-16 sm:gap-6 sm:px-6">
        {/* Brand mark + wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('calendar')}
          className="pressable font-display inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-[16px] font-extrabold tracking-tight text-[var(--accent-ink)] focus-visible:outline-2 focus-visible:outline-offset-4 sm:text-lg"
        >
          <NepaayuLogo size={24} />
          <span>Nepaayu Calendar</span>
        </button>

        {/* Desktop navigation */}
        <nav
          aria-label="Primary"
          className="hidden items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 md:flex"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`pressable shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Compact Search, Reminders & Settings pill + desktop primary CTA */}
        <div className="flex shrink-0 items-center gap-2">
          <div className="inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search calendar"
              className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--accent-ink)] hover:bg-[var(--accent-soft)] focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <Search className="h-[18px] w-[18px]" strokeWidth={1.9} />
            </button>
            <button
              type="button"
              onClick={onOpenReminders}
              aria-current={activeTab === 'alerts' ? 'page' : undefined}
              aria-label={
                dueReminderCount > 0 ? `Alerts (${dueReminderCount} due)` : 'Open alerts'
              }
              className={`pressable relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 ${
                activeTab === 'alerts'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                  : 'text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]'
              }`}
            >
              <Bell className="h-[18px] w-[18px]" strokeWidth={1.9} />
              {dueReminderCount > 0 && (
                <span className="tabular-nums absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--holiday)] px-1 text-[9px] font-bold leading-none text-white ring-2 ring-[var(--bg-surface)]">
                  {dueReminderCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('settings')}
              aria-label="Open settings"
              aria-current={activeTab === 'settings' ? 'page' : undefined}
              className={`pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 ${
                activeTab === 'settings'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                  : 'text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]'
              }`}
            >
              <Settings className="h-[18px] w-[18px]" strokeWidth={1.9} />
            </button>
          </div>

          <button
            type="button"
            onClick={onAddBirthday}
            className="pressable hidden h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 md:inline-flex"
          >
            <Plus className="h-4 w-4 shrink-0" strokeWidth={2.4} />
            <span>Add Birthday</span>
          </button>
        </div>
      </div>
    </header>
  );
}
