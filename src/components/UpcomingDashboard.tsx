import { ChevronRight, Plus } from 'lucide-react';
import { memo, useState } from 'react';
import type { AppPreferences, BsDate } from '../types/calendar';
import { formatDigit } from '../utils/bsCalendar';
import { triggerHapticSelection } from '../utils/haptics';
import {
  formatDashboardDateLine,
  type UpcomingDashboardData,
} from '../utils/upcomingDashboard';
import { ContactAvatar } from './ContactAvatar';

interface UpcomingDashboardProps {
  dashboard: UpcomingDashboardData;
  preferences: AppPreferences;
  onSelectDate: (bs: BsDate, openSheet?: boolean) => void;
  onViewAll: () => void;
  onOpenSettings: () => void;
  onAddEvent?: () => void;
}

type HorizonFilter = 'all' | 'today' | 'tomorrow' | 'week';

export const UpcomingDashboard = memo(function UpcomingDashboard({
  dashboard,
  preferences,
  onSelectDate,
  onViewAll,
  onOpenSettings,
  onAddEvent,
}: UpcomingDashboardProps) {
  const [filter, setFilter] = useState<HorizonFilter>('all');

  const allHidden =
    !preferences.dashboardShowBirthdays &&
    !preferences.dashboardShowHolidays &&
    !preferences.dashboardShowReminders;

  const visibleItems =
    filter === 'today'
      ? dashboard.today
      : filter === 'tomorrow'
        ? dashboard.tomorrow
        : filter === 'week'
          ? dashboard.next7Days
          : dashboard.allUpcoming;

  const previewItems = visibleItems.slice(0, 6);

  return (
    <section
      aria-label="Upcoming events dashboard"
      className="border-t-2 border-t-[var(--accent)] pt-3.5 sm:pt-4"
    >
      <div className="flex items-baseline justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-[20px] font-semibold leading-tight tracking-[-0.01em] text-[var(--accent-ink)] sm:text-[22px]">
            Today &amp; Observances
          </h2>
          <p className="tabular-nums mt-0.5 text-[12px] text-[var(--text-muted)]">
            {allHidden
              ? 'All dashboard categories hidden'
              : dashboard.allUpcoming.length === 0
                ? 'Nothing scheduled in the next 7 days'
                : preferences.digitScript === 'ne'
                  ? `${formatDigit(dashboard.today.length, 'ne')} आज · ${formatDigit(dashboard.tomorrow.length, 'ne')} भोलि · ${formatDigit(dashboard.next7Days.length, 'ne')} आगामी ७ दिन`
                  : `${dashboard.today.length} today · ${dashboard.tomorrow.length} tomorrow · ${dashboard.next7Days.length} next 7d`}
          </p>
        </div>

        <button
          type="button"
          onClick={onViewAll}
          aria-label="View all upcoming events and alerts"
          className="pressable inline-flex h-8 shrink-0 items-center gap-0.5 whitespace-nowrap rounded-[8px] px-2.5 text-[12px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--bg-subtle)]"
        >
          <span>View all</span>
          <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.2} />
        </button>
      </div>

      {/* Horizon switcher */}
      {!allHidden && dashboard.allUpcoming.length > 0 && (
        <div
          role="group"
          aria-label="Filter upcoming horizon"
          className="no-scrollbar mt-3 flex items-center gap-1 overflow-x-auto rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-[3px]"
        >
          {(
            [
              {
                id: 'all',
                label:
                  preferences.digitScript === 'ne'
                    ? `सबै (${formatDigit(dashboard.allUpcoming.length, 'ne')})`
                    : `All (${dashboard.allUpcoming.length})`,
              },
              {
                id: 'today',
                label:
                  preferences.digitScript === 'ne'
                    ? `आज (${formatDigit(dashboard.today.length, 'ne')})`
                    : `Today (${dashboard.today.length})`,
              },
              {
                id: 'tomorrow',
                label:
                  preferences.digitScript === 'ne'
                    ? `भोलि (${formatDigit(dashboard.tomorrow.length, 'ne')})`
                    : `Tomorrow (${dashboard.tomorrow.length})`,
              },
              {
                id: 'week',
                label:
                  preferences.digitScript === 'ne'
                    ? `७ दिन (${formatDigit(dashboard.next7Days.length, 'ne')})`
                    : `Next 7d (${dashboard.next7Days.length})`,
              },
            ] as Array<{ id: HorizonFilter; label: string }>
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  triggerHapticSelection();
                  setFilter(tab.id);
                }}
                className={`pressable tabular-nums flex min-h-[32px] flex-1 items-center justify-center whitespace-nowrap rounded-[4px] px-2.5 text-[12px] font-semibold ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--accent-ink)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {allHidden ? (
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-3">
          <p className="text-[12px] text-[var(--text-muted)]">
            Event categories are turned off in Settings.
          </p>
          <button
            type="button"
            onClick={onOpenSettings}
            className="pressable min-h-[36px] shrink-0 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-3 text-[12px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--bg-subtle)]"
          >
            Customize
          </button>
        </div>
      ) : previewItems.length === 0 ? (
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-3">
          <p className="text-[12.5px] text-[var(--text-muted)]">
            {filter === 'all'
              ? preferences.digitScript === 'ne'
                ? 'आगामी ७ दिनमा कुनै कार्यक्रम छैन।'
                : 'Nothing scheduled in the next 7 days.'
              : preferences.digitScript === 'ne'
                ? 'यो अवधिमा कुनै कार्यक्रम छैन।'
                : 'No events in this time window.'}
          </p>
          {onAddEvent && (
            <button
              type="button"
              onClick={onAddEvent}
              className="pressable inline-flex min-h-[34px] shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-3 text-[12px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--bg-subtle)]"
            >
              <Plus aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.2} />
              <span>{preferences.digitScript === 'ne' ? 'कार्यक्रम थप्नुहोस्' : 'Add event'}</span>
            </button>
          )}
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
          {previewItems.map((item) => {
            const dateLine = formatDashboardDateLine(
              item,
              preferences.digitScript,
              preferences.dateDisplayMode,
            );
            const pillClass =
              item.kind === 'holiday'
                ? 'bg-[var(--holiday-soft)] text-[var(--holiday-ink)]'
                : item.kind === 'festival'
                  ? 'bg-[var(--cultural-soft)] text-[var(--cultural-ink)]'
                  : item.kind === 'birthday'
                    ? 'bg-[var(--birthday-soft)] text-[var(--birthday-ink)]'
                    : 'bg-[var(--personal-soft)] text-[var(--personal-ink)]';
            const pillLabel =
              item.kind === 'holiday'
                ? preferences.digitScript === 'ne'
                  ? 'बिदा'
                  : 'Holiday'
                : item.kind === 'festival'
                  ? preferences.digitScript === 'ne'
                    ? 'पर्व'
                    : 'Festival'
                  : item.kind === 'birthday'
                    ? preferences.digitScript === 'ne'
                      ? 'जन्मदिन'
                      : 'Birthday'
                    : preferences.digitScript === 'ne'
                      ? 'नोट'
                      : 'Note';
            const dayNumClass =
              item.kind === 'holiday'
                ? 'text-[var(--sindoor)]'
                : item.kind === 'festival'
                  ? 'text-[var(--saffron-ink)]'
                  : 'text-[var(--accent-ink)]';

            return (
              <li key={item.key}>
                <button
                  type="button"
                  onClick={() => onSelectDate(item.bs, true)}
                  className="pressable -mx-1.5 flex w-[calc(100%+0.75rem)] items-center justify-between gap-3 rounded-[8px] px-1.5 py-2.5 text-left transition-colors hover:bg-[var(--bg-surface-alt)]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {item.kind === 'birthday' && item.birthday ? (
                      <ContactAvatar birthday={item.birthday} size="sm" />
                    ) : (
                      <div className="w-11 shrink-0 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] py-1 text-center">
                        <span className={`tabular-nums block font-display text-[20px] font-semibold leading-none ${dayNumClass}`}>
                          {formatDigit(item.bs.day, preferences.digitScript)}
                        </span>
                        <span className="mt-0.5 block truncate px-0.5 text-[9.5px] font-medium leading-tight text-[var(--text-muted)]">
                          {item.countdownLabel}
                        </span>
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-semibold text-[var(--text-ink)]">
                        {item.title}
                      </p>
                      <p className="tabular-nums truncate text-[12px] text-[var(--text-muted)]">
                        <span>{dateLine}</span>
                        <span className="mx-1" aria-hidden="true">·</span>
                        <span>{item.subtitle}</span>
                      </p>
                    </div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${pillClass}`}>
                    {pillLabel}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
});
