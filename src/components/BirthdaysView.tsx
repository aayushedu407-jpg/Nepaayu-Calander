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
  X,
} from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { BsDate, DigitScript, UpcomingBirthday } from '../types/calendar';
import { buildBirthdaySummaryStats, groupUpcomingBirthdays } from '../utils/birthdayGrouping';
import { formatCountdownLabel, formatTurningAgeLabel } from '../utils/birthdays';
import {
  formatAdDateShort,
  formatBsDateFull,
  formatDigit,
  getBsMonthName,
} from '../utils/bsCalendar';
import { openDialerForContact } from '../utils/contactsBridge';
import { buildBirthdayFilterEmptyState } from '../utils/filterEmptyState';
import { triggerHapticConfirm, triggerHapticLight, triggerHapticSelection } from '../utils/haptics';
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
  onChangeDigitScript?: (script: DigitScript) => void;
  initialSearch?: string;
  initialFilter?: BirthdayFilter;
  onFilterStateChange?: (state: { search: string; filter: BirthdayFilter }) => void;
  onHeaderCollapseChange?: (title: string | null) => void;
}

export type BirthdayFilter = 'all' | 'today' | 'next30' | 'thisMonth' | 'linked';

const INPUT_FOCUS_CLASS =
  'focus:bg-[var(--bg-surface)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15 focus:outline-none';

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
  onChangeDigitScript: _onChangeDigitScript,
  initialSearch = '',
  initialFilter = 'all',
  onFilterStateChange,
  onHeaderCollapseChange,
}: BirthdaysViewProps) {
  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [filter, setFilter] = useState<BirthdayFilter>(initialFilter);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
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
    const timer = window.setTimeout(() => setDebouncedSearch(search), 140);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setConfirmDeleteId(null);
  }, [filter, debouncedSearch]);

  const handleConfirmDelete = (birthday: UpcomingBirthday) => {
    setConfirmDeleteId(null);
    triggerHapticConfirm();
    triggerRemoval(birthday);
  };

  const summary = useMemo(
    () => buildBirthdaySummaryStats(birthdays, todayBs),
    [birthdays, todayBs],
  );

  const linkedCount = useMemo(
    () => birthdays.filter((b) => Boolean(b.googleContact?.resourceName)).length,
    [birthdays],
  );

  const subtitleText = useMemo(() => {
    if (birthdays.length === 0) {
      return digitScript === 'ne' ? 'अहिलेसम्म कुनै जन्मदिन छैन' : 'No BS birthdays saved yet';
    }
    if (digitScript === 'ne') {
      const parts = [`${formatDigit(summary.total, 'ne')} सुरक्षित`];
      if (summary.todayCount > 0) parts.push(`${formatDigit(summary.todayCount, 'ne')} आज`);
      if (linkedCount > 0) parts.push(`${formatDigit(linkedCount, 'ne')} सिंक`);
      return parts.join(' · ');
    }
    const parts = [`${summary.total} saved`];
    if (summary.todayCount > 0) parts.push(`${summary.todayCount} today`);
    if (linkedCount > 0) parts.push(`${linkedCount} synced`);
    return parts.join(' · ');
  }, [birthdays.length, summary.total, summary.todayCount, linkedCount, digitScript]);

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

  const groupedSections = useMemo(
    () => groupUpcomingBirthdays(filtered),
    [filtered],
  );

  const filterOptions = useMemo<Array<{ id: BirthdayFilter; label: string }>>(
    () => [
      { id: 'all', label: digitScript === 'ne' ? 'सबै' : 'All' },
      ...(summary.todayCount > 0
        ? [{ id: 'today' as const, label: digitScript === 'ne' ? 'आज' : 'Today' }]
        : []),
      { id: 'next30', label: digitScript === 'ne' ? 'आगामी ३० दिन' : 'Upcoming' },
      { id: 'thisMonth', label: getBsMonthName(todayBs.month, digitScript) },
      ...(linkedCount > 0
        ? [{ id: 'linked' as const, label: digitScript === 'ne' ? 'गुगल' : 'Google' }]
        : []),
    ],
    [digitScript, summary.todayCount, todayBs.month, linkedCount],
  );

  const nextUpcoming = summary.nextUpcoming;
  const listAnimKey = `${filter}-${debouncedSearch.trim().toLowerCase()}`;

  return (
    <div
      ref={viewContainerRef}
      className="mx-auto w-full max-w-4xl space-y-3 px-3 py-2.5 sm:space-y-4 sm:px-6 sm:py-5"
    >
      {/* Compact Header */}
      <CollapsingPageHeader compactTitle="Birthdays" onCollapseChange={onHeaderCollapseChange}>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-[26px] font-bold leading-tight tracking-[-0.02em] text-[var(--accent-ink)] sm:text-[30px]">
              {digitScript === 'ne' ? 'जन्मदिनहरू' : 'BS Birthdays'}
            </h2>
            <p className="tabular-nums truncate text-[12px] font-medium text-[var(--text-muted)]">
              {subtitleText}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenImportGoogle}
              aria-label="Import birthdays from Google Contacts"
              title="Import from Google Contacts"
              className="pressable inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 text-[12px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] sm:px-3.5"
            >
              <Download className="h-3.5 w-3.5 text-[var(--accent-ink)]" aria-hidden="true" />
              <span className="hidden sm:inline">Import</span>
            </button>

            {googleConnected && (
              <button
                type="button"
                disabled={isSyncingContacts}
                onClick={onSyncContacts}
                aria-label="Sync Google Contacts"
                className="pressable disabled-control inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--accent-ink)] hover:bg-[var(--bg-subtle)]"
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
              className="pressable inline-flex h-9 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[8px] bg-[var(--accent)] px-3.5 text-[12.5px] font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden="true" />
              <span>{digitScript === 'ne' ? 'थप्नुहोस्' : 'Add'}</span>
            </button>
          </div>
        </div>
      </CollapsingPageHeader>

      {/* Concise Next-Up & This-Month Summary Strip */}
      {nextUpcoming && (
        <div
          data-testid="birthdays-summary-strip"
          className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--border-hairline)] border-l-[3px] border-l-[var(--saffron)] bg-[var(--bg-surface)] px-3.5 py-2.5 sm:px-4"
        >
          <button
            type="button"
            onClick={() => onOpenProfile(nextUpcoming)}
            className="pressable flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 rounded-full ${
                nextUpcoming.daysUntil <= 1 ? 'bg-[var(--birthday)]' : 'bg-[var(--accent)]'
              }`}
            />
            <span className="truncate text-[12.5px] text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--text-ink)]">
                {digitScript === 'ne' ? 'अर्को:' : 'Next:'}
              </span>{' '}
              <span className="font-medium text-[var(--text-ink)]">{nextUpcoming.name}</span>
              <span className="mx-1.5 text-[var(--text-faint)]" aria-hidden="true">·</span>
              <span
                className={`tabular-nums font-semibold ${
                  nextUpcoming.daysUntil <= 1
                    ? 'text-[var(--birthday-ink)]'
                    : 'text-[var(--accent-ink)]'
                }`}
              >
                {formatCountdownLabel(nextUpcoming.daysUntil, digitScript)}
              </span>
            </span>
          </button>

          <span className="tabular-nums shrink-0 whitespace-nowrap text-[12px] font-medium text-[var(--text-muted)]">
            {digitScript === 'ne'
              ? `यो महिना ${formatDigit(summary.thisMonthCount, 'ne')}`
              : `${summary.thisMonthCount} this month`}
          </span>
        </div>
      )}

      {/* Google reconnect & sync conflict banners */}
      {!googleConnected && (googleAccountEmail || linkedCount > 0) && onReconnectGoogle && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-[18px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2 text-[12px] text-[var(--text-muted)]">
            <Cloud className="h-4 w-4 shrink-0 text-[var(--accent-ink)]" aria-hidden="true" />
            <span className="truncate">
              {googleAccountEmail
                ? `Signed out (${googleAccountEmail}). Reconnect to resume sync.`
                : `Reconnect Google to sync ${linkedCount} linked contact${linkedCount === 1 ? '' : 's'}.`}
            </span>
          </div>
          <button
            type="button"
            disabled={isConnectingGoogle}
            onClick={onReconnectGoogle}
            className="pressable disabled-control inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3.5 text-[12px] font-semibold text-[var(--accent-ink)]"
          >
            {isConnectingGoogle && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            <span>Reconnect</span>
          </button>
        </div>
      )}

      {conflictsCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-[18px] border border-[var(--warning-border)] bg-[var(--warning-soft)] px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--warning-ink)]">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--warning)]" aria-hidden="true" />
            <span className="tabular-nums">
              {conflictsCount} Google sync conflict{conflictsCount === 1 ? '' : 's'} need review.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenConflicts}
            className="pressable min-h-[34px] rounded-full bg-[var(--accent)] px-3.5 text-[12px] font-semibold text-[var(--accent-contrast)]"
          >
            Review
          </button>
        </div>
      )}

      {/* Slim Search & Filter Strip */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-[280px]">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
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
            placeholder={
              digitScript === 'ne'
                ? 'नाम, फोन वा महिना खोज्नुहोस्...'
                : 'Search name, phone, or month...'
            }
            className={`h-9 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] pl-9 pr-8 text-[13px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] transition-colors ${INPUT_FOCUS_CLASS}`}
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                triggerHapticSelection();
                setSearch('');
              }}
              aria-label="Clear search"
              className="pressable absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Filter birthdays"
          className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-[3px]"
        >
          {filterOptions.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  triggerHapticSelection();
                  setFilter(opt.id);
                }}
                className={`pressable min-h-[30px] shrink-0 whitespace-nowrap rounded-[4px] px-3 text-[12px] font-semibold transition-colors duration-200 ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--accent-ink)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grouped Sections or Actionable Empty State */}
      <div key={listAnimKey} className="animate-home-view-settle">
        {filtered.length === 0 ? (
          (() => {
            const emptyState = buildBirthdayFilterEmptyState({
              filter,
              searchQuery: debouncedSearch,
              totalCount: birthdays.length,
            });
            return (
              <div
                className="rounded-[20px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-10 text-center sm:py-12"
                data-testid="birthdays-empty-state"
              >
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--birthday-soft)] text-[var(--birthday-ink)]">
                  <Cake className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
                </span>
                <h3 className="mt-3 font-display text-[16px] font-bold text-[var(--text-ink)]">
                  {emptyState.title}
                </h3>
                <p className="mx-auto mt-1 max-w-sm text-[13px] text-[var(--text-muted)]">
                  {emptyState.description}
                </p>

                {birthdays.length === 0 ? (
                  <div className="mt-5 flex flex-col items-center gap-2">
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={onAdd}
                        className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 text-[13px] font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Add BS Birthday</span>
                      </button>
                      <button
                        type="button"
                        onClick={onOpenImportGoogle}
                        className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-4 text-[13px] font-semibold text-[var(--text-ink)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
                      >
                        <Download className="h-4 w-4 text-[var(--accent-ink)]" aria-hidden="true" />
                        <span>Import from Google</span>
                      </button>
                    </div>
                    {onLoadSampleData && (
                      <button
                        type="button"
                        onClick={onLoadSampleData}
                        className="pressable mt-1 inline-flex min-h-[36px] items-center rounded-full px-3 text-[12px] font-semibold text-[var(--text-muted)] underline-offset-2 hover:text-[var(--accent-ink)] hover:underline"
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
                            className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]"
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
                          className="pressable min-h-[38px] rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-[12px] font-semibold text-[var(--text-ink)]"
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
                          className="pressable min-h-[38px] rounded-full bg-[var(--accent-soft)] px-4 text-[12px] font-semibold text-[var(--accent-ink)]"
                        >
                          Show all {birthdays.length}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onAdd}
                        className="pressable inline-flex min-h-[38px] items-center gap-1 rounded-full bg-[var(--accent)] px-4 text-[12px] font-semibold text-[var(--accent-contrast)]"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Add BS Birthday</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()
        ) : (
          <div className="space-y-4" data-testid="birthdays-list">
            {groupedSections.map((group) => (
              <section key={group.id} aria-labelledby={`bday-group-${group.id}`}>
                <div className="mb-1 flex items-baseline justify-between border-b border-[var(--border-hairline)] pb-1.5">
                  <h3
                    id={`bday-group-${group.id}`}
                    className="font-display text-[19px] font-bold leading-tight text-[var(--accent-ink)]"
                  >
                    {digitScript === 'ne' ? group.titleNe : group.titleEn}
                  </h3>
                  <span className="tabular-nums text-[11.5px] font-medium text-[var(--text-faint)]">
                    {formatDigit(group.items.length, digitScript)}
                  </span>
                </div>

                <ul className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                  {group.items.map((b, idx) => {
                    const countdown = formatCountdownLabel(b.daysUntil, digitScript);
                    const turningLabel = formatTurningAgeLabel(b.turningAge, digitScript);
                    const isToday = b.daysUntil === 0;
                    const isSoon = b.daysUntil <= 1;
                    const isLinked = Boolean(b.googleContact?.resourceName);
                    const hasPhone = Boolean(b.phone && b.phone.replace(/\D/g, '').length >= 3);
                    const isConfirming = confirmDeleteId === b.id;
                    const isRemoving = removingIds.has(b.id);
                    const syncStateText = !isLinked
                      ? null
                      : b.googleContact?.syncStatus === 'conflict'
                        ? 'Conflict'
                        : b.googleContact?.syncStatus === 'missing-remote'
                          ? 'Missing on Google'
                          : b.bsConversionVerified === false
                            ? 'Verify BS'
                            : null;

                    return (
                      <li
                        key={b.id}
                        data-removing={isRemoving || undefined}
                        className={`collapse-row ${isToday ? 'bg-[var(--birthday-soft)]/35' : ''}`}
                      >
                        <div className="collapse-row-inner">
                          <div className="flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-[var(--bg-surface-alt)]/65 sm:px-4 sm:py-3">
                            <button
                              type="button"
                              onClick={() => onOpenProfile(b)}
                              aria-label={`Open profile for ${b.name}`}
                              className="pressable shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2"
                            >
                              <ContactAvatar
                                birthday={b}
                                size="md"
                                colorIndex={idx}
                                showSyncDot={isLinked}
                              />
                            </button>

                            <div className="min-w-0 flex-1">
                              {/* Line 1: Name */}
                              <div className="flex min-w-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onOpenProfile(b)}
                                  className="pressable min-w-0 truncate text-left text-[14.5px] font-semibold leading-snug text-[var(--text-ink)] underline-offset-2 hover:underline"
                                >
                                  {b.name}
                                </button>
                                {b.relationship && (
                                  <span className="hidden truncate text-[11.5px] font-medium text-[var(--text-muted)] sm:inline">
                                    · {b.relationship}
                                  </span>
                                )}
                              </div>

                              {/* Line 2: BS date · AD date · Turning age */}
                              <div className="tabular-nums mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] leading-snug text-[var(--text-muted)]">
                                <button
                                  type="button"
                                  onClick={() => onOpenDate(b.nextBs)}
                                  className="pressable whitespace-nowrap font-medium text-[var(--accent-ink)] underline-offset-2 hover:underline"
                                >
                                  {formatBsDateFull(b.nextBs, digitScript)}
                                </button>
                                <span aria-hidden="true">·</span>
                                <span className="whitespace-nowrap">{formatAdDateShort(b.nextAd)}</span>
                                {turningLabel && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="whitespace-nowrap">{turningLabel}</span>
                                  </>
                                )}
                              </div>

                              {/* Optional Line 3: Only shown when mobile relationship, clamping, or sync state exists */}
                              {(b.relationship || syncStateText || b.wasClamped) && (
                                <div
                                  className={`mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[var(--text-muted)] ${
                                    !syncStateText && !b.wasClamped ? 'sm:hidden' : ''
                                  }`}
                                >
                                  {b.relationship && (
                                    <span className="truncate font-medium text-[var(--text-secondary)] sm:hidden">
                                      {b.relationship}
                                    </span>
                                  )}
                                  {syncStateText && (
                                    <span
                                      className={`inline-flex items-center gap-1 font-semibold ${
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
                                    <span className="tabular-nums inline-flex items-center gap-0.5 font-medium text-[var(--warning-ink)]">
                                      <span>
                                        Day {formatDigit(b.bsDay, digitScript)} →{' '}
                                        {formatDigit(b.nextBs.day, digitScript)}
                                      </span>
                                      <BsClampingHelpButton />
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Right column: Tabular countdown badge + tight inline actions */}
                            <div className="flex shrink-0 flex-col items-end justify-center gap-0.5">
                              <span
                                className={`tabular-nums whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-bold leading-tight ${
                                  isToday
                                    ? 'bg-[var(--birthday-soft)] text-[var(--birthday-ink)]'
                                    : isSoon
                                      ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                                      : b.daysUntil <= 7
                                        ? 'text-[var(--text-ink)]'
                                        : 'text-[var(--text-muted)]'
                                }`}
                              >
                                {countdown}
                              </span>

                              {isConfirming ? (
                                <div className="mt-0.5 flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    data-testid={`confirm-delete-birthday-${b.id}`}
                                    onClick={() => handleConfirmDelete(b)}
                                    className="pressable inline-flex h-7 items-center rounded-full bg-[var(--danger)] px-2.5 text-[11px] font-bold text-[var(--danger-contrast)]"
                                  >
                                    Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="pressable inline-flex h-7 items-center rounded-full bg-[var(--bg-subtle)] px-2 text-[11px] font-semibold text-[var(--text-muted)]"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="-mr-1.5 flex shrink-0 items-center">
                                  {hasPhone && (
                                    <button
                                      type="button"
                                      onClick={() => void openDialerForContact(b.phone)}
                                      aria-label={`Call ${b.name}`}
                                      className="pressable flex h-7 w-7 items-center justify-center rounded-full text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
                                    >
                                      <Phone className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                                    </button>
                                  )}
                                  {onShareBirthday && (
                                    <button
                                      type="button"
                                      data-testid={`share-birthday-${b.id}`}
                                      onClick={() => onShareBirthday(b)}
                                      aria-label={`Share birthday card for ${b.name}`}
                                      className="pressable flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-ink)]"
                                    >
                                      <Share2 className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onEdit(b)}
                                    aria-label={`Edit birthday for ${b.name}`}
                                    className="pressable flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-ink)]"
                                  >
                                    <Pencil className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    data-testid={`delete-birthday-${b.id}`}
                                    onClick={() => {
                                      triggerHapticLight();
                                      setConfirmDeleteId(b.id);
                                    }}
                                    aria-label={`Delete birthday for ${b.name}`}
                                    className="pressable flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--danger-ink)]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});
