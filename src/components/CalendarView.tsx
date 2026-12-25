import { ChevronDown, ChevronLeft, ChevronRight, LayoutGrid } from 'lucide-react';
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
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
import { buildReminderDayMapForMonth, doesReminderAppearOnBsDate } from '../utils/reminders';
import {
  applyBoundaryResistance,
  lockSwipeAxis,
  resolveSwipeDecision,
  type SwipeAxis,
  type SwipeDirection,
} from '../utils/swipe';
import type { UpcomingDashboardData } from '../utils/upcomingDashboard';
import { DateDetailPanel } from './DateDetailPanel';
import { FestivalHeaderAccent } from './FestivalDecoration';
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
  activeFestival: ResolvedFestivalId;
  customHolidays: Holiday[];
  upcomingBirthdays: UpcomingBirthday[];
  upcomingReminders: UpcomingReminder[];
  upcomingDashboard: UpcomingDashboardData;
  mobileSheetOpen: boolean;
  onCloseMobileSheet: () => void;
  onCloseMobileSheetSilent?: () => void;
  onChangeDigitScript: (script: DigitScript) => void;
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

function makeBsKey(bs: BsDate): string {
  return `${bs.year}-${bs.month}-${bs.day}`;
}

function getCellSurfaceStyle(
  accentKind: DayAccentKind,
  isCurrentMonth: boolean,
  isToday: boolean,
  isSelected: boolean,
  prefs: AppPreferences,
): string {
  if (!isCurrentMonth) {
    return isSelected
      ? 'bg-[var(--bg-subtle)]/70 ring-[1.5px] ring-inset ring-[var(--accent)] text-[var(--text-ink)]'
      : 'bg-transparent text-[var(--text-faint)] hover:bg-[var(--bg-subtle)]/45';
  }
  if (isToday) {
    return isSelected
      ? 'bg-[var(--accent-soft)]/75 ring-[1.5px] ring-inset ring-[var(--accent)]'
      : 'bg-transparent hover:bg-[var(--bg-subtle)]/60';
  }
  if (!prefs.enableHolidayStyling) {
    return isSelected
      ? 'bg-[var(--accent-soft)]/55 ring-[1.5px] ring-inset ring-[var(--accent)]'
      : 'bg-transparent hover:bg-[var(--bg-subtle)]/70';
  }

  const style = prefs.holidayAccentStyle;
  const selectedRing = isSelected
    ? ' ring-[1.5px] ring-inset ring-[var(--accent)]'
    : '';

  if (style === 'minimal-dot') {
    return `${isSelected ? 'bg-[var(--accent-soft)]/55' : 'bg-[var(--bg-surface-alt)] hover:bg-[var(--bg-subtle)]'}${selectedRing}`;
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
        return `${isSelected ? 'bg-[var(--accent-soft)]/55' : 'bg-[var(--bg-surface-alt)] hover:bg-[var(--bg-subtle)]'}${selectedRing}`;
    }
  }

  switch (accentKind) {
    case 'national':
      return `bg-[var(--holiday-soft)]${selectedRing}`;
    case 'weekly-sat':
      return `${isSelected ? 'bg-[var(--accent-soft)]' : 'bg-transparent hover:bg-[var(--bg-subtle)]'}${selectedRing}`;
    case 'weekly-sun':
      return `bg-[var(--weekly-sun-soft)]${selectedRing}`;
    case 'regional':
      return `bg-[var(--regional-soft)]${selectedRing}`;
    case 'cultural':
      return `bg-[var(--cultural-soft)]${selectedRing}`;
    case 'personal':
      return `bg-[var(--personal-soft)]${selectedRing}`;
    default:
      return `${isSelected ? 'bg-[var(--accent-soft)]' : 'bg-transparent hover:bg-[var(--bg-subtle)]'}${selectedRing}`;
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
          className={`${isLegend ? 'h-[4px] w-2.5' : 'h-[3.5px] w-[7px] sm:h-1 sm:w-2'} rounded-full bg-[var(--weekly-sun)]`}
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
          className={`${isLegend ? 'h-2 w-2' : 'h-[5px] w-[5px] sm:h-1.5 sm:w-1.5'} rounded-[1.5px] bg-[var(--cultural)]`}
        />
      );
    case 'personal':
      return (
        <span
          aria-hidden="true"
          className={`${isLegend ? 'h-2 w-2' : 'h-[5.5px] w-[5.5px] sm:h-1.5 sm:w-1.5'} rounded-[1px] border-[1.5px] border-[var(--personal)]`}
        />
      );
    case 'national':
    case 'weekly-sat':
    default:
      return (
        <span
          aria-hidden="true"
          className={`${isLegend ? 'h-2 w-2' : 'h-[5px] w-[5px] sm:h-1.5 sm:w-1.5'} rounded-full bg-[var(--holiday)]`}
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

interface CalendarDayCellProps {
  cell: CalendarCellData;
  status: DayOffClassification;
  remindersCount: number;
  isSelected: boolean;
  isTabStop: boolean;
  preferences: AppPreferences;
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
        className="min-h-[56px] sm:min-h-[86px]"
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

  return (
    <button
      type="button"
      data-cell-key={isGhostPanel ? undefined : cellKey}
      role={isGhostPanel ? undefined : 'gridcell'}
      tabIndex={isGhostPanel ? -1 : isTabStop ? 0 : -1}
      aria-current={cell.isToday && !isGhostPanel ? 'date' : undefined}
      aria-selected={isGhostPanel ? undefined : isSelected}
      aria-label={isGhostPanel ? undefined : ariaParts.join(', ')}
      onClick={isGhostPanel ? undefined : () => onSelectDate(cell.bs, true)}
      onKeyDown={isGhostPanel || !onGridKeyDown || !cellKey ? undefined : (e) => onGridKeyDown(e, cellKey)}
      className={`pressable group relative flex min-h-[56px] min-w-0 flex-col items-center justify-between overflow-hidden rounded-[14px] px-0.5 py-1.5 text-center focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-0 sm:min-h-[86px] sm:items-stretch sm:rounded-[16px] sm:p-2 sm:text-left ${surfaceClass} ${
        isSelected && !isGhostPanel ? 'animate-cell-pop' : ''
      }`}
    >
      <div className="flex w-full min-w-0 flex-col items-center gap-0.5 sm:flex-row sm:items-start sm:justify-between">
        <span
          className={`tabular-nums font-display inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-0.5 text-[15px] font-bold leading-none transition-colors sm:h-8 sm:min-w-8 sm:px-1 sm:text-[17px] ${
            cell.isToday
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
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
            className={`tabular-nums font-mono shrink-0 text-[11px] leading-none sm:pt-1.5 ${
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

        {cell.isCurrentMonth && cell.birthdays.length > 0 && (
          <span className="hidden truncate text-[12px] font-semibold leading-tight text-[var(--birthday-ink)] sm:block">
            {cell.birthdays.length === 1
              ? `B'day: ${cell.birthdays[0].name.split(' ')[0]}`
              : `${cell.birthdays.length} birthdays`}
          </span>
        )}

        <div className="flex h-[7px] w-full min-w-0 items-center justify-center gap-1 sm:h-auto sm:justify-between sm:gap-0.5">
          {showOffLabel ? (
            <span
              className={`hidden whitespace-nowrap text-[12px] font-extrabold leading-none tracking-[0.02em] sm:inline ${getLabelColorClass(
                status.accentKind,
              )}`}
            >
              {status.shortLabel}
            </span>
          ) : (
            <span className="hidden sm:inline" />
          )}

          {(hasHoliday || hasBirthday || hasReminder) && (
            <span
              className={`flex shrink-0 items-center gap-[3px] ${
                cell.isCurrentMonth ? '' : 'opacity-75'
              }`}
            >
              {hasHoliday && <HolidayShapeMarker accentKind={status.accentKind} />}
              {hasBirthday && <BirthdayTriangleMarker />}
              {hasReminder && (
                <span
                  aria-hidden="true"
                  className="h-[5px] w-[5px] rotate-45 rounded-[1px] bg-[var(--personal)] sm:h-[5.5px] sm:w-[5.5px]"
                />
              )}
            </span>
          )}
        </div>
      </div>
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
  preferences: AppPreferences;
  isGhostPanel?: boolean;
  ariaLabel?: string;
  keyPrefix?: string;
  onSelectDate: (bs: BsDate, openSheet?: boolean) => void;
  onNavigateMonth?: (direction: 'prev' | 'next') => void;
}

const CalendarMonthGridPanel = memo(function CalendarMonthGridPanel({
  entries,
  selectedDate,
  preferences,
  isGhostPanel = false,
  ariaLabel,
  keyPrefix = '',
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
        onNavigateMonth?.('prev');
      } else if (action.type === 'next-month') {
        onNavigateMonth?.('next');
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
      className="grid w-1/3 shrink-0 grid-cols-7 gap-1 px-2.5 py-2.5 sm:gap-1.5 sm:p-3"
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
  activeFestival,
  customHolidays,
  upcomingBirthdays,
  upcomingReminders,
  upcomingDashboard,
  mobileSheetOpen,
  onCloseMobileSheet,
  onCloseMobileSheetSilent,
  onChangeDigitScript,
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

  const handleTrackTransitionEnd = useCallback(() => {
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
  }, [applyTrackDragOffset, onNextMonth, onPrevMonth, slideTarget]);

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
            preferences,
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
      preferences,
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
          preferences,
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
    preferences,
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
          preferences,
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
    preferences,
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
      preferences,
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
    preferences,
  ]);

  const selectedCell = enrichedSelection?.cell;
  const selectedStatus = enrichedSelection?.status ?? null;
  const selectedReminders = enrichedSelection?.remindersForDate ?? [];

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

  const mobileSheetOverlay = useOverlayPresence(mobileSheetOpen, onCloseMobileSheet, 'sheet');

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-4 px-3.5 py-3.5 sm:gap-6 sm:px-6 sm:py-6 lg:grid-cols-[minmax(0,1fr)_356px] lg:items-start">
      {/* Left column: Today Strip + Main 7-column BS Calendar + Upcoming Events Dashboard */}
      <div className="min-w-0 space-y-4 sm:space-y-5">
        {(() => {
          const todayWeekday = WEEKDAYS[todayWeekdayIndex];
          const nextBirthday = upcomingBirthdays[0] ?? null;
          const todayHolidayNames = todayHolidays
            .map((h) => (digitScript === 'ne' && h.titleNe ? h.titleNe : h.titleEn))
            .join(' · ');
          const hasMetaLine = Boolean(todayHolidayNames) || Boolean(nextBirthday);

          return (
            <section
              aria-label="Today summary"
              className="botanical-card rounded-[22px] px-4 py-3 sm:px-5 sm:py-3.5"
            >
              <div className="flex items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-display tabular-nums text-[22px] font-extrabold leading-tight tracking-tight text-[var(--text-ink)] sm:text-[26px]">
                    {formatBsDateFull(todayBs, digitScript)}
                    <span className="ml-1.5 text-[12px] font-semibold text-[var(--text-muted)] sm:text-[13px]">
                      {digitScript === 'ne' ? 'बि.सं.' : 'BS'}
                    </span>
                  </p>
                  <p className="tabular-nums mt-0.5 truncate text-[12px] font-medium text-[var(--text-muted)] sm:text-[13px]">
                    <span>{digitScript === 'ne' ? todayWeekday.ne : todayWeekday.en}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{formatAdDateFull(todayAd)}</span>
                  </p>
                </div>
                <span className="shrink-0 text-[12px] font-semibold text-[var(--accent-ink)]">
                  Today
                </span>
              </div>

              {hasMetaLine && (
                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--border-hairline)] pt-2 text-[12px] font-medium">
                  {todayHolidayNames && (
                    <p className="flex min-w-0 items-center gap-1.5 text-[var(--holiday-ink)]">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--holiday)]"
                      />
                      <span className="truncate">{todayHolidayNames}</span>
                    </p>
                  )}
                  {nextBirthday && (
                    <p className="flex min-w-0 items-center gap-1.5 text-[var(--birthday-ink)]">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--birthday)]"
                      />
                      <span className="truncate">
                        {nextBirthday.name} · {formatCountdownLabel(nextBirthday.daysUntil)}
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
          className="botanical-card overflow-hidden rounded-[22px]"
        >
          <div className="relative overflow-hidden px-3.5 pb-2.5 pt-3 sm:px-5 sm:pb-3 sm:pt-3.5">
            {activeFestival === 'christmas' && (
              <div
                aria-hidden="true"
                className="christmas-banner pointer-events-none absolute inset-0 overflow-hidden select-none"
              >
                <svg
                  className="h-full w-full"
                  viewBox="0 0 760 116"
                  preserveAspectRatio="xMaxYMin slice"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <defs>
                    <linearGradient id="xmas-hill-back" x1="470" y1="68" x2="760" y2="116" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#9FC0B4" stopOpacity="0.45" />
                      <stop offset="100%" stopColor="#D7E6DF" stopOpacity="0.9" />
                    </linearGradient>
                    <linearGradient id="xmas-hill-front" x1="510" y1="84" x2="760" y2="116" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#DCEAE3" stopOpacity="0.7" />
                      <stop offset="100%" stopColor="#F5FAF7" stopOpacity="0.95" />
                    </linearGradient>
                    <radialGradient id="xmas-bauble-red" cx="35%" cy="32%" r="65%">
                      <stop offset="0%" stopColor="#F06A78" />
                      <stop offset="55%" stopColor="#C8283B" />
                      <stop offset="100%" stopColor="#7C1422" />
                    </radialGradient>
                    <radialGradient id="xmas-bauble-gold" cx="35%" cy="32%" r="65%">
                      <stop offset="0%" stopColor="#FCE7A2" />
                      <stop offset="55%" stopColor="#D8A63D" />
                      <stop offset="100%" stopColor="#8E6518" />
                    </radialGradient>
                    <radialGradient id="xmas-bauble-pine" cx="35%" cy="32%" r="65%">
                      <stop offset="0%" stopColor="#5BB07F" />
                      <stop offset="55%" stopColor="#1E603B" />
                      <stop offset="100%" stopColor="#0E341E" />
                    </radialGradient>
                    <radialGradient id="xmas-bauble-pearl" cx="35%" cy="30%" r="70%">
                      <stop offset="0%" stopColor="#FFFFFF" />
                      <stop offset="65%" stopColor="#EAE5D8" />
                      <stop offset="100%" stopColor="#B8C2BC" />
                    </radialGradient>
                  </defs>

                  {/* Soft layered snowy hills on the lower-right */}
                  <path
                    d="M420 116C485 96 545 84 612 90C668 95 712 68 760 62V116H420Z"
                    fill="url(#xmas-hill-back)"
                  />
                  {/* Distant tiny evergreens on right ridge */}
                  <g fill="#215338" opacity="0.65">
                    <path d="M676 74L681 58L686 74H676Z" />
                    <path d="M674 79L681 65L688 79H674Z" />
                    <path d="M726 67L732 48L738 67H726Z" />
                    <path d="M724 72L732 56L740 72H724Z" />
                    <path d="M741 68L746 53L751 68H741Z" />
                    <path d="M739 73L746 59L753 73H739Z" />
                  </g>
                  <path
                    d="M495 116C555 101 612 94 672 98C710 100 738 86 760 80V116H495Z"
                    fill="url(#xmas-hill-front)"
                  />

                  {/* Subtle stars along top center-right */}
                  <g>
                    <path
                      d="M412 14L413.3 18.2L417.5 19.5L413.3 20.8L412 25L410.7 20.8L406.5 19.5L410.7 18.2L412 14Z"
                      fill="#DFB350"
                    />
                    <path
                      d="M506 20L507.1 23.4L510.5 24.5L507.1 25.6L506 29L504.9 25.6L501.5 24.5L504.9 23.4L506 20Z"
                      fill="#DFB350"
                      opacity="0.85"
                    />
                    <path
                      d="M604 34L605.4 38.4L609.8 39.8L605.4 41.2L604 45.6L602.6 41.2L598.2 39.8L602.6 38.4L604 34Z"
                      fill="#C89B35"
                      opacity="0.9"
                    />
                    <path
                      d="M716 42L717 45L720 46L717 47L716 50L715 47L712 46L715 45L716 42Z"
                      fill="#E8C76A"
                      opacity="0.85"
                    />
                    <circle cx="342" cy="11" r="1.4" fill="#DFB350" opacity="0.65" />
                    <circle cx="468" cy="10" r="1.2" fill="#E8F0EC" opacity="0.8" />
                    <circle cx="562" cy="46" r="1.3" fill="#DFB350" opacity="0.6" />
                    <circle cx="654" cy="28" r="1.4" fill="#F0F5F2" opacity="0.85" />
                    <circle cx="696" cy="54" r="1.1" fill="#DFB350" opacity="0.7" />
                  </g>

                  {/* Delicate arching pine branches draped along the top-right edge */}
                  <g strokeLinecap="round">
                    {/* Far sweeping branch */}
                    <path d="M465 -2C515 10 568 18 628 14C678 10 722 18 764 28" stroke="#16402A" strokeWidth="2.5" />
                    {/* Secondary drooping twig on right */}
                    <path d="M618 12C646 24 684 30 724 28" stroke="#1B4D31" strokeWidth="2" />
                    {/* Fine pine needles */}
                    <path d="M482 3L474 11M494 5L487 14M506 8L500 18M518 11L513 21M530 13L526 23M542 14L539 24M554 15L552 25M566 15L565 25M578 15L579 25M590 14L592 24M602 14L606 23M614 13L619 22M626 12L632 22M638 11L645 20M650 11L658 19M662 12L671 20M674 13L684 21M686 15L696 23M698 17L708 25M710 19L720 27M722 21L732 30M734 23L744 33M746 25L756 36" stroke="#225E3B" strokeWidth="2" />
                    <path d="M490 3L482 -4M508 8L501 -1M526 12L520 2M544 14L539 4M562 15L559 4M580 15L578 4M598 14L598 3M616 13L618 2M634 11L639 0M652 11L659 1M670 13L679 3M688 15L698 5M706 18L716 8M724 21L734 11M742 24L752 14" stroke="#2F7A4D" strokeWidth="1.9" />
                    <path d="M626 16L621 26M639 21L636 31M653 25L652 35M667 27L667 37M681 29L682 39M695 29L698 39M709 29L714 38" stroke="#18472C" strokeWidth="1.8" />
                    <path d="M645 20L640 12M660 24L656 15M675 26L673 16M690 27L690 17M705 27L707 17" stroke="#3B8F5B" strokeWidth="1.6" />
                    {/* Small snowy pine cluster far right */}
                    <path d="M712 2L726 14M724 1L740 15M736 1L752 16M748 2L762 17" stroke="#143A24" strokeWidth="2.4" />
                    <path d="M716 6L722 4M729 9L737 6M742 12L750 9" stroke="#EDF5F0" strokeWidth="1.4" opacity="0.8" />
                  </g>

                  {/* Tiny holly berries tucked into pine needles */}
                  <g fill="#C8283B">
                    <circle cx="556" cy="14" r="2.2" />
                    <circle cx="560.5" cy="16.5" r="2" />
                    <circle cx="555" cy="18.5" r="1.9" />
                    <circle cx="678" cy="14" r="2.3" />
                    <circle cx="683" cy="16" r="2" />
                    <circle cx="679.5" cy="19" r="1.8" />
                  </g>

                  {/* Hanging baubles on slender gold cords */}
                  <g>
                    {/* Small pearl bauble */}
                    <line x1="538" y1="0" x2="538" y2="27" stroke="#C79F44" strokeWidth="1" />
                    <rect x="535.5" y="26" width="5" height="3" rx="0.8" fill="#C79F44" />
                    <circle cx="538" cy="35" r="7" fill="url(#xmas-bauble-pearl)" />
                    <ellipse cx="535.5" cy="32.5" rx="2" ry="1.2" transform="rotate(-30 535.5 32.5)" fill="#FFFFFF" opacity="0.85" />

                    {/* Red focal bauble */}
                    <line x1="584" y1="0" x2="584" y2="39" stroke="#C79F44" strokeWidth="1.1" />
                    <rect x="581" y="38" width="6" height="3.5" rx="1" fill="#D4A641" />
                    <circle cx="584" cy="51" r="10.5" fill="url(#xmas-bauble-red)" />
                    <ellipse cx="580.5" cy="47" rx="3" ry="1.6" transform="rotate(-32 580.5 47)" fill="#FFFFFF" opacity="0.45" />

                    {/* Tall emerald/pine bauble */}
                    <line x1="636" y1="0" x2="636" y2="29" stroke="#C79F44" strokeWidth="1" />
                    <rect x="633.5" y="28" width="5" height="3" rx="0.8" fill="#D4A641" />
                    <circle cx="636" cy="39" r="8.5" fill="url(#xmas-bauble-pine)" />
                    <ellipse cx="633" cy="35.8" rx="2.3" ry="1.3" transform="rotate(-30 633 35.8)" fill="#FFFFFF" opacity="0.4" />

                    {/* Warm gold bauble */}
                    <line x1="686" y1="0" x2="686" y2="41" stroke="#C79F44" strokeWidth="1.1" />
                    <rect x="683" y="40" width="6" height="3.5" rx="1" fill="#B98A28" />
                    <circle cx="686" cy="52" r="9.5" fill="url(#xmas-bauble-gold)" />
                    <ellipse cx="682.8" cy="48.5" rx="2.7" ry="1.5" transform="rotate(-30 682.8 48.5)" fill="#FFFFFF" opacity="0.55" />

                    {/* Far-right petite crimson bauble */}
                    <line x1="736" y1="0" x2="736" y2="24" stroke="#C79F44" strokeWidth="1" />
                    <rect x="733.8" y="23" width="4.4" height="2.8" rx="0.8" fill="#D4A641" />
                    <circle cx="736" cy="31.5" r="6.5" fill="url(#xmas-bauble-red)" />
                    <ellipse cx="733.8" cy="29.3" rx="1.8" ry="1" transform="rotate(-30 733.8 29.3)" fill="#FFFFFF" opacity="0.48" />
                  </g>
                </svg>
              </div>
            )}
            {preferences.festivalDecorationsEnabled && activeFestival !== 'none' && (
              <div className="pointer-events-none absolute inset-0 opacity-45" aria-hidden="true">
                <FestivalHeaderAccent festival={activeFestival} />
              </div>
            )}

            {/* Row 1: Month + Year pickers | Prev / Today / Next */}
            <div className="relative z-10 flex items-center justify-between gap-2">
              <div key={`${viewYear}-${viewMonth}`} className={`min-w-0 ${headerAnimClass}`}>
                <h1 className="sr-only">
                  {monthName} {yearLabel}
                </h1>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    id="calendar-month-trigger"
                    aria-haspopup="dialog"
                    aria-label={`Select Nepali month, currently ${monthName}`}
                    onClick={onOpenMonthPicker}
                    className="pressable inline-flex min-h-[40px] items-center gap-1 rounded-xl px-1.5 transition-colors hover:bg-[var(--bg-subtle)]/80 focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    <span className="font-display text-[21px] font-extrabold leading-none tracking-tight text-[var(--text-ink)] sm:text-[24px]">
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
                    className="pressable inline-flex min-h-[40px] items-center gap-0.5 rounded-xl px-1.5 transition-colors hover:bg-[var(--bg-subtle)]/80 focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    <span className="tabular-nums font-display text-[21px] font-light leading-none tracking-tight text-[var(--text-muted)] sm:text-[24px]">
                      {yearLabel}
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className="h-3 w-3 shrink-0 text-[var(--text-muted)]"
                    />
                  </button>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => startSlideCommit('prev')}
                  disabled={!canGoPrev}
                  aria-label="Previous BS month"
                  className="pressable disabled-control flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
                >
                  <ChevronLeft aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />
                </button>
                <button
                  type="button"
                  onClick={onJumpToday}
                  aria-label="Jump to today"
                  className="pressable min-h-[40px] whitespace-nowrap rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-[12px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-soft)] sm:px-3.5"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => startSlideCommit('next')}
                  disabled={!canGoNext}
                  aria-label="Next BS month"
                  className="pressable disabled-control flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
                >
                  <ChevronRight aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />
                </button>
              </div>
            </div>

            {/* Row 2: AD date span | Year overview trigger + compact BS/AD numeral format switcher */}
            <div className="relative z-10 mt-2 flex items-center justify-between gap-2 pl-1.5">
              <p className="tabular-nums truncate text-[12px] font-medium text-[var(--text-muted)]">
                {adSpanLabel}
              </p>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenYearlyOverview}
                  aria-label="Open 12-month yearly overview"
                  className="pressable inline-flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-full bg-[var(--bg-subtle)] px-3 text-[12px] font-semibold text-[var(--text-ink)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
                >
                  <LayoutGrid aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Year</span>
                </button>

                <div
                  role="group"
                  aria-label="Numeral script format"
                  className="inline-flex shrink-0 items-center rounded-full bg-[var(--bg-subtle)] p-0.5"
                >
                  <button
                    type="button"
                    aria-pressed={digitScript === 'ne'}
                    aria-label="Use Nepali Devanagari numerals (BS)"
                    onClick={() => onChangeDigitScript('ne')}
                    className={`pressable h-9 min-w-[40px] whitespace-nowrap rounded-full px-2.5 text-[12px] font-bold leading-none tracking-wide ${
                      digitScript === 'ne'
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                    }`}
                  >
                    BS
                  </button>
                  <button
                    type="button"
                    aria-pressed={digitScript === 'en'}
                    aria-label="Use English numerals (AD)"
                    onClick={() => onChangeDigitScript('en')}
                    className={`pressable h-9 min-w-[40px] whitespace-nowrap rounded-full px-2.5 text-[12px] font-bold leading-none tracking-wide ${
                      digitScript === 'en'
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                    }`}
                  >
                    AD
                  </button>
                </div>
              </div>
            </div>

            {!hasCuratedHolidaysForYear(viewYear) && (
              <p className="relative z-10 mt-1.5 pl-1.5 text-[12px] font-medium text-[var(--text-muted)]">
                Holidays not added yet
              </p>
            )}
          </div>

          {/* 7-column Weekday Header (respects Sunday vs Monday start) */}
          <div
            role="row"
            className="grid grid-cols-7 border-b border-[var(--border-hairline)] px-2.5 sm:px-3"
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
            className="relative overflow-hidden bg-[var(--bg-surface)] select-none"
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
                preferences={preferences}
                isGhostPanel
                keyPrefix="prev-"
                onSelectDate={handleGuardedSelectDate}
              />

              <CalendarMonthGridPanel
                entries={cellEntries}
                selectedDate={selectedDate}
                preferences={preferences}
                ariaLabel={`${monthName} ${yearLabel} dates`}
                onSelectDate={handleGuardedSelectDate}
                onNavigateMonth={(dir) => startSlideCommit(dir)}
              />

              <CalendarMonthGridPanel
                entries={nextMonthEntries}
                selectedDate={null}
                preferences={preferences}
                isGhostPanel
                keyPrefix="next-"
                onSelectDate={handleGuardedSelectDate}
              />
            </div>
          </div>

          {/* Clean adaptive legend matching distinct non-colour marker shapes */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[var(--border-hairline)] px-4 py-2.5 text-[12px] font-medium text-[var(--text-muted)] sm:px-5">
            <span className="inline-flex items-center gap-1.5">
              <HolidayShapeMarker accentKind="national" size="legend" />
              <span>Holiday</span>
            </span>
            {saturdayColIsOff && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="font-display text-[12px] font-bold leading-none text-[var(--holiday)]"
                >
                  {formatDigit(7, digitScript)}
                </span>
                <span>Saturday</span>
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
                <span>Regional</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <HolidayShapeMarker accentKind="cultural" size="legend" />
              <span>Cultural</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <BirthdayTriangleMarker size="legend" />
              <span>Birthday</span>
            </span>
            {upcomingReminders.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rotate-45 rounded-[1.5px] bg-[var(--personal)]"
                />
                <span>Reminder</span>
              </span>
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
                onViewDailyAgenda={handleViewDailyAgenda}
                onAddBirthday={(bs) => {
                  closeMobileSheetQuietly();
                  onAddBirthday(bs);
                }}
                onEditBirthday={(b) => {
                  closeMobileSheetQuietly();
                  onEditBirthday(b);
                }}
                onDeleteBirthday={onDeleteBirthday}
                onOpenBirthdayProfile={(b) => {
                  closeMobileSheetQuietly();
                  onOpenBirthdayProfile?.(b);
                }}
                onAddReminder={(bs) => {
                  closeMobileSheetQuietly();
                  onAddReminder(bs);
                }}
                onEditReminder={(r) => {
                  closeMobileSheetQuietly();
                  onEditReminder(r);
                }}
                onDeleteReminder={onDeleteReminder}
                onToggleReminderComplete={onToggleReminderComplete}
                onSnoozeReminder={onSnoozeReminder}
                onAddHoliday={(bs) => {
                  closeMobileSheetQuietly();
                  onAddHoliday(bs);
                }}
                onEditHoliday={(h) => {
                  closeMobileSheetQuietly();
                  onEditHoliday(h);
                }}
                onDeleteHoliday={onDeleteHoliday}
                onClose={onCloseMobileSheet}
              />
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
});
