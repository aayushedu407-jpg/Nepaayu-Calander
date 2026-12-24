import { Bell, Download, Plus } from 'lucide-react';
import type { TabId } from '../types/calendar';

interface HeaderProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  dueReminderCount: number;
  onOpenReminders: () => void;
  onOpenBackup: () => void;
  onAddBirthday: () => void;
}

const NAV_ITEMS: Array<{ id: TabId; label: string }> = [
  { id: 'calendar', label: 'Calendar' },
  { id: 'birthdays', label: 'Birthdays' },
  { id: 'holidays', label: 'Holidays' },
];

export function Header({
  activeTab,
  onSelectTab,
  dueReminderCount,
  onOpenReminders,
  onOpenBackup,
  onAddBirthday,
}: HeaderProps) {
  return (
    <header className="safe-top sticky top-0 z-30 border-b border-[#E3E9DE]/70 bg-[#F4F7F0]/80 backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:h-16 sm:gap-8 sm:px-6">
        {/* Zone 1: Clean botanical brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('calendar')}
          className="font-display shrink-0 whitespace-nowrap text-lg font-extrabold tracking-tight text-[#123104] transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          Nepali Patro
        </button>

        {/* Zone 2: Desktop pill navigation */}
        <nav
          aria-label="Primary"
          className="hidden items-center gap-1 rounded-full border border-[#E3E9DE] bg-white/85 p-1 shadow-[0_2px_10px_rgba(18,49,4,0.03)] md:flex"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold transition-all ${
                  active
                    ? 'bg-[#123104] text-white shadow-xs'
                    : 'text-[#566450] hover:text-[#123104]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Grouped frosted-white bell & backup pill (echoing reference screenshot) + desktop Add CTA */}
        <div className="flex shrink-0 items-center gap-2.5">
          <div className="inline-flex items-center rounded-full border border-[#E3E9DE] bg-white/95 p-0.5 shadow-[0_2px_10px_rgba(18,49,4,0.04)]">
            <button
              type="button"
              onClick={onOpenReminders}
              aria-label={
                dueReminderCount > 0
                  ? `Reminders (${dueReminderCount} due)`
                  : 'Reminders and notifications'
              }
              className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#123104] transition-colors hover:bg-[#ECF2E6] focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <Bell className="h-[18px] w-[18px]" strokeWidth={1.9} />
              {dueReminderCount > 0 && (
                <span className="tabular-nums absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C82348] px-1 text-[9px] font-bold leading-none text-white ring-2 ring-white">
                  {dueReminderCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={onOpenBackup}
              aria-label="Backup and restore data"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#123104] transition-colors hover:bg-[#ECF2E6] focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <Download className="h-[17px] w-[17px]" strokeWidth={1.9} />
            </button>
          </div>

          <button
            type="button"
            onClick={onAddBirthday}
            className="hidden h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#123104] px-4 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(18,49,4,0.2)] transition-colors hover:bg-[#1D460B] focus-visible:outline-2 focus-visible:outline-offset-2 md:inline-flex"
          >
            <Plus className="h-4 w-4 shrink-0" strokeWidth={2.4} />
            <span>Add Birthday</span>
          </button>
        </div>
      </div>
    </header>
  );
}
