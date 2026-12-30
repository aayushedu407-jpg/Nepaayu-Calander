import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { memo, useMemo } from 'react';
import type {
  AppPreferences,
  BsDate,
  Holiday,
  UpcomingBirthday,
  UpcomingReminder,
} from '../types/calendar';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  formatDigit,
  getAdYearSpanForBsYear,
  getOrderedWeekdays,
} from '../utils/bsCalendar';
import { buildYearlyOverview } from '../utils/yearlyOverview';
import { CollapsingPageHeader } from './CollapsingPageHeader';

interface YearlyOverviewViewProps {
  year: number;
  todayBs: BsDate;
  customHolidays: Holiday[];
  upcomingBirthdays: UpcomingBirthday[];
  upcomingReminders: UpcomingReminder[];
  preferences: AppPreferences;
  onChangeYear: (year: number) => void;
  onOpenYearPicker: () => void;
  onSelectMonth: (year: number, month: number) => void;
  onBackToCalendar: () => void;
  onHeaderCollapseChange?: (title: string | null) => void;
}

export const YearlyOverviewView = memo(function YearlyOverviewView({
  year,
  todayBs,
  customHolidays,
  upcomingBirthdays,
  upcomingReminders,
  preferences,
  onChangeYear,
  onOpenYearPicker,
  onSelectMonth,
  onBackToCalendar,
  onHeaderCollapseChange,
}: YearlyOverviewViewProps) {
  const { digitScript, weekStartsOn } = preferences;
  const weekdays = useMemo(() => getOrderedWeekdays(weekStartsOn), [weekStartsOn]);
  const months = useMemo(
    () =>
      buildYearlyOverview({
        year,
        todayBs,
        customHolidays,
        upcomingBirthdays,
        upcomingReminders,
        preferences,
      }),
    [year, todayBs, customHolidays, upcomingBirthdays, upcomingReminders, preferences],
  );

  const adSpan = useMemo(() => getAdYearSpanForBsYear(year), [year]);
  const canPrev = year > BS_MIN_YEAR;
  const canNext = year < BS_MAX_YEAR;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-3.5 py-3.5 sm:space-y-5 sm:px-6 sm:py-6">
      {/* Top Year Controls */}
      <CollapsingPageHeader compactTitle="Year Overview" onCollapseChange={onHeaderCollapseChange}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBackToCalendar}
              aria-label="Back to month view"
              className="pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={2.2} />
            </button>
            <div>
              <h2 className="font-display text-[26px] font-bold tracking-[-0.015em] text-[var(--text-ink)] sm:text-[32px]">
                <span className="font-normal text-[var(--text-muted)]">BS</span>{' '}
                <span className="tabular-nums font-bold">
                  {formatDigit(year, digitScript)} Year Overview
                </span>
              </h2>
              <p className="tabular-nums text-xs text-[var(--text-muted)] sm:text-sm">
                {adSpan} · Tap any month to open full calendar
              </p>
            </div>
          </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!canPrev}
            onClick={() => canPrev && onChangeYear(year - 1)}
            aria-label="Previous BS year"
            className="pressable disabled-control flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={2.2} />
          </button>
          <button
            type="button"
            onClick={onOpenYearPicker}
            className="pressable tabular-nums inline-flex h-9 items-center gap-1 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-surface-alt)]"
          >
            <span>{formatDigit(year, digitScript)} BS</span>
            <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </button>
          {year !== todayBs.year && (
            <button
              type="button"
              onClick={() => onChangeYear(todayBs.year)}
              className="pressable h-9 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent-ink)]"
            >
              This Year
            </button>
          )}
          <button
            type="button"
            disabled={!canNext}
            onClick={() => canNext && onChangeYear(year + 1)}
            aria-label="Next BS year"
            className="pressable disabled-control flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
          >
            <ChevronRight className="h-4 w-4" strokeWidth={2.2} />
          </button>
        </div>
      </div>
      </CollapsingPageHeader>

      {/* Color Key */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-[12px] font-medium text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)]" />
          <span>Today</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--holiday)]" />
          <span>Holiday / Day off</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--birthday)]" />
          <span>Birthday</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rotate-45 rounded-[1.5px] bg-[var(--personal)]" />
          <span>Reminder</span>
        </span>
      </div>

      {/* 12 BS Months Grid */}
      <div
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3"
        data-testid="yearly-overview-grid"
      >
        {months.map((m) => (
          <button
            key={m.month}
            type="button"
            onClick={() => onSelectMonth(m.year, m.month)}
            className={`home-card pressable flex flex-col rounded-[12px] p-4 text-left transition-colors ${
              m.isCurrentMonth ? 'border-t-2 border-t-[var(--sindoor)] ring-[1px] ring-inset ring-[var(--sindoor)]/25' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
              <div className="min-w-0">
                <p className="font-display text-[18px] font-bold leading-snug tracking-[-0.01em] text-[var(--text-ink)]">
                  {digitScript === 'ne' ? m.nameNe : m.nameEn}
                  <span className="ml-1.5 font-sans text-[12px] font-medium text-[var(--text-muted)]">
                    {digitScript === 'ne' ? m.nameEn : m.nameNe}
                  </span>
                </p>
                <p className="tabular-nums text-[11.5px] text-[var(--text-muted)]">{m.adSpan}</p>
              </div>
              {m.isCurrentMonth && (
                <span className="shrink-0 rounded-[4px] bg-[var(--holiday-soft)] px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[var(--sindoor)]">
                  Current
                </span>
              )}
            </div>

            {/* Weekday strip */}
            <div className="mt-2 grid grid-cols-7 gap-0.5 text-center text-[12px] font-semibold text-[var(--text-faint)]">
              {weekdays.map((wd) => (
                <span
                  key={wd.index}
                  className={wd.index === 6 ? 'text-[var(--holiday)]' : ''}
                >
                  {wd.shortEn.slice(0, 2)}
                </span>
              ))}
            </div>

            {/* Mini Day Cells */}
            <div className="mt-1 grid grid-cols-7 gap-0.5 text-center">
              {m.cells.map((c, idx) => {
                if (c.day === null) {
                  return <span key={`blank-${idx}`} className="h-6" />;
                }
                return (
                  <span
                    key={`d-${c.day}`}
                    className={`tabular-nums relative flex h-6 flex-col items-center justify-center rounded-[4px] text-[12px] font-semibold ${
                      c.isToday
                        ? 'border-t-2 border-t-[var(--sindoor)] bg-[var(--holiday-soft)] font-bold text-[var(--sindoor)]'
                        : c.isHoliday || c.isDayOff
                          ? 'text-[var(--sindoor)]'
                          : 'text-[var(--text-ink)]'
                    }`}
                  >
                    <span>{formatDigit(c.day, digitScript)}</span>
                    {(c.isBirthday || c.isReminder) && !c.isToday && (
                      <span className="absolute bottom-0.5 flex items-center gap-[2px]">
                        {c.isBirthday && (
                          <span className="h-[3.5px] w-[3.5px] rounded-full bg-[var(--birthday)]" />
                        )}
                        {c.isReminder && (
                          <span className="h-[3.5px] w-[3.5px] rounded-full bg-[var(--personal)]" />
                        )}
                      </span>
                    )}
                  </span>
                );
              })}
            </div>

            {/* Monthly Event Summary Counts */}
            <div className="tabular-nums mt-auto flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-2.5 text-[12px] font-medium">
              {m.holidaysCount > 0 && (
                <span className="text-[var(--holiday-ink)]">
                  {m.holidaysCount} holiday{m.holidaysCount === 1 ? '' : 's'}
                </span>
              )}
              {m.birthdaysCount > 0 && (
                <span className="text-[var(--birthday-ink)]">
                  {m.holidaysCount > 0 ? '· ' : ''}
                  {m.birthdaysCount} birthday{m.birthdaysCount === 1 ? '' : 's'}
                </span>
              )}
              {m.remindersCount > 0 && (
                <span className="text-[var(--personal-ink)]">
                  {m.holidaysCount > 0 || m.birthdaysCount > 0 ? '· ' : ''}
                  {m.remindersCount} reminder{m.remindersCount === 1 ? '' : 's'}
                </span>
              )}
              {m.totalEventsCount === 0 && (
                <span className="text-[var(--text-faint)]">No saved events</span>
              )}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
});
