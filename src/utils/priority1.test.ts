import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getBuiltInHolidaysForYear,
  hasCuratedHolidaysForYear,
  NEPAL_HOLIDAYS_2084,
} from '../data/nepalHolidays';
import { bsToAd, isValidBsDate } from './bsCalendar';
import { isValidReminderRecord } from './storage';

describe('Priority 1 regression checks', () => {
  it('validates reminder time bounds strictly (00:00–23:59)', () => {
    const base = {
      id: 'rem-1',
      title: 'Morning Puja',
      bsYear: 2083,
      bsMonth: 1,
      bsDay: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    assert.equal(isValidReminderRecord({ ...base, time: '00:00' }), true);
    assert.equal(isValidReminderRecord({ ...base, time: '08:30' }), true);
    assert.equal(isValidReminderRecord({ ...base, time: '23:59' }), true);
    assert.equal(isValidReminderRecord({ ...base, time: undefined }), true);
    assert.equal(isValidReminderRecord({ ...base, time: '24:00' }), false);
    assert.equal(isValidReminderRecord({ ...base, time: '25:99' }), false);
    assert.equal(isValidReminderRecord({ ...base, time: '12:60' }), false);
    assert.equal(isValidReminderRecord({ ...base, time: '8:00' }), false);
  });

  it('provides valid unique BS 2084 curated holidays and major lunar festivals', () => {
    assert.equal(hasCuratedHolidaysForYear(2083), true);
    assert.equal(hasCuratedHolidaysForYear(2084), true);
    assert.equal(hasCuratedHolidaysForYear(2085), false);

    const hols = getBuiltInHolidaysForYear(2084);
    assert.equal(hols, NEPAL_HOLIDAYS_2084);
    assert.ok(hols.length >= 30);

    const seenIds = new Set<string>();
    for (const h of hols) {
      assert.equal(h.bsYear, 2084, `Expected 2084 for ${h.id}`);
      assert.equal(seenIds.has(h.id), false, `Duplicate ID: ${h.id}`);
      seenIds.add(h.id);
      assert.equal(
        isValidBsDate({ year: h.bsYear, month: h.bsMonth, day: h.bsDay }),
        true,
        `Invalid BS date for ${h.id}`,
      );
      const ad = bsToAd({ year: h.bsYear, month: h.bsMonth, day: h.bsDay });
      assert.ok(ad.year === 2027 || ad.year === 2028);
    }

    const ids = new Set(hols.map((h) => h.id));
    for (const expected of [
      'np-2084-new-year',
      'np-2084-buddha-jayanti',
      'np-2084-janai-purnima',
      'np-2084-teej',
      'np-2084-ghatasthapana',
      'np-2084-bijaya-dashami',
      'np-2084-laxmi-puja',
      'np-2084-bhai-tika',
      'np-2084-chhath',
      'np-2084-maha-shivaratri',
      'np-2084-holi-hills',
      'np-2084-holi-terai',
    ]) {
      assert.ok(ids.has(expected), `Missing ${expected}`);
    }
  });
});
