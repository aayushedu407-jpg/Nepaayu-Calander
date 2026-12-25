import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, LayoutGrid, List, Rows3 } from 'lucide-react';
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
import { formatCountdownLabel } from '../utils/birthdays';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  WEEKDAYS,
  buildMonthGrid,
  daysInBsMonth,
  formatAdDateFull,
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
  formatNepalSambat,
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
import { DateDetailPanel } from './DateDetailPanel';
import { ChristmasHeaderBanner, FestivalHeaderAccent } from './FestivalDecoration';
import { MoonPhaseIcon } from './MoonPhaseIcon';
import { ShareCardModal } from './ShareCardModal';
import { UpcomingDashboard } from './UpcomingDashboard';

interface CalendarViewProps {
  viewYear: number;
  viewMonth: number;
  monthDirection: 'next' | 'prev' | 'none';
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
  if (!isCurrentMonth) {
    return isSelected
      ? 'bg-transparent ring-[1.5px] ring-inset ring-[var(--accent)] text-[var(--text-ink)]'
      : 'bg-transparent text-[var(--text-faint)] hover:bg-[var(--bg-subtle)]/40';
  }
  if (isToday) {
    return isSelected
      ? 'bg-transparent ring-[1.5px] ring-inset ring-[var(--accent)]/60'
      : 'bg-transparent hover:bg-[var(--bg-subtle)]/45';
  }
  if (!prefs.enableHolidayStyling) {
    return isSelected
      ? 'bg-[var(--accent-soft)]/30 ring-[1.5px] ring-inset ring-[var(--accent)]'
      : 'bg-transparent hover:bg-[var(--bg-subtle)]/55';
  }

  const style = prefs.holidayAccentStyle;
  const selectedRing = isSelected
    ? ' ring-[1.5px] ring-inset ring-[var(--accent)]'
    : '';

  if (style === 'minimal-dot') {
    return `${isSelected ? 'bg-[var(--accent-soft)]/30' : 'bg-[var(--bg-surface-alt)] hover:bg-[var(--bg-subtle)]'}${selectedRing}`;
  }

  if (style === 'bordered') {
    switch (accentKind) {
      case 'national':
        return `bg-[var(--bg-surface)] border border-[var(--holiday-border)] hover:bg-[var(--holiday-soft)]${selectedRing}`;
      case 'weekly-sun':
        return `bg-[var(--bg-surface)] border border-[var(--weekly-sun-border)] hover:bg-[var(--weekly-sun-soft)]${selectedRing}`;
      case 'regional':
        return `bg-[var(--bg-surface)] border border-[var(--regional-border)] hover:bg-[var(--regional-soft)]${selectedRing}`;
      case 'cultural':
        return `bg-[var(--bg-surface)] border border-[var(--cultural-border)] hover:bg-[var(--cultural-soft)]${selectedRing}`;
      case 'personal':
        return `bg-[var(--bg-surface)] border border-[var(--personal-border)] hover:bg-[var(--personal-soft)]${selectedRing}`;
      default:
        return `${isSelected ? 'bg-[var(--accent-soft)]/30' : 'bg-[var(--bg-surface-alt)] hover:bg-[var(--bg-subtle)]'}${selectedRing}`;
    }
  }

  switch (accentKind) {
    case 'national':
      return `bg-[var(--holiday-soft)]/80${selectedRing}`;
    case 'weekly-sat':
      return `${isSelected ? 'bg-[var(--accent-soft)]/30' : 'bg-transparent hover:bg-[var(--bg-subtle)]/50'}${selectedRing}`;
    case 'weekly-sun':
      return `bg-[var(--weekly-sun-soft)]/78${selectedRing}`;
    case 'regional':
      return `bg-[var(--regional-soft)]/80${selectedRing}`;
    case 'cultural':
      return `bg-[var(--cultural-soft)]/80${selectedRing}`;
    case 'personal':
      return `bg-[var(--personal-soft)]/80${selectedRing}`;
    default:
      return `${isSelected ? 'bg-[var(--accent-soft)]/30' : 'bg-transparent hover:bg-[var(--bg-subtle)]/55'}${selectedRing}`;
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
}: {
  accentKind: DayAccentKind;
  size?: 'cell' | 'legend';
}) {
  const isLegend = size === 'legend';
  switch (accentKind) {
    case 'weekly-sun':
      return (
        <span
          aria-hidden="true"
          className={`${isLegend ? 'h-[4px] w-2.5' : 'h-[4px] w-[7px] sm:h-[4px] sm:w-2'} rounded-full bg-[var(--weekly-sun)]`}
        />
      );
    case 'regional':
      return (
        <span
          aria-hidden="true"
          className={`${isLegend ? 'h-2.5 w-2.5' : 'h-[6px] w-[6px] sm:h-[7px] sm:w-[7px]'} rounded-full border-[1.5px] border-[var(--regional)]`}
        />
      );
    case 'cultural':
      return (
        <span
          aria-hidden="true"
          className={`${isLegend ? 'h-2 w-2' : 'h-[6px] w-[6px] sm:h-1.5 sm:w-1.5'} rounded-[1.5px] bg-[var(--cultural)]`}
        />
      );
    case 'personal':
      return (
        <span
          aria-hidden="true"
          className={`${isLegend ? 'h-2 w-2' : 'h-[6px] w-[6px] sm:h-1.5 sm:w-1.5'} rounded-[1px] border-[1.5px] border-[var(--personal)]`}
        />
      );
    case 'national':
    case 'weekly-sat':
    default:
      return (
        <span
          aria-hidden="true"
          className={`${isLegend ? 'h-2 w-2' : 'h-[6px] w-[6px] sm:h-1.5 sm:w-1.5'} rounded-full bg-[var(--holiday)]`}
        />
      );
  }
}

function BirthdayTriangleMarker({ size = 'cell' }: { size?: 'cell' | 'legend' }) {
  const dim = size === 'legend' ? 'h-2.5 w-2.5' : 'h-[6px] w-[6px] sm:h-[7px] sm:w-[7px]';
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 10 10"
      className={`${dim} shrink-0 fill-[var(--birthday)]`}
    >
      <path d="M5 1.2 9.2 8.8H.8Z" />
    </svg>
  );
}

function LunarSpecialMarker({
  badge,
  size = 'cell',
}: {
  badge: Exclude<SpecialLunarBadge, null>;
  size?: 'cell' | 'legend';
}) {
  const dim = size === 'legend' ? 'h-2.5 w-2.5' : 'h-[7px] w-[7px] sm:h-2 sm:w-2';
  if (badge === 'purnima') {
    return (
      <svg aria-hidden="true" viewBox="0 0 10 10" className={`${dim} shrink-0`}>
        <circle cx="5" cy="5" r="3.9" className="fill-[var(--weekly-sun)]" />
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
          strokeWidth="1.7"
          className="text-[var(--text-muted)]"
        />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 10 10" className={`${dim} shrink-0 fill-[var(--cultural)]`}>
      <path d="M5 0.6 6.4 3.6 9.4 5 6.4 6.4 5 9.4 3.6 6.4 0.6 5 3.6 3.6Z" />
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
        className="min-h-[54px] sm:min-h-[84px]"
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
  const lunarBadgeLabel = getSpecialLunarBadgeLabel(specialLunarBadge, digitScript);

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

  const showOffLabel =
    cell.isCurrentMonth &&
    preferences.showDayOffLabel &&
    preferences.enableHolidayStyling &&
    status.shortLabel !== null;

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

  const cellInner = (
    <>
      <div className="flex w-full min-w-0 flex-col items-center gap-[2px] sm:flex-row sm:items-start sm:justify-between">
        <span
          className={`tabular-nums font-display inline-flex h-[27px] min-w-[27px] shrink-0 items-center justify-center rounded-full px-0.5 text-[15px] font-bold leading-none transition-colors sm:h-8 sm:min-w-8 sm:px-1 sm:text-[17px] ${
            cell.isToday
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
              : isSelected
                ? 'text-[var(--accent-ink)]'
                : !cell.isCurrentMonth
                  ? 'text-[var(--text-faint)]'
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
                            : 'text-[var(--text-ink)]'
          }`}
        >
          {primaryDayText}
        </span>
        {secondaryDayText !== null && (
          <span
            className={`tabular-nums font-mono shrink-0 text-[10.5px] leading-none sm:pt-1.5 sm:text-[11px] ${
              !cell.isCurrentMonth ? 'text-[var(--text-faint)]' : 'text-[var(--text-muted)]'
            }`}
          >
            {secondaryDayText}
          </span>
        )}
      </div>

      <div className="mt-0.5 flex w-full min-w-0 flex-col gap-0.5 sm:mt-auto sm:pt-0.5">
        {cell.isCurrentMonth && cell.holidays.length > 0 && (
          <span
            className={`hidden truncate text-[12px] font-semibold leading-tight sm:block ${getLabelColorClass(
              status.accentKind,
            )}`}
          >
            {digitScript === 'ne' && cell.holidays[0].titleNe
              ? cell.holidays[0].titleNe
              : cell.holidays[0].titleEn}
          </span>
        )}

        {cell.isCurrentMonth && cell.holidays.length === 0 && lunarBadgeLabel && (
          <span
            className={`hidden truncate text-[12px] font-semibold leading-tight sm:block ${
              specialLunarBadge === 'purnima'
                ? 'text-[var(--weekly-sun-ink)]'
                : specialLunarBadge === 'ekadashi'
                  ? 'text-[var(--cultural-ink)]'
                  : 'text-[var(--text-muted)]'
            }`}
          >
            {lunarBadgeLabel}
          </span>
        )}

        {cell.isCurrentMonth && cell.birthdays.length > 0 && (
          <span className="hidden truncate text-[12px] font-semibold leading-tight text-[var(--birthday-ink)] sm:block">
            {cell.birthdays.length === 1
              ? `B'day: ${cell.birthdays[0].name.split(' ')[0]}`
              : `${cell.birthdays.length} birthdays`}
          </span>
        )}

        <div className="flex h-[8px] w-full min-w-0 items-center justify-center gap-[3px] sm:h-auto sm:justify-between sm:gap-0.5">
          {showOffLabel ? (
            <span
              className={`hidden whitespace-nowrap text-[11.5px] font-extrabold leading-none tracking-[0.02em] sm:inline ${getLabelColorClass(
                status.accentKind,
              )}`}
            >
              {status.shortLabel}
            </span>
          ) : (
            <span className="hidden sm:inline" />
          )}

          {(hasHoliday || hasBirthday || hasReminder || specialLunarBadge) && (
            <span
              className={`flex shrink-0 items-center gap-[3px] ${
                cell.isCurrentMonth ? '' : 'opacity-70'
              }`}
            >
              {specialLunarBadge && <LunarSpecialMarker badge={specialLunarBadge} />}
              {hasHoliday && <HolidayShapeMarker accentKind={status.accentKind} />}
              {hasBirthday && <BirthdayTriangleMarker />}
              {hasReminder && (
                <span
                  aria-hidden="true"
                  className="h-[5.5px] w-[5.5px] rotate-45 rounded-[1px] bg-[var(--personal)]"
                />
              )}
            </span>
          )}
        </div>
      </div>
    </>
  );

  if (isGhostPanel) {
    return (
      <div
        aria-hidden="true"
        className={`relative flex min-h-[54px] min-w-0 flex-col items-center justify-between overflow-hidden rounded-[14px] px-0.5 py-1.5 text-center sm:min-h-[84px] sm:items-stretch sm:rounded-[16px] sm:p-2 sm:text-left ${surfaceClass}`}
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
      className={`pressable group relative flex min-h-[54px] min-w-0 flex-col items-center justify-between overflow-hidden rounded-[14px] px-0.5 py-1.5 text-center focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-0 sm:min-h-[84px] sm:items-stretch sm:rounded-[16px] sm:p-2 sm:text-left ${surfaceClass} ${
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

  return (
    <div
      ref={gridRef}
      role={isGhostPanel ? undefined : 'grid'}
      aria-hidden={isGhostPanel || undefined}
      aria-label={isGhostPanel ? undefined : ariaLabel}
      data-testid={isGhostPanel ? undefined : 'calendar-grid'}
      className="grid w-1/3 shrink-0 grid-cols-7 gap-[3px] px-2 py-2 sm:gap-1.5 sm:p-3"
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
    </div>
  );
});

export const CalendarView = memo(function CalendarView({
  viewYear,
  viewMonth,
  monthDirection,
  cells,
  todayBs,
  todayAd,
  todayWeekdayIndex,
  todayHolidays,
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
  onChangeDigitScript,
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

  const [layoutView, setLayoutView] = useState<CalendarLayoutView>('month');
  const [agendaFilter, setAgendaFilter] = useState<AgendaFilterMode>('highlights');
  const [shareTarget, setShareTarget] = useState<{
    cell: CalendarCellData;
    status: DayOffClassification;
    reminders: UpcomingReminder[];
  } | null>(null);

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
  const adSpanLabel = useMemo(
    () => getAdSpanLabelForBsMonth(viewYear, viewMonth),
    [viewYear, viewMonth],
  );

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
    <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-3 px-3.5 py-3 sm:gap-5 sm:px-6 sm:py-5 lg:grid-cols-[minmax(0,1fr)_356px] lg:items-start">
      {/* Left column: Today Strip + Main 7-column BS Calendar + Upcoming Events Dashboard */}
      <div className="min-w-0 space-y-3 sm:space-y-4">
        {(() => {
          const todayWeekday = WEEKDAYS[todayWeekdayIndex];
          const todayPanchanga = getPanchangaForDate(todayAd, todayBs);
          const nextBirthday = upcomingBirthdays[0] ?? null;
          const todayHolidayNames = todayHolidays
            .map((h) => (digitScript === 'ne' && h.titleNe ? h.titleNe : h.titleEn))
            .join(' · ');
          const hasMetaLine = Boolean(todayHolidayNames) || Boolean(nextBirthday);

          return (
            <section
              aria-label="Today summary"
              className="home-card rounded-[24px] px-4 py-2.5 sm:px-5 sm:py-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-display tabular-nums text-[22px] font-extrabold leading-[1.15] tracking-[-0.02em] text-[var(--text-ink)] sm:text-[26px]">
                    {formatBsDateFull(todayBs, digitScript)}
                    <span className="ml-1.5 text-[11.5px] font-semibold tracking-normal text-[var(--text-muted)] sm:text-[12.5px]">
                      {digitScript === 'ne' ? 'बि.सं.' : 'BS'}
                    </span>
                  </p>
                  <p className="tabular-nums mt-0.5 truncate text-[12px] font-medium text-[var(--text-muted)] sm:text-[12.5px]">
                    <span>{digitScript === 'ne' ? todayWeekday.ne : todayWeekday.en}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{formatAdDateFull(todayAd)}</span>
                  </p>
                  <p
                    data-testid="today-panchanga-line"
                    className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] font-medium text-[var(--text-secondary)] sm:text-[12px]"
                  >
                    <span className="inline-flex items-center gap-1 text-[var(--accent-ink)]">
                      <MoonPhaseIcon phaseAngle={todayPanchanga.moonPhaseAngle} size={13} />
                      <span className="font-semibold">{formatTithiSummary(todayPanchanga, digitScript)}</span>
                    </span>
                    <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                    <span className="text-[var(--text-muted)]">
                      {digitScript === 'ne'
                        ? `${todayPanchanga.nakshatraNe} नक्षत्र`
                        : `${todayPanchanga.nakshatraEn} Nakshatra`}
                    </span>
                    <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                    <span className="tabular-nums text-[var(--text-muted)]">
                      {formatNepalSambat(todayPanchanga.nepalSambatYear, digitScript)}
                    </span>
                  </p>
                </div>
                <span className="shrink-0 pt-0.5 text-[11.5px] font-semibold tracking-wide text-[var(--accent-ink)]">
                  {digitScript === 'ne' ? 'आज' : 'Today'}
                </span>
              </div>

              {hasMetaLine && (
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--border-hairline)]/80 pt-1.5 text-[11.5px] font-medium sm:text-[12px]">
                  {todayHolidayNames && (
                    <p className="flex min-w-0 items-center gap-1.5 text-[var(--holiday-ink)]">
                      <HolidayShapeMarker accentKind="national" size="cell" />
                      <span className="truncate">{todayHolidayNames}</span>
                    </p>
                  )}
                  {nextBirthday && (
                    <p className="flex min-w-0 items-center gap-1.5 text-[var(--birthday-ink)]">
                      <BirthdayTriangleMarker size="cell" />
                      <span className="truncate">
                        {nextBirthday.name} · {formatCountdownLabel(nextBirthday.daysUntil, digitScript)}
                      </span>
                    </p>
                  )}
                </div>
              )}
            </section>
          );
        })()}

        <section
          aria-label="Monthly BS calendar"
          className="home-card overflow-hidden rounded-[24px]"
        >
          <div className="home-paper-stage relative overflow-hidden">
            <div aria-hidden="true" className="home-paper-art-top" />
            <div aria-hidden="true" className="home-paper-art-bottom" />
            <div aria-hidden="true" className="home-paper-veil" />
            <div className="relative z-10 overflow-hidden px-3.5 pb-2.5 pt-4 sm:px-5 sm:pb-3 sm:pt-5">
            {preferences.festivalDecorationsEnabled && activeFestival === 'christmas' && (
              <ChristmasHeaderBanner />
            )}
            {preferences.festivalDecorationsEnabled && activeFestival !== 'none' && (
              <div className="pointer-events-none absolute inset-0 opacity-30" aria-hidden="true">
                <FestivalHeaderAccent festival={activeFestival} />
              </div>
            )}

            {/* Row 1: Month + Year pickers | Prev / Today / Next */}
            <div className="relative z-10 flex items-center justify-between gap-2">
              <div key={`${viewYear}-${viewMonth}`} className={`min-w-0 ${headerAnimClass}`}>
                <h1 className="sr-only">
                  {monthName} {yearLabel}
                </h1>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    id="calendar-month-trigger"
                    aria-haspopup="dialog"
                    aria-label={`Select Nepali month, currently ${monthName}`}
                    onClick={onOpenMonthPicker}
                    className="pressable inline-flex min-h-[38px] items-center gap-1 rounded-xl px-1.5 transition-colors hover:bg-[var(--bg-subtle)]/75 focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    <span className="font-display text-[21px] font-extrabold leading-none tracking-[-0.02em] text-[var(--text-ink)] sm:text-[24px]">
                      {monthName}
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                    />
                  </button>

                  <button
                    type="button"
                    id="calendar-year-trigger"
                    aria-haspopup="dialog"
                    aria-label={`Select Nepali year, currently ${yearLabel}`}
                    onClick={onOpenYearPicker}
                    className="pressable inline-flex min-h-[38px] items-center gap-0.5 rounded-xl px-1.5 transition-colors hover:bg-[var(--bg-subtle)]/75 focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    <span className="tabular-nums font-display text-[21px] font-medium leading-none tracking-[-0.015em] text-[var(--text-secondary)] sm:text-[24px]">
                      {yearLabel}
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className="h-3 w-3 shrink-0 text-[var(--text-muted)]"
                    />
                  </button>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => startSlideCommit('prev')}
                  disabled={!canGoPrev}
                  aria-label="Previous BS month"
                  className="pressable disabled-control flex h-9 w-9 items-center justify-center rounded-full text-[var(--accent-ink)] hover:bg-[var(--accent-soft)] sm:h-9 sm:w-9"
                >
                  <ChevronLeft aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2.1} />
                </button>
                <button
                  type="button"
                  onClick={onJumpToday}
                  aria-label="Jump to today"
                  className="pressable home-control-pill min-h-[34px] whitespace-nowrap rounded-full px-3 text-[12px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-soft)] sm:min-h-[36px] sm:px-3.5"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => startSlideCommit('next')}
                  disabled={!canGoNext}
                  aria-label="Next BS month"
                  className="pressable disabled-control flex h-9 w-9 items-center justify-center rounded-full text-[var(--accent-ink)] hover:bg-[var(--accent-soft)] sm:h-9 sm:w-9"
                >
                  <ChevronRight aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2.1} />
                </button>
              </div>
            </div>

            {/* Row 2: AD date span | Compact Year overview trigger + BS/AD numeral format switcher */}
            <div className="relative z-10 mt-1 flex items-center justify-between gap-2 pl-1.5">
              <p className="tabular-nums truncate text-[12px] font-medium text-[var(--text-muted)]">
                {adSpanLabel}
              </p>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenYearlyOverview}
                  aria-label="Open 12-month yearly overview"
                  className="pressable home-control-pill inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[11.5px] font-semibold text-[var(--text-ink)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
                >
                  <LayoutGrid aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Year</span>
                </button>

                <div
                  role="group"
                  aria-label="Numeral script"
                  title="Switch between Nepali Devanagari (ने) and English (EN) numerals"
                  className="home-control-pill inline-flex h-8 shrink-0 items-center rounded-full p-0.5"
                >
                  <button
                    type="button"
                    aria-pressed={digitScript === 'ne'}
                    aria-label="Use Devanagari numerals (१२३)"
                    title="Devanagari numerals (१२३)"
                    onClick={() => onChangeDigitScript('ne')}
                    className={`pressable h-7 min-w-[32px] whitespace-nowrap rounded-full px-2 text-[11.5px] font-bold leading-none ${
                      digitScript === 'ne'
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                    }`}
                  >
                    ने
                  </button>
                  <button
                    type="button"
                    aria-pressed={digitScript === 'en'}
                    aria-label="Use English numerals (123)"
                    title="English numerals (123)"
                    onClick={() => onChangeDigitScript('en')}
                    className={`pressable h-7 min-w-[32px] whitespace-nowrap rounded-full px-2 text-[11.5px] font-bold leading-none ${
                      digitScript === 'en'
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                    }`}
                  >
                    EN
                  </button>
                </div>
              </div>
            </div>

            {/* Row 3: Sliding Month / Week / Agenda View Switcher + Mode Controls */}
            <div className="relative z-10 mt-2.5 flex min-h-[40px] flex-wrap items-center justify-between gap-2 pl-0.5">
              <div
                role="group"
                aria-label="Calendar view layout"
                className="home-control-pill relative inline-flex w-full items-center rounded-[14px] p-0.5 sm:w-auto sm:min-w-[276px]"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0.5 left-0.5 top-0.5 rounded-[12px] bg-[var(--accent)] will-change-transform motion-reduce:!transition-none"
                  style={{
                    width: 'calc((100% - 0.25rem) / 3)',
                    transform: `translate3d(${
                      (layoutView === 'month' ? 0 : layoutView === 'week' ? 1 : 2) * 100
                    }%, 0, 0)`,
                    transition: `transform 195ms ${MOTION_EASING.standard}`,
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
                ).map((mode) => {
                  const Icon = mode.icon;
                  const active = layoutView === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      data-testid={`calendar-view-${mode.id}`}
                      aria-pressed={active}
                      onClick={() => {
                        triggerHapticSelection();
                        setLayoutView(mode.id);
                      }}
                      className={`pressable relative z-10 inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[12px] px-3 text-[12px] font-semibold transition-colors ${
                        active
                          ? 'text-[var(--accent-contrast)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                      }`}
                    >
                      <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" strokeWidth={2.05} />
                      <span>{digitScript === 'ne' ? mode.labelNe : mode.labelEn}</span>
                    </button>
                  );
                })}
              </div>

              {layoutView === 'week' && (
                <div
                  role="group"
                  aria-label="Week navigation"
                  className="inline-flex w-full items-center justify-between gap-1 rounded-[14px] bg-[var(--bg-subtle)] p-0.5 sm:w-auto sm:justify-end"
                >
                  <button
                    type="button"
                    data-testid="calendar-week-prev"
                    onClick={() => handleShiftWeek(-7)}
                    aria-label="Previous week"
                    title="Previous week"
                    className="pressable inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-[var(--text-ink)] hover:bg-[var(--bg-surface)]"
                  >
                    <ChevronLeft aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />
                  </button>
                  {weekEntries.length > 0 && (
                    <span className="tabular-nums min-w-0 flex-1 truncate px-1 text-center text-[11.5px] font-semibold text-[var(--text-muted)] sm:flex-none sm:text-[12px]">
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
                    className="pressable inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-[var(--text-ink)] hover:bg-[var(--bg-surface)]"
                  >
                    <ChevronRight aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />
                  </button>
                </div>
              )}

              {layoutView === 'agenda' && (
                <div
                  role="group"
                  aria-label="Agenda filter"
                  className="inline-flex w-full items-center rounded-[14px] bg-[var(--bg-subtle)] p-0.5 sm:w-auto"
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
                      className={`pressable min-h-[40px] flex-1 whitespace-nowrap rounded-[12px] px-3 text-[12px] font-semibold sm:flex-none ${
                        agendaFilter === opt.id
                          ? 'bg-[var(--bg-surface)] text-[var(--text-ink)] shadow-xs'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {!hasCuratedHolidaysForYear(viewYear) && (
              <p className="relative z-10 mt-1.5 pl-1.5 text-[12px] font-medium text-[var(--text-muted)]">
                Full lunar festival dates not curated for {formatDigit(viewYear, digitScript)} BS yet
              </p>
            )}
          </div>

          {layoutView === 'month' && (
            <div key="layout-month" className="animate-home-view-settle relative z-10">
              {/* 7-column Weekday Header (respects Sunday vs Monday start) */}
              <div
                role="row"
                className="grid grid-cols-7 border-b border-[var(--border-hairline)]/80 px-2 sm:px-3"
              >
                {orderedWeekdays.map((wd) => {
                  const isSatHeader =
                    wd.index === 6 && saturdayColIsOff && preferences.enableHolidayStyling;
                  const isSunHeader =
                    wd.index === 0 && sundayColIsOff && preferences.enableHolidayStyling;
                  return (
                    <div
                      key={wd.index}
                      role="columnheader"
                      className={`py-2 text-center text-[12px] font-semibold tracking-wide ${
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

              {/* Smooth 3-panel Gesture-Based Month Swipe Carousel */}
              <div
                ref={carouselViewportRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={finishPointerDrag}
                onPointerCancel={finishPointerDrag}
                style={{ touchAction: 'pan-y' }}
                data-testid="calendar-swipe-viewport"
                className="relative overflow-hidden bg-transparent pb-8 select-none sm:pb-12"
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

            </div>
          )}

          {layoutView === 'week' && (
            <div key="layout-week" data-testid="calendar-week-view" className="animate-home-view-settle relative z-10 border-t border-[var(--border-hairline)]/80 bg-[var(--bg-surface)]">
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
                          <p className="mt-1 whitespace-nowrap text-[11px] font-semibold text-[var(--text-muted)]">
                            {digitScript === 'ne' ? wd.shortNe : wd.shortEn} · {formatAdDateShort(cell.ad)}
                          </p>
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="text-[13px] font-bold text-[var(--text-ink)]">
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
            <div key="layout-agenda" data-testid="calendar-agenda-view" className="animate-home-view-settle relative z-10 border-t border-[var(--border-hairline)]/80 bg-[var(--bg-surface)]">
              {monthAgendaEntries.length === 0 ? (
                <div className="px-5 py-10 text-center">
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
                            <p className="mt-1 whitespace-nowrap text-[11px] font-semibold text-[var(--text-muted)]">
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

          {layoutView === 'month' && (
            /* Clean adaptive legend matching distinct non-colour marker shapes */
            <div className="home-calendar-legend flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5 text-[12px] font-medium sm:px-5">
              <span className="inline-flex items-center gap-1.5">
                <HolidayShapeMarker accentKind="national" size="legend" />
                <span>{digitScript === 'ne' ? 'सार्वजनिक बिदा' : 'Holiday'}</span>
              </span>
              {saturdayColIsOff && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="font-display text-[12px] font-bold leading-none text-[var(--holiday)]"
                  >
                    {formatDigit(7, digitScript)}
                  </span>
                  <span>{digitScript === 'ne' ? 'शनिबार' : 'Saturday'}</span>
                </span>
              )}
              {sundayColIsOff && (
                <span className="inline-flex items-center gap-1.5">
                  <HolidayShapeMarker accentKind="weekly-sun" size="legend" />
                  <span>
                    {preferences.weeklyProfile === 'government'
                      ? 'Sun (Govt / Schools)'
                      : 'Sun (Custom off)'}
                  </span>
                </span>
              )}
              {preferences.showRegionalHolidays && (
                <span className="inline-flex items-center gap-1.5">
                  <HolidayShapeMarker accentKind="regional" size="legend" />
                  <span>{digitScript === 'ne' ? 'क्षेत्रीय' : 'Regional'}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <HolidayShapeMarker accentKind="cultural" size="legend" />
                <span>{digitScript === 'ne' ? 'सांस्कृतिक' : 'Cultural'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <BirthdayTriangleMarker size="legend" />
                <span>{digitScript === 'ne' ? 'जन्मदिन' : 'Birthday'}</span>
              </span>
              {upcomingReminders.length > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rotate-45 rounded-[1.5px] bg-[var(--personal)]"
                  />
                  <span>{digitScript === 'ne' ? 'रिमाइन्डर' : 'Reminder'}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <LunarSpecialMarker badge="purnima" size="legend" />
                <span>{digitScript === 'ne' ? 'पूर्णिमा' : 'Purnima'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <LunarSpecialMarker badge="ekadashi" size="legend" />
                <span>{digitScript === 'ne' ? 'एकादशी' : 'Ekadashi'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <LunarSpecialMarker badge="amavasya" size="legend" />
                <span>{digitScript === 'ne' ? 'औंसी' : 'Amavasya'}</span>
              </span>
            </div>
          )}
        </section>

        {/* Upcoming Events Dashboard (Today / Tomorrow / Next 7 days) */}
        <UpcomingDashboard
          dashboard={upcomingDashboard}
          preferences={preferences}
          onSelectDate={onSelectDate}
          onViewAll={onOpenAlerts}
          onOpenSettings={onOpenPersonalizationSettings}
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
              className={`${mobileSheetOverlay.panelClass} max-h-[86vh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[28px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pb-[env(safe-area-inset-bottom)] shadow-[var(--modal-shadow)] will-change-transform sm:rounded-[28px] sm:pb-0`}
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
