import assert from 'node:assert/strict';
import test from 'node:test';
import {
  adToBs,
  bsToAd,
  daysInBsMonth,
  formatAdDateFull,
  formatBsDateFull,
  getWeekdayIndex,
} from './bsCalendar';
import {
  SHEET_DISMISS_DISTANCE_PX,
  SHEET_MAX_UPWARD_STRETCH_PX,
  canOpenDateSheet,
  cloneBsDate,
  formatSheetDateHeader,
  resolveSheetDragOffset,
  shouldDismissSheetDrag,
  shouldHideRepeatedTodaySummary,
} from './dateSheet';
import type { OverlayState } from './navigationStack';

function emptyOverlays(overrides: Partial<OverlayState> = {}): OverlayState {
  return {
    backupOpen: false,
    holidayModalOpen: false,
    birthdayModalOpen: false,
    reminderModalOpen: false,
    pickerSheetOpen: false,
    reminderDetailOpen: false,
    mobileSheetOpen: false,
    ...overrides,
  };
}

test('canOpenDateSheet prevents duplicate sheets and occluded sheets', () => {
  assert.equal(canOpenDateSheet(emptyOverlays()), 'open');
  assert.equal(canOpenDateSheet(emptyOverlays({ mobileSheetOpen: true })), 'update');
  assert.equal(canOpenDateSheet(emptyOverlays({ birthdayModalOpen: true })), 'blocked');
  assert.equal(canOpenDateSheet(emptyOverlays({ reminderModalOpen: true })), 'blocked');
  assert.equal(canOpenDateSheet(emptyOverlays({ holidayModalOpen: true })), 'blocked');
  assert.equal(canOpenDateSheet(emptyOverlays({ searchOpen: true })), 'blocked');
  assert.equal(canOpenDateSheet(emptyOverlays({ pickerSheetOpen: true })), 'blocked');
  assert.equal(
    canOpenDateSheet(emptyOverlays({ mobileSheetOpen: true, backupOpen: true })),
    'blocked',
  );
});

test('resolveSheetDragOffset tracks downward drags 1:1 and dampens upward drag', () => {
  assert.equal(resolveSheetDragOffset(0), 0);
  assert.equal(resolveSheetDragOffset(42), 42);
  assert.equal(resolveSheetDragOffset(140), 140);
  assert.equal(resolveSheetDragOffset(-20), -4);
  assert.equal(resolveSheetDragOffset(-200), -SHEET_MAX_UPWARD_STRETCH_PX);
  assert.equal(resolveSheetDragOffset(Number.NaN), 0);
});

test('shouldDismissSheetDrag respects distance threshold, fast flick, and ignores jitter', () => {
  assert.equal(shouldDismissSheetDrag({ dy: -40, elapsedMs: 100 }), false);
  assert.equal(shouldDismissSheetDrag({ dy: 0, elapsedMs: 100 }), false);
  assert.equal(shouldDismissSheetDrag({ dy: 24, elapsedMs: 30 }), false); // too short even if fast
  assert.equal(shouldDismissSheetDrag({ dy: 60, elapsedMs: 400 }), false); // too slow & short
  assert.equal(
    shouldDismissSheetDrag({ dy: SHEET_DISMISS_DISTANCE_PX, elapsedMs: 500 }),
    true,
  );
  assert.equal(shouldDismissSheetDrag({ dy: 48, elapsedMs: 70 }), true); // brisk downward flick
});

test('formatSheetDateHeader always includes BS date, Gregorian date, and weekday', () => {
  const bs = { year: 2083, month: 1, day: 1 };
  const ad = bsToAd(bs);
  const weekdayIndex = getWeekdayIndex(ad);
  const enHeader = formatSheetDateHeader({ bs, ad, weekdayIndex, digitScript: 'en' });
  assert.equal(enHeader.primaryTitle, formatBsDateFull(bs, 'en'));
  assert.ok(enHeader.secondarySubtitle.includes(formatAdDateFull(ad)));
  assert.ok(enHeader.secondarySubtitle.includes(formatBsDateFull(bs, 'ne')));
  assert.ok(enHeader.weekdayLabel.length > 0);

  const neHeader = formatSheetDateHeader({ bs, ad, weekdayIndex, digitScript: 'ne' });
  assert.equal(neHeader.primaryTitle, formatBsDateFull(bs, 'ne'));
  assert.ok(neHeader.secondarySubtitle.includes(formatAdDateFull(ad)));
  assert.ok(neHeader.secondarySubtitle.includes(`${formatBsDateFull(bs, 'en')} BS`));
  assert.ok(neHeader.weekdayLabel.includes('·'));

  const adPrimaryHeader = formatSheetDateHeader({
    bs,
    ad,
    weekdayIndex,
    digitScript: 'en',
    preferAdPrimary: true,
  });
  assert.equal(adPrimaryHeader.primaryTitle, formatAdDateFull(ad));
  assert.ok(adPrimaryHeader.secondarySubtitle.includes(formatBsDateFull(bs, 'en')));
});

test('date selection round-trips BS <-> AD accurately across boundaries and never mutates input', () => {
  const samples = [
    { year: 2082, month: 12, day: daysInBsMonth(2082, 12) }, // end of BS year
    { year: 2083, month: 1, day: 1 }, // Nepali New Year
    { year: 2083, month: 4, day: daysInBsMonth(2083, 4) }, // summer 31/32-day month boundary
    { year: 2083, month: 9, day: 10 }, // Dec 25, 2026 area
  ];

  const savedEvents = Object.freeze([
    Object.freeze({ id: 'e1', bsYear: 2083, bsMonth: 1, bsDay: 1 }),
    Object.freeze({ id: 'e2', bsYear: 2083, bsMonth: 9, bsDay: 10 }),
  ]);

  for (const original of samples) {
    const selected = cloneBsDate(original);
    assert.deepEqual(selected, original);
    assert.notEqual(selected, original);
    const ad = bsToAd(selected);
    const backToBs = adToBs(ad);
    assert.deepEqual(backToBs, selected);
  }

  assert.equal(savedEvents.length, 2);
  assert.deepEqual(savedEvents[0], { id: 'e1', bsYear: 2083, bsMonth: 1, bsDay: 1 });
});

test('shouldHideRepeatedTodaySummary hides repeated header/tithi/holiday only for inline Today panel', () => {
  assert.equal(shouldHideRepeatedTodaySummary({ isToday: true, embedded: false }), true);
  assert.equal(shouldHideRepeatedTodaySummary({ isToday: true, embedded: true }), false);
  assert.equal(shouldHideRepeatedTodaySummary({ isToday: false, embedded: false }), false);
  assert.equal(shouldHideRepeatedTodaySummary({ isToday: false, embedded: true }), false);
});
