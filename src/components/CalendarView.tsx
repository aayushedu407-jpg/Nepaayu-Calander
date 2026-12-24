import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { getMergedHolidaysForYear } from '../data/nepalHolidays';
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
  formatDigit,
  getAdSpanLabelForBsMonth,
  getBsMonthName,
  sameBsDate,
  shiftBsMonth,
} from '../utils/bsCalendar';
import { resolveDayOffClassification } from '../utils/holidayRules';
import {
  applyBoundaryResistance,
  lockSwipeAxis,
  resolveSwipeDecision,
  type SwipeAxis,
  type SwipeDirection,
} from '../utils/swipe';
import { DateDetailPanel } from './DateDetailPanel';
import { FestivalHeaderAccent } from './FestivalDecoration';

interface CalendarViewProps {
  viewYear: number;
  viewMonth: number;
  monthDirection: 'next' | 'prev' | 'none';
  cells: CalendarCellData[];
  todayBs: BsDate;
  selectedDate: BsDate;
  preferences: AppPreferences;
  activeFestival: ResolvedFestivalId;
  customHolidays: Holiday[];
  upcomingBirthdays: UpcomingBirthday[];
  upcomingReminders: UpcomingReminder[];
  mobileSheetOpen: boolean;
  onCloseMobileSheet: () => void;
  onChangeDigitScript: (script: DigitScript) => void;
  onSelectDate: (bs: BsDate, openSheet?: boolean) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onOpenMonthPicker: () => void;
  onOpenYearPicker: () => void;
  onJumpToday: () => void;
  onAddBirthday: (bs: BsDate) => void;
  onEditBirthday: (birthday: UpcomingBirthday) => void;
  onDeleteBirthday: (birthday: UpcomingBirthday) => void;
  onAddReminder: (bs: BsDate) => void;
  onEditReminder: (reminder: CustomReminder) => void;
  onDeleteReminder: (reminder: CustomReminder) => void;
  onAddHoliday: (bs: BsDate) => void;
  onEditHoliday: (holiday: Holiday) => void;
  onDeleteHoliday: (holiday: Holiday) => void;
}

const SLIDE_DURATION_MS = 320;
const SNAP_BACK_DURATION_MS = 260;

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
      ? 'bg-[var(--bg-subtle)]/70 ring-[1.5px] ring-[var(--accent)] text-[var(--text-ink)]'
      : 'bg-transparent text-[var(--text-faint)] hover:bg-[var(--bg-subtle)]/45';
  }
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
  remindersCount: number;
  isSelected: boolean;
  preferences: AppPreferences;
  isGhostPanel?: boolean;
  onSelectDate: (bs: BsDate, openSheet?: boolean) => void;
}

const CalendarDayCell = memo(function CalendarDayCell({
  cell,
  status,
  remindersCount,
  isSelected,
  preferences,
  isGhostPanel = false,
  onSelectDate,
}: CalendarDayCellProps) {
  const { digitScript } = preferences;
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

  return (
    <button
      type="button"
      role={isGhostPanel ? undefined : 'gridcell'}
      tabIndex={isGhostPanel ? -1 : undefined}
      aria-selected={isGhostPanel ? undefined : isSelected}
      aria-label={isGhostPanel ? undefined : ariaParts.join(', ')}
      onClick={isGhostPanel ? undefined : () => onSelectDate(cell.bs, true)}
      className={`pressable group relative flex min-h-[54px] min-w-0 flex-col items-center justify-between overflow-hidden rounded-[14px] px-0.5 py-1.5 text-center focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-0 sm:min-h-[86px] sm:items-stretch sm:rounded-[18px] sm:p-2 sm:text-left ${surfaceClass} ${
        isSelected && !isGhostPanel ? 'animate-cell-pop' : ''
      }`}
    >
      {/* Top row: centered BS day on mobile, BS + AD corner on desktop */}
      <div className="flex w-full min-w-0 flex-col items-center sm:flex-row sm:items-start sm:justify-between sm:gap-0.5">
        <span
          className={`tabular-nums font-display inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-0.5 text-[14px] font-bold leading-none sm:h-8 sm:min-w-8 sm:px-1 sm:text-[17px] ${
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
              ? 'text-[var(--text-faint)]/70'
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
          <span className="hidden truncate text-[10px] font-semibold leading-tight text-[var(--birthday-ink)] sm:block">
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

          {(hasHoliday || hasBirthday || hasReminder) && (
            <span
              className={`flex shrink-0 items-center gap-[3px] ${
                cell.isCurrentMonth ? '' : 'opacity-55'
              }`}
            >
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
                  className="h-[5px] w-[5px] rounded-full bg-[var(--birthday)] sm:h-1.5 sm:w-1.5"
                />
              )}
              {hasReminder && (
                <span
                  aria-hidden="true"
                  className="h-[4.5px] w-[4.5px] rotate-45 rounded-[1px] bg-[var(--personal)] sm:h-[5.5px] sm:w-[5.5px]"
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
  todayBs,
  selectedDate,
  preferences,
  activeFestival,
  customHolidays,
  upcomingBirthdays,
  upcomingReminders,
  mobileSheetOpen,
  onCloseMobileSheet,
  onChangeDigitScript,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
  onOpenMonthPicker,
  onOpenYearPicker,
  onJumpToday,
  onAddBirthday,
  onEditBirthday,
  onDeleteBirthday,
  onAddReminder,
  onEditReminder,
  onDeleteReminder,
  onAddHoliday,
  onEditHoliday,
  onDeleteHoliday,
}: CalendarViewProps) {
  const { digitScript } = preferences;

  const canGoPrev = !(viewYear === BS_MIN_YEAR && viewMonth === 1);
  const canGoNext = !(viewYear === BS_MAX_YEAR && viewMonth === 12);

  // Gesture carousel state (compositor-only translate3d over a 3-panel track)
  const carouselViewportRef = useRef<HTMLDivElement | null>(null);
  const dragStartXRef = useRef(0);
  const dragStartYRef = useRef(0);
  const dragStartTimeRef = useRef(0);
  const dragAxisRef = useRef<SwipeAxis>('none');
  const activePointerIdRef = useRef<number | null>(null);
  const justSwipedRef = useRef(false);
  const pendingCommitRef = useRef<SwipeDirection>('none');
  const commitTimerRef = useRef<number | null>(null);
  const lastDragPxRef = useRef(0);

  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [slideTarget, setSlideTarget] = useState<'idle' | 'prev' | 'next' | 'snap'>('idle');
  const [isDragging, setIsDragging] = useState(false);

  const prefersReducedMotion = useCallback(
    () =>
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
    [],
  );

  // Clear pending timer cleanly on unmount
  useEffect(() => {
    return () => {
      if (commitTimerRef.current) window.clearTimeout(commitTimerRef.current);
    };
  }, []);

  // Reset track to center instantly once viewYear/viewMonth actually commits
  useEffect(() => {
    if (commitTimerRef.current) {
      window.clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
    pendingCommitRef.current = 'none';
    setSlideTarget('idle');
    setDragOffsetPx(0);
    setIsDragging(false);
    lastDragPxRef.current = 0;
  }, [viewYear, viewMonth]);

  const startSlideCommit = useCallback(
    (direction: 'prev' | 'next') => {
      if (pendingCommitRef.current !== 'none') return;
      if (direction === 'prev' && !canGoPrev) return;
      if (direction === 'next' && !canGoNext) return;

      if (prefersReducedMotion()) {
        if (direction === 'next') onNextMonth();
        else onPrevMonth();
        return;
      }

      pendingCommitRef.current = direction;
      setIsDragging(false);
      setDragOffsetPx(0);
      lastDragPxRef.current = 0;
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
    [canGoNext, canGoPrev, onNextMonth, onPrevMonth, prefersReducedMotion],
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
      setSlideTarget('idle');
      setDragOffsetPx(0);
      lastDragPxRef.current = 0;
    }
  }, [onNextMonth, onPrevMonth, slideTarget]);

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (pendingCommitRef.current !== 'none') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      activePointerIdRef.current = e.pointerId;
      dragStartXRef.current = e.clientX;
      dragStartYRef.current = e.clientY;
      dragStartTimeRef.current = performance.now();
      dragAxisRef.current = 'none';
      lastDragPxRef.current = 0;
    },
    [],
  );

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
          setIsDragging(true);
          setSlideTarget('idle');
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors in synthetic test environments
          }
        }
      }

      if (dragAxisRef.current === 'horizontal') {
        const resisted = applyBoundaryResistance(dx, canGoPrev, canGoNext);
        lastDragPxRef.current = resisted;
        setDragOffsetPx(resisted);
      }
    },
    [canGoNext, canGoPrev],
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

      if (dragAxisRef.current !== 'horizontal') {
        dragAxisRef.current = 'none';
        return;
      }

      const dx = lastDragPxRef.current;
      const elapsedMs = performance.now() - dragStartTimeRef.current;
      const containerWidth = carouselViewportRef.current?.clientWidth || 360;
      dragAxisRef.current = 'none';
      setIsDragging(false);

      // Guard date cells from firing a click after a horizontal drag gesture
      justSwipedRef.current = true;
      window.setTimeout(() => {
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
        setDragOffsetPx(0);
        lastDragPxRef.current = 0;
        if (Math.abs(dx) > 2 && !prefersReducedMotion()) {
          setSlideTarget('snap');
        } else {
          setSlideTarget('idle');
        }
      }
    },
    [canGoNext, canGoPrev, prefersReducedMotion, startSlideCommit],
  );

  const handleGuardedSelectDate = useCallback(
    (bs: BsDate, openSheet?: boolean) => {
      if (justSwipedRef.current || isDragging || pendingCommitRef.current !== 'none') return;
      onSelectDate(bs, openSheet);
    },
    [isDragging, onSelectDate],
  );

  const remindersByDateKey = useMemo(() => {
    const map = new Map<string, UpcomingReminder[]>();
    for (const rem of upcomingReminders) {
      const key = `${rem.bsYear}-${rem.bsMonth}-${rem.bsDay}`;
      const existing = map.get(key);
      if (existing) existing.push(rem);
      else map.set(key, [rem]);
    }
    return map;
  }, [upcomingReminders]);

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
        remindersCount: remindersByDateKey.get(makeBsKey(cell.bs))?.length ?? 0,
      })),
    [cells, preferences, remindersByDateKey],
  );

  // Adjacent month grids rendered cleanly inside the 3-panel swipe track
  const prevMonthMeta = useMemo(
    () => (canGoPrev ? shiftBsMonth(viewYear, viewMonth, -1) : null),
    [canGoPrev, viewYear, viewMonth],
  );
  const nextMonthMeta = useMemo(
    () => (canGoNext ? shiftBsMonth(viewYear, viewMonth, 1) : null),
    [canGoNext, viewYear, viewMonth],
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
    ).map((cell) => ({
      cell,
      status: resolveDayOffClassification(
        cell.bs,
        cell.weekdayIndex,
        cell.holidays,
        preferences,
      ),
      remindersCount: remindersByDateKey.get(makeBsKey(cell.bs))?.length ?? 0,
    }));
  }, [prevMonthMeta, customHolidays, todayBs, upcomingBirthdays, preferences, remindersByDateKey]);

  const nextMonthEntries = useMemo(() => {
    if (!nextMonthMeta) return [];
    const hols = getMergedHolidaysForYear(nextMonthMeta.year, customHolidays);
    return buildMonthGrid(
      nextMonthMeta.year,
      nextMonthMeta.month,
      todayBs,
      hols,
      upcomingBirthdays,
    ).map((cell) => ({
      cell,
      status: resolveDayOffClassification(
        cell.bs,
        cell.weekdayIndex,
        cell.holidays,
        preferences,
      ),
      remindersCount: remindersByDateKey.get(makeBsKey(cell.bs))?.length ?? 0,
    }));
  }, [nextMonthMeta, customHolidays, todayBs, upcomingBirthdays, preferences, remindersByDateKey]);

  const selectedEntry = useMemo(
    () =>
      cellEntries.find((e) => sameBsDate(e.cell.bs, selectedDate)) ??
      cellEntries.find((e) => e.cell.isToday) ??
      cellEntries.find((e) => e.cell.isCurrentMonth) ??
      cellEntries[0],
    [cellEntries, selectedDate],
  );

  // Enrich adjacent-month selections accurately without jumping the displayed month
  const enrichedSelection = useMemo(() => {
    if (!selectedEntry) return null;
    const rawCell = selectedEntry.cell;
    if (rawCell.isCurrentMonth) {
      return {
        cell: rawCell,
        status: selectedEntry.status,
        remindersForDate: remindersByDateKey.get(makeBsKey(rawCell.bs)) ?? [],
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
      remindersForDate: remindersByDateKey.get(makeBsKey(rawCell.bs)) ?? [],
    };
  }, [selectedEntry, customHolidays, upcomingBirthdays, preferences, remindersByDateKey]);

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
        : isDragging
          ? `translate3d(calc(-33.333333% + ${dragOffsetPx}px), 0, 0)`
          : 'translate3d(-33.333333%, 0, 0)';

  const trackTransition =
    isDragging || slideTarget === 'idle'
      ? 'none'
      : `transform ${slideTarget === 'snap' ? SNAP_BACK_DURATION_MS : SLIDE_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;

  const headerAnimClass =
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
    <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-3.5 px-4 pb-3 pt-2.5 sm:gap-6 sm:px-6 sm:py-5 lg:grid-cols-[minmax(0,1fr)_356px] lg:items-start">
      {/* Main 7-column BS Calendar Card */}
      <section
        aria-label="Monthly BS calendar"
        className="botanical-card overflow-hidden rounded-[24px]"
      >
        {/* Clean compact Month Navigation Toolbar + integrated numeral script toggle */}
        <div className="relative overflow-hidden px-3.5 pb-2.5 pt-3 sm:px-5 sm:pb-3 sm:pt-3.5">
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
                  className="pressable inline-flex items-center gap-1 rounded-xl px-1.5 py-1 transition-colors hover:bg-[var(--bg-subtle)]/80 focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <span className="font-display text-[22px] font-extrabold leading-none tracking-tight text-[var(--text-ink)] sm:text-[24px]">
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
                  className="pressable inline-flex items-center gap-0.5 rounded-xl px-1.5 py-1 transition-colors hover:bg-[var(--bg-subtle)]/80 focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <span className="tabular-nums font-display text-[22px] font-light leading-none tracking-tight text-[var(--text-muted)] sm:text-[24px]">
                    {yearLabel}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0 text-[var(--text-muted)]"
                  />
                </button>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => startSlideCommit('prev')}
                disabled={!canGoPrev}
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
                onClick={() => startSlideCommit('next')}
                disabled={!canGoNext}
                aria-label="Next BS month"
                className="pressable flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--accent-ink)] hover:bg-[var(--accent-soft)] disabled:opacity-35 sm:h-9 sm:w-9"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={2.2} />
              </button>
            </div>
          </div>

          {/* Row 2: AD date span | compact ने / EN numeral script switcher */}
          <div className="relative z-10 mt-1.5 flex items-center justify-between gap-2 pl-1.5">
            <p className="tabular-nums text-[11px] font-medium text-[var(--text-muted)] sm:text-xs">
              {adSpanLabel}
            </p>

            <div
              role="group"
              aria-label="Calendar display format"
              className="inline-flex shrink-0 items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] p-0.5"
            >
              <button
                type="button"
                aria-pressed={digitScript === 'ne'}
                onClick={() => onChangeDigitScript('ne')}
                className={`pressable h-6 whitespace-nowrap rounded-full px-2.5 text-[11px] font-bold tracking-wide leading-none ${
                  digitScript === 'ne'
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                }`}
              >
                BS
              </button>
              <button
                type="button"
                aria-pressed={digitScript === 'en'}
                onClick={() => onChangeDigitScript('en')}
                className={`pressable h-6 whitespace-nowrap rounded-full px-2.5 text-[11px] font-bold tracking-wide leading-none ${
                  digitScript === 'en'
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                }`}
              >
                AD
              </button>
            </div>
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
            onTransitionEnd={handleTrackTransitionEnd}
            data-testid="calendar-swipe-track"
            data-sliding={slideTarget}
            data-dragging={isDragging ? 'true' : 'false'}
            style={{
              width: '300%',
              transform: trackTransform,
              transition: trackTransition,
            }}
            className="flex items-start will-change-transform"
          >
            {/* Previous Month Panel */}
            <div
              aria-hidden="true"
              className="grid w-1/3 shrink-0 grid-cols-7 gap-1 px-2 py-2 sm:gap-1.5 sm:p-2.5"
            >
              {prevMonthEntries.map(({ cell, status, remindersCount }) => (
                <CalendarDayCell
                  key={`prev-${makeBsKey(cell.bs)}`}
                  cell={cell}
                  status={status}
                  remindersCount={remindersCount}
                  isSelected={false}
                  preferences={preferences}
                  isGhostPanel
                  onSelectDate={handleGuardedSelectDate}
                />
              ))}
            </div>

            {/* Active Current Month Panel */}
            <div
              role="grid"
              aria-label={`${monthName} ${yearLabel} dates`}
              data-testid="calendar-grid"
              className="grid w-1/3 shrink-0 grid-cols-7 gap-1 px-2 py-2 sm:gap-1.5 sm:p-2.5"
            >
              {cellEntries.map(({ cell, status, remindersCount }) => (
                <CalendarDayCell
                  key={makeBsKey(cell.bs)}
                  cell={cell}
                  status={status}
                  remindersCount={remindersCount}
                  isSelected={sameBsDate(cell.bs, selectedDate)}
                  preferences={preferences}
                  onSelectDate={handleGuardedSelectDate}
                />
              ))}
            </div>

            {/* Next Month Panel */}
            <div
              aria-hidden="true"
              className="grid w-1/3 shrink-0 grid-cols-7 gap-1 px-2 py-2 sm:gap-1.5 sm:p-2.5"
            >
              {nextMonthEntries.map(({ cell, status, remindersCount }) => (
                <CalendarDayCell
                  key={`next-${makeBsKey(cell.bs)}`}
                  cell={cell}
                  status={status}
                  remindersCount={remindersCount}
                  isSelected={false}
                  preferences={preferences}
                  isGhostPanel
                  onSelectDate={handleGuardedSelectDate}
                />
              ))}
            </div>
          </div>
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
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--birthday)]" />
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

      {/* Selected Day Agenda */}
      <div className="lg:sticky lg:top-[84px]">
        {selectedCell && selectedStatus && (
          <DateDetailPanel
            cell={selectedCell}
            status={selectedStatus}
            remindersForDate={selectedReminders}
            digitScript={digitScript}
            onAddBirthday={onAddBirthday}
            onEditBirthday={onEditBirthday}
            onDeleteBirthday={onDeleteBirthday}
            onAddReminder={onAddReminder}
            onEditReminder={onEditReminder}
            onDeleteReminder={onDeleteReminder}
            onAddHoliday={onAddHoliday}
            onEditHoliday={onEditHoliday}
            onDeleteHoliday={onDeleteHoliday}
            showQuickActions={false}
          />
        )}
      </div>

      {/* Date click popup sheet / dialog with quick-add actions (portaled to escape tab stacking context) */}
      {mobileSheetOpen &&
        selectedCell &&
        selectedStatus &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="animate-backdrop-enter fixed inset-0 z-[60] flex items-end justify-center bg-black/45 p-0 dark:bg-black/65 sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Selected date details"
            onClick={onCloseMobileSheet}
          >
            <div
              className="animate-sheet-enter max-h-[86vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-[var(--bg-surface)] pb-[env(safe-area-inset-bottom)] sm:rounded-[28px] sm:bg-transparent sm:pb-0"
              onClick={(e) => e.stopPropagation()}
            >
              <DateDetailPanel
                cell={selectedCell}
                status={selectedStatus}
                remindersForDate={selectedReminders}
                digitScript={digitScript}
                showQuickActions
                onAddBirthday={(bs) => {
                  onCloseMobileSheet();
                  onAddBirthday(bs);
                }}
                onEditBirthday={(b) => {
                  onCloseMobileSheet();
                  onEditBirthday(b);
                }}
                onDeleteBirthday={onDeleteBirthday}
                onAddReminder={(bs) => {
                  onCloseMobileSheet();
                  onAddReminder(bs);
                }}
                onEditReminder={(r) => {
                  onCloseMobileSheet();
                  onEditReminder(r);
                }}
                onDeleteReminder={onDeleteReminder}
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
          </div>,
          document.body,
        )}
    </div>
  );
}
