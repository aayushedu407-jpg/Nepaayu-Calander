import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { bsToAd } from './bsCalendar';
import {
  formatNepalSambat,
  formatTithiShort,
  formatTithiSummary,
  getPanchangaForDate,
  getSpecialLunarBadgeLabel,
} from './panchanga';

describe('Offline Panchanga & Tithi engine', () => {
  it('computes accurate sunrise tithi & paksha for BS 2083 lunar festivals', () => {
    const cases = [
      { bs: { year: 2083, month: 1, day: 18 }, tithi: 15, badge: 'purnima' as const, label: 'Buddha Jayanti 2083' },
      { bs: { year: 2083, month: 4, day: 9 }, tithi: 11, badge: 'ekadashi' as const, label: 'Harishayani Ekadashi 2083' },
      { bs: { year: 2083, month: 5, day: 12 }, tithi: 15, badge: 'purnima' as const, label: 'Janai Purnima 2083' },
      { bs: { year: 2083, month: 5, day: 19 }, tithi: 23, badge: null, label: 'Krishna Janmashtami 2083' },
      { bs: { year: 2083, month: 5, day: 29 }, tithi: 3, badge: null, label: 'Haritalika Teej 2083' },
      { bs: { year: 2083, month: 6, day: 25 }, tithi: 1, badge: null, label: 'Ghatasthapana 2083' },
      { bs: { year: 2083, month: 7, day: 4 }, tithi: 10, badge: null, label: 'Bijaya Dashami 2083' },
      { bs: { year: 2083, month: 7, day: 23 }, tithi: 30, badge: 'amavasya' as const, label: 'Laxmi Puja 2083' },
      { bs: { year: 2083, month: 7, day: 25 }, tithi: 2, badge: null, label: 'Bhai Tika 2083' },
      { bs: { year: 2083, month: 8, day: 5 }, tithi: 11, badge: 'ekadashi' as const, label: 'Haribodhini Ekadashi 2083' },
      { bs: { year: 2083, month: 9, day: 9 }, tithi: 15, badge: 'purnima' as const, label: 'Yomari Punhi 2083' },
      { bs: { year: 2083, month: 12, day: 8 }, tithi: 15, badge: 'purnima' as const, label: 'Fagu Purnima Terai 2083' },
    ];

    for (const c of cases) {
      const ad = bsToAd(c.bs);
      const p = getPanchangaForDate(ad, c.bs);
      assert.equal(p.tithiNumber, c.tithi, `Tithi mismatch on ${c.label}`);
      assert.equal(p.specialBadge, c.badge, `Special badge mismatch on ${c.label}`);
      assert.ok(p.nakshatraIndex >= 0 && p.nakshatraIndex < 27);
      assert.ok(p.yogaIndex >= 0 && p.yogaIndex < 27);
      assert.ok(p.illuminationPct >= 0 && p.illuminationPct <= 100);
    }
  });

  it('computes accurate sunrise tithi & Shravana Nakshatra on Bijaya Dashami 2084 BS', () => {
    const cases = [
      { bs: { year: 2084, month: 2, day: 6 }, tithi: 15, badge: 'purnima' as const }, // Buddha Jayanti 2084
      { bs: { year: 2084, month: 4, day: 32 }, tithi: 15, badge: 'purnima' as const }, // Janai Purnima 2084
      { bs: { year: 2084, month: 5, day: 17 }, tithi: 3, badge: null }, // Teej 2084
      { bs: { year: 2084, month: 5, day: 29 }, tithi: 15, badge: 'purnima' as const }, // Indra Jatra 2084
      { bs: { year: 2084, month: 6, day: 23 }, tithi: 10, badge: null }, // Bijaya Dashami 2084
      { bs: { year: 2084, month: 7, day: 12 }, tithi: 30, badge: 'amavasya' as const }, // Laxmi Puja 2084
      { bs: { year: 2084, month: 7, day: 14 }, tithi: 2, badge: null }, // Bhai Tika 2084
      { bs: { year: 2084, month: 7, day: 24 }, tithi: 11, badge: 'ekadashi' as const }, // Haribodhini Ekadashi 2084
      { bs: { year: 2084, month: 11, day: 28 }, tithi: 15, badge: 'purnima' as const }, // Fagu Purnima Terai 2084
    ];

    for (const c of cases) {
      const ad = bsToAd(c.bs);
      const p = getPanchangaForDate(ad, c.bs);
      assert.equal(p.tithiNumber, c.tithi, `Mismatch for ${c.bs.year}-${c.bs.month}-${c.bs.day}`);
      assert.equal(p.specialBadge, c.badge);
    }

    // Bijaya Dashami 2084 falls on Shravana Nakshatra
    const dashami2084 = getPanchangaForDate(bsToAd({ year: 2084, month: 6, day: 23 }), {
      year: 2084,
      month: 6,
      day: 23,
    });
    assert.equal(dashami2084.nakshatraEn, 'Shravana');
    assert.equal(dashami2084.tithiNameEn, 'Dashami');
  });

  it('transitions Nepal Sambat accurately on Kartik Shukla Pratipada (Mha Puja)', () => {
    const laxmi2083 = getPanchangaForDate(bsToAd({ year: 2083, month: 7, day: 23 }), { year: 2083, month: 7, day: 23 });
    const mha2083 = getPanchangaForDate(bsToAd({ year: 2083, month: 7, day: 24 }), { year: 2083, month: 7, day: 24 });
    assert.equal(laxmi2083.nepalSambatYear, 1146);
    assert.equal(mha2083.nepalSambatYear, 1147);

    const laxmi2084 = getPanchangaForDate(bsToAd({ year: 2084, month: 7, day: 12 }), { year: 2084, month: 7, day: 12 });
    const mha2084 = getPanchangaForDate(bsToAd({ year: 2084, month: 7, day: 13 }), { year: 2084, month: 7, day: 13 });
    assert.equal(laxmi2084.nepalSambatYear, 1147);
    assert.equal(mha2084.nepalSambatYear, 1148);
  });

  it('formats Nepali & English Panchanga strings and Kathmandu sunrise/sunset times', () => {
    const bs = { year: 2083, month: 9, day: 9 };
    const ad = bsToAd(bs);
    const p = getPanchangaForDate(ad, bs);

    assert.equal(formatTithiSummary(p, 'ne'), 'मार्गशीर्ष शुक्ल पक्ष पूर्णिमा');
    assert.equal(formatTithiSummary(p, 'en'), 'Mangsir Shukla Purnima');
    assert.equal(formatTithiShort(p, 'ne'), 'पूर्णिमा');
    assert.equal(formatNepalSambat(p.nepalSambatYear, 'ne'), 'ने.सं. ११४७');
    assert.equal(formatNepalSambat(p.nepalSambatYear, 'en'), 'NS 1147');
    assert.equal(getSpecialLunarBadgeLabel('ekadashi', 'ne'), 'एकादशी');
    assert.match(p.sunriseEn, /^\d{2}:\d{2} AM$/);
    assert.match(p.sunsetEn, /^\d{2}:\d{2} PM$/);
  });
});
