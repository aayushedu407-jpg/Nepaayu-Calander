import type { AdDate, BsDate, DigitScript } from '../types/calendar';
import {
  WEEKDAYS,
  formatAdDateFull,
  formatBsDateFull,
} from './bsCalendar';
import { getTopOpenOverlay, type OverlayState } from './navigationStack';

export type DateSheetOpenAction = 'open' | 'update' | 'blocked';

export const SHEET_DISMISS_DISTANCE_PX = 88;
export const SHEET_DISMISS_VELOCITY_PX_PER_MS = 0.52;
export const SHEET_FLICK_MIN_DISTANCE_PX = 32;
export const SHEET_MAX_UPWARD_STRETCH_PX = 18;

/**
 * Guards against opening duplicate date sheets or opening a sheet underneath
 * an already-open blocking dialog (modal, picker, search, converter, backup).
 */
export function canOpenDateSheet(overlays: OverlayState): DateSheetOpenAction {
  const higherOverlay = getTopOpenOverlay({
    ...overlays,
    mobileSheetOpen: false,
  });
  if (higherOverlay !== null) {
    return 'blocked';
  }
  if (overlays.mobileSheetOpen) {
    return 'update';
  }
  return 'open';
}

/**
 * Pure vertical drag offset mapper for bottom-sheet swipe-down-to-dismiss.
 * Downward drags follow 1:1; upward drags apply damped resistance clamped to -18px.
 */
export function resolveSheetDragOffset(dy: number): number {
  if (!Number.isFinite(dy)) return 0;
  if (dy >= 0) return dy;
  const resisted = Math.round(dy * 0.22);
  return Math.max(-SHEET_MAX_UPWARD_STRETCH_PX, resisted);
}

/**
 * Determines whether releasing a vertical drag gesture should dismiss the sheet.
 */
export function shouldDismissSheetDrag(params: {
  dy: number;
  elapsedMs: number;
  distanceThreshold?: number;
  velocityThreshold?: number;
  flickMinDistance?: number;
}): boolean {
  const {
    dy,
    elapsedMs,
    distanceThreshold = SHEET_DISMISS_DISTANCE_PX,
    velocityThreshold = SHEET_DISMISS_VELOCITY_PX_PER_MS,
    flickMinDistance = SHEET_FLICK_MIN_DISTANCE_PX,
  } = params;

  if (!Number.isFinite(dy) || dy <= 0) return false;
  if (dy >= distanceThreshold) return true;

  const safeElapsed = Math.max(16, elapsedMs);
  const velocity = dy / safeElapsed;
  return dy >= flickMinDistance && velocity >= velocityThreshold;
}

/**
 * Resolves the date sheet header lines so Bikram Sambat date, Gregorian date,
 * and day of the week are always shown regardless of global dateDisplayMode.
 */
export function formatSheetDateHeader(params: {
  bs: BsDate;
  ad: AdDate;
  weekdayIndex: number;
  digitScript: DigitScript;
  preferAdPrimary?: boolean;
}): {
  weekdayLabel: string;
  primaryTitle: string;
  secondarySubtitle: string;
} {
  const { bs, ad, weekdayIndex, digitScript, preferAdPrimary = false } = params;
  const weekday = WEEKDAYS[weekdayIndex] ?? WEEKDAYS[0];
  const weekdayLabel =
    digitScript === 'ne' ? `${weekday.ne} · ${weekday.en}` : weekday.en;
  const bsPrimary = formatBsDateFull(bs, digitScript);
  const bsAlternate =
    digitScript === 'ne'
      ? `${formatBsDateFull(bs, 'en')} BS`
      : formatBsDateFull(bs, 'ne');
  const adFull = formatAdDateFull(ad);

  if (preferAdPrimary) {
    return {
      weekdayLabel,
      primaryTitle: adFull,
      secondarySubtitle: `${bsPrimary} BS · ${bsAlternate}`,
    };
  }

  return {
    weekdayLabel,
    primaryTitle: bsPrimary,
    secondarySubtitle: `${adFull} · ${bsAlternate}`,
  };
}

/**
 * Pure non-mutating selection helper ensuring selecting a calendar date never
 * mutates existing records arrays or stored BS date references.
 */
export function cloneBsDate(bs: BsDate): BsDate {
  return { year: bs.year, month: bs.month, day: bs.day };
}

/**
 * Hides repeated date, tithi/panchanga, and holiday sections in the inline
 * day detail card when Today is already shown in the top Today summary card.
 */
export function shouldHideRepeatedTodaySummary(params: {
  isToday: boolean;
  embedded: boolean;
}): boolean {
  return params.isToday && !params.embedded;
}

