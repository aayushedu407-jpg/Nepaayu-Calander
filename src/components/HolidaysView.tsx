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
  bsToAd,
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
import { formatNepalSambat, getPanchangaForDate } from '../utils/panchanga';
import { CollapsingPageHeader } from './CollapsingPageHeader';
import { HolidayDetailSheet, LunarMarkerIcon } from './HolidayDetailSheet';
import { AayushikBrandLockup } from './NepaayuLogo';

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
  'focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--focus-ring)] focus:outline-none';

function formatChronicleGroupSummary(items: EnrichedHolidayItem[], script: DigitScript): string {
  let publicCount = 0;
  let culturalCount = 0;
  let otherCount = 0;

  for (const item of items) {
    if (isNationalPublicHoliday(item.holiday)) {
      publicCount += 1;
    } else if (item.holiday.category === 'Cultural') {
      culturalCount += 1;
    } else {
      otherCount += 1;
    }
  }

  const parts: string[] = [];
  if (publicCount > 0) {
    parts.push(
      script === 'ne'
        ? `${formatDigit(publicCount, 'ne')} बिदा`
        : `${publicCount} ${publicCount === 1 ? 'holiday' : 'holidays'}`,
    );
  }
  if (culturalCount > 0) {
    parts.push(
      script === 'ne'
        ? `${formatDigit(culturalCount, 'ne')} सांस्कृतिक`
        : `${culturalCount} cultural`,
    );
  }
  if (otherCount > 0) {
    parts.push(
      script === 'ne'
        ? `${formatDigit(otherCount, 'ne')} अन्य`
        : `${otherCount} other`,
    );
  }

  return parts.join(' · ');
}

function getCombinedTitle(h: Holiday, script: DigitScript): string {
  if (!h.titleNe) return h.titleEn;
  const primary = script === 'ne' ? h.titleNe : h.titleEn;
  const secondary = script === 'ne' ? h.titleEn : h.titleNe;
  const combined = `${primary} · ${secondary}`;
  return combined.length <= 38 ? combined : primary;
}

function formatLocalizedCategoryLabel(h: Holiday, script: DigitScript): string {
  if (script !== 'ne') return getHolidayCategoryLabel(h);
  if (h.category === 'Public') {
    if (h.scope === 'hills') return 'क्षेत्रीय · पहाड';
    if (h.scope === 'terai') return 'क्षेत्रीय · तराई';
    if (h.scope === 'community') return 'सामुदायिक बिदा';
    return 'सार्वजनिक बिदा';
  }
  if (h.category === 'Regional' || h.category === 'Optional') {
    if (h.scope === 'kathmandu-valley') return 'क्षेत्रीय · उपत्यका';
    return 'क्षेत्रीय / ऐच्छिक';
  }
  if (h.category === 'Personal') return 'व्यक्तिगत';
  return 'सांस्कृतिक';
}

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

  const flatChronicleItems = useMemo(
    () =>
      [...filteredItems].sort((a, b) => {
        if (a.bsDate.year !== b.bsDate.year) return a.bsDate.year - b.bsDate.year;
        if (a.bsDate.month !== b.bsDate.month) return a.bsDate.month - b.bsDate.month;
        return a.bsDate.day - b.bsDate.day;
      }),
    [filteredItems],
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

  const nepalSambatLabel = useMemo(() => {
    const anchorBs: BsDate = {
      year: selectedYear,
      month: selectedMonth > 0 ? selectedMonth : todayBs.year === selectedYear ? todayBs.month : 1,
      day: todayBs.year === selectedYear && (selectedMonth === 0 || selectedMonth === todayBs.month)
        ? todayBs.day
        : 15,
    };
    const anchorAd = bsToAd(anchorBs);
    const nsYear = getPanchangaForDate(anchorAd, anchorBs).nepalSambatYear;
    return formatNepalSambat(nsYear, digitScript);
  }, [selectedYear, selectedMonth, todayBs, digitScript]);

  const primaryTabs = useMemo<Array<{ id: HolidayCategoryFilter; label: string }>>(
    () => [
      { id: 'All', label: digitScript === 'ne' ? 'सबै' : 'All' },
      { id: 'Public', label: digitScript === 'ne' ? 'बिदा' : 'Holidays' },
      { id: 'Cultural', label: digitScript === 'ne' ? 'सांस्कृतिक' : 'Cultural' },
    ],
    [digitScript],
  );

  const secondaryFilters = useMemo<Array<{ id: HolidayCategoryFilter; label: string }>>(() => {
    const chips: Array<{ id: HolidayCategoryFilter; label: string }> = [];
    if (isCurrentYear) {
      chips.push({ id: 'Upcoming', label: digitScript === 'ne' ? 'आगामी' : 'Upcoming' });
    }
    chips.push(
      { id: 'Regional', label: digitScript === 'ne' ? 'क्षेत्रीय' : 'Regional' },
      { id: 'Saturday', label: digitScript === 'ne' ? 'शनिबार' : 'Saturday' },
      { id: 'Personal', label: digitScript === 'ne' ? 'व्यक्तिगत' : 'Personal' },
    );
    return chips;
  }, [digitScript, isCurrentYear]);

  const isCompactFlatTab = categoryFilter === 'Public' || categoryFilter === 'Cultural';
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

  const subtitleParts = useMemo(() => {
    const parts: string[] = [];
    if (selectedMonth > 0) {
      parts.push(selectedMonthLabel);
    }
    parts.push(nepalSambatLabel);
    if (hasCuratedHolidaysForYear(selectedYear)) {
      parts.push(
        digitScript === 'ne'
          ? `${formatDigit(summary.totalCount, 'ne')} पर्व · ${formatDigit(summary.nationalCount, 'ne')} सार्वजनिक बिदा`
          : `${summary.totalCount} total · ${summary.nationalCount} public`,
      );
    } else {
      parts.push(
        digitScript === 'ne'
          ? `${formatDigit(summary.totalCount, 'ne')} निश्चित बिदा`
          : `${summary.totalCount} fixed & solar`,
      );
    }
    return parts.join(' · ');
  }, [selectedMonth, selectedMonthLabel, nepalSambatLabel, selectedYear, summary, digitScript]);

  const todayAnchorLabel = `${digitScript === 'ne' ? 'आज' : 'Today'} · ${formatDigit(todayBs.day, digitScript)} ${getBsMonthName(todayBs.month, digitScript)}`;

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
      className="mx-auto w-full max-w-4xl space-y-4 px-3 py-2.5 sm:space-y-5 sm:px-6 sm:py-5"
    >
      {/* Patan Heirloom Masthead */}
      <CollapsingPageHeader compactTitle="Holidays" onCollapseChange={onHeaderCollapseChange}>
        <section
          aria-label="Festivals and Holidays header"
          className="relative overflow-hidden rounded-[8px] border border-[var(--border-hairline)] border-t-4 border-t-[var(--accent)] bg-[var(--bg-surface-alt)] px-4 pb-3 pt-3 sm:px-5 sm:pb-3.5 sm:pt-3.5"
        >
          {/* Himalayan ridgeline & tiered pagoda eaves silhouette */}
          <svg
            aria-hidden="true"
            viewBox="0 0 260 64"
            fill="none"
            className="pointer-events-none absolute bottom-0 right-0 h-14 w-52 text-[var(--accent)] opacity-[0.10] sm:h-16 sm:w-64"
          >
            <path
              d="M0 62 L42 32 L70 46 L112 14 L152 42 L186 24 L222 48 L260 34"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M84 36 L112 14 L132 30" stroke="currentColor" strokeWidth="1" opacity="0.6" />
            <path
              d="M208 60 L208 52 M200 52 L216 52 M202 52 L208 44 L214 52 M204 44 L212 44 M205 44 L208 38 L211 44 M208 38 L208 34"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.85"
            />
          </svg>

          {/* Patan Heritage Masthead Brand Strip */}
          <div
            data-testid="festivals-brand-lockup"
            className="relative z-10 mb-2 flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-1.5"
          >
            <AayushikBrandLockup logoSize={22} wordmarkClassName="text-[17px] pt-[1px]" />
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              {digitScript === 'ne' ? 'चाडपर्व · पाटन' : 'Festivals · पाटन'}
            </span>
          </div>

          {/* Top utility row: Today anchor pill + Add button */}
          <div className="relative z-10 flex items-center justify-between gap-2 pb-2.5">
            <button
              type="button"
              onClick={() => {
                triggerHapticSelection();
                onOpenDate(todayBs);
              }}
              aria-label={`Jump to today, ${todayBs.day} ${getBsMonthName(todayBs.month, 'en')}`}
              className="pressable tabular-nums inline-flex min-h-[34px] min-w-0 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1 text-[12px] font-medium text-[var(--accent-ink)] transition-colors hover:bg-[var(--bg-subtle)]"
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sindoor)]" aria-hidden="true" />
              <span className="truncate">{todayAnchorLabel}</span>
            </button>

            <button
              type="button"
              onClick={onAddHoliday}
              className="pressable inline-flex h-[34px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[4px] bg-[var(--accent)] px-3.5 text-[12.5px] font-semibold text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden="true" />
              <span>{digitScript === 'ne' ? 'थप्नुहोस्' : 'Add'}</span>
            </button>
          </div>

          {/* Headline row */}
          <div className="relative z-10 border-t border-[var(--border-hairline)] pt-2.5">
            <h2 className="tabular-nums font-display text-[28px] font-bold leading-[1.2] tracking-[-0.015em] text-[var(--accent-ink)] sm:text-[32px]">
              {digitScript === 'ne'
                ? `चाडपर्व ${formatDigit(selectedYear, 'ne')}`
                : `Festivals & Holidays ${selectedYear}`}
            </h2>
            <p className="tabular-nums mt-0.5 truncate text-[12px] font-medium text-[var(--text-muted)]">
              {subtitleParts}
            </p>
          </div>
        </section>
      </CollapsingPageHeader>

      {!hasCuratedHolidaysForYear(selectedYear) && (
        <p className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-3.5 py-2 text-[12px] font-medium text-[var(--text-muted)]">
          Full lunar festival dates are not curated for {formatDigit(selectedYear, digitScript)} BS yet — showing fixed solar dates &amp; custom entries.
        </p>
      )}

      {/* Next Holiday Editorial Highlight Strip */}
      {summary.nextUpcoming ? (
        <button
          type="button"
          data-testid="holidays-summary-strip"
          onClick={() => {
            triggerHapticSelection();
            setDetailItemId(summary.nextUpcoming!.holiday.id);
          }}
          className="pressable flex w-full items-center justify-between gap-3 rounded-[4px] border-l-2 border-l-[var(--sindoor)] bg-[var(--holiday-soft)] px-3.5 py-2.5 text-left transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sindoor)]"
        >
          <div className="min-w-0 flex-1">
            <span className="block text-[11.5px] font-medium leading-tight text-[var(--sindoor)]">
              {summary.nextUpcoming.daysFromToday === 0
                ? digitScript === 'ne'
                  ? 'आजको बिदा · Today'
                  : 'Today · आजको बिदा'
                : digitScript === 'ne'
                  ? 'आगामी बिदा · Next Holiday'
                  : 'Next Holiday · आगामी बिदा'}
            </span>
            <p className="mt-0.5 truncate text-[15px] font-semibold leading-snug text-[var(--holiday-ink)]">
              {digitScript === 'ne' && summary.nextUpcoming.holiday.titleNe
                ? summary.nextUpcoming.holiday.titleNe
                : summary.nextUpcoming.holiday.titleEn}
              <span className="mx-1.5 opacity-60" aria-hidden="true">·</span>
              <span className="tabular-nums font-medium">
                {formatDigit(summary.nextUpcoming.bsDate.day, digitScript)}{' '}
                {getBsMonthName(summary.nextUpcoming.bsDate.month, digitScript)}
              </span>
            </p>
          </div>

          <div className="shrink-0 text-right">
            <span className="tabular-nums block text-[12px] font-semibold text-[var(--holiday-ink)]">
              {formatHolidayCountdown(summary.nextUpcoming.daysFromToday, digitScript)}
            </span>
            <span className="tabular-nums block text-[11px] font-medium text-[var(--sindoor)] opacity-85">
              {digitScript === 'ne'
                ? `${formatDigit(summary.remainingCount, 'ne')} बाँकी`
                : `${summary.remainingCount} left`}
            </span>
          </div>
        </button>
      ) : null}

      {/* Controls: 3-Tab Segmented Switcher + Search/Year/Month + Quiet Secondary Filters */}
      <div className="space-y-2.5">
        <div
          role="tablist"
          aria-label="Filter festivals"
          className="grid grid-cols-3 gap-1 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1"
        >
          {primaryTabs.map((tab) => {
            const active = categoryFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                tabIndex={active || !primaryTabs.some((t) => t.id === categoryFilter) ? 0 : -1}
                onClick={() => {
                  triggerHapticSelection();
                  setCategoryFilter(tab.id);
                }}
                className={`pressable min-h-[36px] whitespace-nowrap rounded-[4px] px-2 py-1.5 text-[13px] font-semibold tracking-[0.01em] transition-colors ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface-alt)] hover:text-[var(--accent-ink)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Slim Search + Year / Month Jump */}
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
                  ? 'चाडपर्व वा बिदा खोज्नुहोस्...'
                  : 'Search festivals or holidays...'
              }
              className={`h-9 w-full rounded-[4px] border border-[var(--border-hairline)] bg-[var(--surface-container-lowest)] pl-9 pr-8 text-[13px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] transition-colors ${INPUT_FOCUS_CLASS}`}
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
              className="pressable tabular-nums inline-flex h-9 flex-1 items-center justify-between gap-1.5 whitespace-nowrap rounded-[4px] border border-[var(--border-hairline)] bg-[var(--surface-container-lowest)] px-3 text-[12px] font-semibold text-[var(--text-ink)] transition-colors hover:bg-[var(--bg-surface-alt)] sm:flex-none"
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
              className="pressable inline-flex h-9 flex-1 items-center justify-between gap-1.5 whitespace-nowrap rounded-[4px] border border-[var(--border-hairline)] bg-[var(--surface-container-lowest)] px-3 text-[12px] font-semibold text-[var(--text-ink)] transition-colors hover:bg-[var(--bg-surface-alt)] sm:flex-none"
            >
              <span className="truncate">{selectedMonthLabel}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Secondary Scope Filters (Quiet hairline text row) */}
        <div
          role="group"
          aria-label="Additional holiday filters"
          className="no-scrollbar flex items-center gap-1 overflow-x-auto pb-0.5"
        >
          {secondaryFilters.map((chip) => {
            const active = categoryFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  triggerHapticSelection();
                  setCategoryFilter(active ? 'All' : chip.id);
                }}
                className={`pressable h-7 shrink-0 whitespace-nowrap rounded-[4px] border px-2.5 text-[12px] font-medium transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--accent-ink)]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Chronicle */}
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
                className="rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface-container-lowest)] px-5 py-10 text-center sm:px-6"
                data-testid="holidays-empty-state"
              >
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--accent-ink)]">
                  <CalendarDays className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <h3 className="mt-3 font-display text-[20px] font-semibold text-[var(--accent-ink)]">
                  {emptyState.title}
                </h3>
                <p className="mx-auto mt-1 max-w-sm text-[13px] text-[var(--text-muted)]">
                  {emptyState.description}
                </p>

                {emptyState.activeChips.length > 0 && (
                  <p className="mt-2.5 text-[12px] font-medium text-[var(--text-secondary)]">
                    {emptyState.activeChips.map((chip) => chip.label).join(' · ')}
                  </p>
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
                      className="pressable inline-flex h-9 items-center rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 text-[12.5px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
                    >
                      {suggestion.label}
                    </button>
                  ))}

                  <button
                    type="button"
                    data-testid="holidays-reset-filters"
                    onClick={resetAllFilters}
                    className="pressable inline-flex h-9 items-center rounded-[4px] bg-[var(--accent)] px-4 text-[12.5px] font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
                  >
                    Reset filters
                  </button>
                </div>
              </div>
            );
          })()
        ) : isCompactFlatTab ? (
          /* Compact hairline-divided Chronicle list for Holidays / Cultural tabs */
          <section
            role="tabpanel"
            aria-label={categoryFilter === 'Public' ? 'Public holidays list' : 'Cultural festivals list'}
            data-testid="holidays-list"
          >
            <ul className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
              {flatChronicleItems.map((item) => {
                const { holiday: h, bsDate, adDate, isPast, isNextUpcoming } = item;
                const isPublic = categoryFilter === 'Public';
                const isRemoving = removingIds.has(h.id);
                const shortLabel = `${formatDigit(bsDate.day, digitScript)} ${getBsMonthName(bsDate.month, digitScript)} · ${
                  digitScript === 'ne' && h.titleNe ? h.titleNe : h.titleEn
                }`;

                return (
                  <li
                    key={h.id}
                    data-removing={isRemoving || undefined}
                    data-past={isPast ? 'true' : undefined}
                    data-next-upcoming={isNextUpcoming ? 'true' : undefined}
                    className={`collapse-row ${isPast && isCurrentYear ? 'opacity-65' : ''}`}
                  >
                    <div className="collapse-row-inner">
                      <button
                        type="button"
                        onClick={() => {
                          triggerHapticSelection();
                          setDetailItemId(h.id);
                        }}
                        data-testid={`holiday-row-${h.id}`}
                        className="pressable flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-[var(--bg-surface-alt)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--accent)] sm:px-2"
                      >
                        <span
                          className={`min-w-0 truncate text-[13.5px] font-semibold leading-snug ${
                            isPublic ? 'text-[var(--sindoor)]' : 'text-[var(--text-ink)]'
                          }`}
                        >
                          {shortLabel}
                        </span>
                        <span className="tabular-nums shrink-0 text-[12px] font-medium text-[var(--text-muted)]">
                          {formatAdDateShort(adDate)}
                        </span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : (
          /* Month-Framed Chronicle Cards for All / Upcoming / Regional / Saturday / Personal */
          <div className="space-y-5" data-testid="holidays-list">
            {groupedMonths.map((group) => {
              const monthMeta = BS_MONTHS.find((m) => m.index === group.bsMonth);
              const headingLabel =
                digitScript === 'ne'
                  ? `${group.titleNe}${monthMeta ? ` · ${monthMeta.en}` : ''}`
                  : `${monthMeta ? `${monthMeta.ne} ` : ''}${formatDigit(group.bsYear, 'ne')} · ${monthMeta?.en ?? group.titleEn}`;

              return (
                <section
                  key={group.id}
                  aria-labelledby={`holiday-month-${group.id}`}
                  className="overflow-hidden rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-container-lowest)]"
                >
                  <div className="flex items-baseline justify-between gap-2 border-b border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-4 py-2">
                    <h3
                      id={`holiday-month-${group.id}`}
                      className="tabular-nums min-w-0 truncate font-display text-[20px] font-semibold leading-[1.3] text-[var(--accent-ink)]"
                    >
                      {headingLabel}
                      {group.isCurrentMonth && (
                        <span className="ml-2 font-sans text-[11.5px] font-medium text-[var(--sindoor)]">
                          · {digitScript === 'ne' ? 'चालु' : 'Current'}
                        </span>
                      )}
                    </h3>
                    <span className="tabular-nums shrink-0 text-[12px] font-medium text-[var(--text-muted)]">
                      {formatChronicleGroupSummary(group.items, digitScript)}
                    </span>
                  </div>

                  <ul className="divide-y divide-[var(--border-hairline)]">
                    {group.items.map((item) => {
                      const {
                        holiday: h,
                        bsDate,
                        adDate,
                        weekdayIndex,
                        isSaturday,
                        daysFromToday,
                        isPast,
                        isToday,
                        isNextUpcoming,
                        specialBadge,
                      } = item;
                      const wd = WEEKDAYS[weekdayIndex];
                      const isNational = isNationalPublicHoliday(h);
                      const isPersonal = isPersonalHoliday(h);
                      const isCultural = h.category === 'Cultural';

                      const dayColInk = isNational
                        ? 'text-[var(--sindoor)]'
                        : isPersonal
                          ? 'text-[var(--personal-ink)]'
                          : isCultural
                            ? 'text-[var(--accent-ink)]'
                            : 'text-[var(--regional-ink)]';

                      const metaInk = isNational
                        ? 'text-[var(--sindoor)]'
                        : isPersonal
                          ? 'text-[var(--personal-ink)]'
                          : isCultural
                            ? 'text-[var(--saffron-ink)]'
                            : 'text-[var(--regional-ink)]';

                      const lunarLabel = getHolidayLunarLabel(specialBadge, digitScript);
                      const countdown = formatHolidayCountdown(daysFromToday, digitScript);
                      const isRemoving = removingIds.has(h.id);
                      const highlightNext = Boolean(isDefaultCurrentYearList && isNextUpcoming);
                      const showRightCountdown = isToday || highlightNext || (daysFromToday > 0 && daysFromToday <= 14);

                      const categoryText = formatLocalizedCategoryLabel(h, digitScript);
                      const metaParts = [categoryText];
                      if (lunarLabel) {
                        metaParts.push(lunarLabel);
                      } else {
                        metaParts.push(digitScript === 'ne' ? wd.ne : wd.en);
                      }
                      if (isSaturday && !metaParts.some((p) => p.includes('Sat') || p.includes('शनि'))) {
                        metaParts.push(digitScript === 'ne' ? 'शनिबार' : 'Saturday');
                      }

                      return (
                        <li
                          key={h.id}
                          ref={highlightNext ? nextUpcomingRef : undefined}
                          data-removing={isRemoving || undefined}
                          data-past={isPast ? 'true' : undefined}
                          data-next-upcoming={highlightNext ? 'true' : undefined}
                          className={`collapse-row scroll-mt-24 ${
                            isNational
                              ? highlightNext
                                ? 'border-l-2 border-l-[var(--sindoor)] bg-[var(--holiday-soft)]/55'
                                : 'border-l-2 border-l-[var(--sindoor)] bg-[var(--bg-canvas)]'
                              : highlightNext
                                ? 'border-l-2 border-l-[var(--sindoor)] bg-[var(--holiday-soft)]/40'
                                : ''
                          } ${isPast && isCurrentYear && !isToday ? 'opacity-70' : ''}`}
                        >
                          <div className="collapse-row-inner">
                            <button
                              type="button"
                              onClick={() => {
                                triggerHapticSelection();
                                setDetailItemId(h.id);
                              }}
                              data-testid={`holiday-row-${h.id}`}
                              className="pressable flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-surface-alt)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--accent)]"
                            >
                              <div className="flex min-w-0 flex-1 items-center gap-3.5">
                                {/* Left: BS day numeral + short AD date */}
                                <div className="w-11 shrink-0 text-center">
                                  <span
                                    className={`tabular-nums block font-display text-[21px] font-semibold leading-none ${dayColInk}`}
                                  >
                                    {formatDigit(bsDate.day, digitScript)}
                                  </span>
                                  <span className="tabular-nums mt-1 block whitespace-nowrap text-[11.5px] font-medium leading-none text-[var(--text-muted)]">
                                    {formatAdDateShort(adDate)}
                                  </span>
                                </div>

                                {/* Middle: Title + unboxed semantic metadata */}
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-[15px] font-semibold leading-[1.35] text-[var(--text-ink)]">
                                    {getCombinedTitle(h, digitScript)}
                                  </p>
                                  <p className={`mt-0.5 flex min-w-0 items-center gap-1.5 truncate text-[12px] font-medium leading-[1.3] ${metaInk}`}>
                                    {specialBadge && (
                                      <span className="inline-flex shrink-0 items-center">
                                        <LunarMarkerIcon badge={specialBadge} />
                                      </span>
                                    )}
                                    <span className="truncate">{metaParts.join(' · ')}</span>
                                  </p>
                                </div>
                              </div>

                              {/* Right: subtle countdown (when imminent) + chevron */}
                              <div className="flex shrink-0 items-center gap-1.5">
                                {showRightCountdown && (
                                  <span
                                    className={`tabular-nums whitespace-nowrap text-[12px] font-medium ${
                                      isToday || highlightNext
                                        ? 'text-[var(--sindoor)]'
                                        : 'text-[var(--text-muted)]'
                                    }`}
                                  >
                                    {countdown}
                                  </span>
                                )}
                                <ChevronRight
                                  className="h-4 w-4 shrink-0 text-[var(--text-faint)]"
                                  strokeWidth={1.8}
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
              );
            })}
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
