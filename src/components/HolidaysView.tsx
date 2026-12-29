import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { hasCuratedHolidaysForYear } from '../data/nepalHolidays';
import type { BsDate, DigitScript, Holiday, HolidayCategory } from '../types/calendar';
import {
  BS_MONTHS,
  WEEKDAYS,
  formatAdDateShort,
  formatDigit,
  getBsMonthName,
} from '../utils/bsCalendar';
import { buildHolidayFilterEmptyState } from '../utils/filterEmptyState';
import { triggerHapticSelection } from '../utils/haptics';
import {
  type EnrichedHolidayItem,
  type HolidayFilterKey,
  buildHolidaySummaryStats,
  enrichHolidaysForYear,
  formatHolidayCountdown,
  getHolidayLunarLabel,
  groupHolidaysByMonth,
  isNationalPublicHoliday,
  matchesHolidayFilter,
} from '../utils/holidayGrouping';
import { getHolidayCategoryLabel, isPersonalHoliday } from '../utils/holidayRules';
import { useCollapseRemoval } from '../utils/motion';
import { CollapsingPageHeader } from './CollapsingPageHeader';
import { HolidayDetailSheet, LunarMarkerIcon } from './HolidayDetailSheet';

// Session-scoped scroll state: persists across tab switches and only resets on full app restart.
let holidaysSessionInitialized = false;
let holidaysSessionScrollY: number | null = null;

export type HolidayCategoryFilter = HolidayFilterKey;

interface HolidaysViewProps {
  selectedYear: number;
  selectedMonth: number;
  todayBs: BsDate;
  holidays: Holiday[];
  digitScript: DigitScript;
  onChangeDigitScript?: (script: DigitScript) => void;
  onOpenYearPicker: () => void;
  onOpenMonthPicker: () => void;
  onResetMonth: () => void;
  onAddHoliday: () => void;
  onEditHoliday: (holiday: Holiday) => void;
  onDeleteHoliday: (holiday: Holiday) => void;
  onOpenDate: (bs: BsDate) => void;
  onShareHoliday?: (holiday: Holiday) => void;
  initialSearch?: string;
  initialCategoryFilter?: HolidayCategoryFilter;
  onFilterStateChange?: (state: { search: string; categoryFilter: HolidayCategoryFilter }) => void;
  onHeaderCollapseChange?: (title: string | null) => void;
}

const INPUT_FOCUS_CLASS =
  'focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15 focus:outline-none';

export const HolidaysView = memo(function HolidaysView({
  selectedYear,
  selectedMonth,
  todayBs,
  holidays,
  digitScript,
  onChangeDigitScript: _onChangeDigitScript,
  onOpenYearPicker,
  onOpenMonthPicker,
  onResetMonth,
  onAddHoliday,
  onEditHoliday,
  onDeleteHoliday,
  onOpenDate,
  onShareHoliday,
  initialSearch = '',
  initialCategoryFilter = 'All',
  onFilterStateChange,
  onHeaderCollapseChange,
}: HolidaysViewProps) {
  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [categoryFilter, setCategoryFilter] = useState<HolidayCategoryFilter>(initialCategoryFilter);
  const [detailItemId, setDetailItemId] = useState<string | null>(null);
  const nextUpcomingRef = useRef<HTMLLIElement | null>(null);
  const viewContainerRef = useRef<HTMLDivElement | null>(null);
  const isTrackingScrollRef = useRef(false);
  const { removingIds, triggerRemoval } = useCollapseRemoval(onDeleteHoliday);

  useEffect(() => {
    onFilterStateChange?.({ search, categoryFilter });
  }, [search, categoryFilter, onFilterStateChange]);

  useEffect(() => {
    if (!search.trim()) {
      setDebouncedSearch('');
      return;
    }
    const timer = window.setTimeout(() => setDebouncedSearch(search), 120);
    return () => window.clearTimeout(timer);
  }, [search]);

  const isCurrentYear = selectedYear === todayBs.year;
  const isCurrentYearAllMonths = isCurrentYear && selectedMonth === 0;

  const enrichedAll = useMemo(
    () =>
      enrichHolidaysForYear(holidays, todayBs, {
        highlightNextUpcoming: isCurrentYear,
      }),
    [holidays, todayBs, isCurrentYear],
  );

  const summary = useMemo(
    () => buildHolidaySummaryStats(holidays, todayBs, selectedYear),
    [holidays, todayBs, selectedYear],
  );

  const filteredItems = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return enrichedAll.filter((item) => {
      const h = item.holiday;
      if (selectedMonth > 0 && h.bsMonth !== selectedMonth) return false;
      if (!matchesHolidayFilter(h, categoryFilter, todayBs, item.isSaturday)) return false;
      if (!q) return true;
      return (
        h.titleEn.toLowerCase().includes(q) ||
        (h.titleNe ?? '').toLowerCase().includes(q) ||
        (h.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [enrichedAll, debouncedSearch, selectedMonth, categoryFilter, todayBs]);

  const groupedMonths = useMemo(
    () => groupHolidaysByMonth(filteredItems, todayBs, selectedYear),
    [filteredItems, todayBs, selectedYear],
  );

  const activeDetailItem = useMemo<EnrichedHolidayItem | null>(
    () => (detailItemId ? enrichedAll.find((i) => i.holiday.id === detailItemId) ?? null : null),
    [detailItemId, enrichedAll],
  );

  const selectedMonthLabel = useMemo(() => {
    if (selectedMonth === 0) return digitScript === 'ne' ? 'सबै महिना' : 'All Months';
    const found = BS_MONTHS.find((m) => m.index === selectedMonth);
    if (!found) return digitScript === 'ne' ? 'सबै महिना' : 'All Months';
    return digitScript === 'ne' ? found.ne : found.en;
  }, [selectedMonth, digitScript]);

  const filterChips = useMemo<Array<{ id: HolidayCategoryFilter; label: string }>>(() => {
    const chips: Array<{ id: HolidayCategoryFilter; label: string }> = [
      { id: 'All', label: digitScript === 'ne' ? 'सबै' : 'All' },
    ];
    if (isCurrentYear) {
      chips.push({ id: 'Upcoming', label: digitScript === 'ne' ? 'आगामी' : 'Upcoming' });
    }
    chips.push(
      { id: 'Public', label: digitScript === 'ne' ? 'राष्ट्रिय' : 'National' },
      { id: 'Regional', label: digitScript === 'ne' ? 'क्षेत्रीय' : 'Regional' },
      { id: 'Cultural', label: digitScript === 'ne' ? 'सांस्कृतिक' : 'Cultural' },
      { id: 'Saturday', label: digitScript === 'ne' ? 'शनिबार' : 'Saturday' },
      { id: 'Personal', label: digitScript === 'ne' ? 'व्यक्तिगत' : 'Personal' },
    );
    return chips;
  }, [digitScript, isCurrentYear]);

  const nextUpcomingId = summary.nextUpcoming?.holiday.id ?? null;
  const isDefaultCurrentYearList =
    isCurrentYearAllMonths && !debouncedSearch.trim() && categoryFilter === 'All';

  // Preserve session scroll memory: jump directly to current/next holiday on first entry
  // per session, then keep exact scroll position across tab switches.
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;

    if (holidaysSessionInitialized) {
      if (holidaysSessionScrollY !== null) {
        window.scrollTo({ top: holidaysSessionScrollY, left: 0, behavior: 'instant' });
      }
      isTrackingScrollRef.current = true;
      return;
    }

    if (!isDefaultCurrentYearList || !nextUpcomingId) return;
    const el = nextUpcomingRef.current;
    if (!el) return;

    const headerEl = document.querySelector('header');
    const headerHeight = headerEl ? Math.round(headerEl.getBoundingClientRect().height) : 54;
    const targetTop = Math.max(
      0,
      el.getBoundingClientRect().top + window.scrollY - headerHeight - 96,
    );

    window.scrollTo({ top: targetTop, left: 0, behavior: 'instant' });
    holidaysSessionInitialized = true;
    holidaysSessionScrollY = window.scrollY;
    isTrackingScrollRef.current = true;
  }, [isDefaultCurrentYearList, nextUpcomingId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId = 0;
    const allowSaveAt = performance.now() + 120;

    const saveScroll = () => {
      rafId = 0;
      if (!isTrackingScrollRef.current || !holidaysSessionInitialized) return;
      if (performance.now() < allowSaveAt) return;
      holidaysSessionScrollY = window.scrollY;
    };

    const onScroll = () => {
      if (rafId === 0) {
        rafId = window.requestAnimationFrame(saveScroll);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      isTrackingScrollRef.current = false;
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const subtitleText = hasCuratedHolidaysForYear(selectedYear)
    ? digitScript === 'ne'
      ? `${formatDigit(summary.totalCount, 'ne')} बिदा · ${formatDigit(summary.nationalCount, 'ne')} राष्ट्रिय`
      : `${summary.totalCount} holidays · ${summary.nationalCount} national public`
    : digitScript === 'ne'
      ? `${formatDigit(summary.totalCount, 'ne')} निश्चित/सौर्य बिदा`
      : `${summary.totalCount} fixed & solar holidays`;

  const resetAllFilters = () => {
    triggerHapticSelection();
    setSearch('');
    onResetMonth();
    setCategoryFilter('All');
  };

  const viewSettleKey = `${selectedYear}-${selectedMonth}-${categoryFilter}-${debouncedSearch}`;

  return (
    <div
      ref={viewContainerRef}
      className="mx-auto w-full max-w-4xl space-y-3 px-3 py-2.5 sm:space-y-4 sm:px-6 sm:py-5"
    >
      {/* Compact Header with locked-width ने/EN toggle */}
      <CollapsingPageHeader compactTitle="Holidays" onCollapseChange={onHeaderCollapseChange}>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="tabular-nums font-display text-[22px] leading-tight tracking-[-0.02em] text-[var(--text-ink)] sm:text-[26px]">
              <span className="font-normal text-[var(--text-muted)]">Nepal</span>{' '}
              <span className="font-extrabold">
                Holidays {formatDigit(selectedYear, digitScript)}
              </span>
            </h2>
            <p className="tabular-nums truncate text-[12px] font-medium text-[var(--text-muted)]">
              {subtitleText}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onAddHoliday}
              className="pressable inline-flex h-9 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[var(--accent)] px-3.5 text-[12.5px] font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden="true" />
              <span>{digitScript === 'ne' ? 'थप्नुहोस्' : 'Add'}</span>
            </button>
          </div>
        </div>
      </CollapsingPageHeader>

      {!hasCuratedHolidaysForYear(selectedYear) && (
        <p className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2 text-[12px] font-medium text-[var(--text-muted)]">
          Full lunar festival dates are not curated for {formatDigit(selectedYear, digitScript)} BS yet — showing fixed solar dates &amp; custom entries.
        </p>
      )}

      {/* Concise Next-Up & Remaining Summary Strip */}
      {summary.nextUpcoming ? (
        <div
          data-testid="holidays-summary-strip"
          className="flex items-center justify-between gap-3 rounded-[18px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 sm:px-4"
        >
          <button
            type="button"
            onClick={() => {
              triggerHapticSelection();
              setDetailItemId(summary.nextUpcoming!.holiday.id);
            }}
            className="pressable flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 rounded-full ${
                summary.nextUpcoming.daysFromToday === 0
                  ? 'bg-[var(--holiday)]'
                  : 'bg-[var(--accent)]'
              }`}
            />
            <span className="truncate text-[12.5px] text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--text-ink)]">
                {digitScript === 'ne' ? 'अर्को:' : 'Next:'}
              </span>{' '}
              <span className="font-medium text-[var(--text-ink)]">
                {digitScript === 'ne' && summary.nextUpcoming.holiday.titleNe
                  ? summary.nextUpcoming.holiday.titleNe
                  : summary.nextUpcoming.holiday.titleEn}
              </span>
              <span className="mx-1.5 text-[var(--text-faint)]" aria-hidden="true">·</span>
              <span
                className={`tabular-nums font-semibold ${
                  summary.nextUpcoming.daysFromToday === 0
                    ? 'text-[var(--holiday-ink)]'
                    : 'text-[var(--accent-ink)]'
                }`}
              >
                {formatHolidayCountdown(summary.nextUpcoming.daysFromToday, digitScript)}
              </span>
            </span>
          </button>

          <span className="tabular-nums shrink-0 whitespace-nowrap text-[12px] font-medium text-[var(--text-muted)]">
            {digitScript === 'ne'
              ? `${formatDigit(summary.remainingCount, 'ne')} बाँकी`
              : `${summary.remainingCount} left in ${selectedYear}`}
          </span>
        </div>
      ) : null}

      {/* Slim Search + Year/Month Jump */}
      <div className="space-y-2">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <label htmlFor="holiday-search" className="sr-only">
              Search holidays
            </label>
            <input
              id="holiday-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                digitScript === 'ne'
                  ? 'बिदा वा पर्व खोज्नुहोस्...'
                  : 'Search English or Nepali title...'
              }
              className={`h-9 w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-9 pr-8 text-[13px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] transition-colors ${INPUT_FOCUS_CLASS}`}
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

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              id="holiday-year"
              aria-haspopup="dialog"
              aria-label={`Select Nepali year, currently ${formatDigit(selectedYear, digitScript)} BS`}
              onClick={onOpenYearPicker}
              className="pressable tabular-nums inline-flex h-9 flex-1 items-center justify-between gap-1.5 whitespace-nowrap rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-[12px] font-semibold text-[var(--text-ink)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)] sm:flex-none"
            >
              <span>{formatDigit(selectedYear, digitScript)} BS</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            </button>

            <button
              type="button"
              id="holiday-month"
              aria-haspopup="dialog"
              aria-label={`Filter by BS month, currently ${selectedMonthLabel}`}
              onClick={onOpenMonthPicker}
              className="pressable inline-flex h-9 flex-1 items-center justify-between gap-1.5 whitespace-nowrap rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-[12px] font-semibold text-[var(--text-ink)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)] sm:flex-none"
            >
              <span className="truncate">{selectedMonthLabel}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Horizontally scrollable observance filter chips */}
        <div
          role="group"
          aria-label="Filter by holiday category"
          className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-[12px] bg-[var(--bg-subtle)] p-0.5"
        >
          {filterChips.map((chip) => {
            const active = categoryFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  triggerHapticSelection();
                  setCategoryFilter(chip.id);
                }}
                className={`pressable h-8 shrink-0 whitespace-nowrap rounded-[10px] px-3 text-center text-[12px] font-semibold transition-colors ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grouped Results with calm cross-fade settle on filter/search updates */}
      <div key={viewSettleKey} className="animate-home-view-settle">
        {filteredItems.length === 0 ? (
          (() => {
            const mappedCategory: HolidayCategory | 'All' =
              categoryFilter === 'Public' ||
              categoryFilter === 'Regional' ||
              categoryFilter === 'Cultural' ||
              categoryFilter === 'Personal'
                ? categoryFilter
                : 'All';
            const emptyState = buildHolidayFilterEmptyState({
              year: selectedYear,
              selectedMonth,
              categoryFilter: mappedCategory,
              searchQuery: debouncedSearch,
              digitScript,
            });
            return (
              <div
                className="rounded-[20px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-10 text-center sm:px-6"
                data-testid="holidays-empty-state"
              >
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                  <CalendarDays className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <h3 className="mt-3 text-[15px] font-bold text-[var(--text-ink)]">
                  {emptyState.title}
                </h3>
                <p className="mx-auto mt-1 max-w-sm text-[13px] text-[var(--text-muted)]">
                  {emptyState.description}
                </p>

                {emptyState.activeChips.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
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

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {emptyState.suggestions.map((suggestion) => (
                    <button
                      key={suggestion.id}
                      type="button"
                      onClick={() => {
                        triggerHapticSelection();
                        if (suggestion.id === 'clear-search') setSearch('');
                        else if (suggestion.id === 'all-months') onResetMonth();
                        else if (suggestion.id === 'all-categories') setCategoryFilter('All');
                      }}
                      className="pressable inline-flex h-9 items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-[12px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
                    >
                      {suggestion.label}
                    </button>
                  ))}

                  <button
                    type="button"
                    data-testid="holidays-reset-filters"
                    onClick={resetAllFilters}
                    className="pressable inline-flex h-9 items-center rounded-full bg-[var(--accent)] px-4 text-[12px] font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
                  >
                    Reset filters
                  </button>
                </div>
              </div>
            );
          })()
        ) : (
          <div className="space-y-4" data-testid="holidays-list">
            {groupedMonths.map((group) => (
              <section key={group.id} aria-labelledby={`holiday-month-${group.id}`}>
                <div className="mb-1.5 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <h3
                      id={`holiday-month-${group.id}`}
                      className="tabular-nums text-[11.5px] font-bold uppercase tracking-[0.04em] text-[var(--text-muted)]"
                    >
                      {digitScript === 'ne' ? group.titleNe : group.titleEn}
                    </h3>
                    {group.isCurrentMonth && (
                      <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-bold leading-none text-[var(--accent-ink)]">
                        {digitScript === 'ne' ? 'चालु महिना' : 'Current'}
                      </span>
                    )}
                  </div>
                  <span className="tabular-nums text-[11.5px] font-semibold text-[var(--text-faint)]">
                    {formatDigit(group.items.length, digitScript)}
                  </span>
                </div>

                <ul className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[20px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                  {group.items.map((item) => {
                    const { holiday: h, bsDate, adDate, weekdayIndex, isSaturday, daysFromToday, isPast, isNextUpcoming, specialBadge } = item;
                    const wd = WEEKDAYS[weekdayIndex];
                    const isNational = isNationalPublicHoliday(h);
                    const isPersonal = isPersonalHoliday(h);
                    const isCultural = h.category === 'Cultural';

                    const tileClass = isNational
                      ? 'bg-[var(--holiday-soft)] text-[var(--holiday-ink)]'
                      : isPersonal
                        ? 'bg-[var(--personal-soft)] text-[var(--personal-ink)]'
                        : isCultural
                          ? 'bg-[var(--cultural-soft)] text-[var(--cultural-ink)]'
                          : 'bg-[var(--regional-soft)] text-[var(--regional-ink)]';

                    const dotClass = isNational
                      ? 'bg-[var(--holiday)]'
                      : isPersonal
                        ? 'bg-[var(--personal)]'
                        : isCultural
                          ? 'bg-[var(--cultural)]'
                          : 'bg-[var(--regional)]';

                    const categoryTextClass = isNational
                      ? 'text-[var(--holiday-ink)]'
                      : isPersonal
                        ? 'text-[var(--personal-ink)]'
                        : isCultural
                          ? 'text-[var(--cultural-ink)]'
                          : 'text-[var(--regional-ink)]';

                    const primaryTitle =
                      digitScript === 'ne' && h.titleNe ? h.titleNe : h.titleEn;
                    const secondaryTitle = h.titleNe
                      ? digitScript === 'ne'
                        ? h.titleEn
                        : h.titleNe
                      : null;
                    const lunarLabel = getHolidayLunarLabel(specialBadge, digitScript);
                    const countdown = formatHolidayCountdown(daysFromToday, digitScript);
                    const isRemoving = removingIds.has(h.id);
                    const highlightNext = Boolean(isDefaultCurrentYearList && isNextUpcoming);

                    return (
                      <li
                        key={h.id}
                        ref={highlightNext ? nextUpcomingRef : undefined}
                        data-removing={isRemoving || undefined}
                        data-past={isPast ? 'true' : undefined}
                        data-next-upcoming={highlightNext ? 'true' : undefined}
                        className={`collapse-row scroll-mt-24 ${
                          highlightNext
                            ? 'bg-[var(--accent-soft)]/30'
                            : isPast && isCurrentYear
                              ? 'opacity-75'
                              : ''
                        }`}
                      >
                        <div className="collapse-row-inner">
                          <button
                            type="button"
                            onClick={() => {
                              triggerHapticSelection();
                              setDetailItemId(h.id);
                            }}
                            data-testid={`holiday-row-${h.id}`}
                            className="pressable flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--bg-surface-alt)]/70 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--accent)] sm:px-4 sm:py-3"
                          >
                            {/* Left: compact muted date tile */}
                            <span
                              className={`flex h-[46px] w-[46px] shrink-0 flex-col items-center justify-center rounded-[14px] ${tileClass}`}
                            >
                              <span className="tabular-nums text-[17px] font-extrabold leading-none">
                                {formatDigit(bsDate.day, digitScript)}
                              </span>
                              <span className="mt-1 max-w-[42px] truncate text-[9.5px] font-bold leading-none opacity-85">
                                {getBsMonthName(bsDate.month, digitScript)}
                              </span>
                            </span>

                            {/* Middle: Title + dual date + observance micro-line */}
                            <div className="min-w-0 flex-1">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span className="truncate text-[14.5px] font-semibold leading-snug text-[var(--text-ink)]">
                                  {primaryTitle}
                                </span>
                                {highlightNext && (
                                  <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[var(--accent-ink)]">
                                    {daysFromToday === 0
                                      ? digitScript === 'ne'
                                        ? 'आज'
                                        : 'Today'
                                      : digitScript === 'ne'
                                        ? 'अर्को'
                                        : 'Next'}
                                  </span>
                                )}
                              </div>

                              <p className="tabular-nums mt-0.5 truncate text-[12px] leading-snug text-[var(--text-muted)]">
                                {secondaryTitle ? `${secondaryTitle} · ` : ''}
                                {formatAdDateShort(adDate)} ({digitScript === 'ne' ? wd.ne : wd.shortEn})
                              </p>

                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold">
                                <span className={`inline-flex items-center gap-1 ${categoryTextClass}`}>
                                  <span
                                    aria-hidden="true"
                                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`}
                                  />
                                  <span className="truncate">{getHolidayCategoryLabel(h)}</span>
                                </span>

                                {isSaturday && (
                                  <span className="text-[var(--holiday-ink)]/90">
                                    · {digitScript === 'ne' ? 'शनिबार' : 'Sat'}
                                  </span>
                                )}

                                {specialBadge && lunarLabel && (
                                  <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                                    <LunarMarkerIcon badge={specialBadge} />
                                    <span>{lunarLabel}</span>
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Right: tabular countdown + gentle chevron */}
                            <div className="flex shrink-0 items-center gap-1.5">
                              <span
                                className={`tabular-nums whitespace-nowrap text-[11.5px] font-semibold ${
                                  daysFromToday === 0
                                    ? 'rounded-full bg-[var(--holiday-soft)] px-2 py-0.5 text-[var(--holiday-ink)]'
                                    : highlightNext
                                      ? 'text-[var(--accent-ink)]'
                                      : isPast
                                        ? 'text-[var(--text-faint)]'
                                        : 'text-[var(--text-muted)]'
                                }`}
                              >
                                {countdown}
                              </span>
                              <ChevronRight
                                className="h-4 w-4 shrink-0 text-[var(--text-faint)]"
                                strokeWidth={2}
                                aria-hidden="true"
                              />
                            </div>
                          </button>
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

      {/* Holiday Detail / Context Bottom Sheet */}
      <HolidayDetailSheet
        open={Boolean(activeDetailItem)}
        item={activeDetailItem}
        digitScript={digitScript}
        onClose={() => setDetailItemId(null)}
        onJumpToDate={onOpenDate}
        onShare={onShareHoliday}
        onEdit={onEditHoliday}
        onDelete={triggerRemoval}
      />
    </div>
  );
});
