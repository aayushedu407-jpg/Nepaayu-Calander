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
  Share2,
  Trash2,
} from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { BsDate, DigitScript, UpcomingBirthday } from '../types/calendar';
import { formatCountdownLabel, formatTurningAgeLabel } from '../utils/birthdays';
import {
  formatAdDateShort,
  formatBsDateFull,
  formatDigit,
  getBsMonthName,
} from '../utils/bsCalendar';
import { openDialerForContact } from '../utils/contactsBridge';
import { buildBirthdayFilterEmptyState } from '../utils/filterEmptyState';
import { triggerHapticConfirm, triggerHapticSelection } from '../utils/haptics';
import { useScrollBlurCards } from '../hooks/useScrollBlurCards';
import { useCollapseRemoval } from '../utils/motion';
import { BsClampingHelpButton } from './BsClampingInfoModal';
import { CollapsingPageHeader } from './CollapsingPageHeader';
import { ContactAvatar } from './ContactAvatar';

interface BirthdaysViewProps {
  birthdays: UpcomingBirthday[];
  todayBs: BsDate;
  digitScript: DigitScript;
  googleConnected: boolean;
  googleAccountEmail?: string | null;
  isConnectingGoogle?: boolean;
  isSyncingContacts: boolean;
  conflictsCount: number;
  onAdd: () => void;
  onLoadSampleData?: () => void;
  onOpenImportGoogle: () => void;
  onReconnectGoogle?: () => void;
  onSyncContacts: () => void;
  onOpenConflicts: () => void;
  onOpenProfile: (birthday: UpcomingBirthday) => void;
  onEdit: (birthday: UpcomingBirthday) => void;
  onDelete: (birthday: UpcomingBirthday) => void;
  onOpenDate: (bs: BsDate) => void;
  onShareBirthday?: (birthday: UpcomingBirthday) => void;
  initialSearch?: string;
  initialFilter?: BirthdayFilter;
  onFilterStateChange?: (state: { search: string; filter: BirthdayFilter }) => void;
  onHeaderCollapseChange?: (title: string | null) => void;
}

export type BirthdayFilter = 'all' | 'today' | 'next30' | 'thisMonth' | 'linked';

export const BirthdaysView = memo(function BirthdaysView({
  birthdays,
  todayBs,
  digitScript,
  googleConnected,
  googleAccountEmail = null,
  isConnectingGoogle = false,
  isSyncingContacts,
  conflictsCount,
  onAdd,
  onLoadSampleData,
  onOpenImportGoogle,
  onReconnectGoogle,
  onSyncContacts,
  onOpenConflicts,
  onOpenProfile,
  onEdit,
  onDelete,
  onOpenDate,
  onShareBirthday,
  initialSearch = '',
  initialFilter = 'all',
  onFilterStateChange,
  onHeaderCollapseChange,
}: BirthdaysViewProps) {
  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [filter, setFilter] = useState<BirthdayFilter>(initialFilter);
  const viewContainerRef = useRef<HTMLDivElement | null>(null);
  const { removingIds, triggerRemoval } = useCollapseRemoval(onDelete);

  useEffect(() => {
    onFilterStateChange?.({ search, filter });
  }, [search, filter, onFilterStateChange]);

  useEffect(() => {
    if (!search.trim()) {
      setDebouncedSearch('');
      return;
    }
    const timer = window.setTimeout(() => setDebouncedSearch(search), 120);
    return () => window.clearTimeout(timer);
  }, [search]);

  const handleDeleteWithCollapse = (birthday: UpcomingBirthday) => {
    triggerHapticConfirm();
    triggerRemoval(birthday);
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
    if (digitScript === 'ne') {
      const parts = [`${formatDigit(birthdays.length, 'ne')} सुरक्षित`];
      if (birthdaysToday.length > 0) parts.push(`${formatDigit(birthdaysToday.length, 'ne')} आज`);
      if (linkedCount > 0) parts.push(`${formatDigit(linkedCount, 'ne')} सिंक`);
      return parts.join(' · ');
    }
    const parts = [`${birthdays.length} saved`];
    if (birthdaysToday.length > 0) parts.push(`${birthdaysToday.length} today`);
    if (linkedCount > 0) parts.push(`${linkedCount} synced`);
    return parts.join(' · ');
  }, [birthdays.length, birthdaysToday.length, linkedCount, digitScript]);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return birthdays.filter((b) => {
      if (filter === 'today' && b.daysUntil !== 0) return false;
      if (filter === 'next30' && b.daysUntil > 30) return false;
      if (filter === 'thisMonth' && b.nextBs.month !== todayBs.month) return false;
      if (filter === 'linked' && !b.googleContact?.resourceName) return false;
      if (!q) return true;
      const monthNameEn = getBsMonthName(b.bsMonth, 'en').toLowerCase();
      const monthNameNe = getBsMonthName(b.bsMonth, 'ne').toLowerCase();
      return (
        b.name.toLowerCase().includes(q) ||
        (b.phone ?? '').toLowerCase().includes(q) ||
        (b.relationship ?? '').toLowerCase().includes(q) ||
        (b.note ?? '').toLowerCase().includes(q) ||
        monthNameEn.includes(q) ||
        monthNameNe.includes(q)
      );
    });
  }, [birthdays, filter, debouncedSearch, todayBs.month]);

  useScrollBlurCards(viewContainerRef, `${filter}-${debouncedSearch}-${filtered.length}`);

  return (
    <div
      ref={viewContainerRef}
      className="mx-auto w-full max-w-6xl space-y-4 px-3.5 py-3.5 sm:space-y-5 sm:px-6 sm:py-6"
    >
      <CollapsingPageHeader compactTitle="Birthdays" onCollapseChange={onHeaderCollapseChange}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-2xl tracking-tight text-[var(--text-ink)] sm:text-[28px]">
              <span className="font-light text-[var(--text-muted)]">BS</span>{' '}
              <span className="font-extrabold">Birthdays</span>
            </h2>
            <p className="tabular-nums mt-0.5 truncate text-[12px] font-medium text-[var(--text-muted)] sm:text-[13px]">
              {summaryText}
            </p>
          </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenImportGoogle}
            className="pressable inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--bg-subtle)] px-3.5 text-[12px] font-semibold text-[var(--text-ink)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
          >
            <Download className="h-3.5 w-3.5 text-[var(--accent-ink)]" aria-hidden="true" />
            <span>Import</span>
          </button>

          {googleConnected && (
            <button
              type="button"
              disabled={isSyncingContacts}
              onClick={onSyncContacts}
              aria-label="Sync Google Contacts"
              className="pressable disabled-control inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
            >
              {isSyncingContacts ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onAdd}
            className="pressable inline-flex h-10 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-4 w-4" strokeWidth={2.3} aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>
      </div>
      </CollapsingPageHeader>

      {/* Google session reconnect notice after restart */}
      {!googleConnected && (googleAccountEmail || linkedCount > 0) && onReconnectGoogle && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5 text-[12px] text-[var(--text-muted)]">
            <Cloud className="h-4 w-4 shrink-0 text-[var(--accent-ink)]" aria-hidden="true" />
            <span className="truncate">
              {googleAccountEmail
                ? `Google session signed out (${googleAccountEmail}). Reconnect to resume Contacts sync.`
                : `Reconnect Google to sync your ${linkedCount} linked contact${linkedCount === 1 ? '' : 's'}.`}
            </span>
          </div>
          <button
            type="button"
            disabled={isConnectingGoogle}
            onClick={onReconnectGoogle}
            className="pressable disabled-control inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-4 py-2 text-[12px] font-semibold text-[var(--accent-ink)]"
          >
            {isConnectingGoogle && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            <span>Reconnect</span>
          </button>
        </div>
      )}

      {/* Sync Conflicts Alert */}
      {conflictsCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-[var(--warning-border)] bg-[var(--warning-soft)] px-4 py-3">
          <div className="flex items-center gap-2.5 text-[12px] font-semibold text-[var(--warning-ink)]">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--warning)]" aria-hidden="true" />
            <span>
              {conflictsCount} Google Contacts sync conflict{conflictsCount === 1 ? '' : 's'} need your choice.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenConflicts}
            className="pressable min-h-[40px] rounded-full bg-[var(--accent)] px-4 py-2 text-[12px] font-semibold text-[var(--accent-contrast)]"
          >
            Review
          </button>
        </div>
      )}

      {/* Search, Filter & Separated Cards */}
      <div className="space-y-3.5 sm:space-y-4">
        <div className="botanical-card flex flex-col gap-2.5 rounded-[22px] p-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5">
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <label htmlFor="birthday-search" className="sr-only">
              Search birthdays
            </label>
            <input
              id="birthday-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, or month..."
              className="h-10 w-full rounded-[14px] bg-[var(--bg-subtle)] pl-10 pr-3.5 text-[13px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:bg-[var(--bg-surface)] focus:ring-[1.5px] focus:ring-[var(--accent)] focus:outline-none"
            />
          </div>

          <div
            role="group"
            aria-label="Filter birthdays"
            className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-[16px] bg-[var(--bg-subtle)] p-1"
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
                onClick={() => {
                  triggerHapticSelection();
                  setFilter(opt.id);
                }}
                className={`pressable min-h-[40px] whitespace-nowrap rounded-[12px] px-3 py-2 text-[12px] font-semibold ${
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
          (() => {
            const emptyState = buildBirthdayFilterEmptyState({
              filter,
              searchQuery: debouncedSearch,
              totalCount: birthdays.length,
            });
            return (
              <div
                className="botanical-card rounded-[22px] px-6 py-12 text-center"
                data-testid="birthdays-empty-state"
              >
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                  <Cake className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <h3 className="mt-3 text-base font-bold text-[var(--text-ink)]">
                  {emptyState.title}
                </h3>
                <p className="mx-auto mt-1 max-w-sm text-sm text-[var(--text-muted)]">
                  {emptyState.description}
                </p>
                {birthdays.length === 0 ? (
                  <div className="mt-4 flex flex-col items-center gap-2.5">
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={onAdd}
                        className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-contrast)]"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Add your first birthday</span>
                      </button>
                      <button
                        type="button"
                        onClick={onOpenImportGoogle}
                        className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-ink)]"
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                        <span>Import from Google</span>
                      </button>
                    </div>
                    {onLoadSampleData && (
                      <button
                        type="button"
                        onClick={onLoadSampleData}
                        className="pressable inline-flex min-h-[40px] items-center rounded-full px-3.5 text-xs font-semibold text-[var(--text-muted)] underline-offset-2 hover:text-[var(--accent-ink)] hover:underline"
                      >
                        Load sample birthdays
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="mt-4 flex flex-col items-center gap-3">
                    {emptyState.activeChips.length > 0 && (
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        {emptyState.activeChips.map((chip) => (
                          <span
                            key={chip.key}
                            className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]"
                          >
                            {chip.label}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {debouncedSearch.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            triggerHapticSelection();
                            setSearch('');
                          }}
                          className="pressable min-h-[40px] rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-ink)]"
                        >
                          Clear search
                        </button>
                      )}
                      {filter !== 'all' && (
                        <button
                          type="button"
                          onClick={() => {
                            triggerHapticSelection();
                            setFilter('all');
                          }}
                          className="pressable min-h-[40px] rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-ink)]"
                        >
                          Show all {birthdays.length} birthdays
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          triggerHapticSelection();
                          setSearch('');
                          setFilter('all');
                        }}
                        className="pressable min-h-[40px] rounded-full bg-[var(--accent-soft)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)]"
                      >
                        Reset filters
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()
        ) : (
          <ul className="space-y-3" data-testid="birthdays-list">
            {filtered.map((b, idx) => {
              const countdown = formatCountdownLabel(b.daysUntil, digitScript);
              const turningLabel = formatTurningAgeLabel(b.turningAge, digitScript);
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
                  data-scroll-blur-card="true"
                  className={`collapse-row scroll-blur-card botanical-card overflow-hidden rounded-[20px] ${staggerClass} ${
                    b.daysUntil === 0 ? '!border-[var(--birthday)]/35' : ''
                  }`}
                >
                  <div className="collapse-row-inner">
                    <div
                      className={`flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--bg-surface-alt)] sm:px-5 ${
                        b.daysUntil === 0 ? 'bg-[var(--birthday-soft)]/35' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProfile(b)}
                        aria-label={`Open profile for ${b.name}`}
                        className="pressable shrink-0 rounded-full pt-0.5 focus-visible:outline-2 focus-visible:outline-offset-2"
                      >
                        <ContactAvatar
                          birthday={b}
                          size="md"
                          colorIndex={idx}
                          showSyncDot={isLinked}
                        />
                      </button>

                      <div className="min-w-0 flex-1">
                        {/* Line 1: Full-width Name + right-aligned countdown */}
                        <div className="flex items-baseline justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenProfile(b)}
                            className="pressable min-w-0 truncate text-left text-[15px] font-semibold leading-snug text-[var(--text-ink)] hover:underline underline-offset-2"
                          >
                            {b.name}
                          </button>
                          <span
                            className={`tabular-nums shrink-0 whitespace-nowrap text-[12px] font-semibold ${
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

                        {/* Line 2: BS date, AD date, turning age + compact unobtrusive actions */}
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <div className="tabular-nums flex min-w-0 flex-wrap items-center gap-x-1.5 text-[12px] text-[var(--text-muted)]">
                            <button
                              type="button"
                              onClick={() => onOpenDate(b.nextBs)}
                              className="pressable -my-2 inline-flex min-h-[40px] items-center py-1 font-medium text-[var(--accent-ink)] underline-offset-2 hover:underline"
                            >
                              {formatBsDateFull(b.nextBs, digitScript)}
                            </button>
                            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                              <span aria-hidden="true">·</span>
                              <span>{formatAdDateShort(b.nextAd)}</span>
                            </span>
                            {turningLabel && (
                              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                <span aria-hidden="true">·</span>
                                <span>{turningLabel}</span>
                              </span>
                            )}
                          </div>

                          <div className="-mr-1.5 flex shrink-0 items-center">
                            {hasPhone && (
                              <button
                                type="button"
                                onClick={() => void openDialerForContact(b.phone)}
                                aria-label={`Call ${b.name}`}
                                className="pressable flex h-10 w-10 items-center justify-center rounded-full text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
                              >
                                <Phone className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                              </button>
                            )}
                            {onShareBirthday && (
                              <button
                                type="button"
                                data-testid={`share-birthday-${b.id}`}
                                onClick={() => onShareBirthday(b)}
                                aria-label={`Share birthday card for ${b.name}`}
                                className="pressable flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-ink)]"
                              >
                                <Share2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onEdit(b)}
                              aria-label={`Edit birthday for ${b.name}`}
                              className="pressable flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-ink)]"
                            >
                              <Pencil className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteWithCollapse(b)}
                              aria-label={`Delete birthday for ${b.name}`}
                              className="pressable flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--danger-ink)]"
                            >
                              <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {(b.relationship ||
                          (syncStateText && syncStateText !== 'Google synced') ||
                          b.wasClamped) && (
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-[var(--text-muted)]">
                            {b.relationship && <span>{b.relationship}</span>}
                            {syncStateText && syncStateText !== 'Google synced' && (
                              <span
                                className={`inline-flex items-center gap-1 font-medium ${
                                  syncStateText === 'Verify BS'
                                    ? 'text-[var(--warning-ink)]'
                                    : 'text-[var(--danger-ink)]'
                                }`}
                              >
                                <Cloud className="h-3 w-3" aria-hidden="true" />
                                {syncStateText}
                              </span>
                            )}
                            {b.wasClamped && (
                              <span className="inline-flex items-center gap-0.5 font-medium text-[var(--warning-ink)]">
                                <span>
                                  Adjusted from day {formatDigit(b.bsDay, digitScript)} to{' '}
                                  {formatDigit(b.nextBs.day, digitScript)}
                                </span>
                                <BsClampingHelpButton />
                              </span>
                            )}
                          </div>
                        )}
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
});
