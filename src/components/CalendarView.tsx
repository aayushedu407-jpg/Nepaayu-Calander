import { CalendarDays, ChevronLeft, ChevronRight, Info, List, Rows3, Settings } from 'lucide-react';
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  getMergedHolidaysForYear,
  hasCuratedHolidaysForYear,
} from '../data/nepalHolidays';
import type {
  AppPreferences,
  BsDate,
  CalendarCellData,
  CustomReminder,
  DayAccentKind,
  DayOffClassification,
  DigitScript,
  Holiday,
  ResolvedFestivalId,
  UpcomingBirthday,
  UpcomingReminder,
} from '../types/calendar';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  WEEKDAYS,
  buildMonthGrid,
  daysInBsMonth,
  formatAdDateShort,
  formatAdIso,
  formatBsDateFull,
  formatDigit,
  getAdSpanLabelForBsMonth,
  getBsMonthName,
  getOrderedWeekdays,
  sameBsDate,
  shiftBsMonth,
} from '../utils/bsCalendar';
import {
  resolveCalendarGridKeyAction,
} from '../utils/accessibility';
import {
  capCellMarkers,
  getStandardGridSpacerCount,
  isViewingTodayMonth,
  resolveLayoutSwitchDirection,
} from '../utils/calendarCellLayout';
import {
  buildMonthAgendaDays,
  buildWeekDayEntries,
  shiftBsByDays,
  type AgendaFilterMode,
  type CalendarLayoutView,
} from '../utils/calendarViews';
import {
  SHEET_DISMISS_DISTANCE_PX,
  resolveSheetDragOffset,
  shouldDismissSheetDrag,
} from '../utils/dateSheet';
import { resolveDayOffClassification } from '../utils/holidayRules';
import { triggerHapticSelection } from '../utils/haptics';
import {
  MOTION_DURATION_MS,
  MOTION_EASING,
  prefersReducedMotion,
  useOverlayPresence,
} from '../utils/motion';
import {
  formatTithiShort,
  formatTithiSummary,
  getPanchangaForDate,
  getSpecialLunarBadgeLabel,
  type SpecialLunarBadge,
} from '../utils/panchanga';
import {
  buildReminderDayMapForMonth,
  doesReminderAppearOnBsDate,
  formatReminderTime,
} from '../utils/reminders';
import {
  applyBoundaryResistance,
  lockSwipeAxis,
  resolveSwipeDecision,
  type SwipeAxis,
  type SwipeDirection,
} from '../utils/swipe';
import type { UpcomingDashboardData } from '../utils/upcomingDashboard';
import { CalendarLegendSheet } from './CalendarLegendSheet';
import { DateDetailPanel } from './DateDetailPanel';
import { ChristmasHeaderBanner, FestivalHeaderAccent } from './FestivalDecoration';
import { MoonPhaseIcon } from './MoonPhaseIcon';
import { ShareCardModal } from './ShareCardModal';
import { UpcomingDashboard } from './UpcomingDashboard';

interface CalendarViewProps {
  viewYear: number;
  viewMonth: number;
  monthDirection: 'next' | 'prev' | 'none';
  enteredFromYearly?: boolean;
  cells: CalendarCellData[];
  todayBs: BsDate;
  todayAd: { year: number; month: number; day: number };
  todayWeekdayIndex: number;
  todayHolidays: Holiday[];
  selectedDate: BsDate;
  preferences: AppPreferences;
  isDarkTheme?: boolean;
  activeFestival: ResolvedFestivalId;
  customHolidays: Holiday[];
  upcomingBirthdays: UpcomingBirthday[];
  upcomingReminders: UpcomingReminder[];
  upcomingDashboard: UpcomingDashboardData;
  mobileSheetOpen: boolean;
  onCloseMobileSheet: () => void;
  onCloseMobileSheetSilent?: () => void;
  onChangeDigitScript: (script: DigitScript) => void;
  onShowToast?: (text: string, tone?: 'success' | 'info' | 'warning' | 'error') => void;
  onSelectDate: (bs: BsDate, openSheet?: boolean) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onOpenMonthPicker: () => void;
  onOpenYearPicker: () => void;
  onOpenYearlyOverview: () => void;
  onOpenAlerts: () => void;
  onOpenPersonalizationSettings: () => void;
  onJumpToday: () => void;
  onAddBirthday: (bs: BsDate) => void;
  onEditBirthday: (birthday: UpcomingBirthday) => void;
  onDeleteBirthday: (birthday: UpcomingBirthday) => void;
  onOpenBirthdayProfile?: (birthday: UpcomingBirthday) => void;
  onAddReminder: (bs: BsDate) => void;
  onEditReminder: (reminder: CustomReminder) => void;
  onDeleteReminder: (reminder: CustomReminder) => void;
  onToggleReminderComplete: (reminder: CustomReminder) => void;
  onSnoozeReminder: (reminder: CustomReminder, minutes: number) => void;
  onAddHoliday: (bs: BsDate) => void;
  onEditHoliday: (holiday: Holiday) => void;
  onDeleteHoliday: (holiday: Holiday) => void;
}

const SLIDE_DURATION_MS = MOTION_DURATION_MS.monthSlide;
const SNAP_BACK_DURATION_MS = MOTION_DURATION_MS.monthSnap;

type CalendarGridPreferences = Pick<
  AppPreferences,
  | 'digitScript'
  | 'dateDisplayMode'
  | 'enableHolidayStyling'
  | 'showDayOffLabel'
  | 'holidayAccentStyle'
  | 'weeklyProfile'
  | 'customSaturdayOff'
  | 'customSundayOff'
  | 'showRegionalHolidays'
>;

function makeBsKey(bs: BsDate): string {
  return `${bs.year}-${bs.month}-${bs.day}`;
}

function getCellSurfaceStyle(
  accentKind: DayAccentKind,
  isCurrentMonth: boolean,
  isToday: boolean,
  isSelected: boolean,
  prefs: CalendarGridPreferences,
): string {
  if (isToday) {
    return isSelected
      ? 'cal-day-tile--today ring-2 ring-[#f9d8cc]/80 ring-offset-1 ring-offset-[#800e13]'
      : 'cal-day-tile--today';
  }
  if (!isCurrentMonth) {
    return isSelected
      ? 'cal-day-tile--selected text-[var(--accent-ink)]'
      : 'cal-day-tile--adjacent text-[var(--text-faint)]';
  }
  if (isSelected) {
    return 'cal-day-tile--selected';
  }
  if (!prefs.enableHolidayStyling) {
    return 'cal-day-tile';
  }

  switch (accentKind) {
    case 'national':
      return 'cal-day-tile';
    case 'weekly-sat':
      return 'cal-day-tile';
    case 'weekly-sun':
      return 'cal-day-tile';
    case 'regional':
      return 'cal-day-tile';
    case 'cultural':
      return 'cal-day-tile';
    case 'personal':
      return 'cal-day-tile';
    default:
      return 'cal-day-tile';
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
      return 'text-[var(--regional-ink)]';
    case 'cultural':
      return 'text-[var(--cultural-ink)]';
    case 'personal':
      return 'text-[var(--personal-ink)]';
    default:
      return 'text-[var(--text-muted)]';
  }
}

function HolidayShapeMarker({
  accentKind,
  size = 'cell',
  onDark = false,
}: {
  accentKind: DayAccentKind;
  size?: 'cell' | 'legend';
  onDark?: boolean;
}) {
  const isLegend = size === 'legend';
  if (onDark) {
    return (
      <span
        aria-hidden="true"
        className="h-[6px] w-[6px] rounded-full bg-white"
      />
    );
  }
  switch (accentKind) {
    case 'weekly-sun':
      return (
        <span
          aria-hidden="true"
          className={`${isLegend ? 'h-2.5 w-2.5' : 'h-[6px] w-[6px]'} rounded-full bg-[var(--weekly-sun)]`}
        />
      );
    case 'regional':
      return (
        <span
          aria-hidden="true"
          className={`${isLegend ? 'h-2.5 w-2.5' : 'h-[7px] w-[7px]'} rounded-full border-[1.7px] border-[var(--regional)]`}
        />
      );
    case 'cultural':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 10 10"
          className={`${isLegend ? 'h-2.5 w-2.5' : 'h-[8px] w-[8px]'} shrink-0 text-[var(--cultural)]`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        >
          <path d="M5 1.2v7.6M1.2 5h7.6" />
        </svg>
      );
    case 'personal':
      return (
        <span
          aria-hidden="true"
          className={`${isLegend ? 'h-2 w-2' : 'h-[6px] w-[6px]'} rotate-45 rounded-[1px] bg-[var(--personal)]`}
        />
      );
    case 'national':
    case 'weekly-sat':
    default:
      return (
        <span
          aria-hidden="true"
          className={`${isLegend ? 'h-2.5 w-2.5' : 'h-[6.5px] w-[6.5px]'} rounded-full bg-[var(--holiday)]`}
        />
      );
  }
}

function BirthdayTriangleMarker({
  size = 'cell',
  onDark = false,
}: {
  size?: 'cell' | 'legend';
  onDark?: boolean;
}) {
  const dim = size === 'legend' ? 'h-2.5 w-2.5' : 'h-[7.5px] w-[7.5px]';
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 10 10"
      className={`${dim} shrink-0 ${onDark ? 'fill-white' : 'fill-[var(--birthday)]'}`}
    >
      <path d="M5 1.2 9.2 8.8H.8Z" />
    </svg>
  );
}

function LunarSpecialMarker({
  badge,
  size = 'cell',
  onDark = false,
}: {
  badge: Exclude<SpecialLunarBadge, null>;
  size?: 'cell' | 'legend';
  onDark?: boolean;
}) {
  const dim = size === 'legend' ? 'h-2.5 w-2.5' : 'h-[7.5px] w-[7.5px]';
  if (badge === 'purnima') {
    return (
      <svg aria-hidden="true" viewBox="0 0 10 10" className={`${dim} shrink-0`}>
        <circle cx="5" cy="5" r="3.9" className={onDark ? 'fill-white' : 'fill-[var(--weekly-sun)]'} />
      </svg>
    );
  }
  if (badge === 'amavasya') {
    return (
      <svg aria-hidden="true" viewBox="0 0 10 10" className={`${dim} shrink-0`}>
        <circle
          cx="5"
          cy="5"
          r="3.4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          className={onDark ? 'text-white' : 'text-[var(--regional)]'}
        />
      </svg>
    );
  }
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 10 10"
      className={`${dim} shrink-0 ${onDark ? 'text-white' : 'text-[var(--cultural)]'}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
    >
      <path d="M5 1.2v7.6M1.2 5h7.6" />
    </svg>
  );
}

interface CalendarDayCellProps {
  cell: CalendarCellData;
  status: DayOffClassification;
  remindersCount: number;
  isSelected: boolean;
  isTabStop: boolean;
  preferences: CalendarGridPreferences;
  isGhostPanel?: boolean;
  onSelectDate: (bs: BsDate, openSheet?: boolean) => void;
  onGridKeyDown?: (e: ReactKeyboardEvent<HTMLButtonElement>, cellKey: string) => void;
  cellKey?: string;
}

const NEUTRAL_SPACER_STATUS: DayOffClassification = {
  isSaturdayOff: false,
  isSundayGovOff: false,
  isSundayRuleEligible: false,
  isNationalHoliday: false,
  isRegionalHoliday: false,
  isCulturalObservance: false,
  isPersonalHoliday: false,
  isDayOff: false,
  accentKind: 'none',
  shortLabel: null,
  reasonText: null,
};

const CalendarDayCell = memo(function CalendarDayCell({
  cell,
  status,
  remindersCount,
  isSelected,
  isTabStop,
  preferences,
  isGhostPanel = false,
  onSelectDate,
  onGridKeyDown,
  cellKey,
}: CalendarDayCellProps) {
  if (cell.isOutOfRange) {
    return (
      <div
        aria-hidden="true"
        className="min-h-[52px] sm:min-h-[62px]"
      />
    );
  }

  const { digitScript, dateDisplayMode } = preferences;
  const hasHoliday = cell.holidays.length > 0;
  const hasBirthday = cell.birthdays.length > 0;
  const hasReminder = remindersCount > 0;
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
  const showCulturalNumber =
    cell.isCurrentMonth &&
    preferences.enableHolidayStyling &&
    !showRedNumber &&
    !showAmberNumber &&
    !showRegionalNumber &&
    status.accentKind === 'cultural';
  const showPersonalNumber =
    cell.isCurrentMonth &&
    preferences.enableHolidayStyling &&
    !showRedNumber &&
    !showAmberNumber &&
    !showRegionalNumber &&
    !showCulturalNumber &&
    status.accentKind === 'personal';

  const panchanga = getPanchangaForDate(cell.ad, cell.bs);
  const specialLunarBadge = cell.isCurrentMonth ? panchanga.specialBadge : null;

  const cappedMarkers = capCellMarkers(
    {
      hasHoliday,
      holidayAccentKind: status.accentKind,
      hasBirthday,
      specialLunarBadge,
      hasReminder,
    },
    3,
  );

  const holidaySummary = cell.holidays
    .map((h) => (digitScript === 'ne' && h.titleNe ? h.titleNe : h.titleEn))
    .join(', ');
  const birthdaySummary = cell.birthdays.map((b) => `${b.name}'s birthday`).join(', ');
  const ariaParts = [
    `${cell.bs.day} ${getBsMonthName(cell.bs.month, 'en')} ${cell.bs.year} BS`,
    `${cell.ad.day}/${cell.ad.month}/${cell.ad.year} AD`,
    WEEKDAYS[cell.weekdayIndex].en,
    formatTithiShort(panchanga, 'en'),
  ];
  if (cell.isToday) ariaParts.push('Today');
  if (status.shortLabel) ariaParts.push(status.shortLabel);
  if (holidaySummary) ariaParts.push(holidaySummary);
  if (birthdaySummary) ariaParts.push(birthdaySummary);
  if (isSelected) ariaParts.push('Selected');
  if (hasReminder) ariaParts.push(`${remindersCount} reminder${remindersCount === 1 ? '' : 's'}`);

  const surfaceClass = getCellSurfaceStyle(
    status.accentKind,
    cell.isCurrentMonth,
    cell.isToday,
    isSelected,
    preferences,
  );

  const primaryDayText =
    dateDisplayMode === 'ad-only'
      ? String(cell.ad.day)
      : formatDigit(cell.bs.day, digitScript);

  const secondaryDayText =
    dateDisplayMode === 'bs-only'
      ? null
      : dateDisplayMode === 'ad-only'
        ? formatDigit(cell.bs.day, digitScript)
        : String(cell.ad.day);

  const primaryColorClass = cell.isToday
    ? 'text-white'
    : isSelected
      ? 'text-[var(--accent-ink)]'
      : !cell.isCurrentMonth
        ? 'text-[var(--text-ink)]/65'
        : showRedNumber
          ? 'text-[var(--holiday)]'
          : showAmberNumber
            ? 'text-[var(--weekly-sun-ink)]'
            : showRegionalNumber
              ? 'text-[var(--regional)]'
              : showCulturalNumber
                ? 'text-[var(--cultural)]'
                : showPersonalNumber
                  ? 'text-[var(--personal)]'
                  : 'text-[var(--text-ink)]';

  const cellInner = (
    <>
      <span
        className={`tabular-nums font-display text-[18px] font-bold leading-none transition-colors sm:text-[20px] ${primaryColorClass}`}
      >
        {primaryDayText}
      </span>

      {/* Subtle maroon underline bar matching reference on Selected day */}
      {isSelected && !cell.isToday && (
        <span
          aria-hidden="true"
          className="mt-[2px] h-[2px] w-4 rounded-full bg-[var(--accent)]"
        />
      )}

      {secondaryDayText !== null && (
        <span
          className={`tabular-nums mt-[2px] text-[10.5px] font-medium leading-none sm:text-[11.5px] ${
            cell.isToday
              ? 'text-white/95'
              : isSelected
                ? 'text-[var(--accent-ink)]/90'
                : !cell.isCurrentMonth
                  ? 'text-[var(--text-muted)]/65'
                  : 'text-[var(--text-muted)]'
          }`}
        >
          {secondaryDayText}
        </span>
      )}

      <div className="mt-[4px] flex h-[9px] w-full items-center justify-center gap-[3.5px]">
        {cappedMarkers.totalCount > 0 ? (
          <span
            className={`flex shrink-0 items-center gap-[3.5px] ${
              cell.isCurrentMonth ? '' : 'opacity-55'
            }`}
          >
            {cappedMarkers.visible.map((m) => {
              if (m.kind === 'holiday') {
                return (
                  <HolidayShapeMarker
                    key="m-holiday"
                    accentKind={m.accentKind ?? status.accentKind}
                    onDark={cell.isToday}
                  />
                );
              }
              if (m.kind === 'birthday') {
                return <BirthdayTriangleMarker key="m-birthday" onDark={cell.isToday} />;
              }
              if (m.kind === 'lunar' && m.lunarBadge) {
                return (
                  <LunarSpecialMarker
                    key="m-lunar"
                    badge={m.lunarBadge}
                    onDark={cell.isToday}
                  />
                );
              }
              return (
                <span
                  key="m-reminder"
                  aria-hidden="true"
                  className={`h-[6px] w-[6px] rounded-full ${
                    cell.isToday ? 'bg-white' : 'bg-[var(--weekly-sun)]'
                  }`}
                />
              );
            })}
            {cappedMarkers.overflowCount > 0 && (
              <span
                aria-hidden="true"
                className={`tabular-nums text-[8.5px] font-bold leading-none ${
                  cell.isToday ? 'text-white/90' : 'text-[var(--text-muted)]'
                }`}
              >
                +{formatDigit(cappedMarkers.overflowCount, digitScript)}
              </span>
            )}
          </span>
        ) : cell.isToday ? (
          <span aria-hidden="true" className="h-[5px] w-[5px] rounded-full bg-white/90" />
        ) : null}
      </div>
    </>
  );

  if (isGhostPanel) {
    return (
      <div
        aria-hidden="true"
        className={`relative flex min-h-[52px] min-w-0 flex-col items-center justify-center overflow-hidden rounded-[12px] px-0.5 py-1 text-center sm:min-h-[62px] sm:rounded-[15px] sm:py-1.5 ${surfaceClass}`}
      >
        {cellInner}
      </div>
    );
  }

  return (
    <button
      type="button"
      data-cell-key={cellKey}
      role="gridcell"
      tabIndex={isTabStop ? 0 : -1}
      aria-current={cell.isToday ? 'date' : undefined}
      aria-selected={isSelected}
      aria-label={ariaParts.join(', ')}
      onClick={() => onSelectDate(cell.bs, true)}
      onKeyDown={!onGridKeyDown || !cellKey ? undefined : (e) => onGridKeyDown(e, cellKey)}
      className={`pressable group relative flex min-h-[52px] min-w-0 flex-col items-center justify-center overflow-hidden rounded-[12px] px-0.5 py-1 text-center focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-0 sm:min-h-[62px] sm:rounded-[15px] sm:py-1.5 ${surfaceClass} ${
        isSelected ? 'animate-cell-pop' : ''
      }`}
    >
      {cellInner}
    </button>
  );
});

interface CalendarCellEntry {
  cell: CalendarCellData;
  status: DayOffClassification;
  remindersCount: number;
}

interface CalendarMonthGridPanelProps {
  entries: CalendarCellEntry[];
  selectedDate: BsDate | null;
  preferences: CalendarGridPreferences;
  isGhostPanel?: boolean;
  ariaLabel?: string;
  keyPrefix?: string;
  pendingKeyboardEdgeRef?: MutableRefObject<'start' | 'end' | null>;
  onSelectDate: (bs: BsDate, openSheet?: boolean) => void;
  onNavigateMonth?: (direction: 'prev' | 'next', focusEdge: 'start' | 'end') => void;
}

const CalendarMonthGridPanel = memo(function CalendarMonthGridPanel({
  entries,
  selectedDate,
  preferences,
  isGhostPanel = false,
  ariaLabel,
  keyPrefix = '',
  pendingKeyboardEdgeRef,
  onSelectDate,
  onNavigateMonth,
}: CalendarMonthGridPanelProps) {
  const gridRef = useRef<HTMLDivElement | null>(null);

  const validKeys = useMemo(
    () =>
      isGhostPanel
        ? []
        : entries
            .filter(({ cell }) => !cell.isOutOfRange)
            .map(({ cell }) => `${keyPrefix}${makeBsKey(cell.bs)}`),
    [entries, isGhostPanel, keyPrefix],
  );

  const currentMonthKeys = useMemo(
    () =>
      isGhostPanel
        ? []
        : entries
            .filter(({ cell }) => !cell.isOutOfRange && cell.isCurrentMonth)
            .map(({ cell }) => `${keyPrefix}${makeBsKey(cell.bs)}`),
    [entries, isGhostPanel, keyPrefix],
  );

  const tabStopKey = useMemo(() => {
    if (isGhostPanel || validKeys.length === 0) return '';
    if (selectedDate) {
      const selKey = `${keyPrefix}${makeBsKey(selectedDate)}`;
      if (validKeys.includes(selKey)) return selKey;
    }
    const todayEntry = entries.find(({ cell }) => !cell.isOutOfRange && cell.isToday);
    if (todayEntry) return `${keyPrefix}${makeBsKey(todayEntry.cell.bs)}`;
    const firstCurrent = entries.find(({ cell }) => !cell.isOutOfRange && cell.isCurrentMonth);
    return firstCurrent ? `${keyPrefix}${makeBsKey(firstCurrent.cell.bs)}` : validKeys[0];
  }, [entries, isGhostPanel, keyPrefix, selectedDate, validKeys]);

  useEffect(() => {
    if (isGhostPanel || !pendingKeyboardEdgeRef?.current || currentMonthKeys.length === 0) return;
    const edge = pendingKeyboardEdgeRef.current;
    pendingKeyboardEdgeRef.current = null;
    const targetKey =
      edge === 'end' ? currentMonthKeys[currentMonthKeys.length - 1] : currentMonthKeys[0];
    const targetEl = gridRef.current?.querySelector<HTMLButtonElement>(
      `button[data-cell-key="${targetKey}"]`,
    );
    targetEl?.focus({ preventScroll: true });
  }, [currentMonthKeys, isGhostPanel, pendingKeyboardEdgeRef]);

  const handleGridKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLButtonElement>, cellKey: string) => {
      const currentIndex = validKeys.indexOf(cellKey);
      if (currentIndex < 0) return;
      const action = resolveCalendarGridKeyAction({
        key: e.key,
        currentIndex,
        totalCells: validKeys.length,
      });
      if (action.type === 'none') return;
      e.preventDefault();
      if (action.type === 'move') {
        const targetKey = validKeys[action.index];
        const targetEl = gridRef.current?.querySelector<HTMLButtonElement>(
          `button[data-cell-key="${targetKey}"]`,
        );
        targetEl?.focus();
      } else if (action.type === 'prev-month') {
        onNavigateMonth?.('prev', 'end');
      } else if (action.type === 'next-month') {
        onNavigateMonth?.('next', 'start');
      }
    },
    [onNavigateMonth, validKeys],
  );

  const trailingSpacerCount = getStandardGridSpacerCount(entries.length, 5);

  return (
    <div
      ref={gridRef}
      role={isGhostPanel ? undefined : 'grid'}
      aria-hidden={isGhostPanel || undefined}
      aria-label={isGhostPanel ? undefined : ariaLabel}
      data-testid={isGhostPanel ? undefined : 'calendar-grid'}
      className="grid w-1/3 shrink-0 grid-cols-7 gap-[4px] px-3 pb-1 pt-1.5 sm:gap-[6px] sm:px-5 sm:pb-1.5 sm:pt-2"
    >
      {entries.map(({ cell, status, remindersCount }) => {
        const cellKey = cell.isOutOfRange
          ? `${keyPrefix}oor-${formatAdIso(cell.ad)}`
          : `${keyPrefix}${makeBsKey(cell.bs)}`;
        return (
          <CalendarDayCell
            key={cellKey}
            cellKey={cellKey}
            cell={cell}
            status={status}
            remindersCount={remindersCount}
            isSelected={
              !isGhostPanel &&
              !cell.isOutOfRange &&
              selectedDate !== null &&
              sameBsDate(cell.bs, selectedDate)
            }
            isTabStop={!isGhostPanel && !cell.isOutOfRange && cellKey === tabStopKey}
            preferences={preferences}
            isGhostPanel={isGhostPanel}
            onSelectDate={onSelectDate}
            onGridKeyDown={handleGridKeyDown}
          />
        );
      })}
      {Array.from({ length: trailingSpacerCount }, (_, idx) => (
        <div
          key={`${keyPrefix}spacer-${idx}`}
          aria-hidden="true"
          data-grid-spacer="true"
          className="min-h-[52px] sm:min-h-[62px]"
        />
      ))}
    </div>
  );
});

export const CalendarView = memo(function CalendarView({
  viewYear,
  viewMonth,
  monthDirection,
  enteredFromYearly = false,
  cells,
  todayBs,
  todayAd: _todayAd,
  todayWeekdayIndex,
  todayHolidays: _todayHolidays,
  selectedDate,
  preferences,
  isDarkTheme = false,
  activeFestival,
  customHolidays,
  upcomingBirthdays,
  upcomingReminders,
  upcomingDashboard,
  mobileSheetOpen,
  onCloseMobileSheet,
  onCloseMobileSheetSilent,
  onChangeDigitScript: _onChangeDigitScript,
  onShowToast,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
  onOpenMonthPicker,
  onOpenYearPicker,
  onOpenYearlyOverview,
  onOpenAlerts,
  onOpenPersonalizationSettings,
  onJumpToday,
  onAddBirthday,
  onEditBirthday,
  onDeleteBirthday,
  onOpenBirthdayProfile,
  onAddReminder,
  onEditReminder,
  onDeleteReminder,
  onToggleReminderComplete,
  onSnoozeReminder,
  onAddHoliday,
  onEditHoliday,
  onDeleteHoliday,
}: CalendarViewProps) {
  const { digitScript, weekStartsOn, dateDisplayMode } = preferences;
  const orderedWeekdays = useMemo(() => getOrderedWeekdays(weekStartsOn), [weekStartsOn]);

  const canGoPrev = !(viewYear === BS_MIN_YEAR && viewMonth === 1);
  const canGoNext = !(viewYear === BS_MAX_YEAR && viewMonth === 12);
  const isOnTodayMonth = isViewingTodayMonth(viewYear, viewMonth, todayBs);
  const isOnTodayExact = isOnTodayMonth && sameBsDate(selectedDate, todayBs);

  const [layoutView, setLayoutView] = useState<CalendarLayoutView>('month');
  const [layoutDirection, setLayoutDirection] = useState<'next' | 'prev' | 'none'>('none');
  const [legendOpen, setLegendOpen] = useState(false);
  const [agendaFilter, setAgendaFilter] = useState<AgendaFilterMode>('highlights');
  const [shareTarget, setShareTarget] = useState<{
    cell: CalendarCellData;
    status: DayOffClassification;
    reminders: UpcomingReminder[];
  } | null>(null);

  const handleSwitchLayoutView = useCallback(
    (nextView: CalendarLayoutView) => {
      if (nextView === layoutView) return;
      triggerHapticSelection();
      setLayoutDirection(resolveLayoutSwitchDirection(layoutView, nextView));
      setLayoutView(nextView);
    },
    [layoutView],
  );

  const carouselViewportRef = useRef<HTMLDivElement | null>(null);
  const swipeTrackRef = useRef<HTMLDivElement | null>(null);
  const dragStartXRef = useRef(0);
  const dragStartYRef = useRef(0);
  const dragStartTimeRef = useRef(0);
  const dragAxisRef = useRef<SwipeAxis>('none');
  const activePointerIdRef = useRef<number | null>(null);
  const justSwipedRef = useRef(false);
  const isDraggingRef = useRef(false);
  const pendingCommitRef = useRef<SwipeDirection>('none');
  const commitTimerRef = useRef<number | null>(null);
  const swipeResetTimerRef = useRef<number | null>(null);
  const dragRafIdRef = useRef<number | null>(null);
  const lastDragPxRef = useRef(0);
  const pendingKeyboardEdgeRef = useRef<'start' | 'end' | null>(null);

  const [slideTarget, setSlideTarget] = useState<'idle' | 'prev' | 'next' | 'snap'>('idle');

  const applyTrackDragOffset = useCallback((offsetPx: number, dragging: boolean) => {
    const track = swipeTrackRef.current;
    if (!track) return;
    track.style.transition = 'none';
    track.style.transform = dragging
      ? `translate3d(calc(-33.333333% + ${offsetPx}px), 0, 0)`
      : 'translate3d(-33.333333%, 0, 0)';
    track.dataset.dragging = dragging ? 'true' : 'false';
  }, []);

  useEffect(() => {
    return () => {
      if (commitTimerRef.current) window.clearTimeout(commitTimerRef.current);
      if (swipeResetTimerRef.current) window.clearTimeout(swipeResetTimerRef.current);
      if (dragRafIdRef.current !== null) window.cancelAnimationFrame(dragRafIdRef.current);
    };
  }, []);

  useEffect(() => {
    if (commitTimerRef.current) {
      window.clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
    if (dragRafIdRef.current !== null) {
      window.cancelAnimationFrame(dragRafIdRef.current);
      dragRafIdRef.current = null;
    }
    pendingCommitRef.current = 'none';
    isDraggingRef.current = false;
    lastDragPxRef.current = 0;
    applyTrackDragOffset(0, false);
    setSlideTarget('idle');
  }, [viewYear, viewMonth, applyTrackDragOffset]);

  const startSlideCommit = useCallback(
    (direction: 'prev' | 'next') => {
      if (pendingCommitRef.current !== 'none') return;
      if (direction === 'prev' && !canGoPrev) return;
      if (direction === 'next' && !canGoNext) return;

      if (dragRafIdRef.current !== null) {
        window.cancelAnimationFrame(dragRafIdRef.current);
        dragRafIdRef.current = null;
      }
      isDraggingRef.current = false;
      lastDragPxRef.current = 0;
      if (swipeTrackRef.current) {
        swipeTrackRef.current.dataset.dragging = 'false';
      }

      if (prefersReducedMotion()) {
        triggerHapticSelection();
        if (direction === 'next') onNextMonth();
        else onPrevMonth();
        return;
      }

      triggerHapticSelection();
      pendingCommitRef.current = direction;
      setSlideTarget(direction);

      if (commitTimerRef.current) window.clearTimeout(commitTimerRef.current);
      commitTimerRef.current = window.setTimeout(() => {
        const committed = pendingCommitRef.current;
        if (committed === 'next') onNextMonth();
        else if (committed === 'prev') onPrevMonth();
        pendingCommitRef.current = 'none';
        commitTimerRef.current = null;
      }, SLIDE_DURATION_MS + 35);
    },
    [canGoNext, canGoPrev, onNextMonth, onPrevMonth],
  );

  const handleKeyboardNavigateMonth = useCallback(
    (direction: 'prev' | 'next', focusEdge: 'start' | 'end') => {
      if (pendingCommitRef.current !== 'none') return;
      if (direction === 'prev' && !canGoPrev) return;
      if (direction === 'next' && !canGoNext) return;
      pendingKeyboardEdgeRef.current = focusEdge;
      startSlideCommit(direction);
    },
    [canGoNext, canGoPrev, startSlideCommit],
  );

  const handleTrackTransitionEnd = useCallback(
    (e: React.TransitionEvent<HTMLDivElement>) => {
      if (e.target !== swipeTrackRef.current || e.propertyName !== 'transform') {
        return;
      }
      const committed = pendingCommitRef.current;
      if (committed === 'next' || committed === 'prev') {
        if (commitTimerRef.current) {
          window.clearTimeout(commitTimerRef.current);
          commitTimerRef.current = null;
        }
        pendingCommitRef.current = 'none';
        if (committed === 'next') onNextMonth();
        else onPrevMonth();
        return;
      }
      if (slideTarget === 'snap') {
        applyTrackDragOffset(0, false);
        lastDragPxRef.current = 0;
        setSlideTarget('idle');
      }
    },
    [applyTrackDragOffset, onNextMonth, onPrevMonth, slideTarget],
  );

  const handlePointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (pendingCommitRef.current !== 'none') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    activePointerIdRef.current = e.pointerId;
    dragStartXRef.current = e.clientX;
    dragStartYRef.current = e.clientY;
    dragStartTimeRef.current = performance.now();
    dragAxisRef.current = 'none';
    lastDragPxRef.current = 0;
  }, []);

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      if (pendingCommitRef.current !== 'none') return;

      const dx = e.clientX - dragStartXRef.current;
      const dy = e.clientY - dragStartYRef.current;

      if (dragAxisRef.current === 'none') {
        const locked = lockSwipeAxis(dx, dy);
        if (locked === 'none') return;
        dragAxisRef.current = locked;
        if (locked === 'horizontal') {
          isDraggingRef.current = true;
          setSlideTarget((prev) => (prev === 'idle' ? prev : 'idle'));
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors
          }
        }
      }

      if (dragAxisRef.current === 'horizontal') {
        const resisted = applyBoundaryResistance(dx, canGoPrev, canGoNext);
        lastDragPxRef.current = resisted;
        if (dragRafIdRef.current === null && typeof window !== 'undefined') {
          dragRafIdRef.current = window.requestAnimationFrame(() => {
            dragRafIdRef.current = null;
            if (isDraggingRef.current) {
              applyTrackDragOffset(lastDragPxRef.current, true);
            }
          });
        }
      }
    },
    [applyTrackDragOffset, canGoNext, canGoPrev],
  );

  const finishPointerDrag = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      activePointerIdRef.current = null;

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }

      if (dragRafIdRef.current !== null) {
        window.cancelAnimationFrame(dragRafIdRef.current);
        dragRafIdRef.current = null;
      }

      if (dragAxisRef.current !== 'horizontal') {
        dragAxisRef.current = 'none';
        return;
      }

      const dx = lastDragPxRef.current;
      const elapsedMs = performance.now() - dragStartTimeRef.current;
      const containerWidth = carouselViewportRef.current?.clientWidth || 360;
      dragAxisRef.current = 'none';
      isDraggingRef.current = false;

      justSwipedRef.current = true;
      if (swipeResetTimerRef.current) window.clearTimeout(swipeResetTimerRef.current);
      swipeResetTimerRef.current = window.setTimeout(() => {
        swipeResetTimerRef.current = null;
        justSwipedRef.current = false;
      }, 140);

      const decision = resolveSwipeDecision({
        dx,
        elapsedMs,
        containerWidth,
        canGoPrev,
        canGoNext,
      });

      if (decision === 'next' || decision === 'prev') {
        startSlideCommit(decision);
      } else {
        lastDragPxRef.current = 0;
        if (Math.abs(dx) > 2 && !prefersReducedMotion()) {
          const track = swipeTrackRef.current;
          if (track) {
            track.dataset.dragging = 'false';
            track.style.transition = `transform ${SNAP_BACK_DURATION_MS}ms ${MOTION_EASING.standard}`;
            track.style.transform = 'translate3d(-33.333333%, 0, 0)';
          }
          setSlideTarget('snap');
        } else {
          applyTrackDragOffset(0, false);
          setSlideTarget('idle');
        }
      }
    },
    [applyTrackDragOffset, canGoNext, canGoPrev, startSlideCommit],
  );

  const handleGuardedSelectDate = useCallback(
    (bs: BsDate, openSheet?: boolean) => {
      if (justSwipedRef.current || isDraggingRef.current || pendingCommitRef.current !== 'none') return;
      onSelectDate(bs, openSheet);
    },
    [onSelectDate],
  );

  const prevMonthMeta = useMemo(
    () => (canGoPrev ? shiftBsMonth(viewYear, viewMonth, -1) : null),
    [canGoPrev, viewYear, viewMonth],
  );
  const nextMonthMeta = useMemo(
    () => (canGoNext ? shiftBsMonth(viewYear, viewMonth, 1) : null),
    [canGoNext, viewYear, viewMonth],
  );

  const currentReminderMap = useMemo(
    () => buildReminderDayMapForMonth(viewYear, viewMonth, upcomingReminders, true),
    [viewYear, viewMonth, upcomingReminders],
  );
  const prevReminderMap = useMemo(
    () =>
      prevMonthMeta
        ? buildReminderDayMapForMonth(prevMonthMeta.year, prevMonthMeta.month, upcomingReminders, true)
        : null,
    [prevMonthMeta, upcomingReminders],
  );
  const nextReminderMap = useMemo(
    () =>
      nextMonthMeta
        ? buildReminderDayMapForMonth(nextMonthMeta.year, nextMonthMeta.month, upcomingReminders, true)
        : null,
    [nextMonthMeta, upcomingReminders],
  );

  const gridPreferences = useMemo<CalendarGridPreferences>(
    () => ({
      digitScript: preferences.digitScript,
      dateDisplayMode: preferences.dateDisplayMode,
      enableHolidayStyling: preferences.enableHolidayStyling,
      showDayOffLabel: preferences.showDayOffLabel,
      holidayAccentStyle: preferences.holidayAccentStyle,
      weeklyProfile: preferences.weeklyProfile,
      customSaturdayOff: preferences.customSaturdayOff,
      customSundayOff: preferences.customSundayOff,
      showRegionalHolidays: preferences.showRegionalHolidays,
    }),
    [
      preferences.digitScript,
      preferences.dateDisplayMode,
      preferences.enableHolidayStyling,
      preferences.showDayOffLabel,
      preferences.holidayAccentStyle,
      preferences.weeklyProfile,
      preferences.customSaturdayOff,
      preferences.customSundayOff,
      preferences.showRegionalHolidays,
    ],
  );

  const cellEntries = useMemo(
    () =>
      cells.map((cell) => {
        if (cell.isOutOfRange) {
          return { cell, status: NEUTRAL_SPACER_STATUS, remindersCount: 0 };
        }
        let remindersCount = 0;
        if (cell.bs.year === viewYear && cell.bs.month === viewMonth) {
          remindersCount = currentReminderMap.get(cell.bs.day)?.length ?? 0;
        } else if (prevMonthMeta && prevReminderMap && cell.bs.year === prevMonthMeta.year && cell.bs.month === prevMonthMeta.month) {
          remindersCount = prevReminderMap.get(cell.bs.day)?.length ?? 0;
        } else if (nextMonthMeta && nextReminderMap && cell.bs.year === nextMonthMeta.year && cell.bs.month === nextMonthMeta.month) {
          remindersCount = nextReminderMap.get(cell.bs.day)?.length ?? 0;
        }
        return {
          cell,
          status: resolveDayOffClassification(
            cell.bs,
            cell.weekdayIndex,
            cell.holidays,
            gridPreferences,
          ),
          remindersCount,
        };
      }),
    [
      cells,
      viewYear,
      viewMonth,
      currentReminderMap,
      prevMonthMeta,
      prevReminderMap,
      nextMonthMeta,
      nextReminderMap,
      gridPreferences,
    ],
  );

  const prevMonthEntries = useMemo(() => {
    if (!prevMonthMeta) return [];
    const hols = getMergedHolidaysForYear(prevMonthMeta.year, customHolidays);
    return buildMonthGrid(
      prevMonthMeta.year,
      prevMonthMeta.month,
      todayBs,
      hols,
      upcomingBirthdays,
      weekStartsOn,
    ).map((cell) => {
      if (cell.isOutOfRange) {
        return { cell, status: NEUTRAL_SPACER_STATUS, remindersCount: 0 };
      }
      const remindersCount =
        cell.bs.year === prevMonthMeta.year && cell.bs.month === prevMonthMeta.month
          ? (prevReminderMap?.get(cell.bs.day)?.length ?? 0)
          : cell.bs.year === viewYear && cell.bs.month === viewMonth
            ? (currentReminderMap.get(cell.bs.day)?.length ?? 0)
            : 0;
      return {
        cell,
        status: resolveDayOffClassification(
          cell.bs,
          cell.weekdayIndex,
          cell.holidays,
          gridPreferences,
        ),
        remindersCount,
      };
    });
  }, [
    prevMonthMeta,
    customHolidays,
    todayBs,
    upcomingBirthdays,
    weekStartsOn,
    prevReminderMap,
    viewYear,
    viewMonth,
    currentReminderMap,
    gridPreferences,
  ]);

  const nextMonthEntries = useMemo(() => {
    if (!nextMonthMeta) return [];
    const hols = getMergedHolidaysForYear(nextMonthMeta.year, customHolidays);
    return buildMonthGrid(
      nextMonthMeta.year,
      nextMonthMeta.month,
      todayBs,
      hols,
      upcomingBirthdays,
      weekStartsOn,
    ).map((cell) => {
      if (cell.isOutOfRange) {
        return { cell, status: NEUTRAL_SPACER_STATUS, remindersCount: 0 };
      }
      const remindersCount =
        cell.bs.year === nextMonthMeta.year && cell.bs.month === nextMonthMeta.month
          ? (nextReminderMap?.get(cell.bs.day)?.length ?? 0)
          : cell.bs.year === viewYear && cell.bs.month === viewMonth
            ? (currentReminderMap.get(cell.bs.day)?.length ?? 0)
            : 0;
      return {
        cell,
        status: resolveDayOffClassification(
          cell.bs,
          cell.weekdayIndex,
          cell.holidays,
          gridPreferences,
        ),
        remindersCount,
      };
    });
  }, [
    nextMonthMeta,
    customHolidays,
    todayBs,
    upcomingBirthdays,
    weekStartsOn,
    nextReminderMap,
    viewYear,
    viewMonth,
    currentReminderMap,
    gridPreferences,
  ]);

  const selectedEntry = useMemo(
    () =>
      cellEntries.find((e) => !e.cell.isOutOfRange && sameBsDate(e.cell.bs, selectedDate)) ??
      cellEntries.find((e) => !e.cell.isOutOfRange && e.cell.isToday) ??
      cellEntries.find((e) => !e.cell.isOutOfRange && e.cell.isCurrentMonth) ??
      cellEntries.find((e) => !e.cell.isOutOfRange) ??
      cellEntries[0],
    [cellEntries, selectedDate],
  );

  const enrichedSelection = useMemo(() => {
    if (!selectedEntry || selectedEntry.cell.isOutOfRange) return null;
    const rawCell = selectedEntry.cell;
    const remindersForDate =
      rawCell.bs.year === viewYear && rawCell.bs.month === viewMonth
        ? (currentReminderMap.get(rawCell.bs.day) ?? [])
        : upcomingReminders.filter((rem) => doesReminderAppearOnBsDate(rem, rawCell.bs));

    if (rawCell.isCurrentMonth) {
      return {
        cell: rawCell,
        status: selectedEntry.status,
        remindersForDate,
      };
    }

    const mergedHolidays = getMergedHolidaysForYear(rawCell.bs.year, customHolidays).filter(
      (h) => h.bsMonth === rawCell.bs.month && h.bsDay === rawCell.bs.day,
    );
    const maxDay = daysInBsMonth(rawCell.bs.year, rawCell.bs.month);
    const matchedBirthdays = upcomingBirthdays.filter((b) => {
      if (b.bsMonth !== rawCell.bs.month) return false;
      const effectiveDay = Math.min(b.bsDay, maxDay);
      return effectiveDay === rawCell.bs.day;
    });
    const enrichedCell: CalendarCellData = {
      ...rawCell,
      holidays: mergedHolidays,
      birthdays: matchedBirthdays,
    };
    const enrichedStatus = resolveDayOffClassification(
      enrichedCell.bs,
      enrichedCell.weekdayIndex,
      enrichedCell.holidays,
      gridPreferences,
    );
    return {
      cell: enrichedCell,
      status: enrichedStatus,
      remindersForDate,
    };
  }, [
    selectedEntry,
    viewYear,
    viewMonth,
    currentReminderMap,
    upcomingReminders,
    customHolidays,
    upcomingBirthdays,
    gridPreferences,
  ]);

  const selectedCell = enrichedSelection?.cell;
  const selectedStatus = enrichedSelection?.status ?? null;
  const selectedReminders = enrichedSelection?.remindersForDate ?? [];

  const [weekPivotDate, setWeekPivotDate] = useState<BsDate | null>(null);

  useEffect(() => {
    setWeekPivotDate(null);
  }, [viewYear, viewMonth]);

  const weekEntries = useMemo(() => {
    if (layoutView !== 'week') return [];
    const anchor =
      weekPivotDate ??
      (selectedDate.year === viewYear && selectedDate.month === viewMonth
        ? selectedDate
        : todayBs.year === viewYear && todayBs.month === viewMonth
          ? todayBs
          : { year: viewYear, month: viewMonth, day: 1 });
    return buildWeekDayEntries({
      anchorBs: anchor,
      todayBs,
      weekStartsOn,
      customHolidays,
      upcomingBirthdays,
      upcomingReminders,
      preferences,
    });
  }, [
    layoutView,
    weekPivotDate,
    selectedDate,
    viewYear,
    viewMonth,
    todayBs,
    weekStartsOn,
    customHolidays,
    upcomingBirthdays,
    upcomingReminders,
    preferences,
  ]);

  const monthAgendaEntries = useMemo(() => {
    if (layoutView !== 'agenda') return [];
    const enrichedForMonth = cellEntries.map((entry) => ({
      cell: entry.cell,
      status: entry.status,
      reminders:
        !entry.cell.isOutOfRange && entry.cell.isCurrentMonth
          ? (currentReminderMap.get(entry.cell.bs.day) ?? [])
          : [],
    }));
    return buildMonthAgendaDays({ entries: enrichedForMonth, filter: agendaFilter });
  }, [layoutView, cellEntries, currentReminderMap, agendaFilter]);

  const handleShiftWeek = useCallback(
    (deltaDays: number) => {
      const anchor =
        weekPivotDate ??
        (selectedDate.year === viewYear && selectedDate.month === viewMonth
          ? selectedDate
          : todayBs.year === viewYear && todayBs.month === viewMonth
            ? todayBs
            : { year: viewYear, month: viewMonth, day: 1 });
      const shifted = shiftBsByDays(anchor, deltaDays);
      if (!shifted) return;
      triggerHapticSelection();
      setWeekPivotDate(shifted);
      onSelectDate(shifted, false);
    },
    [weekPivotDate, selectedDate, viewYear, viewMonth, todayBs, onSelectDate],
  );

  const monthName = getBsMonthName(viewMonth, digitScript);
  const yearLabel = formatDigit(viewYear, digitScript);
  const monthLengthDays = useMemo(() => daysInBsMonth(viewYear, viewMonth), [viewYear, viewMonth]);
  const adSpanLabel = useMemo(
    () => getAdSpanLabelForBsMonth(viewYear, viewMonth),
    [viewYear, viewMonth],
  );
  const layoutSwitchAnimClass =
    layoutDirection === 'next'
      ? 'animate-view-slide-next'
      : layoutDirection === 'prev'
        ? 'animate-view-slide-prev'
        : 'animate-home-view-settle';
  const todayWeekday = WEEKDAYS[todayWeekdayIndex];
  const todayCompactAnchor = `${formatDigit(todayBs.day, digitScript)} ${getBsMonthName(todayBs.month, digitScript)} · ${digitScript === 'ne' ? todayWeekday.shortNe : todayWeekday.shortEn}`;

  const sundayColIsOff =
    preferences.weeklyProfile === 'government' ||
    (preferences.weeklyProfile === 'custom' && preferences.customSundayOff);
  const saturdayColIsOff =
    preferences.weeklyProfile !== 'custom' || preferences.customSaturdayOff;

  const trackTransform =
    slideTarget === 'prev'
      ? 'translate3d(0%, 0, 0)'
      : slideTarget === 'next'
        ? 'translate3d(-66.666667%, 0, 0)'
        : 'translate3d(-33.333333%, 0, 0)';

  const trackTransition =
    slideTarget === 'idle'
      ? 'none'
      : `transform ${slideTarget === 'snap' ? SNAP_BACK_DURATION_MS : SLIDE_DURATION_MS}ms ${MOTION_EASING.standard}`;

  const headerAnimClass =
    monthDirection === 'next'
      ? 'animate-month-next'
      : monthDirection === 'prev'
        ? 'animate-month-prev'
        : '';

  const sheetHeadingId = useId();
  const dailyAgendaRef = useRef<HTMLDivElement | null>(null);
  const dailyAgendaHighlightTimerRef = useRef<number | null>(null);
  const [dailyAgendaHighlighted, setDailyAgendaHighlighted] = useState(false);

  const sheetPanelRef = useRef<HTMLDivElement | null>(null);
  const sheetDragPointerIdRef = useRef<number | null>(null);
  const sheetDragStartYRef = useRef(0);
  const sheetDragStartTimeRef = useRef(0);
  const sheetDragOffsetRef = useRef(0);
  const sheetDragCrossedRef = useRef(false);
  const sheetDragRafRef = useRef<number | null>(null);
  const sheetDismissTimerRef = useRef<number | null>(null);
  const sheetDraggingRef = useRef(false);

  const closeMobileSheetQuietly = useCallback(() => {
    if (onCloseMobileSheetSilent) onCloseMobileSheetSilent();
    else onCloseMobileSheet();
  }, [onCloseMobileSheet, onCloseMobileSheetSilent]);

  const resetSheetDragStyle = useCallback((animate: boolean) => {
    const panel = sheetPanelRef.current;
    if (!panel) return;
    if (animate && !prefersReducedMotion()) {
      panel.style.transition = `transform ${MOTION_DURATION_MS.overlayExit}ms ${MOTION_EASING.standard}`;
    } else {
      panel.style.transition = 'none';
    }
    panel.style.transform = 'translate3d(0, 0, 0)';
  }, []);

  useEffect(() => {
    return () => {
      if (dailyAgendaHighlightTimerRef.current !== null) {
        window.clearTimeout(dailyAgendaHighlightTimerRef.current);
      }
      if (sheetDragRafRef.current !== null) {
        window.cancelAnimationFrame(sheetDragRafRef.current);
      }
      if (sheetDismissTimerRef.current !== null) {
        window.clearTimeout(sheetDismissTimerRef.current);
      }
    };
  }, []);

  // Lock background page scroll while the contextual date bottom sheet is open
  useEffect(() => {
    if (!mobileSheetOpen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileSheetOpen]);

  // Reset any stale inline transform when reopening the sheet
  useEffect(() => {
    if (mobileSheetOpen && sheetPanelRef.current) {
      sheetPanelRef.current.style.transition = '';
      sheetPanelRef.current.style.transform = '';
      sheetDragOffsetRef.current = 0;
      sheetDragCrossedRef.current = false;
      sheetDraggingRef.current = false;
    }
  }, [mobileSheetOpen]);

  const handleSheetPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const panel = sheetPanelRef.current;
    if (!panel || panel.scrollTop > 0) return;
    sheetDragPointerIdRef.current = e.pointerId;
    sheetDragStartYRef.current = e.clientY;
    sheetDragStartTimeRef.current = performance.now();
    sheetDragOffsetRef.current = 0;
    sheetDragCrossedRef.current = false;
    sheetDraggingRef.current = false;
  }, []);

  const handleSheetPointerMove = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (sheetDragPointerIdRef.current !== e.pointerId) return;
    const dy = e.clientY - sheetDragStartYRef.current;
    if (!sheetDraggingRef.current) {
      if (Math.abs(dy) < 6) return;
      sheetDraggingRef.current = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors
      }
    }

    const offset = resolveSheetDragOffset(dy);
    sheetDragOffsetRef.current = offset;

    if (!sheetDragCrossedRef.current && offset >= SHEET_DISMISS_DISTANCE_PX) {
      sheetDragCrossedRef.current = true;
      triggerHapticSelection(preferences.hapticsEnabled, preferences.hapticIntensity);
    } else if (sheetDragCrossedRef.current && offset < SHEET_DISMISS_DISTANCE_PX - 18) {
      sheetDragCrossedRef.current = false;
    }

    if (sheetDragRafRef.current === null && typeof window !== 'undefined') {
      sheetDragRafRef.current = window.requestAnimationFrame(() => {
        sheetDragRafRef.current = null;
        const panel = sheetPanelRef.current;
        if (panel && sheetDraggingRef.current) {
          panel.style.transition = 'none';
          panel.style.transform = `translate3d(0, ${sheetDragOffsetRef.current}px, 0)`;
        }
      });
    }
  }, [preferences.hapticIntensity, preferences.hapticsEnabled]);

  const finishSheetPointerDrag = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (sheetDragPointerIdRef.current !== e.pointerId) return;
      sheetDragPointerIdRef.current = null;

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }

      if (sheetDragRafRef.current !== null) {
        window.cancelAnimationFrame(sheetDragRafRef.current);
        sheetDragRafRef.current = null;
      }

      if (!sheetDraggingRef.current) return;
      sheetDraggingRef.current = false;

      const dy = sheetDragOffsetRef.current;
      const elapsedMs = performance.now() - sheetDragStartTimeRef.current;
      const crossedThreshold = sheetDragCrossedRef.current;
      sheetDragOffsetRef.current = 0;
      sheetDragCrossedRef.current = false;

      if (shouldDismissSheetDrag({ dy, elapsedMs })) {
        const panel = sheetPanelRef.current;
        if (panel && !prefersReducedMotion()) {
          panel.style.transition = `transform ${MOTION_DURATION_MS.overlayExit}ms ${MOTION_EASING.exit}`;
          panel.style.transform = 'translate3d(0, 100%, 0)';
        }
        if (sheetDismissTimerRef.current !== null) {
          window.clearTimeout(sheetDismissTimerRef.current);
        }
        sheetDismissTimerRef.current = window.setTimeout(() => {
          sheetDismissTimerRef.current = null;
          if (panel) {
            panel.style.transition = '';
            panel.style.transform = '';
          }
        }, MOTION_DURATION_MS.overlayExit + 40);

        if (crossedThreshold) {
          closeMobileSheetQuietly();
        } else {
          onCloseMobileSheet();
        }
      } else {
        resetSheetDragStyle(true);
      }
    },
    [closeMobileSheetQuietly, onCloseMobileSheet, resetSheetDragStyle],
  );

  const handleViewDailyAgenda = useCallback(() => {
    closeMobileSheetQuietly();
    triggerHapticSelection(preferences.hapticsEnabled, preferences.hapticIntensity);
    const scrollAndHighlight = () => {
      const target = dailyAgendaRef.current;
      if (!target) return;
      target.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'start',
      });
      const focusable = target.querySelector<HTMLElement>('#daily-agenda-panel');
      focusable?.focus({ preventScroll: true });
      setDailyAgendaHighlighted(true);
      if (dailyAgendaHighlightTimerRef.current !== null) {
        window.clearTimeout(dailyAgendaHighlightTimerRef.current);
      }
      dailyAgendaHighlightTimerRef.current = window.setTimeout(() => {
        dailyAgendaHighlightTimerRef.current = null;
        setDailyAgendaHighlighted(false);
      }, 1400);
    };
    if (typeof window !== 'undefined') {
      window.setTimeout(scrollAndHighlight, prefersReducedMotion() ? 0 : 90);
    }
  }, [closeMobileSheetQuietly, preferences.hapticIntensity, preferences.hapticsEnabled]);

  const handleSheetAddBirthday = useCallback(
    (bs: BsDate) => {
      closeMobileSheetQuietly();
      onAddBirthday(bs);
    },
    [closeMobileSheetQuietly, onAddBirthday],
  );
  const handleSheetEditBirthday = useCallback(
    (b: UpcomingBirthday) => {
      closeMobileSheetQuietly();
      onEditBirthday(b);
    },
    [closeMobileSheetQuietly, onEditBirthday],
  );
  const handleSheetOpenBirthdayProfile = useCallback(
    (b: UpcomingBirthday) => {
      closeMobileSheetQuietly();
      onOpenBirthdayProfile?.(b);
    },
    [closeMobileSheetQuietly, onOpenBirthdayProfile],
  );
  const handleSheetAddReminder = useCallback(
    (bs: BsDate) => {
      closeMobileSheetQuietly();
      onAddReminder(bs);
    },
    [closeMobileSheetQuietly, onAddReminder],
  );
  const handleSheetEditReminder = useCallback(
    (r: CustomReminder) => {
      closeMobileSheetQuietly();
      onEditReminder(r);
    },
    [closeMobileSheetQuietly, onEditReminder],
  );
  const handleSheetAddHoliday = useCallback(
    (bs: BsDate) => {
      closeMobileSheetQuietly();
      onAddHoliday(bs);
    },
    [closeMobileSheetQuietly, onAddHoliday],
  );
  const handleSheetEditHoliday = useCallback(
    (h: Holiday) => {
      closeMobileSheetQuietly();
      onEditHoliday(h);
    },
    [closeMobileSheetQuietly, onEditHoliday],
  );
  const handleOpenShareFromPanel = useCallback(
    (cell: CalendarCellData, status: DayOffClassification, reminders: UpcomingReminder[]) => {
      setShareTarget({ cell, status, reminders });
    },
    [],
  );
  const handleOpenShareFromSheet = useCallback(
    (cell: CalendarCellData, status: DayOffClassification, reminders: UpcomingReminder[]) => {
      closeMobileSheetQuietly();
      setShareTarget({ cell, status, reminders });
    },
    [closeMobileSheetQuietly],
  );

  const mobileSheetOverlay = useOverlayPresence(mobileSheetOpen, onCloseMobileSheet, 'sheet');

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-3 px-3 py-2 sm:gap-5 sm:px-6 sm:py-3.5 lg:grid-cols-[minmax(0,1fr)_356px] lg:items-start">
      {/* Left column: Unified BS Calendar Card + Upcoming Events */}
      <div className="min-w-0 space-y-3.5 sm:space-y-4">
        <section
          aria-label="Monthly BS calendar"
          className="home-card overflow-hidden rounded-[26px]"
        >
          <div className="cal-parchment-surface relative overflow-hidden">
            {/* Layered Nepali Temple Mist on Parchment background artwork */}
            <div aria-hidden="true" className="cal-art-top">
              <img
                src="/assets/aistudio/Nepali_Temple_Mist_on_Parchment_99da272d.png"
                alt=""
                referrerPolicy="no-referrer"
                className="cal-art-top-flower"
              />
              <img
                src="/assets/aistudio/Nepali_Temple_Mist_on_Parchment_99da272d.png"
                alt=""
                referrerPolicy="no-referrer"
                className="cal-art-top-temple"
              />
              <div className="cal-art-top-scrim" />
            </div>
            <div aria-hidden="true" className="cal-art-bottom">
              <img
                src="/assets/aistudio/Nepali_Temple_Mist_on_Parchment_99da272d.png"
                alt=""
                referrerPolicy="no-referrer"
                className="cal-art-bottom-img"
              />
            </div>

            <div className="relative z-10 overflow-hidden px-3.5 pb-2 pt-2.5 sm:px-5 sm:pb-2.5 sm:pt-3.5">
              {preferences.festivalDecorationsEnabled && activeFestival === 'christmas' && (
                <ChristmasHeaderBanner />
              )}
              {preferences.festivalDecorationsEnabled && activeFestival !== 'none' && (
                <div className="pointer-events-none absolute inset-0 opacity-20" aria-hidden="true">
                  <FestivalHeaderAccent festival={activeFestival} />
                </div>
              )}

              {/* Row 1: Maroon dot + Today anchor + conditional Today pill | Round ivory Year & Settings buttons */}
              <div className="relative z-10 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={onJumpToday}
                    aria-label={`Today is ${formatBsDateFull(todayBs, 'en')}, jump to today`}
                    className="pressable tabular-nums inline-flex min-h-[34px] min-w-0 items-center gap-2 rounded-full px-1 text-left text-[14.5px] font-bold tracking-[-0.01em] text-[var(--accent-ink)] transition-colors hover:bg-[var(--accent-soft)]/50 sm:text-[15.5px]"
                  >
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--accent)]"
                    />
                    <span className="truncate">{todayCompactAnchor}</span>
                  </button>

                  {!isOnTodayExact && (
                    <button
                      type="button"
                      data-testid="calendar-today-btn"
                      onClick={onJumpToday}
                      aria-label="Jump to today"
                      className="pressable inline-flex h-[26px] shrink-0 items-center whitespace-nowrap rounded-full bg-[var(--accent)] px-2.5 text-[11px] font-bold text-[var(--accent-contrast)] shadow-xs transition-opacity hover:bg-[var(--accent-hover)]"
                    >
                      {digitScript === 'ne' ? 'आज' : 'Today'}
                    </button>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenYearlyOverview}
                    aria-label="Open 12-month yearly overview"
                    title="Year overview"
                    className="pressable cal-round-btn inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full sm:h-10 sm:w-10"
                  >
                    <CalendarDays aria-hidden="true" className="h-[18px] w-[18px] sm:h-[19px] sm:w-[19px]" strokeWidth={1.95} />
                  </button>

                  <button
                    type="button"
                    data-testid="calendar-settings-btn"
                    onClick={onOpenPersonalizationSettings}
                    aria-label="Open calendar settings"
                    title="Calendar settings"
                    className="pressable cal-round-btn inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full sm:h-10 sm:w-10"
                  >
                    <Settings aria-hidden="true" className="h-[18px] w-[18px] sm:h-[19px] sm:w-[19px]" strokeWidth={1.95} />
                  </button>
                </div>
              </div>

              {/* Row 2: Commanding maroon BS Month & Year title left-aligned with crisp formatting */}
              <div className="relative z-10 mt-2.5 flex flex-col items-start pr-1 text-left sm:mt-3">
                <div key={`${viewYear}-${viewMonth}`} className={`min-w-0 max-w-full ${headerAnimClass}`}>
                  <h1 className="sr-only">
                    {monthName} {yearLabel}
                  </h1>
                  <div className="flex flex-wrap items-baseline gap-x-1">
                    <button
                      type="button"
                      id="calendar-month-trigger"
                      aria-haspopup="dialog"
                      aria-label={`Select Nepali month, currently ${monthName}`}
                      onClick={onOpenMonthPicker}
                      className="pressable -ml-1 inline-flex items-baseline rounded-xl px-1 py-0.5 text-left transition-colors hover:bg-[#fffbf5]/65 focus-visible:outline-2 focus-visible:outline-offset-2 dark:hover:bg-white/10"
                    >
                      <span className="font-display text-[30px] font-extrabold leading-[1.08] tracking-[-0.02em] text-[var(--accent-ink)] sm:text-[36px]">
                        {monthName}
                      </span>
                    </button>

                    <button
                      type="button"
                      id="calendar-year-trigger"
                      aria-haspopup="dialog"
                      aria-label={`Select Nepali year, currently ${yearLabel}`}
                      onClick={onOpenYearPicker}
                      className="pressable inline-flex items-baseline rounded-xl px-1 py-0.5 text-left transition-colors hover:bg-[#fffbf5]/65 focus-visible:outline-2 focus-visible:outline-offset-2 dark:hover:bg-white/10"
                    >
                      <span className="tabular-nums font-display text-[30px] font-extrabold leading-[1.08] tracking-[-0.015em] text-[var(--accent-ink)] sm:text-[36px]">
                        {yearLabel}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="mt-1 flex max-w-full items-center gap-x-2.5">
                  <p className="tabular-nums truncate text-[12.5px] font-semibold tracking-[0.005em] text-[var(--text-secondary)] sm:text-[13.5px]">
                    {adSpanLabel} ·{' '}
                    {digitScript === 'ne'
                      ? `${formatDigit(monthLengthDays, 'ne')} दिन`
                      : `${monthLengthDays} days`}
                  </p>

                  <div className="inline-flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startSlideCommit('prev')}
                      disabled={!canGoPrev}
                      aria-label="Previous BS month"
                      className="pressable cal-round-btn disabled-control inline-flex h-[26px] w-[26px] items-center justify-center rounded-full"
                    >
                      <ChevronLeft aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.4} />
                    </button>
                    <button
                      type="button"
                      onClick={() => startSlideCommit('next')}
                      disabled={!canGoNext}
                      aria-label="Next BS month"
                      className="pressable cal-round-btn disabled-control inline-flex h-[26px] w-[26px] items-center justify-center rounded-full"
                    >
                      <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.4} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Row 3: Elevated ivory segmented pill switcher with solid maroon sliding indicator */}
              <div className="relative z-10 mt-3 sm:mt-3.5">
                <div
                  role="group"
                  aria-label="Calendar view layout"
                  className="cal-segment-bar relative flex w-full items-center rounded-full p-1"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-1 left-1 top-1 rounded-full bg-[var(--accent)] shadow-[0_4px_12px_rgba(128,14,19,0.28)] will-change-transform motion-reduce:!transition-none"
                    style={{
                      width: 'calc((100% - 0.5rem) / 3)',
                      transform: `translate3d(${
                        (layoutView === 'month' ? 0 : layoutView === 'week' ? 1 : 2) * 100
                      }%, 0, 0)`,
                      transition: `transform 240ms ${MOTION_EASING.standard}`,
                    }}
                  />
                  {(
                    [
                      {
                        id: 'month',
                        labelEn: 'Month',
                        labelNe: 'मासिक',
                        icon: CalendarDays,
                      },
                      {
                        id: 'week',
                        labelEn: 'Week',
                        labelNe: 'साप्ताहिक',
                        icon: Rows3,
                      },
                      {
                        id: 'agenda',
                        labelEn: 'Agenda',
                        labelNe: 'कार्यसूची',
                        icon: List,
                      },
                    ] as const
                  ).map((mode, idx) => {
                    const Icon = mode.icon;
                    const active = layoutView === mode.id;
                    const activeIdx = layoutView === 'month' ? 0 : layoutView === 'week' ? 1 : 2;
                    const showDividerBefore = idx > 0 && idx !== activeIdx && idx - 1 !== activeIdx;
                    return (
                      <div key={mode.id} className="relative flex min-w-0 flex-1 items-center">
                        {showDividerBefore && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute left-0 top-1/2 h-5 w-px -translate-y-1/2 bg-[var(--border-subtle)]"
                          />
                        )}
                        <button
                          type="button"
                          data-testid={`calendar-view-${mode.id}`}
                          aria-pressed={active}
                          onClick={() => handleSwitchLayoutView(mode.id)}
                          className={`pressable relative z-10 inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[13px] font-semibold transition-colors sm:min-h-[39px] sm:gap-2 sm:px-3 sm:text-[13.5px] ${
                            active
                              ? 'text-[var(--accent-contrast)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--accent-ink)]'
                          }`}
                        >
                          <Icon aria-hidden="true" className="h-[17px] w-[17px] shrink-0" strokeWidth={2.05} />
                          <span>{digitScript === 'ne' ? mode.labelNe : mode.labelEn}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>

                {layoutView === 'week' && (
                  <div
                    role="group"
                    aria-label="Week navigation"
                    className="cal-weekday-strip mt-2.5 inline-flex w-full items-center justify-between gap-1 rounded-full p-1"
                  >
                    <button
                      type="button"
                      data-testid="calendar-week-prev"
                      onClick={() => handleShiftWeek(-7)}
                      aria-label="Previous week"
                      title="Previous week"
                      className="pressable inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]/60"
                    >
                      <ChevronLeft aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />
                    </button>
                    {weekEntries.length > 0 && (
                      <span className="tabular-nums min-w-0 flex-1 truncate px-1 text-center text-[12px] font-semibold text-[var(--text-secondary)]">
                        {formatBsDateFull(weekEntries[0].cell.bs, digitScript)} –{' '}
                        {formatBsDateFull(weekEntries[weekEntries.length - 1].cell.bs, digitScript)}
                      </span>
                    )}
                    <button
                      type="button"
                      data-testid="calendar-week-next"
                      onClick={() => handleShiftWeek(7)}
                      aria-label="Next week"
                      title="Next week"
                      className="pressable inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]/60"
                    >
                      <ChevronRight aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />
                    </button>
                  </div>
                )}

                {layoutView === 'agenda' && (
                  <div
                    role="group"
                    aria-label="Agenda filter"
                    className="cal-weekday-strip mt-2.5 inline-flex w-full items-center rounded-full p-1 sm:w-auto"
                  >
                    {(
                      [
                        { id: 'highlights', label: digitScript === 'ne' ? 'मुख्य दिन' : 'Highlights' },
                        { id: 'all', label: digitScript === 'ne' ? 'सबै दिन' : 'All days' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`agenda-filter-${opt.id}`}
                        aria-pressed={agendaFilter === opt.id}
                        onClick={() => {
                          triggerHapticSelection();
                          setAgendaFilter(opt.id);
                        }}
                        className={`pressable min-h-[34px] flex-1 whitespace-nowrap rounded-full px-3.5 text-[12.5px] font-semibold sm:flex-none ${
                          agendaFilter === opt.id
                            ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                            : 'text-[var(--text-secondary)] hover:text-[var(--accent-ink)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {!hasCuratedHolidaysForYear(viewYear) && (
                <p className="relative z-10 mt-2 pl-1 text-[11.5px] font-medium text-[var(--text-muted)]">
                  Full lunar festival dates not curated for {formatDigit(viewYear, digitScript)} BS yet
                </p>
              )}
            </div>

            {layoutView === 'month' && (
              <div
                key={`layout-month-${enteredFromYearly ? 'zoom' : 'std'}`}
                className={`relative z-10 ${enteredFromYearly ? 'animate-month-zoom-in' : layoutSwitchAnimClass}`}
              >
                {/* Rounded translucent parchment weekday header strip with active column underline */}
                <div className="px-3 pt-1 sm:px-5 sm:pt-1.5">
                  <div
                    role="row"
                    className="cal-weekday-strip grid grid-cols-7 rounded-[16px] px-0.5 sm:px-1"
                  >
                    {orderedWeekdays.map((wd) => {
                      const isSatHeader =
                        wd.index === 6 && saturdayColIsOff && preferences.enableHolidayStyling;
                      const isSunHeader =
                        wd.index === 0 && sundayColIsOff && preferences.enableHolidayStyling;
                      const isSelectedCol = selectedCell
                        ? selectedCell.weekdayIndex === wd.index
                        : wd.index === todayWeekdayIndex;
                      return (
                        <div
                          key={wd.index}
                          role="columnheader"
                          className={`relative flex items-center justify-center py-2 text-center text-[12px] font-bold tracking-[0.01em] sm:text-[13px] ${
                            isSatHeader || isSunHeader
                              ? 'text-[var(--holiday)]'
                              : isSelectedCol
                                ? 'text-[var(--accent-ink)]'
                                : 'text-[var(--text-ink)]'
                          }`}
                        >
                          <span className="hidden sm:inline">
                            {digitScript === 'ne' ? wd.ne : wd.shortEn}
                          </span>
                          <span className="sm:hidden">
                            {digitScript === 'ne' ? wd.shortNe : wd.shortEn}
                          </span>
                          {isSelectedCol && (
                            <span
                              aria-hidden="true"
                              className="absolute bottom-0 left-1/2 h-[3px] w-9 -translate-x-1/2 rounded-full bg-[var(--accent)] sm:w-11"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Smooth 3-panel Gesture-Based Month Swipe Carousel */}
                <div
                  ref={carouselViewportRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={finishPointerDrag}
                  onPointerCancel={finishPointerDrag}
                  style={{ touchAction: 'pan-y' }}
                  data-testid="calendar-swipe-viewport"
                  className="relative overflow-hidden bg-transparent select-none"
                >
                  <div
                    ref={swipeTrackRef}
                    onTransitionEnd={handleTrackTransitionEnd}
                    data-testid="calendar-swipe-track"
                    data-sliding={slideTarget}
                    data-dragging="false"
                    style={{
                      width: '300%',
                      transform: trackTransform,
                      transition: trackTransition,
                    }}
                    className="flex items-start will-change-transform"
                  >
                    <CalendarMonthGridPanel
                      entries={prevMonthEntries}
                      selectedDate={null}
                      preferences={gridPreferences}
                      isGhostPanel
                      keyPrefix="prev-"
                      onSelectDate={handleGuardedSelectDate}
                    />

                    <CalendarMonthGridPanel
                      entries={cellEntries}
                      selectedDate={selectedDate}
                      preferences={gridPreferences}
                      ariaLabel={`${monthName} ${yearLabel} dates`}
                      pendingKeyboardEdgeRef={pendingKeyboardEdgeRef}
                      onSelectDate={handleGuardedSelectDate}
                      onNavigateMonth={handleKeyboardNavigateMonth}
                    />

                    <CalendarMonthGridPanel
                      entries={nextMonthEntries}
                      selectedDate={null}
                      preferences={gridPreferences}
                      isGhostPanel
                      keyPrefix="next-"
                      onSelectDate={handleGuardedSelectDate}
                    />
                  </div>
                </div>

                {/* Compact info button at bottom to open the full calendar legend */}
                <div className="relative z-10 flex justify-end px-3.5 pb-[50px] pt-0.5 sm:px-5 sm:pb-[64px] sm:pt-1">
                  <button
                    type="button"
                    data-testid="calendar-legend-btn"
                    aria-haspopup="dialog"
                    aria-expanded={legendOpen}
                    aria-label={digitScript === 'ne' ? 'क्यालेन्डर संकेत खोल्नुहोस्' : 'Open calendar legend'}
                    title={digitScript === 'ne' ? 'क्यालेन्डर संकेत' : 'Calendar legend'}
                    onClick={() => {
                      triggerHapticSelection();
                      setLegendOpen(true);
                    }}
                    className="pressable cal-round-btn inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full sm:h-9 sm:w-9"
                  >
                    <Info aria-hidden="true" className="h-[16px] w-[16px] sm:h-[17px] sm:w-[17px]" strokeWidth={2.1} />
                  </button>
                </div>
              </div>
            )}

            {layoutView === 'week' && (
              <div
                key="layout-week"
                data-testid="calendar-week-view"
                className={`${layoutSwitchAnimClass} relative z-10 mx-3 mb-[50px] overflow-hidden rounded-[18px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]/88 sm:mx-5 sm:mb-[64px]`}
              >
                <ul className="divide-y divide-[var(--border-hairline)]">
                  {weekEntries.map(({ cell, status, reminders, panchanga }) => {
                    const isSel = sameBsDate(cell.bs, selectedDate);
                    const wd = WEEKDAYS[cell.weekdayIndex];
                    const dayInk =
                      status.isNationalHoliday || status.isSaturdayOff
                        ? 'text-[var(--holiday)]'
                        : status.isSundayGovOff
                          ? 'text-[var(--weekly-sun-ink)]'
                          : cell.isToday
                            ? 'text-[var(--accent-ink)]'
                            : 'text-[var(--text-ink)]';

                    return (
                      <li key={makeBsKey(cell.bs)}>
                        <button
                          type="button"
                          onClick={() => onSelectDate(cell.bs, true)}
                          className={`pressable flex w-full items-start gap-3 px-4 py-3 text-left transition-colors sm:px-5 ${
                            isSel
                              ? 'bg-[var(--accent-soft)]/55'
                              : 'hover:bg-[var(--bg-surface-alt)]'
                          }`}
                        >
                          <div className="w-[5.25rem] shrink-0">
                            <p className={`tabular-nums font-display text-xl font-extrabold leading-none ${dayInk}`}>
                              {formatDigit(cell.bs.day, digitScript)}
                            </p>
                            <p className="tabular-nums mt-1 whitespace-nowrap text-[11px] font-semibold text-[var(--text-muted)]">
                              {digitScript === 'ne' ? wd.shortNe : wd.shortEn} · {formatAdDateShort(cell.ad)}
                            </p>
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="tabular-nums text-[13px] font-bold text-[var(--text-ink)]">
                                {formatBsDateFull(cell.bs, digitScript)}
                              </span>
                              {cell.isToday && (
                                <span className="text-[11px] font-bold text-[var(--accent-ink)]">
                                  {digitScript === 'ne' ? 'आज' : 'Today'}
                                </span>
                              )}
                              {status.shortLabel && (
                                <span className={`text-[11px] font-bold ${getLabelColorClass(status.accentKind)}`}>
                                  {status.shortLabel}
                                </span>
                              )}
                            </div>

                            <p className="flex flex-wrap items-center gap-x-1.5 text-[12px] text-[var(--text-muted)]">
                              <MoonPhaseIcon phaseAngle={panchanga.moonPhaseAngle} size={13} />
                              <span>{formatTithiSummary(panchanga, digitScript)}</span>
                              <span aria-hidden="true">·</span>
                              <span>{digitScript === 'ne' ? panchanga.nakshatraNe : panchanga.nakshatraEn}</span>
                            </p>

                            {cell.holidays.map((h) => (
                              <p
                                key={h.id}
                                className={`flex items-center gap-1.5 text-[12.5px] font-semibold ${getLabelColorClass(
                                  status.accentKind,
                                )}`}
                              >
                                <HolidayShapeMarker accentKind={status.accentKind} />
                                <span>{digitScript === 'ne' && h.titleNe ? h.titleNe : h.titleEn}</span>
                              </p>
                            ))}

                            {cell.birthdays.map((b) => (
                              <p key={b.id} className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--birthday-ink)]">
                                <BirthdayTriangleMarker />
                                <span>{b.name}</span>
                              </p>
                            ))}

                            {reminders.map((r) => {
                              const t = formatReminderTime(r.time, digitScript);
                              return (
                                <p key={r.id} className="flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--personal-ink)]">
                                  <span aria-hidden="true" className="h-1.5 w-1.5 rotate-45 rounded-[1px] bg-[var(--personal)]" />
                                  <span>{t ? `${r.title} (${t})` : r.title}</span>
                                </p>
                              );
                            })}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {layoutView === 'agenda' && (
              <div
                key="layout-agenda"
                data-testid="calendar-agenda-view"
                className={`${layoutSwitchAnimClass} relative z-10 mx-3 mb-[50px] overflow-hidden rounded-[18px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]/88 sm:mx-5 sm:mb-[64px]`}
              >
                {monthAgendaEntries.length === 0 ? (
                  <div className="px-5 py-9 text-center">
                    <p className="text-sm font-semibold text-[var(--text-ink)]">
                      No highlighted dates in {monthName} {yearLabel}
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      Switch to &ldquo;All days&rdquo; to inspect Panchanga and Tithi for every day of the month.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-[var(--border-hairline)]">
                    {monthAgendaEntries.map(({ cell, status, reminders, panchanga }) => {
                      const isSel = sameBsDate(cell.bs, selectedDate);
                      const wd = WEEKDAYS[cell.weekdayIndex];
                      const dayInk =
                        status.isNationalHoliday || status.isSaturdayOff
                          ? 'text-[var(--holiday)]'
                          : status.isSundayGovOff
                            ? 'text-[var(--weekly-sun-ink)]'
                            : cell.isToday
                              ? 'text-[var(--accent-ink)]'
                              : 'text-[var(--text-ink)]';

                      return (
                        <li key={makeBsKey(cell.bs)}>
                          <button
                            type="button"
                            onClick={() => onSelectDate(cell.bs, true)}
                            className={`pressable flex w-full items-start gap-3 px-4 py-3 text-left transition-colors sm:px-5 ${
                              isSel
                                ? 'bg-[var(--accent-soft)]/55'
                                : 'hover:bg-[var(--bg-surface-alt)]'
                            }`}
                          >
                            <div className="w-[5.25rem] shrink-0">
                              <p className={`tabular-nums font-display text-lg font-extrabold leading-none ${dayInk}`}>
                                {formatDigit(cell.bs.day, digitScript)}
                              </p>
                              <p className="tabular-nums mt-1 whitespace-nowrap text-[11px] font-semibold text-[var(--text-muted)]">
                                {digitScript === 'ne' ? wd.shortNe : wd.shortEn} · {formatAdDateShort(cell.ad)}
                              </p>
                            </div>

                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--text-secondary)]">
                                  <MoonPhaseIcon phaseAngle={panchanga.moonPhaseAngle} size={13} />
                                  <span>{formatTithiSummary(panchanga, digitScript)}</span>
                                </span>
                                {panchanga.specialBadge && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--cultural-ink)]">
                                    <LunarSpecialMarker badge={panchanga.specialBadge} />
                                    <span>{getSpecialLunarBadgeLabel(panchanga.specialBadge, digitScript)}</span>
                                  </span>
                                )}
                                {cell.isToday && (
                                  <span className="text-[11px] font-bold text-[var(--accent-ink)]">
                                    {digitScript === 'ne' ? 'आज' : 'Today'}
                                  </span>
                                )}
                              </div>

                              {cell.holidays.map((h) => (
                                <p
                                  key={h.id}
                                  className={`flex items-center gap-1.5 text-[12.5px] font-semibold ${getLabelColorClass(
                                    status.accentKind,
                                  )}`}
                                >
                                  <HolidayShapeMarker accentKind={status.accentKind} />
                                  <span>{digitScript === 'ne' && h.titleNe ? h.titleNe : h.titleEn}</span>
                                </p>
                              ))}

                              {cell.birthdays.map((b) => (
                                <p key={b.id} className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--birthday-ink)]">
                                  <BirthdayTriangleMarker />
                                  <span>{b.name}</span>
                                </p>
                              ))}

                              {reminders.map((r) => {
                                const t = formatReminderTime(r.time, digitScript);
                                return (
                                  <p key={r.id} className="flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--personal-ink)]">
                                    <span aria-hidden="true" className="h-1.5 w-1.5 rotate-45 rounded-[1px] bg-[var(--personal)]" />
                                    <span>{t ? `${r.title} (${t})` : r.title}</span>
                                  </p>
                                );
                              })}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Upcoming Events Dashboard (Today / Tomorrow / Next 7 days) */}
        <UpcomingDashboard
          dashboard={upcomingDashboard}
          preferences={preferences}
          onSelectDate={onSelectDate}
          onViewAll={onOpenAlerts}
          onOpenSettings={onOpenPersonalizationSettings}
          onAddEvent={() => onAddReminder(selectedDate)}
        />
      </div>

      {/* Selected Day Agenda */}
      <div ref={dailyAgendaRef} className="scroll-mt-[84px] lg:sticky lg:top-[84px]">
        {selectedCell && selectedStatus && (
          <DateDetailPanel
            cell={selectedCell}
            status={selectedStatus}
            remindersForDate={selectedReminders}
            digitScript={digitScript}
            dateDisplayMode={dateDisplayMode}
            highlighted={dailyAgendaHighlighted}
            alwaysShowSummary
            onShareDate={handleOpenShareFromPanel}
            onAddBirthday={onAddBirthday}
            onEditBirthday={onEditBirthday}
            onDeleteBirthday={onDeleteBirthday}
            onOpenBirthdayProfile={onOpenBirthdayProfile}
            onAddReminder={onAddReminder}
            onEditReminder={onEditReminder}
            onDeleteReminder={onDeleteReminder}
            onToggleReminderComplete={onToggleReminderComplete}
            onSnoozeReminder={onSnoozeReminder}
            onAddHoliday={onAddHoliday}
            onEditHoliday={onEditHoliday}
            onDeleteHoliday={onDeleteHoliday}
            showQuickActions={false}
          />
        )}
      </div>

      {/* Compact Legend Popover / Bottom Sheet */}
      <CalendarLegendSheet
        open={legendOpen}
        onClose={() => setLegendOpen(false)}
        digitScript={digitScript}
        preferences={preferences}
        hasReminders={upcomingReminders.length > 0}
      />

      {/* Date click popup sheet / dialog with quick-add actions */}
      {mobileSheetOverlay.present &&
        selectedCell &&
        selectedStatus &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={mobileSheetOverlay.dialogRef}
            data-testid="date-sheet-dialog"
            className={`${mobileSheetOverlay.backdropClass} fixed inset-0 z-[60] flex items-end justify-center bg-[var(--bg-scrim)] p-0 sm:items-center sm:p-4`}
            role="dialog"
            aria-modal="true"
            aria-labelledby={sheetHeadingId}
            onClick={onCloseMobileSheet}
          >
            <div
              ref={sheetPanelRef}
              className={`${mobileSheetOverlay.panelClass} max-h-[min(86dvh,calc(var(--app-vvh,100vh)-1.5rem))] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[28px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[var(--modal-shadow)] will-change-transform sm:rounded-[28px] sm:pb-0`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Drag handle bar for smooth swipe-down dismissal */}
              <div
                data-testid="date-sheet-drag-handle"
                aria-hidden="true"
                onPointerDown={handleSheetPointerDown}
                onPointerMove={handleSheetPointerMove}
                onPointerUp={finishSheetPointerDrag}
                onPointerCancel={finishSheetPointerDrag}
                className="sticky top-0 z-10 flex cursor-grab touch-none justify-center bg-[var(--bg-elevated)] pb-2 pt-3 active:cursor-grabbing sm:hidden"
              >
                <span className="h-1.5 w-10 rounded-full bg-[var(--border-strong)]" />
              </div>
              <DateDetailPanel
                cell={selectedCell}
                status={selectedStatus}
                remindersForDate={selectedReminders}
                digitScript={digitScript}
                dateDisplayMode={dateDisplayMode}
                headingId={sheetHeadingId}
                embedded
                showQuickActions
                onShareDate={handleOpenShareFromSheet}
                onViewDailyAgenda={handleViewDailyAgenda}
                onAddBirthday={handleSheetAddBirthday}
                onEditBirthday={handleSheetEditBirthday}
                onDeleteBirthday={onDeleteBirthday}
                onOpenBirthdayProfile={handleSheetOpenBirthdayProfile}
                onAddReminder={handleSheetAddReminder}
                onEditReminder={handleSheetEditReminder}
                onDeleteReminder={onDeleteReminder}
                onToggleReminderComplete={onToggleReminderComplete}
                onSnoozeReminder={onSnoozeReminder}
                onAddHoliday={handleSheetAddHoliday}
                onEditHoliday={handleSheetEditHoliday}
                onDeleteHoliday={onDeleteHoliday}
                onClose={onCloseMobileSheet}
              />
            </div>
          </div>,
          document.body,
        )}

      {/* Share Date Card modal (rendered via portal cleanly at root overlay z-index) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <ShareCardModal
            open={Boolean(shareTarget)}
            cell={shareTarget?.cell ?? null}
            status={shareTarget?.status ?? null}
            reminders={shareTarget?.reminders ?? []}
            digitScript={digitScript}
            isDarkTheme={isDarkTheme}
            onClose={() => setShareTarget(null)}
            onToast={onShowToast}
          />,
          document.body,
        )}
    </div>
  );
});
