import { CalendarDays, ChevronDown, Pencil, Plus, Search, Share2, Trash2 } from 'lucide-react';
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
  getWeekdayIndex,
} from '../utils/bsCalendar';
import { buildHolidayFilterEmptyState } from '../utils/filterEmptyState';
import {
  triggerHapticConfirm,
  triggerHapticLight,
  triggerHapticSelection,
} from '../utils/haptics';
import {
  classifyYearHolidaysTimeline,
  compareBsDates,
  getHolidayCategoryLabel,
  isPersonalHoliday,
  isRegionalLikeHoliday,
} from '../utils/holidayRules';
import { applyScrollBlurNow, useScrollBlurCards } from '../hooks/useScrollBlurCards';
import { useCollapseRemoval } from '../utils/motion';
import { CollapsingPageHeader } from './CollapsingPageHeader';

// Session-scoped scroll state: persists across tab switches and only resets on full app restart.
let holidaysSessionInitialized = false;
let holidaysSessionScrollY: number | null = null;

interface HolidaysViewProps {
  selectedYear: number;
  selectedMonth: number;
  todayBs: BsDate;
  holidays: Holiday[];
  digitScript: DigitScript;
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

export type HolidayCategoryFilter = 'All' | 'Public' | 'Regional' | 'Cultural' | 'Personal';

export const HolidaysView = memo(function HolidaysView({
  selectedYear,
  selectedMonth,
  todayBs,
  holidays,
  digitScript,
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
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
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

  const handleDeleteWithCollapse = (holiday: Holiday) => {
    setConfirmDeleteId(null);
    triggerHapticConfirm();
    triggerRemoval(holiday);
  };

  const selectedMonthLabel = useMemo(() => {
    if (selectedMonth === 0) return 'All Months';
    const found = BS_MONTHS.find((m) => m.index === selectedMonth);
    if (!found) return 'All Months';
    return digitScript === 'ne' ? `${found.ne} (${found.en})` : found.en;
  }, [selectedMonth, digitScript]);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return holidays.filter((h) => {
      if (selectedMonth > 0 && h.bsMonth !== selectedMonth) return false;
      if (categoryFilter === 'Public') {
        if (!(h.category === 'Public' && (!h.scope || h.scope === 'national'))) return false;
      } else if (categoryFilter === 'Regional') {
        if (
          !isRegionalLikeHoliday(h) &&
          !(h.category === 'Public' && h.scope && h.scope !== 'national')
        ) {
          return false;
        }
      } else if (categoryFilter === 'Personal') {
        if (!isPersonalHoliday(h)) return false;
      } else if (categoryFilter !== 'All' && h.category !== (categoryFilter as HolidayCategory)) {
        return false;
      }

      if (!q) return true;
      return (
        h.titleEn.toLowerCase().includes(q) ||
        (h.titleNe ?? '').toLowerCase().includes(q) ||
        (h.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [holidays, debouncedSearch, selectedMonth, categoryFilter]);

  const publicCount = useMemo(
    () =>
      holidays.filter((h) => h.category === 'Public' && (!h.scope || h.scope === 'national'))
        .length,
    [holidays],
  );

  const isCurrentYearAllMonths = selectedYear === todayBs.year && selectedMonth === 0;
  const timeline = useMemo(
    () => (isCurrentYearAllMonths ? classifyYearHolidaysTimeline(holidays, todayBs) : null),
    [isCurrentYearAllMonths, holidays, todayBs],
  );
  const nextUpcomingId = timeline?.nextUpcomingId ?? null;
  const isDefaultCurrentYearList =
    isCurrentYearAllMonths && !debouncedSearch.trim() && categoryFilter === 'All';

  // First visit per app session: jump straight to current/next holiday BEFORE paint
  // so ~half of the previous blurred holiday card peeks right beneath the sticky header.
  // After that, remember the user's scroll position until the app completely restarts.
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;

    if (holidaysSessionInitialized) {
      if (holidaysSessionScrollY !== null) {
        window.scrollTo({ top: holidaysSessionScrollY, left: 0, behavior: 'instant' });
      }
      applyScrollBlurNow(viewContainerRef.current);
      isTrackingScrollRef.current = true;
      return;
    }

    if (!isDefaultCurrentYearList || !nextUpcomingId) return;
    const el = nextUpcomingRef.current;
    if (!el) return;

    const prevEl = el.previousElementSibling as HTMLElement | null;
    const headerEl = document.querySelector('header');
    const headerHeight = headerEl ? Math.round(headerEl.getBoundingClientRect().height) : 54;
    const cardGap = 12;
    const prevHeight = prevEl ? prevEl.getBoundingClientRect().height : 84;
    // Leave exactly ~half of the blurred previous card visible beneath the header.
    const offsetFromTop = headerHeight + Math.round(prevHeight * 0.5) + cardGap;
    const targetTop = Math.max(0, el.getBoundingClientRect().top + window.scrollY - offsetFromTop);

    window.scrollTo({ top: targetTop, left: 0, behavior: 'instant' });
    holidaysSessionInitialized = true;
    holidaysSessionScrollY = window.scrollY;
    applyScrollBlurNow(viewContainerRef.current);
    isTrackingScrollRef.current = true;
  }, [isDefaultCurrentYearList, nextUpcomingId]);

  // Keep saving exact scroll position while user scrolls on Holidays tab until full app restart.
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

  useScrollBlurCards(
    viewContainerRef,
    `${selectedYear}-${selectedMonth}-${categoryFilter}-${debouncedSearch}-${filtered.length}`,
  );

  return (
    <div
      ref={viewContainerRef}
      className="mx-auto w-full max-w-6xl space-y-4 px-3.5 py-3.5 sm:space-y-5 sm:px-6 sm:py-6"
    >
      {/* Header */}
      <CollapsingPageHeader compactTitle="Holidays" onCollapseChange={onHeaderCollapseChange}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="tabular-nums font-display text-2xl tracking-tight text-[var(--text-ink)] sm:text-[28px]">
              <span className="font-light text-[var(--text-muted)]">Nepal</span>{' '}
              <span className="font-extrabold">Holidays {formatDigit(selectedYear, digitScript)}</span>
            </h2>
            <p className="tabular-nums mt-0.5 text-[12px] font-medium text-[var(--text-muted)] sm:text-[13px]">
              {hasCuratedHolidaysForYear(selectedYear)
                ? digitScript === 'ne'
                  ? `${formatDigit(holidays.length, 'ne')} बिदा तथा पर्व · ${formatDigit(publicCount, 'ne')} सार्वजनिक बिदा`
                  : `${holidays.length} holidays · ${publicCount} national public`
                : digitScript === 'ne'
                  ? `${formatDigit(holidays.length, 'ne')} निश्चित र सौर्य पर्व · ${formatDigit(selectedYear, 'ne')} बि.सं.`
                  : `${holidays.length} fixed & solar holidays · ${selectedYear} BS`}
            </p>
            {!hasCuratedHolidaysForYear(selectedYear) && (
              <p className="mt-1 text-[12px] font-medium text-[var(--text-muted)]">
                Full lunar festival dates not curated for this year yet
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={onAddHoliday}
              className="pressable inline-flex h-10 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              <Plus className="h-4 w-4" strokeWidth={2.3} aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>
        </div>
      </CollapsingPageHeader>

      {/* Filters */}
      <div className="space-y-3.5 sm:space-y-4">
        <div className="botanical-card flex flex-col gap-2.5 rounded-[22px] p-3.5 lg:flex-row lg:items-center lg:justify-between lg:px-5">
          <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:max-w-xs">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              />
              <label htmlFor="holiday-search" className="sr-only">
                Search holidays
              </label>
              <input
                id="holiday-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search English or Nepali title..."
                className="h-10 w-full rounded-[14px] bg-[var(--bg-subtle)] pl-10 pr-3.5 text-[13px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:bg-[var(--bg-surface)] focus:ring-[1.5px] focus:ring-[var(--accent)] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                id="holiday-year"
                aria-haspopup="dialog"
                aria-label={`Select Nepali year, currently ${formatDigit(selectedYear, digitScript)} BS`}
                onClick={onOpenYearPicker}
                className="pressable tabular-nums inline-flex h-10 flex-1 items-center justify-between gap-1.5 rounded-[14px] bg-[var(--bg-subtle)] px-3 text-[12px] font-semibold text-[var(--text-ink)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)] sm:flex-none"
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
                className="pressable inline-flex h-10 flex-1 items-center justify-between gap-1.5 rounded-[14px] bg-[var(--bg-subtle)] px-3 text-[12px] font-semibold text-[var(--text-ink)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)] sm:flex-none"
              >
                <span className="truncate">{selectedMonthLabel}</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            role="group"
            aria-label="Filter by holiday category"
            className="flex w-full shrink-0 items-center gap-1 rounded-[16px] bg-[var(--bg-subtle)] p-1 lg:w-auto"
          >
            {(['All', 'Public', 'Regional', 'Cultural', 'Personal'] as HolidayCategoryFilter[]).map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={categoryFilter === cat}
                onClick={() => {
                  triggerHapticSelection();
                  setCategoryFilter(cat);
                }}
                className={`pressable min-h-[40px] flex-1 whitespace-nowrap rounded-[12px] px-2 text-center text-[12px] font-semibold lg:flex-none lg:px-3 ${
                  categoryFilter === cat
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                }`}
              >
                {cat === 'Public' ? 'National' : cat}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          (() => {
            const emptyState = buildHolidayFilterEmptyState({
              year: selectedYear,
              selectedMonth,
              categoryFilter:
                categoryFilter === 'All'
                  ? 'All'
                  : (categoryFilter as HolidayCategory),
              searchQuery: debouncedSearch,
              digitScript,
            });
            return (
              <div
                className="botanical-card rounded-[22px] px-6 py-12 text-center"
                data-testid="holidays-empty-state"
              >
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                  <CalendarDays className="h-6 w-6" strokeWidth={1.8} />
                </span>
                <h3 className="mt-3 text-base font-bold text-[var(--text-ink)]">
                  {emptyState.title}
                </h3>
                <p className="mx-auto mt-1 max-w-md text-sm text-[var(--text-muted)]">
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
                      className="pressable inline-flex min-h-[40px] items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
                    >
                      {suggestion.label}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => {
                      triggerHapticSelection();
                      setSearch('');
                      onResetMonth();
                      setCategoryFilter('All');
                    }}
                    className="pressable inline-flex min-h-[40px] items-center rounded-full bg-[var(--accent-soft)] px-4 text-xs font-semibold text-[var(--accent-ink)]"
                  >
                    Reset all filters
                  </button>
                </div>
              </div>
            );
          })()
        ) : (
          <ul className="space-y-3" data-testid="holidays-list">
            {filtered.map((h, idx) => {
              const bsDate: BsDate = { year: h.bsYear, month: h.bsMonth, day: h.bsDay };
              const ad = bsToAd(bsDate);
              const wd = WEEKDAYS[getWeekdayIndex(ad)];
              const isNational =
                h.category === 'Public' && (!h.scope || h.scope === 'national');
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
              const confirming = confirmDeleteId === h.id;
              const isRemoving = removingIds.has(h.id);
              const staggerClass = idx < 8 ? `animate-list-item stagger-${idx}` : '';
              const isPast = Boolean(isCurrentYearAllMonths && timeline?.pastIds.has(h.id));
              const isNextUpcoming = Boolean(isDefaultCurrentYearList && nextUpcomingId === h.id);
              const isTodayHoliday = Boolean(
                isNextUpcoming && compareBsDates(bsDate, todayBs) === 0,
              );
              const primaryTitle = digitScript === 'ne' && h.titleNe ? h.titleNe : h.titleEn;
              const secondaryTitle = h.titleNe
                ? digitScript === 'ne'
                  ? h.titleEn
                  : h.titleNe
                : null;
              const monthShortLabel = getBsMonthName(bsDate.month, digitScript);

              return (
                <li
                  key={h.id}
                  ref={isNextUpcoming ? nextUpcomingRef : undefined}
                  data-removing={isRemoving || undefined}
                  data-past={isPast ? 'true' : undefined}
                  data-next-upcoming={isNextUpcoming ? 'true' : undefined}
                  data-scroll-blur-card="true"
                  className={`collapse-row scroll-blur-card botanical-card scroll-mt-24 overflow-hidden rounded-[20px] ${staggerClass} ${
                    isNextUpcoming
                      ? '!border-[var(--accent)]/45 ring-1 ring-[var(--accent)]/15'
                      : ''
                  }`}
                >
                  <div className="collapse-row-inner">
                    <div
                      className={`px-3.5 py-3 transition-colors sm:px-4 sm:py-3.5 ${
                        isNextUpcoming
                          ? 'bg-[var(--accent-soft)]/30'
                          : 'hover:bg-[var(--bg-surface-alt)]'
                      }`}
                    >
                      <div className="flex items-center gap-3 sm:gap-3.5">
                        {/* Clean clickable card body: left date tile + crisp 3-line summary */}
                        <button
                          type="button"
                          onClick={() => onOpenDate(bsDate)}
                          className="pressable flex min-w-0 flex-1 items-center gap-3 rounded-2xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/50"
                        >
                          <span
                            className={`flex h-[52px] w-[52px] shrink-0 flex-col items-center justify-center rounded-2xl ${tileClass}`}
                          >
                            <span className="tabular-nums text-[19px] font-extrabold leading-none">
                              {formatDigit(bsDate.day, digitScript)}
                            </span>
                            <span className="mt-1 max-w-[46px] truncate text-[10px] font-semibold leading-none opacity-85">
                              {monthShortLabel}
                            </span>
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline gap-1.5">
                              <h3 className="truncate text-[14.5px] font-bold leading-snug text-[var(--text-ink)] sm:text-[15px]">
                                {primaryTitle}
                              </h3>
                              {isNextUpcoming && (
                                <span className="shrink-0 text-[11px] font-bold text-[var(--accent-ink)]">
                                  {isTodayHoliday
                                    ? digitScript === 'ne'
                                      ? 'आज'
                                      : 'Today'
                                    : digitScript === 'ne'
                                      ? 'आगामी'
                                      : 'Next'}
                                </span>
                              )}
                            </div>

                            <p className="tabular-nums mt-0.5 truncate text-[12px] text-[var(--text-muted)]">
                              {secondaryTitle ? `${secondaryTitle} · ` : ''}
                              {formatAdDateShort(ad)} ({digitScript === 'ne' ? wd.ne : wd.shortEn})
                            </p>

                            <p className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold">
                              <span
                                aria-hidden="true"
                                className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`}
                              />
                              <span className={`truncate ${categoryTextClass}`}>
                                {getHolidayCategoryLabel(h)}
                              </span>
                            </p>
                          </div>
                        </button>

                        {/* Compact vertically-centered actions */}
                        {!confirming && (h.isCustom || onShareHoliday) && (
                          <div className="flex shrink-0 items-center gap-0.5">
                            {onShareHoliday && (
                              <button
                                type="button"
                                data-testid={`share-holiday-${h.id}`}
                                onClick={() => onShareHoliday(h)}
                                aria-label={`Share holiday card for ${h.titleEn}`}
                                className="pressable flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-ink)]"
                              >
                                <Share2 className="h-[17px] w-[17px]" strokeWidth={1.9} aria-hidden="true" />
                              </button>
                            )}
                            {h.isCustom && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onEditHoliday(h)}
                                  aria-label={`Edit custom holiday ${h.titleEn}`}
                                  className="pressable flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-ink)]"
                                >
                                  <Pencil className="h-[16px] w-[16px]" strokeWidth={1.9} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    triggerHapticLight();
                                    setConfirmDeleteId(h.id);
                                  }}
                                  aria-label={`Delete custom holiday ${h.titleEn}`}
                                  className="pressable flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--danger-ink)]"
                                >
                                  <Trash2 className="h-[16px] w-[16px]" strokeWidth={1.9} aria-hidden="true" />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>

                      {confirming && (
                        <div className="mt-2.5 flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-2.5">
                          <button
                            type="button"
                            onClick={() => handleDeleteWithCollapse(h)}
                            className="pressable inline-flex min-h-[38px] items-center rounded-full bg-[var(--danger)] px-3.5 text-[12px] font-bold text-[var(--danger-contrast)]"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="pressable inline-flex min-h-[38px] items-center rounded-full bg-[var(--bg-subtle)] px-3.5 text-[12px] font-semibold text-[var(--text-muted)]"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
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
