import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect } from 'react';
import type { BsDate, CalendarCellData, DigitScript, Holiday, UpcomingBirthday } from '../types/calendar';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  BS_MONTHS,
  WEEKDAYS,
  formatDigit,
  getAdSpanLabelForBsMonth,
  getBsMonthName,
  sameBsDate,
} from '../utils/bsCalendar';
import { DateDetailPanel } from './DateDetailPanel';

interface CalendarViewProps {
  viewYear: number;
  viewMonth: number;
  cells: CalendarCellData[];
  selectedDate: BsDate;
  digitScript: DigitScript;
  mobileSheetOpen: boolean;
  onCloseMobileSheet: () => void;
  onSelectDate: (bs: BsDate, openSheet?: boolean) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onChangeMonthYear: (year: number, month: number) => void;
  onJumpToday: () => void;
  onAddBirthday: (bs: BsDate) => void;
  onEditBirthday: (birthday: UpcomingBirthday) => void;
  onDeleteBirthday: (birthday: UpcomingBirthday) => void;
  onExportBirthdayIcs: (birthday: UpcomingBirthday) => void;
  onAddHoliday: (bs: BsDate) => void;
  onEditHoliday: (holiday: Holiday) => void;
  onDeleteHoliday: (holiday: Holiday) => void;
}

const YEAR_OPTIONS = Array.from(
  { length: BS_MAX_YEAR - BS_MIN_YEAR + 1 },
  (_, i) => BS_MIN_YEAR + i,
);

export function CalendarView({
  viewYear,
  viewMonth,
  cells,
  selectedDate,
  digitScript,
  mobileSheetOpen,
  onCloseMobileSheet,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
  onChangeMonthYear,
  onJumpToday,
  onAddBirthday,
  onEditBirthday,
  onDeleteBirthday,
  onExportBirthdayIcs,
  onAddHoliday,
  onEditHoliday,
  onDeleteHoliday,
}: CalendarViewProps) {
  const selectedCell =
    cells.find((c) => sameBsDate(c.bs, selectedDate)) ??
    cells.find((c) => c.isToday) ??
    cells.find((c) => c.isCurrentMonth) ??
    cells[0];

  const monthName = getBsMonthName(viewMonth, digitScript);
  const yearLabel = formatDigit(viewYear, digitScript);
  const adSpanLabel = getAdSpanLabelForBsMonth(viewYear, viewMonth);

  useEffect(() => {
    if (!mobileSheetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobileSheet();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSheetOpen, onCloseMobileSheet]);

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-5 px-4 py-4 sm:gap-6 sm:px-6 sm:py-6 lg:grid-cols-[minmax(0,1fr)_356px] lg:items-start">
      {/* Main 7-column Botanical BS Calendar Card */}
      <section
        aria-label="Monthly BS calendar"
        className="botanical-card overflow-hidden rounded-[26px]"
      >
        {/* Month Navigation Toolbar */}
        <div className="flex flex-col gap-3 px-4 pb-3 pt-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:pb-4 sm:pt-5">
          <div className="flex items-center justify-between gap-3 sm:block">
            <div className="min-w-0">
              <h2 className="tabular-nums font-display text-2xl leading-none tracking-tight text-[#11240A] sm:text-[26px]">
                <span className="font-extrabold">{monthName}</span>{' '}
                <span className="font-light text-[#566450]">{yearLabel}</span>
              </h2>
              <p className="tabular-nums mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-[#F1F5EC] px-2.5 py-0.5 text-[11px] font-medium text-[#566450]">
                <Calendar className="h-3 w-3 text-[#123104]" strokeWidth={2} />
                <span>{adSpanLabel}</span>
              </p>
            </div>

            {/* Compact circular prev/next arrows on mobile */}
            <div className="flex items-center gap-1.5 sm:hidden">
              <button
                type="button"
                onClick={onPrevMonth}
                disabled={viewYear === BS_MIN_YEAR && viewMonth === 1}
                aria-label="Previous BS month"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E3E9DE] bg-white text-[#123104] transition-colors active:scale-95 disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={2.2} />
              </button>
              <button
                type="button"
                onClick={onNextMonth}
                disabled={viewYear === BS_MAX_YEAR && viewMonth === 12}
                aria-label="Next BS month"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E3E9DE] bg-white text-[#123104] transition-colors active:scale-95 disabled:opacity-35"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={2.2} />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Month/Year Pickers */}
            <label className="sr-only" htmlFor="calendar-month-select">
              BS Month
            </label>
            <select
              id="calendar-month-select"
              value={viewMonth}
              onChange={(e) => onChangeMonthYear(viewYear, Number(e.target.value))}
              className="h-9 flex-1 rounded-full border border-[#E3E9DE] bg-[#F4F7F0] px-3.5 text-xs font-semibold text-[#11240A] transition-colors hover:border-[#C7D3BF] sm:flex-none"
            >
              {BS_MONTHS.map((m) => (
                <option key={m.index} value={m.index}>
                  {digitScript === 'ne' ? `${m.ne} (${m.en})` : m.en}
                </option>
              ))}
            </select>

            <label className="sr-only" htmlFor="calendar-year-select">
              BS Year
            </label>
            <select
              id="calendar-year-select"
              value={viewYear}
              onChange={(e) => onChangeMonthYear(Number(e.target.value), viewMonth)}
              className="tabular-nums h-9 rounded-full border border-[#E3E9DE] bg-[#F4F7F0] px-3.5 text-xs font-semibold text-[#11240A] transition-colors hover:border-[#C7D3BF]"
            >
              {YEAR_OPTIONS.map((y) => (
                <option key={y} value={y}>
                  {formatDigit(y, digitScript)}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onPrevMonth}
                disabled={viewYear === BS_MIN_YEAR && viewMonth === 1}
                aria-label="Previous BS month"
                className="hidden h-9 w-9 items-center justify-center rounded-full border border-[#E3E9DE] bg-white text-[#123104] transition-colors hover:bg-[#ECF2E6] disabled:cursor-not-allowed disabled:opacity-35 sm:flex"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={2.2} />
              </button>
              <button
                type="button"
                onClick={onJumpToday}
                className="h-9 whitespace-nowrap rounded-full bg-[#E6EFE0] px-3.5 text-xs font-semibold text-[#123104] transition-colors hover:bg-[#D8E7CE]"
              >
                Today
              </button>
              <button
                type="button"
                onClick={onNextMonth}
                disabled={viewYear === BS_MAX_YEAR && viewMonth === 12}
                aria-label="Next BS month"
                className="hidden h-9 w-9 items-center justify-center rounded-full border border-[#E3E9DE] bg-white text-[#123104] transition-colors hover:bg-[#ECF2E6] disabled:cursor-not-allowed disabled:opacity-35 sm:flex"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={2.2} />
              </button>
            </div>
          </div>
        </div>

        {/* 7-column Weekday Header */}
        <div
          role="row"
          className="grid grid-cols-7 border-y border-[#E9EEE4] bg-[#FAFDF8]"
        >
          {WEEKDAYS.map((wd) => (
            <div
              key={wd.index}
              role="columnheader"
              className={`py-2.5 text-center text-[11px] font-semibold tracking-wide sm:text-xs ${
                wd.index === 6 ? 'text-[#C82348]' : 'text-[#566450]'
              }`}
            >
              <span className="hidden sm:inline">
                {digitScript === 'ne' ? wd.ne : wd.shortEn}
              </span>
              <span className="sm:hidden">
                {digitScript === 'ne' ? wd.shortNe : wd.shortEn}
              </span>
            </div>
          ))}
        </div>

        {/* Calendar Grid Cells */}
        <div
          role="grid"
          aria-label={`${monthName} ${yearLabel} dates`}
          data-testid="calendar-grid"
          className="grid grid-cols-7 gap-0.5 bg-white p-1.5 sm:gap-1.5 sm:p-3"
        >
          {cells.map((cell) => {
            const isSelected = sameBsDate(cell.bs, selectedDate);
            const isRed = cell.isCurrentMonth && (cell.isSaturday || cell.isPublicHoliday);
            const hasHoliday = cell.holidays.length > 0;
            const hasPublic = cell.isPublicHoliday;
            const hasBirthday = cell.birthdays.length > 0;

            const holidaySummary = cell.holidays.map((h) => h.titleEn).join(', ');
            const birthdaySummary = cell.birthdays.map((b) => `${b.name}'s birthday`).join(', ');
            const ariaParts = [
              `${cell.bs.day} ${getBsMonthName(cell.bs.month, 'en')} ${cell.bs.year} BS`,
              `${cell.ad.day}/${cell.ad.month}/${cell.ad.year} AD`,
              WEEKDAYS[cell.weekdayIndex].en,
            ];
            if (cell.isToday) ariaParts.push('Today');
            if (holidaySummary) ariaParts.push(holidaySummary);
            if (birthdaySummary) ariaParts.push(birthdaySummary);

            const isHighlighted = cell.isToday || isSelected;

            return (
              <button
                key={`${cell.bs.year}-${cell.bs.month}-${cell.bs.day}`}
                type="button"
                role="gridcell"
                aria-selected={isSelected}
                aria-label={ariaParts.join(', ')}
                onClick={() => onSelectDate(cell.bs, false)}
                className={`group relative flex min-h-[56px] min-w-0 flex-col overflow-hidden rounded-xl p-1 text-left transition-all duration-150 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-0 active:scale-95 sm:min-h-[88px] sm:rounded-[18px] sm:p-2 ${
                  !cell.isCurrentMonth
                    ? 'bg-transparent text-[#A8B2A2]'
                    : cell.isToday
                      ? 'bg-[#E6EFE0]/85 hover:bg-[#DCE9D4]'
                      : isSelected
                        ? 'bg-[#F0F5EC] ring-1 ring-[#123104]/30'
                        : cell.isPublicHoliday
                          ? 'bg-[#FDECF0]/55 hover:bg-[#FDECF0]'
                          : 'bg-[#FAFBF9] hover:bg-[#EFF4E9]'
                }`}
              >
                {/* Top row: BS primary day circle + AD corner day */}
                <div className="flex w-full min-w-0 items-start justify-between gap-0.5">
                  <span
                    className={`tabular-nums font-display inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-0.5 text-[13px] font-bold leading-none sm:h-8 sm:min-w-8 sm:px-1 sm:text-[17px] ${
                      cell.isToday
                        ? 'bg-[#123104] text-white shadow-[0_3px_10px_rgba(18,49,4,0.28)]'
                        : isSelected && cell.isCurrentMonth
                          ? 'bg-[#123104]/12 text-[#123104]'
                          : !cell.isCurrentMonth
                            ? 'text-[#B2BBA9]'
                            : isRed
                              ? 'text-[#C82348]'
                              : 'text-[#11240A]'
                    }`}
                  >
                    {formatDigit(cell.bs.day, digitScript)}
                  </span>
                  <span
                    className={`tabular-nums font-mono shrink-0 pt-0.5 text-[9px] leading-none sm:pt-1 sm:text-[10px] ${
                      !cell.isCurrentMonth
                        ? 'text-[#C0C8B8]'
                        : isHighlighted
                          ? 'font-medium text-[#123104]/70'
                          : 'text-[#6A7863]'
                    }`}
                  >
                    {cell.ad.day}
                  </span>
                </div>

                {/* Bottom row: holiday text (desktop) + soft pastel indicator dots */}
                <div className="mt-auto flex w-full flex-col gap-0.5 pt-1">
                  {cell.isCurrentMonth && cell.holidays.length > 0 && (
                    <span
                      className={`hidden truncate text-[10px] font-medium leading-tight sm:block ${
                        hasPublic ? 'text-[#C82348]' : 'text-[#5A3474]'
                      }`}
                    >
                      {digitScript === 'ne' && cell.holidays[0].titleNe
                        ? cell.holidays[0].titleNe
                        : cell.holidays[0].titleEn}
                    </span>
                  )}

                  {cell.isCurrentMonth && cell.birthdays.length > 0 && (
                    <span className="hidden truncate text-[10px] font-semibold leading-tight text-[#123104] sm:block">
                      {cell.birthdays.length === 1
                        ? `B'day: ${cell.birthdays[0].name.split(' ')[0]}`
                        : `${cell.birthdays.length} birthdays`}
                    </span>
                  )}

                  {(hasHoliday || hasBirthday) && cell.isCurrentMonth && (
                    <div className="flex items-center justify-start gap-1 pl-1">
                      {hasHoliday && (
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${
                            hasPublic ? 'bg-[#C82348]' : 'bg-[#8B52AD]'
                          }`}
                        />
                      )}
                      {hasBirthday && (
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 rounded-full bg-[#123104]"
                        />
                      )}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Quiet legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#E9EEE4] bg-[#FAFDF8] px-4 py-3 text-[11px] font-medium text-[#566450] sm:px-6 sm:text-xs">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#C82348]" />
            <span>Public / Saturday</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#8B52AD]" />
            <span>Cultural / Optional</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#123104]" />
            <span>Saved birthday</span>
          </span>
        </div>
      </section>

      {/* Selected Day Agenda Card: inline below calendar on Redmi Note 12 4G, sticky sidebar on desktop */}
      <div className="lg:sticky lg:top-[84px]">
        {selectedCell && (
          <DateDetailPanel
            cell={selectedCell}
            digitScript={digitScript}
            onAddBirthday={onAddBirthday}
            onEditBirthday={onEditBirthday}
            onDeleteBirthday={onDeleteBirthday}
            onExportBirthdayIcs={onExportBirthdayIcs}
            onAddHoliday={onAddHoliday}
            onEditHoliday={onEditHoliday}
            onDeleteHoliday={onDeleteHoliday}
          />
        )}
      </div>

      {/* Optional mobile modal sheet (kept for explicit programmatic opens) */}
      {mobileSheetOpen && selectedCell && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#11240A]/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Selected date details"
          onClick={onCloseMobileSheet}
        >
          <div
            className="animate-modal-enter max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-[28px] sm:rounded-[28px]"
            onClick={(e) => e.stopPropagation()}
          >
            <DateDetailPanel
              cell={selectedCell}
              digitScript={digitScript}
              onAddBirthday={(bs) => {
                onCloseMobileSheet();
                onAddBirthday(bs);
              }}
              onEditBirthday={(b) => {
                onCloseMobileSheet();
                onEditBirthday(b);
              }}
              onDeleteBirthday={onDeleteBirthday}
              onExportBirthdayIcs={onExportBirthdayIcs}
              onAddHoliday={(bs) => {
                onCloseMobileSheet();
                onAddHoliday(bs);
              }}
              onEditHoliday={(h) => {
                onCloseMobileSheet();
                onEditHoliday(h);
              }}
              onDeleteHoliday={onDeleteHoliday}
              onClose={onCloseMobileSheet}
            />
          </div>
        </div>
      )}
    </div>
  );
}
