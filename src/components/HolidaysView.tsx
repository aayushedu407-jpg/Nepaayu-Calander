import { CalendarDays, ChevronDown, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { hasCuratedHolidaysForYear } from '../data/nepalHolidays';
import type { BsDate, DigitScript, Holiday, HolidayCategory } from '../types/calendar';
import {
  BS_MONTHS,
  WEEKDAYS,
  bsToAd,
  formatAdDateFull,
  formatBsDateFull,
  formatDigit,
  getWeekdayIndex,
} from '../utils/bsCalendar';
import {
  getHolidayCategoryLabel,
  isPersonalHoliday,
  isRegionalLikeHoliday,
} from '../utils/holidayRules';

interface HolidaysViewProps {
  selectedYear: number;
  selectedMonth: number;
  holidays: Holiday[];
  digitScript: DigitScript;
  onOpenYearPicker: () => void;
  onOpenMonthPicker: () => void;
  onResetMonth: () => void;
  onAddHoliday: () => void;
  onEditHoliday: (holiday: Holiday) => void;
  onDeleteHoliday: (holiday: Holiday) => void;
  onOpenDate: (bs: BsDate) => void;
}

type CategoryFilter = 'All' | 'Public' | 'Regional' | 'Cultural' | 'Personal';

export function HolidaysView({
  selectedYear,
  selectedMonth,
  holidays,
  digitScript,
  onOpenYearPicker,
  onOpenMonthPicker,
  onResetMonth,
  onAddHoliday,
  onEditHoliday,
  onDeleteHoliday,
  onOpenDate,
}: HolidaysViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [removingIds, setRemovingIds] = useState<Set<string>>(() => new Set());
  const removeTimersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const timers = removeTimersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  const handleDeleteWithCollapse = (holiday: Holiday) => {
    setConfirmDeleteId(null);
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia) &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      onDeleteHoliday(holiday);
      return;
    }
    if (removeTimersRef.current.has(holiday.id)) return;
    setRemovingIds((prev) => {
      const next = new Set(prev);
      next.add(holiday.id);
      return next;
    });
    const timer = window.setTimeout(() => {
      removeTimersRef.current.delete(holiday.id);
      setRemovingIds((prev) => {
        const next = new Set(prev);
        next.delete(holiday.id);
        return next;
      });
      onDeleteHoliday(holiday);
    }, 280);
    removeTimersRef.current.set(holiday.id, timer);
  };

  const selectedMonthLabel = useMemo(() => {
    if (selectedMonth === 0) return 'All Months';
    const found = BS_MONTHS.find((m) => m.index === selectedMonth);
    if (!found) return 'All Months';
    return digitScript === 'ne' ? `${found.ne} (${found.en})` : found.en;
  }, [selectedMonth, digitScript]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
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
  }, [holidays, search, selectedMonth, categoryFilter]);

  const publicCount = useMemo(
    () =>
      holidays.filter((h) => h.category === 'Public' && (!h.scope || h.scope === 'national'))
        .length,
    [holidays],
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-3.5 py-3.5 sm:space-y-5 sm:px-6 sm:py-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="tabular-nums font-display text-2xl tracking-tight text-[var(--text-ink)] sm:text-[28px]">
            <span className="font-light text-[var(--text-muted)]">Nepal</span>{' '}
            <span className="font-extrabold">Holidays {formatDigit(selectedYear, digitScript)}</span>
          </h2>
          <p className="mt-0.5 text-[12px] font-medium text-[var(--text-muted)] sm:text-[13px]">
            {selectedYear === 2083
              ? `${holidays.length} holidays · ${publicCount} national public`
              : `${holidays.length} fixed & solar holidays · ${selectedYear} BS`}
          </p>
          {!hasCuratedHolidaysForYear(selectedYear) && (
            <p className="mt-1 text-[12px] font-medium text-[var(--text-muted)]">
              Holidays not added yet
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={onAddHoliday}
            className="pressable inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--accent)] px-3.5 text-[13px] font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-4 w-4" strokeWidth={2.3} />
            <span>Add</span>
          </button>
        </div>
      </div>

      {/* Filters & List */}
      <div className="botanical-card overflow-hidden rounded-[22px]">
        <div className="flex flex-col gap-2.5 border-b border-[var(--border-hairline)] p-3.5 lg:flex-row lg:items-center lg:justify-between lg:px-5">
          <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <label htmlFor="holiday-search" className="sr-only">
                Search holidays
              </label>
              <input
                id="holiday-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search English or Nepali title..."
                className="h-9 w-full rounded-[14px] bg-[var(--bg-subtle)] pl-10 pr-3.5 text-[13px] text-[var(--text-ink)] placeholder:text-[var(--text-muted)] focus:bg-[var(--bg-surface)] focus:ring-[1.5px] focus:ring-[var(--accent)] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                id="holiday-year"
                aria-haspopup="dialog"
                aria-label={`Select Nepali year, currently ${formatDigit(selectedYear, digitScript)} BS`}
                onClick={onOpenYearPicker}
                className="pressable tabular-nums inline-flex h-9 flex-1 items-center justify-between gap-1.5 rounded-[14px] bg-[var(--bg-subtle)] px-3 text-[12px] font-semibold text-[var(--text-ink)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)] sm:flex-none"
              >
                <span>{formatDigit(selectedYear, digitScript)} BS</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              </button>

              <button
                type="button"
                id="holiday-month"
                aria-haspopup="dialog"
                aria-label={`Filter by BS month, currently ${selectedMonthLabel}`}
                onClick={onOpenMonthPicker}
                className="pressable inline-flex h-9 flex-1 items-center justify-between gap-1.5 rounded-[14px] bg-[var(--bg-subtle)] px-3 text-[12px] font-semibold text-[var(--text-ink)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)] sm:flex-none"
              >
                <span className="truncate">{selectedMonthLabel}</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              </button>
            </div>
          </div>

          <div
            role="group"
            aria-label="Filter by holiday category"
            className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto rounded-[16px] bg-[var(--bg-subtle)] p-1"
          >
            {(['All', 'Public', 'Regional', 'Cultural', 'Personal'] as CategoryFilter[]).map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={categoryFilter === cat}
                onClick={() => setCategoryFilter(cat)}
                className={`pressable whitespace-nowrap rounded-[12px] px-3 py-1.5 text-[12px] font-semibold ${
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
          <div className="px-6 py-12 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)]">
              <CalendarDays className="h-6 w-6" strokeWidth={1.8} />
            </span>
            <h3 className="mt-3 text-base font-bold text-[var(--text-ink)]">
              No holidays match your filters
            </h3>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Adjust the month, category, or search term, or add a personal holiday for {selectedYear} BS.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                onResetMonth();
                setCategoryFilter('All');
              }}
              className="pressable mt-4 rounded-full bg-[var(--accent-soft)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-ink)]"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-hairline)]" data-testid="holidays-list">
            {filtered.map((h, idx) => {
              const bsDate: BsDate = { year: h.bsYear, month: h.bsMonth, day: h.bsDay };
              const ad = bsToAd(bsDate);
              const wd = WEEKDAYS[getWeekdayIndex(ad)];
              const isNational =
                h.category === 'Public' && (!h.scope || h.scope === 'national');
              const isPersonal = isPersonalHoliday(h);
              const pillInk = isNational
                ? 'text-[var(--holiday-ink)]'
                : isPersonal
                  ? 'text-[var(--personal-ink)]'
                  : 'text-[var(--regional-ink)]';
              const confirming = confirmDeleteId === h.id;
              const isRemoving = removingIds.has(h.id);
              const staggerClass = idx < 8 ? `animate-list-item stagger-${idx}` : '';

              return (
                <li
                  key={h.id}
                  data-removing={isRemoving || undefined}
                  className={`collapse-row ${staggerClass}`}
                >
                  <div className="collapse-row-inner">
                    <div className="flex flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-[var(--bg-surface-alt)] sm:flex-row sm:items-start sm:justify-between sm:gap-4 sm:px-5">
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-6">
                        <button
                          type="button"
                          onClick={() => onOpenDate(bsDate)}
                          className="pressable shrink-0 text-left sm:w-44"
                        >
                          <p className={`tabular-nums text-[13px] font-bold leading-snug ${pillInk}`}>
                            {formatBsDateFull(bsDate, digitScript)}
                          </p>
                          <p className="tabular-nums text-[12px] text-[var(--text-muted)]">
                            {formatAdDateFull(ad)} · {wd.shortEn}
                          </p>
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <h3 className="text-[14px] font-semibold text-[var(--text-ink)] sm:text-[15px]">
                              {h.titleEn}
                            </h3>
                            {h.titleNe && (
                              <span className="text-[12px] font-medium text-[var(--text-muted)] sm:text-[13px]">
                                {h.titleNe}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                            <span className={`font-medium ${pillInk}`}>
                              {getHolidayCategoryLabel(h)}
                            </span>
                          </p>
                          {h.description && (
                            <p className="mt-1 text-[12px] leading-relaxed text-[var(--text-muted)]">
                              {h.description}
                            </p>
                          )}
                        </div>
                      </div>

                      {h.isCustom && (
                        <div className="flex shrink-0 items-center gap-1 self-end sm:self-start">
                          {confirming ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDeleteWithCollapse(h)}
                                className="pressable rounded-full bg-[var(--holiday)] px-3 py-1.5 text-[12px] font-bold text-white"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="pressable rounded-full bg-[var(--bg-subtle)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-muted)]"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onEditHoliday(h)}
                                aria-label={`Edit custom holiday ${h.titleEn}`}
                                className="pressable flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-ink)]"
                              >
                                <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(h.id)}
                                aria-label={`Delete custom holiday ${h.titleEn}`}
                                className="pressable flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--holiday)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
                              </button>
                            </>
                          )}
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
}
