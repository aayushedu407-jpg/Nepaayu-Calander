import { CalendarDays, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { BsDate, DigitScript, Holiday, HolidayCategory } from '../types/calendar';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  BS_MONTHS,
  WEEKDAYS,
  bsToAd,
  formatAdDateFull,
  formatBsDateFull,
  formatDigit,
  getWeekdayIndex,
} from '../utils/bsCalendar';

interface HolidaysViewProps {
  selectedYear: number;
  holidays: Holiday[];
  digitScript: DigitScript;
  onChangeYear: (year: number) => void;
  onAddHoliday: () => void;
  onEditHoliday: (holiday: Holiday) => void;
  onDeleteHoliday: (holiday: Holiday) => void;
  onImportJson: () => void;
  onOpenDate: (bs: BsDate) => void;
}

const YEAR_OPTIONS = Array.from(
  { length: BS_MAX_YEAR - BS_MIN_YEAR + 1 },
  (_, i) => BS_MIN_YEAR + i,
);

type CategoryFilter = 'All' | HolidayCategory;

export function HolidaysView({
  selectedYear,
  holidays,
  digitScript,
  onChangeYear,
  onAddHoliday,
  onEditHoliday,
  onDeleteHoliday,
  onImportJson,
  onOpenDate,
}: HolidaysViewProps) {
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState<number>(0);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return holidays.filter((h) => {
      if (monthFilter > 0 && h.bsMonth !== monthFilter) return false;
      if (categoryFilter !== 'All' && h.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        h.titleEn.toLowerCase().includes(q) ||
        (h.titleNe ?? '').toLowerCase().includes(q) ||
        (h.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [holidays, search, monthFilter, categoryFilter]);

  const publicCount = useMemo(
    () => holidays.filter((h) => h.category === 'Public').length,
    [holidays],
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="tabular-nums font-display text-2xl tracking-tight text-[#11240A] sm:text-[28px]">
            <span className="font-light text-[#566450]">Nepal</span>{' '}
            <span className="font-extrabold">Holidays {formatDigit(selectedYear, digitScript)}</span>
          </h2>
          <p className="mt-1 text-xs text-[#566450] sm:text-sm">
            {selectedYear === 2083
              ? `${holidays.length} holidays listed (${publicCount} public) for Bikram Sambat 2083.`
              : `Showing ${holidays.length} fixed annual & solar holidays for ${selectedYear} BS. Add lunar or local holidays anytime.`}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onImportJson}
            className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E3E9DE] bg-white px-4 text-sm font-semibold text-[#11240A] transition-colors hover:bg-[#ECF2E6]"
          >
            <Upload className="h-4 w-4 text-[#123104]" />
            <span>Import JSON</span>
          </button>
          <button
            type="button"
            onClick={onAddHoliday}
            className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#123104] px-4 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(18,49,4,0.18)] transition-colors hover:bg-[#1D460B]"
          >
            <Plus className="h-4 w-4" strokeWidth={2.3} />
            <span>Add Holiday</span>
          </button>
        </div>
      </div>

      {/* Filters & List */}
      <div className="botanical-card overflow-hidden rounded-[26px]">
        <div className="flex flex-col gap-3 border-b border-[#E9EEE4] p-4 lg:flex-row lg:items-center lg:justify-between lg:px-6">
          <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64735D]" />
              <label htmlFor="holiday-search" className="sr-only">
                Search holidays
              </label>
              <input
                id="holiday-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search English or Nepali title..."
                className="h-10 w-full rounded-full border border-[#E3E9DE] bg-[#F4F7F0] pl-10 pr-4 text-sm text-[#11240A] placeholder:text-[#6B7A64] focus:border-[#123104] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="holiday-year" className="sr-only">
                BS Year
              </label>
              <select
                id="holiday-year"
                value={selectedYear}
                onChange={(e) => onChangeYear(Number(e.target.value))}
                className="tabular-nums h-10 flex-1 rounded-full border border-[#E3E9DE] bg-[#F4F7F0] px-3.5 text-xs font-semibold text-[#11240A] sm:flex-none"
              >
                {YEAR_OPTIONS.map((y) => (
                  <option key={y} value={y}>
                    {formatDigit(y, digitScript)} BS
                  </option>
                ))}
              </select>

              <label htmlFor="holiday-month" className="sr-only">
                Filter by BS month
              </label>
              <select
                id="holiday-month"
                value={monthFilter}
                onChange={(e) => setMonthFilter(Number(e.target.value))}
                className="h-10 flex-1 rounded-full border border-[#E3E9DE] bg-[#F4F7F0] px-3.5 text-xs font-semibold text-[#11240A] sm:flex-none"
              >
                <option value={0}>All Months</option>
                {BS_MONTHS.map((m) => (
                  <option key={m.index} value={m.index}>
                    {digitScript === 'ne' ? `${m.ne} (${m.en})` : m.en}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div
            role="group"
            aria-label="Filter by holiday category"
            className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto rounded-full bg-[#F1F5EC] p-1"
          >
            {(['All', 'Public', 'Cultural', 'Optional'] as CategoryFilter[]).map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={categoryFilter === cat}
                onClick={() => setCategoryFilter(cat)}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  categoryFilter === cat
                    ? 'bg-[#123104] text-white shadow-xs'
                    : 'text-[#566450] hover:text-[#123104]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#E6EFE0] text-[#123104]">
              <CalendarDays className="h-6 w-6" strokeWidth={1.8} />
            </span>
            <h3 className="mt-3 text-base font-bold text-[#11240A]">
              No holidays match your filters
            </h3>
            <p className="mt-1 text-sm text-[#566450]">
              Adjust the month, category, or search term, or add a custom holiday for {selectedYear} BS.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setMonthFilter(0);
                setCategoryFilter('All');
              }}
              className="mt-4 rounded-full bg-[#E6EFE0] px-4 py-1.5 text-xs font-semibold text-[#123104] hover:bg-[#D8E7CE]"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-[#EEF2E9]" data-testid="holidays-list">
            {filtered.map((h) => {
              const bsDate: BsDate = { year: h.bsYear, month: h.bsMonth, day: h.bsDay };
              const ad = bsToAd(bsDate);
              const wd = WEEKDAYS[getWeekdayIndex(ad)];
              const isPublic = h.category === 'Public';

              return (
                <li
                  key={h.id}
                  className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-[#FAFDF8] sm:flex-row sm:items-start sm:justify-between sm:px-6"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-start sm:gap-5">
                    {/* Soft pastel date pill column */}
                    <button
                      type="button"
                      onClick={() => onOpenDate(bsDate)}
                      className={`shrink-0 rounded-2xl px-3.5 py-2 text-left transition-opacity hover:opacity-85 sm:w-44 ${
                        isPublic ? 'bg-[#FDECF0]/90' : 'bg-[#F3E8FA]/80'
                      }`}
                    >
                      <p
                        className={`tabular-nums text-sm font-extrabold ${
                          isPublic ? 'text-[#B21F42]' : 'text-[#5A2D78]'
                        }`}
                      >
                        {formatBsDateFull(bsDate, digitScript)}
                      </p>
                      <p className="tabular-nums mt-0.5 text-[11px] font-medium text-[#566450]">
                        {formatAdDateFull(ad)} · {wd.shortEn}
                      </p>
                    </button>

                    {/* Title & Details */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <h3 className="text-sm font-bold text-[#11240A] sm:text-base">
                          {h.titleEn}
                        </h3>
                        {h.titleNe && (
                          <span className="text-xs font-medium text-[#566450] sm:text-sm">
                            {h.titleNe}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#566450]">
                        <span
                          className={
                            isPublic
                              ? 'font-semibold text-[#C82348]'
                              : 'font-semibold text-[#6B348A]'
                          }
                        >
                          {h.category}
                        </span>
                        {h.isCustom && <span> · Custom</span>}
                        {h.isProjected && <span> · Fixed annual</span>}
                      </p>
                      {h.description && (
                        <p className="mt-1 text-xs leading-relaxed text-[#566450]">
                          {h.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {h.isCustom && (
                    <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-start">
                      <button
                        type="button"
                        onClick={() => onEditHoliday(h)}
                        aria-label={`Edit custom holiday ${h.titleEn}`}
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E3E9DE] bg-white text-[#566450] hover:bg-[#E6EFE0] hover:text-[#123104]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteHoliday(h)}
                        aria-label={`Delete custom holiday ${h.titleEn}`}
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E3E9DE] bg-white text-[#566450] hover:border-[#F5C6D0] hover:bg-[#FDECF0] hover:text-[#C82348]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
