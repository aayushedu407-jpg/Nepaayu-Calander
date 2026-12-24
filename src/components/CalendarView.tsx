import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect } from 'react';
import type {
  AppPreferences,
  BsDate,
  CalendarCellData,
  DayAccentKind,
  Holiday,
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

interface CalendarViewProps {
  viewYear: number;
  viewMonth: number;
  monthDirection: 'next' | 'prev' | 'none';
  cells: CalendarCellData[];
  selectedDate: BsDate;
  preferences: AppPreferences;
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
      ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]/40'
      : 'bg-[var(--accent-soft)]';
  }
  if (!prefs.enableHolidayStyling) {
    return isSelected
      ? 'bg-[var(--bg-subtle)] ring-1 ring-[var(--accent)]/40'
      : 'bg-[var(--bg-surface-alt)] hover:bg-[var(--bg-subtle)]';
  }

  const style = prefs.holidayAccentStyle;
  const selectedRing = isSelected ? ' ring-1 ring-[var(--accent)]/45' : '';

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

  // Default: soft-fill (restrained, readable tint)
  switch (accentKind) {
    case 'national':
      return `bg-[var(--holiday-soft)] border border-[var(--holiday-border)]${selectedRing}`;
    case 'weekly-sat':
      return `bg-[var(--holiday-soft)] hover:brightness-98${selectedRing}`;
    case 'weekly-sun':
      return `bg-[var(--weekly-sun-soft)]${selectedRing}`;
    case 'regional':
      return `bg-[var(--regional-soft)]${selectedRing}`;
    case 'personal':
      return `bg-[var(--personal-soft)]${selectedRing}`;
    default:
      return `bg-[var(--bg-surface-alt)] hover:bg-[var(--bg-subtle)]${selectedRing}`;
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

export function CalendarView({
  viewYear,
  viewMonth,
  monthDirection,
  cells,
  selectedDate,
  preferences,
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
  const { digitScript } = preferences;

  const selectedCell =
    cells.find((c) => sameBsDate(c.bs, selectedDate)) ??
    cells.find((c) => c.isToday) ??
    cells.find((c) => c.isCurrentMonth) ??
    cells[0];

  const selectedStatus = selectedCell
    ? resolveDayOffClassification(
        selectedCell.bs,
        selectedCell.weekdayIndex,
        selectedCell.holidays,
        preferences,
      )
    : null;

  const monthName = getBsMonthName(viewMonth, digitScript);
  const yearLabel = formatDigit(viewYear, digitScript);
  const adSpanLabel = getAdSpanLabelForBsMonth(viewYear, viewMonth);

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
    <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-4 px-4 py-3 sm:gap-6 sm:px-6 sm:py-5 lg:grid-cols-[minmax(0,1fr)_356px] lg:items-start">
      {/* Main 7-column BS Calendar Card */}
      <section
        aria-label="Monthly BS calendar"
        className="botanical-card overflow-hidden rounded-[26px]"
      >
        {/* Month Navigation Toolbar */}
        <div className="flex flex-col gap-2.5 px-3.5 pb-3 pt-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:pb-3.5 sm:pt-4">
          <div className="flex items-center justify-between gap-2 sm:block">
            <div className="min-w-0">
              <h2 className="tabular-nums font-display text-xl leading-none tracking-tight text-[var(--text-ink)] sm:text-[24px]">
                <span className="font-extrabold">{monthName}</span>{' '}
                <span className="font-light text-[var(--text-muted)]">{yearLabel}</span>
              </h2>
              <p className="tabular-nums mt-1 text-[11px] font-medium text-[var(--text-muted)]">
                {adSpanLabel}
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span>
                  {preferences.weeklyProfile === 'government'
                    ? 'Govt/School · Sat–Sun'
                    : preferences.weeklyProfile === 'standard'
                      ? 'Standard · Sat off'
                      : 'Custom schedule'}
                </span>
              </p>
            </div>

            {/* Compact circular prev/next arrows on mobile */}
            <div className="flex items-center gap-1.5 sm:hidden">
              <button
                type="button"
                onClick={onPrevMonth}
                disabled={viewYear === BS_MIN_YEAR && viewMonth === 1}
                aria-label="Previous BS month"
                className="pressable flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--accent-ink)] disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={2.2} />
              </button>
              <button
                type="button"
                onClick={onNextMonth}
                disabled={viewYear === BS_MAX_YEAR && viewMonth === 12}
                aria-label="Next BS month"
                className="pressable flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--accent-ink)] disabled:opacity-35"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={2.2} />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="calendar-month-select">
              BS Month
            </label>
            <select
              id="calendar-month-select"
              value={viewMonth}
              onChange={(e) => onChangeMonthYear(viewYear, Number(e.target.value))}
              className="h-9 flex-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--text-ink)] sm:flex-none"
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
              className="tabular-nums h-9 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--text-ink)]"
            >
              {YEAR_OPTIONS.map((y) => (
                <option key={y} value={y}>
                  {formatDigit(y, digitScript)}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onPrevMonth}
              disabled={viewYear === BS_MIN_YEAR && viewMonth === 1}
              aria-label="Previous BS month"
              className="pressable hidden h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--accent-ink)] hover:bg-[var(--accent-soft)] disabled:opacity-35 sm:flex"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={2.2} />
            </button>
            <button
              type="button"
              onClick={onJumpToday}
              className="pressable h-9 whitespace-nowrap rounded-full bg-[var(--accent-soft)] px-3.5 text-xs font-semibold text-[var(--accent-ink)] hover:opacity-90"
            >
              Today
            </button>
            <button
              type="button"
              onClick={onNextMonth}
              disabled={viewYear === BS_MAX_YEAR && viewMonth === 12}
              aria-label="Next BS month"
              className="pressable hidden h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--accent-ink)] hover:bg-[var(--accent-soft)] disabled:opacity-35 sm:flex"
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
                className={`py-2 text-center text-[11px] font-semibold tracking-wide sm:text-xs ${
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
          className={`${monthAnimClass} grid grid-cols-7 gap-1 bg-[var(--bg-surface)] p-1.5 sm:gap-1.5 sm:p-2.5`}
        >
          {cells.map((cell) => {
            const isSelected = sameBsDate(cell.bs, selectedDate);
            const status = resolveDayOffClassification(
              cell.bs,
              cell.weekdayIndex,
              cell.holidays,
              preferences,
            );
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
                key={`${cell.bs.year}-${cell.bs.month}-${cell.bs.day}`}
                type="button"
                role="gridcell"
                aria-selected={isSelected}
                aria-label={ariaParts.join(', ')}
                onClick={() => onSelectDate(cell.bs, false)}
                className={`pressable group relative flex min-h-[62px] min-w-0 flex-col overflow-hidden rounded-xl p-1 text-left focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-0 sm:min-h-[88px] sm:rounded-[18px] sm:p-2 ${surfaceClass} ${
                  isSelected && cell.isCurrentMonth ? 'animate-cell-pop' : ''
                }`}
              >
                {/* Top row: BS day + AD corner day */}
                <div className="flex w-full min-w-0 items-start justify-between gap-0.5">
                  <span
                    className={`tabular-nums font-display inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-0.5 text-[13px] font-bold leading-none sm:h-8 sm:min-w-8 sm:px-1 sm:text-[17px] ${
                      cell.isToday
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                        : isSelected && cell.isCurrentMonth
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                          : !cell.isCurrentMonth
                            ? 'text-[var(--text-faint)]'
                            : showRedNumber
                              ? 'text-[var(--holiday)]'
                              : showAmberNumber
                                ? 'text-[var(--weekly-sun)]'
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
                    className={`tabular-nums font-mono shrink-0 pt-0.5 text-[9px] leading-none sm:pt-1 sm:text-[10px] ${
                      !cell.isCurrentMonth
                        ? 'text-[var(--text-faint)]/70'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {cell.ad.day}
                  </span>
                </div>

                {/* Bottom row: DAY OFF label, event title (desktop), and event dots stacked cleanly on mobile */}
                <div className="mt-auto flex w-full min-w-0 flex-col gap-0.5 pt-0.5">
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

                  <div className="flex w-full min-w-0 flex-col-reverse items-start gap-[3px] sm:flex-row sm:items-center sm:justify-between sm:gap-0.5">
                    {showOffLabel ? (
                      <span
                        className={`w-full whitespace-nowrap text-[6.5px] font-extrabold leading-none tracking-[0.01em] sm:w-auto sm:text-[8.5px] sm:tracking-[0.02em] ${getLabelColorClass(
                          status.accentKind,
                        )}`}
                      >
                        {status.shortLabel}
                      </span>
                    ) : (
                      <span className="hidden sm:inline" />
                    )}

                    {(hasHoliday || hasBirthday) && cell.isCurrentMonth && (
                      <span className="flex shrink-0 items-center gap-[3px] pl-0.5 sm:pl-0">
                        {hasHoliday && (
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 rounded-full ${getDotColorClass(
                              status.accentKind,
                            )}`}
                          />
                        )}
                        {hasBirthday && (
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
                          />
                        )}
                        {cell.holidays.length + cell.birthdays.length > 2 && (
                          <span
                            aria-hidden="true"
                            className="h-1 w-1 rounded-full bg-[var(--text-muted)]"
                          />
                        )}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Clean adaptive legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-4 py-2.5 text-[11px] font-medium text-[var(--text-muted)] sm:px-5 sm:text-xs">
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
            onExportBirthdayIcs={onExportBirthdayIcs}
            onAddHoliday={onAddHoliday}
            onEditHoliday={onEditHoliday}
            onDeleteHoliday={onDeleteHoliday}
          />
        )}
      </div>

      {/* Optional mobile modal sheet */}
      {mobileSheetOpen && selectedCell && selectedStatus && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4 lg:hidden"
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
