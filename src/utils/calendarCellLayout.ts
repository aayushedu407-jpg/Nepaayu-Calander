import type { BsDate, DayAccentKind } from '../types/calendar';
import type { SpecialLunarBadge } from './panchanga';

export type CellMarkerKind = 'holiday' | 'birthday' | 'lunar' | 'reminder';

export interface CellMarkerDescriptor {
  kind: CellMarkerKind;
  accentKind?: DayAccentKind;
  lunarBadge?: Exclude<SpecialLunarBadge, null>;
}

export interface CappedCellMarkers {
  visible: CellMarkerDescriptor[];
  overflowCount: number;
  totalCount: number;
}

/**
 * Caps visible indicator marks inside a calendar grid cell so busy days stay
 * aligned and scannable across narrow mobile viewports.
 *
 * Priority order: holiday -> birthday -> special lunar day -> reminder.
 */
export function capCellMarkers(
  params: {
    hasHoliday: boolean;
    holidayAccentKind: DayAccentKind;
    hasBirthday: boolean;
    specialLunarBadge: SpecialLunarBadge;
    hasReminder: boolean;
  },
  maxVisible = 3,
): CappedCellMarkers {
  const safeMax = Math.max(1, maxVisible);
  const all: CellMarkerDescriptor[] = [];

  if (params.hasHoliday) {
    all.push({ kind: 'holiday', accentKind: params.holidayAccentKind });
  }
  if (params.hasBirthday) {
    all.push({ kind: 'birthday' });
  }
  if (params.specialLunarBadge) {
    all.push({ kind: 'lunar', lunarBadge: params.specialLunarBadge });
  }
  if (params.hasReminder) {
    all.push({ kind: 'reminder' });
  }

  if (all.length <= safeMax) {
    return {
      visible: all,
      overflowCount: 0,
      totalCount: all.length,
    };
  }

  // Reserve one slot for the "+N" overflow badge when exceeding maxVisible.
  const keepCount = Math.max(1, safeMax - 1);
  return {
    visible: all.slice(0, keepCount),
    overflowCount: all.length - keepCount,
    totalCount: all.length,
  };
}

/**
 * Checks whether the viewed month/year matches Kathmandu today.
 */
export function isViewingTodayMonth(
  viewYear: number,
  viewMonth: number,
  todayBs: BsDate,
): boolean {
  return viewYear === todayBs.year && viewMonth === todayBs.month;
}

/**
 * Computes how many trailing spacer cells are needed so every BS month
 * (29, 30, 31, or 32 days) renders a stable 6-row (42-cell) calendar grid
 * with zero vertical layout jump while paging between months.
 */
export function getStandardGridSpacerCount(cellCount: number, targetRows = 6): number {
  const targetCells = Math.max(1, targetRows) * 7;
  if (cellCount >= targetCells) return 0;
  return targetCells - cellCount;
}

/**
 * Determines directional slide orientation when switching between
 * Month (0), Week (1), and Agenda (2) views.
 */
export function resolveLayoutSwitchDirection(
  prevView: 'month' | 'week' | 'agenda',
  nextView: 'month' | 'week' | 'agenda',
): 'next' | 'prev' | 'none' {
  const order = { month: 0, week: 1, agenda: 2 } as const;
  if (order[nextView] > order[prevView]) return 'next';
  if (order[nextView] < order[prevView]) return 'prev';
  return 'none';
}
