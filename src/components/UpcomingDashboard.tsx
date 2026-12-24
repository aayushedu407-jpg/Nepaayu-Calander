import { Bell, Cake, ChevronRight, Sparkles } from 'lucide-react';
import { useState } from 'react';
import type { AppPreferences, BsDate } from '../types/calendar';
import {
  formatDashboardDateLine,
  type DashboardEventItem,
  type UpcomingDashboardData,
} from '../utils/upcomingDashboard';
import { ContactAvatar } from './ContactAvatar';

interface UpcomingDashboardProps {
  dashboard: UpcomingDashboardData;
  preferences: AppPreferences;
  onSelectDate: (bs: BsDate, openSheet?: boolean) => void;
  onViewAll: () => void;
  onOpenSettings: () => void;
}

type HorizonFilter = 'all' | 'today' | 'tomorrow' | 'week';

function KindBadge({ item }: { item: DashboardEventItem }) {
  if (item.kind === 'birthday' && item.birthday) {
    return <ContactAvatar birthday={item.birthday} size="sm" />;
  }
  if (item.kind === 'birthday') {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--birthday-soft)] text-[var(--birthday-ink)]">
        <Cake className="h-4 w-4" strokeWidth={2} />
      </span>
    );
  }
  if (item.kind === 'holiday') {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--holiday-soft)] text-[var(--holiday)]">
        <Sparkles className="h-4 w-4" strokeWidth={2} />
      </span>
    );
  }
  if (item.kind === 'festival') {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--regional-soft)] text-[var(--regional-ink)]">
        <Sparkles className="h-4 w-4" strokeWidth={2} />
      </span>
    );
  }
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--personal-soft)] text-[var(--personal-ink)]">
      <Bell className="h-4 w-4" strokeWidth={2} />
    </span>
  );
}

export function UpcomingDashboard({
  dashboard,
  preferences,
  onSelectDate,
  onViewAll,
  onOpenSettings,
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
      className="botanical-card overflow-hidden rounded-[24px] p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-[15px] font-extrabold tracking-tight text-[var(--text-ink)] sm:text-base">
            Upcoming Events
          </h2>
          <p className="tabular-nums mt-0.5 text-[11px] text-[var(--text-muted)]">
            {allHidden
              ? 'All dashboard categories hidden'
              : dashboard.allUpcoming.length === 0
                ? 'Nothing scheduled in the next 7 days'
                : `${dashboard.today.length} today · ${dashboard.tomorrow.length} tomorrow · ${dashboard.next7Days.length} next 7d`}
          </p>
        </div>

        <button
          type="button"
          onClick={onViewAll}
          className="pressable inline-flex h-8 shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full bg-[var(--accent-soft)] px-3 text-[11px] font-bold text-[var(--accent-ink)] hover:opacity-90"
        >
          <span>View all</span>
          <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.2} />
        </button>
      </div>

      {/* Horizon switcher */}
      {!allHidden && dashboard.allUpcoming.length > 0 && (
        <div
          role="group"
          aria-label="Filter upcoming horizon"
          className="no-scrollbar mt-3 flex items-center gap-1 overflow-x-auto rounded-full bg-[var(--bg-subtle)] p-1"
        >
          {(
            [
              { id: 'all', label: `All (${dashboard.allUpcoming.length})` },
              { id: 'today', label: `Today (${dashboard.today.length})` },
              { id: 'tomorrow', label: `Tomorrow (${dashboard.tomorrow.length})` },
              { id: 'week', label: `Next 7d (${dashboard.next7Days.length})` },
            ] as Array<{ id: HorizonFilter; label: string }>
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(tab.id)}
                className={`pressable tabular-nums flex-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[11px] font-semibold ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {allHidden ? (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-[var(--bg-surface-alt)] px-3.5 py-3">
          <p className="text-xs text-[var(--text-muted)]">
            Event categories are turned off in Personalization Settings.
          </p>
          <button
            type="button"
            onClick={onOpenSettings}
            className="pressable shrink-0 rounded-full bg-[var(--bg-subtle)] px-3 py-1.5 text-[11px] font-semibold text-[var(--accent-ink)]"
          >
            Customize
          </button>
        </div>
      ) : previewItems.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-[var(--bg-surface-alt)] px-3.5 py-3 text-xs text-[var(--text-muted)]">
          {filter === 'all'
            ? 'Tap any calendar date to add a birthday, reminder, or personal note.'
            : 'No events in this time window.'}
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)]">
          {previewItems.map((item) => {
            const dateLine = formatDashboardDateLine(
              item,
              preferences.digitScript,
              preferences.dateDisplayMode,
            );
            const countdownTone =
              item.daysUntil === 0
                ? 'text-[var(--holiday)]'
                : item.daysUntil === 1
                  ? 'text-[var(--accent-ink)]'
                  : 'text-[var(--text-muted)]';

            return (
              <li key={item.key}>
                <button
                  type="button"
                  onClick={() => onSelectDate(item.bs, true)}
                  className="pressable flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-surface)]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <KindBadge item={item} />
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-bold text-[var(--text-ink)]">
                        {item.title}
                      </p>
                      <p className="tabular-nums truncate text-[11px] text-[var(--text-muted)]">
                        <span>{dateLine}</span>
                        <span className="mx-1" aria-hidden="true">·</span>
                        <span>{item.subtitle}</span>
                      </p>
                    </div>
                  </div>
                  <span className={`tabular-nums shrink-0 text-[11px] font-bold ${countdownTone}`}>
                    {item.countdownLabel}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
