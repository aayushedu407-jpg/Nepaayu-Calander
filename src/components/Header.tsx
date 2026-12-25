import { ArrowLeftRight, Bell, Plus, Search, Settings } from 'lucide-react';
import { memo } from 'react';
import type { TabId } from '../types/calendar';
import { MOTION_PRESETS } from '../utils/motion';
import { NepaayuLogo } from './NepaayuLogo';

interface HeaderProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  dueReminderCount: number;
  onOpenSearch: () => void;
  onOpenConverter: () => void;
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

export const Header = memo(function Header({
  activeTab,
  onSelectTab,
  dueReminderCount,
  onOpenSearch,
  onOpenConverter,
  onOpenReminders,
  onAddBirthday,
}: HeaderProps) {
  return (
    <header className="safe-top header-surface sticky top-0 z-30">
      <div className="mx-auto flex h-[54px] max-w-6xl items-center justify-between gap-2 px-4 sm:h-16 sm:gap-6 sm:px-6">
        {/* Brand mark + wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('calendar')}
          className="pressable font-display inline-flex min-h-[40px] min-w-0 shrink items-center gap-2 whitespace-nowrap rounded-xl px-1 text-[17px] font-extrabold tracking-tight text-[var(--text-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 sm:shrink-0 sm:text-lg"
        >
          <NepaayuLogo size={24} />
          <span className="truncate sm:hidden">Nepaayu</span>
          <span className="hidden truncate sm:inline">Nepaayu Calendar</span>
        </button>

        {/* Desktop navigation — clean typography with subtle active underline */}
        <nav aria-label="Primary" className="hidden items-center gap-5 md:flex">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`pressable relative shrink-0 whitespace-nowrap py-1.5 text-sm transition-colors ${
                  active
                    ? 'font-bold text-[var(--text-ink)]'
                    : 'font-medium text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  style={{
                    transform: active ? 'scaleX(1)' : 'scaleX(0.35)',
                    opacity: active ? 1 : 0,
                    transition: MOTION_PRESETS.tabSwitch.indicatorTransition,
                  }}
                  className="pointer-events-none absolute inset-x-0 -bottom-[2px] h-[2px] origin-center rounded-full bg-[var(--accent)] motion-reduce:!transition-none"
                />
              </button>
            );
          })}
        </nav>

        {/* Utility actions + desktop primary CTA */}
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search calendar"
            className="pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <Search aria-hidden="true" className="h-[19px] w-[19px]" strokeWidth={1.85} />
          </button>
          <button
            type="button"
            onClick={onOpenConverter}
            aria-label="Open BS to AD date converter"
            title="BS ↔ AD Converter"
            className="pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <ArrowLeftRight aria-hidden="true" className="h-[19px] w-[19px]" strokeWidth={1.85} />
          </button>
          <button
            type="button"
            onClick={onOpenReminders}
            aria-current={activeTab === 'alerts' ? 'page' : undefined}
            aria-label={
              dueReminderCount > 0 ? `Alerts (${dueReminderCount} due)` : 'Open alerts'
            }
            className={`pressable relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 md:hidden ${
              activeTab === 'alerts'
                ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                : 'text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <Bell aria-hidden="true" className="h-[19px] w-[19px]" strokeWidth={1.85} />
            {dueReminderCount > 0 && (
              <span className="tabular-nums absolute right-1 top-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[11px] font-bold leading-none text-[var(--danger-contrast)] ring-2 ring-[var(--bg-canvas)]">
                {dueReminderCount > 99 ? '99+' : dueReminderCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('settings')}
            aria-label="Open settings"
            aria-current={activeTab === 'settings' ? 'page' : undefined}
            className={`pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 md:hidden ${
              activeTab === 'settings'
                ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                : 'text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <Settings aria-hidden="true" className="h-[19px] w-[19px]" strokeWidth={1.85} />
          </button>

          <button
            type="button"
            onClick={onAddBirthday}
            className="pressable ml-2 hidden h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 md:inline-flex"
          >
            <Plus aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2.4} />
            <span>Add Birthday</span>
          </button>
        </div>
      </div>
    </header>
  );
});
