import { BellRing, Cake, CalendarDays, CalendarPlus, Clock, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { BsDate, DigitScript, UpcomingBirthday } from '../types/calendar';
import { formatCountdownLabel, getReminderLeadLabel } from '../utils/birthdays';
import { formatAdDateFull, formatBsDateFull, getBsMonthName } from '../utils/bsCalendar';

interface BirthdaysViewProps {
  birthdays: UpcomingBirthday[];
  todayBs: BsDate;
  digitScript: DigitScript;
  onAdd: () => void;
  onEdit: (birthday: UpcomingBirthday) => void;
  onDelete: (birthday: UpcomingBirthday) => void;
  onExportIcs: (birthday: UpcomingBirthday) => void;
  onOpenDate: (bs: BsDate) => void;
}

type BirthdayFilter = 'all' | 'next30' | 'thisMonth' | 'dueToday';

const AVATAR_STYLES = [
  'bg-[var(--holiday-soft)] text-[var(--holiday-ink)]',
  'bg-[var(--weekly-sun-soft)] text-[var(--weekly-sun-ink)]',
  'bg-[var(--personal-soft)] text-[var(--personal-ink)]',
  'bg-[var(--regional-soft)] text-[var(--regional-ink)]',
  'bg-[var(--accent-soft)] text-[var(--accent-ink)]',
] as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'B';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function BirthdaysView({
  birthdays,
  todayBs,
  digitScript,
  onAdd,
  onEdit,
  onDelete,
  onExportIcs,
  onOpenDate,
}: BirthdaysViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<BirthdayFilter>('all');

  const stats = useMemo(() => {
    const next30 = birthdays.filter((b) => b.daysUntil <= 30).length;
    const thisMonth = birthdays.filter((b) => b.nextBs.month === todayBs.month).length;
    const dueToday = birthdays.filter((b) => b.isReminderDueToday || b.daysUntil === 0).length;
    return { total: birthdays.length, next30, thisMonth, dueToday };
  }, [birthdays, todayBs.month]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return birthdays.filter((b) => {
      if (filter === 'next30' && b.daysUntil > 30) return false;
      if (filter === 'thisMonth' && b.nextBs.month !== todayBs.month) return false;
      if (filter === 'dueToday' && !b.isReminderDueToday && b.daysUntil !== 0) return false;
      if (!q) return true;
      const monthName = getBsMonthName(b.bsMonth, 'en').toLowerCase();
      return (
        b.name.toLowerCase().includes(q) ||
        (b.note ?? '').toLowerCase().includes(q) ||
        monthName.includes(q)
      );
    });
  }, [birthdays, filter, search, todayBs.month]);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl tracking-tight text-[var(--text-ink)] sm:text-[28px]">
            <span className="font-light text-[var(--text-muted)]">BS</span>{' '}
            <span className="font-extrabold">Birthdays</span>
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)] sm:text-sm">
            Converted automatically to Gregorian AD with day-32 clamping &amp; 8:00 AM NPT alerts.
          </p>
        </div>

        <button
          type="button"
          onClick={onAdd}
          className="pressable hidden h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] sm:inline-flex"
        >
          <Plus className="h-4 w-4" strokeWidth={2.3} />
          <span>Add Birthday</span>
        </button>
      </div>

      {/* 2x2 Summary Bento */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className="botanical-card pressable flex flex-col justify-between rounded-[24px] p-4 text-left"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]">
            <Cake className="h-4 w-4" strokeWidth={2.1} />
          </span>
          <div className="mt-3.5 flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-muted)]">Saved</span>
            <span className="tabular-nums font-display text-2xl font-extrabold text-[var(--text-ink)]">
              {stats.total}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilter('next30')}
          className="botanical-card pressable flex flex-col justify-between rounded-[24px] p-4 text-left"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--personal-soft)] text-[var(--personal-ink)]">
            <Clock className="h-4 w-4" strokeWidth={2.1} />
          </span>
          <div className="mt-3.5 flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-muted)]">30 Days</span>
            <span className="tabular-nums font-display text-2xl font-extrabold text-[var(--text-ink)]">
              {stats.next30}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilter('thisMonth')}
          className="botanical-card pressable flex flex-col justify-between rounded-[24px] p-4 text-left"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--regional-soft)] text-[var(--regional-ink)]">
            <CalendarDays className="h-4 w-4" strokeWidth={2.1} />
          </span>
          <div className="mt-3.5 flex items-baseline justify-between gap-2">
            <span className="truncate text-xs font-medium text-[var(--text-muted)]">
              {getBsMonthName(todayBs.month, 'en')}
            </span>
            <span className="tabular-nums font-display text-2xl font-extrabold text-[var(--text-ink)]">
              {stats.thisMonth}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilter('dueToday')}
          className="botanical-card pressable flex flex-col justify-between rounded-[24px] p-4 text-left"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--holiday-soft)] text-[var(--holiday-ink)]">
            <BellRing className="h-4 w-4" strokeWidth={2.1} />
          </span>
          <div className="mt-3.5 flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-muted)]">Due</span>
            <span
              className={`tabular-nums font-display text-2xl font-extrabold ${
                stats.dueToday > 0 ? 'text-[var(--holiday)]' : 'text-[var(--text-ink)]'
              }`}
            >
              {stats.dueToday}
            </span>
          </div>
        </button>
      </div>

      {/* Search, Filter & List */}
      <div className="botanical-card overflow-hidden rounded-[26px]">
        <div className="flex flex-col gap-3 border-b border-[var(--border-hairline)] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <label htmlFor="birthday-search" className="sr-only">
              Search birthdays
            </label>
            <input
              id="birthday-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, note, or month..."
              className="h-10 w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] pl-10 pr-4 text-sm text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none"
            />
          </div>

          <div
            role="group"
            aria-label="Filter birthdays"
            className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-full bg-[var(--bg-subtle)] p-1"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'next30', label: 'Next 30d' },
                { id: 'thisMonth', label: getBsMonthName(todayBs.month, 'en') },
                { id: 'dueToday', label: 'Due alerts' },
              ] as Array<{ id: BirthdayFilter; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={filter === opt.id}
                onClick={() => setFilter(opt.id)}
                className={`pressable whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                  filter === opt.id
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]">
              <Cake className="h-6 w-6" strokeWidth={1.8} />
            </span>
            <h3 className="mt-3 text-base font-bold text-[var(--text-ink)]">
              {birthdays.length === 0 ? 'No BS birthdays saved yet' : 'No matching birthdays'}
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-sm text-[var(--text-muted)]">
              {birthdays.length === 0
                ? 'Add family and friends by their Bikram Sambat birth date to track countdowns and offline morning alerts.'
                : 'Try clearing your search query or switching to a different filter.'}
            </p>
            {birthdays.length === 0 ? (
              <button
                type="button"
                onClick={onAdd}
                className="pressable mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-contrast)]"
              >
                <Plus className="h-4 w-4" />
                <span>Add your first birthday</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setFilter('all');
                }}
                className="pressable mt-4 rounded-full bg-[var(--accent-soft)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-ink)]"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-hairline)]" data-testid="birthdays-list">
            {filtered.map((b, idx) => {
              const countdown = formatCountdownLabel(b.daysUntil);
              const isTodayOrTomorrow = b.daysUntil <= 1;
              const avStyle = AVATAR_STYLES[idx % AVATAR_STYLES.length];
              return (
                <li
                  key={b.id}
                  className="flex flex-col gap-3.5 px-4 py-4 transition-colors hover:bg-[var(--bg-surface-alt)] sm:flex-row sm:items-center sm:justify-between sm:px-6"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <span
                      className={`font-display flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${avStyle}`}
                    >
                      {getInitials(b.name)}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h3 className="text-base font-bold text-[var(--text-ink)]">
                          {b.name}
                        </h3>
                        <span
                          className={`tabular-nums text-[11px] font-bold ${
                            isTodayOrTomorrow
                              ? 'text-[var(--holiday)]'
                              : b.daysUntil <= 7
                                ? 'text-[var(--accent-ink)]'
                                : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {countdown}
                        </span>
                        {b.isReminderDueToday && (
                          <span className="text-[11px] font-semibold text-[var(--holiday)]">
                            · Alert due
                          </span>
                        )}
                      </div>

                      <div className="tabular-nums mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-[var(--text-muted)]">
                        <button
                          type="button"
                          onClick={() => onOpenDate(b.nextBs)}
                          className="font-semibold text-[var(--accent-ink)] underline-offset-2 hover:underline"
                        >
                          {formatBsDateFull(b.nextBs, digitScript)}
                        </button>
                        <span aria-hidden="true">·</span>
                        <span>{formatAdDateFull(b.nextAd)}</span>
                        {b.turningAge > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Turning {b.turningAge}</span>
                          </>
                        )}
                      </div>

                      <div className="tabular-nums mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)]">
                        <span>
                          Born {b.bsDay} {getBsMonthName(b.bsMonth, 'en')} {b.bsBirthYear} BS
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{getReminderLeadLabel(b.remindDaysBefore)}</span>
                        {b.note && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[var(--text-ink)]/80">{b.note}</span>
                          </>
                        )}
                      </div>

                      {b.wasClamped && (
                        <p className="mt-1 text-xs font-semibold text-[var(--holiday)]">
                          Adjusted from day {b.bsDay} to day {b.nextBs.day} ({getBsMonthName(b.nextBs.month, 'en')} {b.nextBs.year} BS has {b.nextBs.day} days).
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => onExportIcs(b)}
                      aria-label={`Export ${b.name}'s birthday to calendar (.ics)`}
                      className="pressable inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
                    >
                      <CalendarPlus className="h-3.5 w-3.5 text-[var(--accent-ink)]" />
                      <span>.ics</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(b)}
                      aria-label={`Edit birthday for ${b.name}`}
                      className="pressable flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(b)}
                      aria-label={`Delete birthday for ${b.name}`}
                      className="pressable flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--holiday)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
