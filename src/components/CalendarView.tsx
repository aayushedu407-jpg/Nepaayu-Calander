import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { memo, useEffect, useMemo } from 'react';
import type {
  AppPreferences,
  BsDate,
  CalendarCellData,
  DayAccentKind,
  DayOffClassification,
  Holiday,
  ResolvedFestivalId,
  UpcomingBirthday,
} from '../types/calendar';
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
import { resolveDayOffClassification } from '../utils/holidayRules';
import { DateDetailPanel } from './DateDetailPanel';
import { FestivalHeaderAccent } from './FestivalDecoration';

interface CalendarViewProps {
  viewYear: number;
  viewMonth: number;
  monthDirection: 'next' | 'prev' | 'none';
  cells: CalendarCellData[];
  selectedDate: BsDate;
  preferences: AppPreferences;
  activeFestival: ResolvedFestivalId;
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
  onAddHoliday: (bs: BsDate) => void;
  onEditHoliday: (holiday: Holiday) => void;
  onDeleteHoliday: (holiday: Holiday) => void;
}

const YEAR_OPTIONS = Array.from(
  { length: BS_MAX_YEAR - BS_MIN_YEAR + 1 },
  (_, i) => BS_MIN_YEAR + i,
);

function getCellSurfaceStyle(
  accentKind: DayAccentKind,
  isCurrentMonth: boolean,
  isToday: boolean,
  isSelected: boolean,
  prefs: AppPreferences,
): string {
  if (!isCurrentMonth) return 'bg-transparent text-[var(--text-faint)]';
  if (isToday) {
    return isSelected
      ? 'bg-[var(--accent-soft)] ring-[1.5px] ring-[var(--accent)]'
      : 'bg-[var(--accent-soft)]/70';
  }
  if (!prefs.enableHolidayStyling) {
    return isSelected
      ? 'bg-[var(--bg-subtle)] ring-[1.5px] ring-[var(--accent)]'
      : 'bg-transparent hover:bg-[var(--bg-subtle)]/70';
  }

  const style = prefs.holidayAccentStyle;
  const selectedRing = isSelected ? ' ring-[1.5px] ring-[var(--accent)]' : '';

  if (style === 'minimal-dot') {
    return `bg-[var(--bg-surface-alt)] hover:bg-[var(--bg-subtle)]${selectedRing}`;
  }

  if (style === 'bordered') {
    switch (accentKind) {
      case 'national':
      case 'weekly-sat':
        return `bg-[var(--bg-surface)] border border-[var(--holiday-border)] hover:bg-[var(--holiday-soft)]${selectedRing}`;
      case 'weekly-sun':
        return `bg-[var(--bg-surface)] border border-[var(--weekly-sun-border)] hover:bg-[var(--weekly-sun-soft)]${selectedRing}`;
      case 'regional':
        return `bg-[var(--bg-surface)] border border-[var(--regional-border)] hover:bg-[var(--regional-soft)]${selectedRing}`;
      case 'personal':
        return `bg-[var(--bg-surface)] border border-[var(--personal-border)] hover:bg-[var(--personal-soft)]${selectedRing}`;
      default:
        return `bg-[var(--bg-surface-alt)] hover:bg-[var(--bg-subtle)]${selectedRing}`;
    }
  }

  // Default: soft-fill (clean, calm tint inspired by OxygenOS / iOS Calendar)
  switch (accentKind) {
    case 'national':
      return `bg-[var(--holiday-soft)]${selectedRing}`;
    case 'weekly-sat':
      return `bg-[var(--holiday-soft)]/75 hover:bg-[var(--holiday-soft)]${selectedRing}`;
    case 'weekly-sun':
      return `bg-[var(--weekly-sun-soft)]/80${selectedRing}`;
    case 'regional':
      return `bg-[var(--regional-soft)]/75${selectedRing}`;
    case 'personal':
      return `bg-[var(--personal-soft)]/75${selectedRing}`;
    default:
      return `bg-transparent hover:bg-[var(--bg-subtle)]/75${selectedRing}`;
  }
}

function getLabelColorClass(accentKind: DayAccentKind): string {
  switch (accentKind) {
    case 'national':
    case 'weekly-sat':
      return 'text-[var(--holiday-ink)]';
    case 'weekly-sun':
      return 'text-[var(--weekly-sun-ink)]';
    case 'regional':
    case 'cultural':
      return 'text-[var(--regional-ink)]';
    case 'personal':
      return 'text-[var(--personal-ink)]';
    default:
      return 'text-[var(--text-muted)]';
  }
}

function getDotColorClass(accentKind: DayAccentKind): string {
  switch (accentKind) {
    case 'national':
    case 'weekly-sat':
      return 'bg-[var(--holiday)]';
    case 'weekly-sun':
      return 'bg-[var(--weekly-sun)]';
    case 'regional':
    case 'cultural':
      return 'bg-[var(--regional)]';
    case 'personal':
      return 'bg-[var(--personal)]';
    default:
      return 'bg-[var(--accent)]';
  }
}

interface CalendarDayCellProps {
  cell: CalendarCellData;
  status: DayOffClassification;
  isSelected: boolean;
  preferences: AppPreferences;
  onSelectDate: (bs: BsDate, openSheet?: boolean) => void;
}

const CalendarDayCell = memo(function CalendarDayCell({
  cell,
  status,
  isSelected,
  preferences,
  onSelectDate,
}: CalendarDayCellProps) {
  const { digitScript } = preferences;
  const hasHoliday = cell.holidays.length > 0;
  const hasBirthday = cell.birthdays.length > 0;
  const showRedNumber =
    cell.isCurrentMonth &&
    preferences.enableHolidayStyling &&
    (status.isNationalHoliday || status.isSaturdayOff);
  const showAmberNumber =
    cell.isCurrentMonth &&
    preferences.enableHolidayStyling &&
    !showRedNumber &&
    status.isSundayGovOff;
  const showRegionalNumber =
    cell.isCurrentMonth &&
    preferences.enableHolidayStyling &&
    !showRedNumber &&
    !showAmberNumber &&
    status.accentKind === 'regional';
  const showPersonalNumber =
    cell.isCurrentMonth &&
    preferences.enableHolidayStyling &&
    !showRedNumber &&
    !showAmberNumber &&
    !showRegionalNumber &&
    status.accentKind === 'personal';

  const holidaySummary = cell.holidays.map((h) => h.titleEn).join(', ');
  const birthdaySummary = cell.birthdays.map((b) => `${b.name}'s birthday`).join(', ');
  const ariaParts = [
    `${cell.bs.day} ${getBsMonthName(cell.bs.month, 'en')} ${cell.bs.year} BS`,
    `${cell.ad.day}/${cell.ad.month}/${cell.ad.year} AD`,
    WEEKDAYS[cell.weekdayIndex].en,
  ];
  if (cell.isToday) ariaParts.push('Today');
  if (status.shortLabel) ariaParts.push(status.shortLabel);
  if (holidaySummary) ariaParts.push(holidaySummary);
  if (birthdaySummary) ariaParts.push(birthdaySummary);

  const surfaceClass = getCellSurfaceStyle(
    status.accentKind,
    cell.isCurrentMonth,
    cell.isToday,
    isSelected,
    preferences,
  );

  const showOffLabel =
    cell.isCurrentMonth &&
    preferences.showDayOffLabel &&
    preferences.enableHolidayStyling &&
    status.shortLabel !== null;

  return (
    <button
      type="button"
      role="gridcell"
      aria-selected={isSelected}
      aria-label={ariaParts.join(', ')}
      onClick={() => onSelectDate(cell.bs, false)}
      className={`pressable group relative flex min-h-[54px] min-w-0 flex-col items-center justify-between overflow-hidden rounded-[14px] px-0.5 py-1.5 text-center focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-0 sm:min-h-[86px] sm:items-stretch sm:rounded-[18px] sm:p-2 sm:text-left ${surfaceClass} ${
        isSelected && cell.isCurrentMonth ? 'animate-cell-pop' : ''
      }`}
    >
      {/* Top row: centered BS day on mobile, BS + AD corner on desktop */}
      <div className="flex w-full min-w-0 flex-col items-center sm:flex-row sm:items-start sm:justify-between sm:gap-0.5">
        <span
          className={`tabular-nums font-display inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-0.5 text-[14px] font-bold leading-none sm:h-8 sm:min-w-8 sm:px-1 sm:text-[17px] ${
            cell.isToday
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
              : isSelected && cell.isCurrentMonth
                ? 'text-[var(--accent-ink)]'
                : !cell.isCurrentMonth
                  ? 'text-[var(--text-faint)]'
                  : showRedNumber
                    ? 'text-[var(--holiday)]'
                    : showAmberNumber
                      ? 'text-[var(--weekly-sun-ink)]'
                      : showRegionalNumber
                        ? 'text-[var(--regional)]'
                        : showPersonalNumber
                          ? 'text-[var(--personal)]'
                          : 'text-[var(--text-ink)]'
          }`}
        >
          {formatDigit(cell.bs.day, digitScript)}
        </span>
        <span
          className={`tabular-nums font-mono shrink-0 text-[9px] leading-none sm:pt-1 sm:text-[10px] ${
            !cell.isCurrentMonth
              ? 'text-[var(--text-faint)]/65'
              : 'text-[var(--text-muted)]'
          }`}
        >
          {cell.ad.day}
        </span>
      </div>

      {/* Bottom row: tiny clean event dots on mobile; full labels + dots on desktop */}
      <div className="mt-0.5 flex w-full min-w-0 flex-col gap-0.5 sm:mt-auto sm:pt-0.5">
        {cell.isCurrentMonth && cell.holidays.length > 0 && (
          <span
            className={`hidden truncate text-[10px] font-semibold leading-tight sm:block ${getLabelColorClass(
              status.accentKind,
            )}`}
          >
            {digitScript === 'ne' && cell.holidays[0].titleNe
              ? cell.holidays[0].titleNe
              : cell.holidays[0].titleEn}
          </span>
        )}

        {cell.isCurrentMonth && cell.birthdays.length > 0 && (
          <span className="hidden truncate text-[10px] font-semibold leading-tight text-[var(--accent-ink)] sm:block">
            {cell.birthdays.length === 1
              ? `B'day: ${cell.birthdays[0].name.split(' ')[0]}`
              : `${cell.birthdays.length} birthdays`}
          </span>
        )}

        <div className="flex h-[7px] w-full min-w-0 items-center justify-center gap-1 sm:h-auto sm:justify-between sm:gap-0.5">
          {showOffLabel ? (
            <span
              className={`hidden whitespace-nowrap text-[8.5px] font-extrabold leading-none tracking-[0.02em] sm:inline ${getLabelColorClass(
                status.accentKind,
              )}`}
            >
              {status.shortLabel}
            </span>
          ) : (
            <span className="hidden sm:inline" />
          )}

          {(hasHoliday || hasBirthday) && cell.isCurrentMonth && (
            <span className="flex shrink-0 items-center gap-[3px]">
              {hasHoliday && (
                <span
                  aria-hidden="true"
                  className={`h-[5px] w-[5px] rounded-full sm:h-1.5 sm:w-1.5 ${getDotColorClass(
                    status.accentKind,
                  )}`}
                />
              )}
              {hasBirthday && (
                <span
                  aria-hidden="true"
                  className="h-[5px] w-[5px] rounded-full bg-[var(--accent)] sm:h-1.5 sm:w-1.5"
                />
              )}
              {cell.holidays.length + cell.birthdays.length > 2 && (
                <span
                  aria-hidden="true"
                  className="h-[4px] w-[4px] rounded-full bg-[var(--text-muted)]"
                />
              )}
            </span>
          )}
        </div>
      </div>
    </button>
  );
});

export function CalendarView({
  viewYear,
  viewMonth,
  monthDirection,
  cells,
  selectedDate,
  preferences,
  activeFestival,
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
  onAddHoliday,
  onEditHoliday,
  onDeleteHoliday,
}: CalendarViewProps) {
  const { digitScript } = preferences;

  const cellEntries = useMemo(
    () =>
      cells.map((cell) => ({
        cell,
        status: resolveDayOffClassification(
          cell.bs,
          cell.weekdayIndex,
          cell.holidays,
          preferences,
        ),
      })),
    [cells, preferences],
  );

  const selectedEntry = useMemo(
    () =>
      cellEntries.find((e) => sameBsDate(e.cell.bs, selectedDate)) ??
      cellEntries.find((e) => e.cell.isToday) ??
      cellEntries.find((e) => e.cell.isCurrentMonth) ??
      cellEntries[0],
    [cellEntries, selectedDate],
  );

  const selectedCell = selectedEntry?.cell;
  const selectedStatus = selectedEntry?.status ?? null;

  const monthName = getBsMonthName(viewMonth, digitScript);
  const yearLabel = formatDigit(viewYear, digitScript);
  const adSpanLabel = useMemo(
    () => getAdSpanLabelForBsMonth(viewYear, viewMonth),
    [viewYear, viewMonth],
  );

  const sundayColIsOff =
    preferences.weeklyProfile === 'government' ||
    (preferences.weeklyProfile === 'custom' && preferences.customSundayOff);
  const saturdayColIsOff =
    preferences.weeklyProfile !== 'custom' || preferences.customSaturdayOff;

  const monthAnimClass =
    monthDirection === 'next'
      ? 'animate-month-next'
      : monthDirection === 'prev'
        ? 'animate-month-prev'
        : '';

  useEffect(() => {
    if (!mobileSheetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobileSheet();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSheetOpen, onCloseMobileSheet]);

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-3.5 px-4 pb-3 pt-2 sm:gap-6 sm:px-6 sm:py-4 lg:grid-cols-[minmax(0,1fr)_356px] lg:items-start">
      {/* Main 7-column BS Calendar Card */}
      <section
        aria-label="Monthly BS calendar"
        className="botanical-card overflow-hidden rounded-[24px]"
      >
        {/* Single compact Month Navigation Toolbar */}
        <div className="relative flex items-center justify-between gap-2 overflow-hidden px-3.5 pb-2.5 pt-3 sm:px-5 sm:pb-3 sm:pt-3.5">
          {preferences.festivalDecorationsEnabled && activeFestival !== 'none' && (
            <div className="pointer-events-none absolute inset-0 opacity-45" aria-hidden="true">
              <FestivalHeaderAccent festival={activeFestival} />
            </div>
          )}

          {/* Compact interactive Month + Year heading (zero duplicate dropdown row) */}
          <div className="relative z-10 min-w-0">
            <h2 className="sr-only">
              {monthName} {yearLabel}
            </h2>
            <div className="flex items-center gap-2">
              <label className="sr-only" htmlFor="calendar-month-select">
                BS Month
              </label>
              <div className="relative inline-flex items-center gap-0.5 rounded-lg px-0.5 py-0.5 transition-colors hover:bg-[var(--bg-subtle)]/70 focus-within:outline-2 focus-within:outline-offset-2">
                <span className="font-display text-[20px] font-extrabold leading-none tracking-tight text-[var(--text-ink)] sm:text-[22px]">
                  {monthName}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                />
                <select
                  id="calendar-month-select"
                  value={viewMonth}
                  onChange={(e) => onChangeMonthYear(viewYear, Number(e.target.value))}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                >
                  {BS_MONTHS.map((m) => (
                    <option key={m.index} value={m.index}>
                      {digitScript === 'ne' ? m.ne : m.en}
                    </option>
                  ))}
                </select>
              </div>

              <label className="sr-only" htmlFor="calendar-year-select">
                BS Year
              </label>
              <div className="relative inline-flex items-center gap-0.5 rounded-lg px-0.5 py-0.5 transition-colors hover:bg-[var(--bg-subtle)]/70 focus-within:outline-2 focus-within:outline-offset-2">
                <span className="tabular-nums font-display text-[20px] font-light leading-none tracking-tight text-[var(--text-muted)] sm:text-[22px]">
                  {yearLabel}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className="h-3 w-3 shrink-0 text-[var(--text-muted)]"
                />
                <select
                  id="calendar-year-select"
                  value={viewYear}
                  onChange={(e) => onChangeMonthYear(Number(e.target.value), viewMonth)}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                >
                  {YEAR_OPTIONS.map((y) => (
                    <option key={y} value={y}>
                      {formatDigit(y, digitScript)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="tabular-nums mt-0.5 pl-0.5 text-[11px] font-medium text-[var(--text-muted)]">
              {adSpanLabel}
            </p>
          </div>

          {/* Prev / Today / Next controls on one crisp row */}
          <div className="relative z-10 flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onPrevMonth}
              disabled={viewYear === BS_MIN_YEAR && viewMonth === 1}
              aria-label="Previous BS month"
              className="pressable flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--accent-ink)] hover:bg-[var(--accent-soft)] disabled:opacity-35 sm:h-9 sm:w-9"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={2.2} />
            </button>
            <button
              type="button"
              onClick={onJumpToday}
              className="pressable h-8 whitespace-nowrap rounded-full bg-[var(--accent-soft)] px-2.5 text-[11px] font-semibold text-[var(--accent-ink)] hover:opacity-90 sm:h-9 sm:px-3.5 sm:text-xs"
            >
              Today
            </button>
            <button
              type="button"
              onClick={onNextMonth}
              disabled={viewYear === BS_MAX_YEAR && viewMonth === 12}
              aria-label="Next BS month"
              className="pressable flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--accent-ink)] hover:bg-[var(--accent-soft)] disabled:opacity-35 sm:h-9 sm:w-9"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={2.2} />
            </button>
          </div>
        </div>

        {/* 7-column Weekday Header */}
        <div
          role="row"
          className="grid grid-cols-7 border-y border-[var(--border-hairline)] bg-[var(--bg-surface-alt)]"
        >
          {WEEKDAYS.map((wd) => {
            const isSatHeader = wd.index === 6 && saturdayColIsOff && preferences.enableHolidayStyling;
            const isSunHeader = wd.index === 0 && sundayColIsOff && preferences.enableHolidayStyling;
            return (
              <div
                key={wd.index}
                role="columnheader"
                className={`py-1.5 text-center text-[11px] font-semibold tracking-wide sm:py-2 sm:text-xs ${
                  isSatHeader
                    ? 'text-[var(--holiday)]'
                    : isSunHeader
                      ? 'text-[var(--weekly-sun)]'
                      : 'text-[var(--text-muted)]'
                }`}
              >
                <span className="hidden sm:inline">
                  {digitScript === 'ne' ? wd.ne : wd.shortEn}
                </span>
                <span className="sm:hidden">
                  {digitScript === 'ne' ? wd.shortNe : wd.shortEn}
                </span>
              </div>
            );
          })}
        </div>

        {/* Calendar Grid Cells with smooth directional glide */}
        <div
          key={`${viewYear}-${viewMonth}`}
          role="grid"
          aria-label={`${monthName} ${yearLabel} dates`}
          data-testid="calendar-grid"
          className={`${monthAnimClass} grid grid-cols-7 gap-1 bg-[var(--bg-surface)] px-2 py-2 sm:gap-1.5 sm:p-2.5`}
        >
          {cellEntries.map(({ cell, status }) => (
            <CalendarDayCell
              key={`${cell.bs.year}-${cell.bs.month}-${cell.bs.day}`}
              cell={cell}
              status={status}
              isSelected={sameBsDate(cell.bs, selectedDate)}
              preferences={preferences}
              onSelectDate={onSelectDate}
            />
          ))}
        </div>

        {/* Clean adaptive legend */}
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-3.5 py-2 text-[10.5px] font-medium text-[var(--text-muted)] sm:px-5 sm:py-2.5 sm:text-xs">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--holiday)]" />
            <span>National / Sat off</span>
          </span>
          {sundayColIsOff && (
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--weekly-sun)]" />
              <span>
                {preferences.weeklyProfile === 'government'
                  ? 'Sun (Govt / Schools)'
                  : 'Sun (Custom off)'}
              </span>
            </span>
          )}
          {preferences.showRegionalHolidays && (
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--regional)]" />
              <span>Regional / Cultural</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--accent)]" />
            <span>Birthday</span>
          </span>
        </div>
      </section>

      {/* Selected Day Agenda */}
      <div className="lg:sticky lg:top-[84px]">
        {selectedCell && selectedStatus && (
          <DateDetailPanel
            cell={selectedCell}
            status={selectedStatus}
            digitScript={digitScript}
            onAddBirthday={onAddBirthday}
            onEditBirthday={onEditBirthday}
            onDeleteBirthday={onDeleteBirthday}
            onAddHoliday={onAddHoliday}
            onEditHoliday={onEditHoliday}
            onDeleteHoliday={onDeleteHoliday}
          />
        )}
      </div>

      {/* Optional mobile modal sheet */}
      {mobileSheetOpen && selectedCell && selectedStatus && (
        <div
          className="animate-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-black/42 p-0 sm:items-center sm:p-4 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Selected date details"
          onClick={onCloseMobileSheet}
        >
          <div
            className="animate-sheet-enter max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-[28px] sm:rounded-[28px]"
            onClick={(e) => e.stopPropagation()}
          >
            <DateDetailPanel
              cell={selectedCell}
              status={selectedStatus}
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
