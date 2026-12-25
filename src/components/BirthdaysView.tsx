import {
  AlertTriangle,
  Cake,
  Cloud,
  Download,
  Loader2,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BsDate, DigitScript, UpcomingBirthday } from '../types/calendar';
import { formatCountdownLabel } from '../utils/birthdays';
import { formatAdDateShort, formatBsDateFull, getBsMonthName } from '../utils/bsCalendar';
import { openDialerForContact } from '../utils/contactsBridge';
import { ContactAvatar } from './ContactAvatar';

interface BirthdaysViewProps {
  birthdays: UpcomingBirthday[];
  todayBs: BsDate;
  digitScript: DigitScript;
  googleConnected: boolean;
  isSyncingContacts: boolean;
  conflictsCount: number;
  onAdd: () => void;
  onOpenImportGoogle: () => void;
  onSyncContacts: () => void;
  onOpenConflicts: () => void;
  onOpenProfile: (birthday: UpcomingBirthday) => void;
  onEdit: (birthday: UpcomingBirthday) => void;
  onDelete: (birthday: UpcomingBirthday) => void;
  onOpenDate: (bs: BsDate) => void;
}

type BirthdayFilter = 'all' | 'today' | 'next30' | 'thisMonth' | 'linked';

export function BirthdaysView({
  birthdays,
  todayBs,
  digitScript,
  googleConnected,
  isSyncingContacts,
  conflictsCount,
  onAdd,
  onOpenImportGoogle,
  onSyncContacts,
  onOpenConflicts,
  onOpenProfile,
  onEdit,
  onDelete,
  onOpenDate,
}: BirthdaysViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<BirthdayFilter>('all');
  const [removingIds, setRemovingIds] = useState<Set<string>>(() => new Set());
  const removeTimersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const timers = removeTimersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  const handleDeleteWithCollapse = (birthday: UpcomingBirthday) => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia) &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      onDelete(birthday);
      return;
    }
    if (removeTimersRef.current.has(birthday.id)) return;
    setRemovingIds((prev) => {
      const next = new Set(prev);
      next.add(birthday.id);
      return next;
    });
    const timer = window.setTimeout(() => {
      removeTimersRef.current.delete(birthday.id);
      setRemovingIds((prev) => {
        const next = new Set(prev);
        next.delete(birthday.id);
        return next;
      });
      onDelete(birthday);
    }, 280);
    removeTimersRef.current.set(birthday.id, timer);
  };

  const birthdaysToday = useMemo(
    () => birthdays.filter((b) => b.daysUntil === 0),
    [birthdays],
  );

  const linkedCount = useMemo(
    () => birthdays.filter((b) => Boolean(b.googleContact?.resourceName)).length,
    [birthdays],
  );

  const summaryText = useMemo(() => {
    if (birthdays.length === 0) return 'No birthdays saved yet';
    const next = birthdays[0];
    const nextPart =
      next.daysUntil === 0
        ? `${next.name} today`
        : next.daysUntil === 1
          ? `Next: ${next.name} tomorrow`
          : `Next: ${next.name} in ${next.daysUntil}d`;
    const syncPart = linkedCount > 0 ? ` · ${linkedCount} synced` : '';
    return `${birthdays.length} saved${syncPart} · ${nextPart}`;
  }, [birthdays, linkedCount]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return birthdays.filter((b) => {
      if (filter === 'today' && b.daysUntil !== 0) return false;
      if (filter === 'next30' && b.daysUntil > 30) return false;
      if (filter === 'thisMonth' && b.nextBs.month !== todayBs.month) return false;
      if (filter === 'linked' && !b.googleContact?.resourceName) return false;
      if (!q) return true;
      const monthName = getBsMonthName(b.bsMonth, 'en').toLowerCase();
      return (
        b.name.toLowerCase().includes(q) ||
        (b.phone ?? '').toLowerCase().includes(q) ||
        (b.relationship ?? '').toLowerCase().includes(q) ||
        (b.note ?? '').toLowerCase().includes(q) ||
        monthName.includes(q)
      );
    });
  }, [birthdays, filter, search, todayBs.month]);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-2xl tracking-tight text-[var(--text-ink)] sm:text-[28px]">
            <span className="font-light text-[var(--text-muted)]">BS</span>{' '}
            <span className="font-extrabold">Birthdays</span>
          </h2>
          <p className="tabular-nums mt-0.5 truncate text-xs text-[var(--text-muted)] sm:text-sm">
            {summaryText}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenImportGoogle}
            className="pressable inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-surface-alt)]"
          >
            <Download className="h-3.5 w-3.5 text-[var(--accent-ink)]" />
            <span>Import Google</span>
          </button>

          {googleConnected && (
            <button
              type="button"
              disabled={isSyncingContacts}
              onClick={onSyncContacts}
              aria-label="Sync Google Contacts"
              className="pressable inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--accent-ink)] hover:bg-[var(--bg-surface-alt)] disabled:opacity-50"
            >
              {isSyncingContacts ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onAdd}
            className="pressable inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-4 w-4" strokeWidth={2.3} />
            <span>Add</span>
          </button>
        </div>
      </div>

      {/* Sync Conflicts Alert */}
      {conflictsCount > 0 && (
        <div className="botanical-card flex flex-wrap items-center justify-between gap-3 rounded-[24px] px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs font-semibold text-[var(--holiday-ink)]">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--holiday)]" />
            <span>
              {conflictsCount} Google Contacts sync conflict{conflictsCount === 1 ? '' : 's'} need your choice.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenConflicts}
            className="pressable rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-bold text-[var(--accent-contrast)]"
          >
            Review Conflicts
          </button>
        </div>
      )}

      {/* Prominent Highlight Banner for Today's Birthdays */}
      {birthdaysToday.length > 0 && (
        <section
          aria-label="Birthdays today"
          className="botanical-card rounded-[24px] p-4 sm:px-6"
        >
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--birthday-ink)]">
            <Sparkles className="h-4 w-4 text-[var(--birthday)]" strokeWidth={2.1} />
            <span>Celebrating Today</span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {birthdaysToday.map((b) => (
              <button
                key={`today-${b.id}`}
                type="button"
                onClick={() => onOpenProfile(b)}
                className="pressable flex items-center gap-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-left"
              >
                <ContactAvatar birthday={b} size="xs" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[var(--text-ink)]">{b.name}</p>
                  <p className="tabular-nums text-[12px] font-medium text-[var(--text-muted)]">
                    {formatBsDateFull(b.nextBs, digitScript)}
                    {b.turningAge !== null && b.turningAge > 0 ? ` · Turns ${b.turningAge}` : ''}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Search, Filter & List */}
      <div className="botanical-card overflow-hidden rounded-[24px]">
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
              placeholder="Search name, phone, note, or month..."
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
                ...(birthdaysToday.length > 0 ? [{ id: 'today' as const, label: 'Today' }] : []),
                { id: 'next30', label: 'Next 30d' },
                { id: 'thisMonth', label: getBsMonthName(todayBs.month, 'en') },
                ...(linkedCount > 0 ? [{ id: 'linked' as const, label: 'Google' }] : []),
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
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)]">
              <Cake className="h-6 w-6" strokeWidth={1.8} />
            </span>
            <h3 className="mt-3 text-base font-bold text-[var(--text-ink)]">
              {birthdays.length === 0 ? 'No BS birthdays saved yet' : 'No matching birthdays'}
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-sm text-[var(--text-muted)]">
              {birthdays.length === 0
                ? 'Add family and friends by their Bikram Sambat birth date or import from Google Contacts.'
                : 'Try clearing your search query or switching to a different filter.'}
            </p>
            {birthdays.length === 0 ? (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={onAdd}
                  className="pressable inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-contrast)]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add your first birthday</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenImportGoogle}
                  className="pressable inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-ink)]"
                >
                  <Download className="h-4 w-4" />
                  <span>Import from Google</span>
                </button>
              </div>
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
              const isLinked = Boolean(b.googleContact?.resourceName);
              const hasPhone = Boolean(b.phone && b.phone.replace(/\D/g, '').length >= 3);
              const syncStateText = !isLinked
                ? null
                : b.googleContact?.syncStatus === 'conflict'
                  ? 'Conflict'
                  : b.googleContact?.syncStatus === 'missing-remote'
                    ? 'Missing on Google'
                    : b.bsConversionVerified === false
                      ? 'Verify BS'
                      : 'Google synced';

              const isRemoving = removingIds.has(b.id);
              const staggerClass = idx < 8 ? `animate-list-item stagger-${idx}` : '';

              return (
                <li
                  key={b.id}
                  data-removing={isRemoving || undefined}
                  className={`collapse-row ${staggerClass}`}
                >
                  <div className="collapse-row-inner">
                    <div className="flex items-center justify-between gap-2.5 px-4 py-3.5 transition-colors hover:bg-[var(--bg-surface-alt)] sm:gap-4 sm:px-6 sm:py-4">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenProfile(b)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenProfile(b);
                      }
                    }}
                    className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    <ContactAvatar
                      birthday={b}
                      size="md"
                      colorIndex={idx}
                      showSyncDot={isLinked}
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h3 className="text-[15px] font-bold text-[var(--text-ink)] sm:text-base">
                          {b.name}
                        </h3>
                        <span
                          className={`tabular-nums text-[12px] font-bold ${
                            isTodayOrTomorrow
                              ? 'text-[var(--birthday-ink)]'
                              : b.daysUntil <= 7
                                ? 'text-[var(--text-ink)]'
                                : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {countdown}
                        </span>
                      </div>

                      <div className="tabular-nums mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--text-muted)] sm:gap-x-2 sm:text-sm">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenDate(b.nextBs);
                          }}
                          className="pressable font-semibold text-[var(--accent-ink)] underline-offset-2 hover:underline"
                        >
                          {formatBsDateFull(b.nextBs, digitScript)}
                        </button>
                        <span aria-hidden="true">·</span>
                        <span>{formatAdDateShort(b.nextAd)}</span>
                        {b.turningAge !== null && b.turningAge > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Turns {b.turningAge}</span>
                          </>
                        )}
                      </div>

                      {(b.relationship || b.phone || syncStateText) && (
                        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[12px] text-[var(--text-muted)]">
                          {b.relationship && <span>{b.relationship}</span>}
                          {b.relationship && (b.phone || syncStateText) && (
                            <span aria-hidden="true">·</span>
                          )}
                          {b.phone && <span className="tabular-nums">{b.phone}</span>}
                          {b.phone && syncStateText && <span aria-hidden="true">·</span>}
                          {syncStateText && (
                            <span
                              className={`inline-flex items-center gap-1 font-semibold ${
                                b.googleContact?.syncStatus === 'conflict' ||
                                b.googleContact?.syncStatus === 'missing-remote' ||
                                b.bsConversionVerified === false
                                  ? 'text-[var(--holiday)]'
                                  : 'text-[var(--text-muted)]'
                              }`}
                            >
                              <Cloud className="h-3 w-3" />
                              {syncStateText}
                            </span>
                          )}
                        </p>
                      )}

                      {b.note && !b.relationship && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-[var(--text-muted)]">
                          {b.note}
                        </p>
                      )}

                      {b.wasClamped && (
                        <p className="mt-1 text-xs font-semibold text-[var(--holiday)]">
                          Adjusted from day {b.bsDay} to {b.nextBs.day} (
                          {getBsMonthName(b.nextBs.month, 'en')} {b.nextBs.year} BS).
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {hasPhone && (
                      <button
                        type="button"
                        onClick={() => void openDialerForContact(b.phone)}
                        aria-label={`Call ${b.name}`}
                        className="pressable flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--accent-ink)] hover:bg-[var(--accent-soft)] sm:h-9 sm:w-9"
                      >
                        <Phone className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onEdit(b)}
                      aria-label={`Edit birthday for ${b.name}`}
                      className="pressable flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--accent-ink)] sm:h-9 sm:w-9"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteWithCollapse(b)}
                      aria-label={`Delete birthday for ${b.name}`}
                      className="pressable flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--holiday)] sm:h-9 sm:w-9"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                    </div>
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
