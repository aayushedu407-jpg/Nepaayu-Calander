import type { Holiday } from '../types/calendar';
import { adToBs, daysInBsMonth } from '../utils/bsCalendar';

/**
 * Curated official & cultural Nepal holidays for BS 2083 (2026-2027 AD),
 * verified against Ministry of Home Affairs notice & Panchanga dates.
 */
export const NEPAL_HOLIDAYS_2083: Holiday[] = [
  {
    id: 'np-2083-new-year',
    bsYear: 2083,
    bsMonth: 1,
    bsDay: 1,
    titleEn: 'Nepali New Year (Bisket Jatra)',
    titleNe: 'नयाँ वर्ष २०८३',
    category: 'Public',
    description: 'First day of Bikram Sambat 2083, celebrated nationwide with family gatherings and fairs.',
  },
  {
    id: 'np-2083-loktantra',
    bsYear: 2083,
    bsMonth: 1,
    bsDay: 11,
    titleEn: 'Loktantra Diwas (Democracy Restoration Day)',
    titleNe: 'लोकतन्त्र दिवस',
    category: 'Cultural',
    description: 'Commemorates the restoration of democracy in Nepal in 2063 BS.',
  },
  {
    id: 'np-2083-buddha-jayanti',
    bsYear: 2083,
    bsMonth: 1,
    bsDay: 18,
    titleEn: 'Buddha Jayanti & Ubhauli Parva',
    titleNe: 'बुद्ध जयन्ती तथा उभौली पर्व',
    category: 'Public',
    description: 'Marks the birth, enlightenment, and Mahaparinirvana of Gautama Buddha, alongside Kirat Ubhauli and International Labour Day.',
  },
  {
    id: 'np-2083-republic-day',
    bsYear: 2083,
    bsMonth: 2,
    bsDay: 15,
    titleEn: 'Republic Day (Ganatantra Diwas)',
    titleNe: 'गणतन्त्र दिवस',
    category: 'Public',
    description: 'National day celebrating the declaration of the Federal Democratic Republic of Nepal.',
  },
  {
    id: 'np-2083-dahi-chiura',
    bsYear: 2083,
    bsMonth: 3,
    bsDay: 15,
    titleEn: 'National Paddy Day (Asar 15)',
    titleNe: 'राष्ट्रिय धान दिवस (दही चिउरा खाने दिन)',
    category: 'Cultural',
    description: 'Traditional monsoon rice-planting festival celebrated with yogurt and beaten rice.',
  },
  {
    id: 'np-2083-janai-purnima',
    bsYear: 2083,
    bsMonth: 5,
    bsDay: 12,
    titleEn: 'Janai Purnima (Raksha Bandhan)',
    titleNe: 'जनै पूर्णिमा (रक्षा बन्धन)',
    category: 'Public',
    description: 'Sacred thread renewal festival and Kwati eating day across Nepal.',
  },
  {
    id: 'np-2083-gai-jatra',
    bsYear: 2083,
    bsMonth: 5,
    bsDay: 13,
    titleEn: 'Gai Jatra (Sa Paru)',
    titleNe: 'गाई जात्रा',
    category: 'Regional',
    scope: 'kathmandu-valley',
    description: 'Festival of cows observed primarily in the Kathmandu Valley with processions and humor.',
  },
  {
    id: 'np-2083-krishna-janmashtami',
    bsYear: 2083,
    bsMonth: 5,
    bsDay: 19,
    titleEn: 'Shree Krishna Janmashtami',
    titleNe: 'श्री कृष्ण जन्माष्टमी',
    category: 'Public',
    description: 'Celebrates the birth of Lord Krishna; major gatherings take place at Patan Krishna Mandir.',
  },
  {
    id: 'np-2083-teej',
    bsYear: 2083,
    bsMonth: 5,
    bsDay: 29,
    titleEn: 'Haritalika Teej',
    titleNe: 'हरितालिका तीज',
    category: 'Public',
    description: 'Major Hindu festival celebrated by Nepali women with fasting, singing, and dancing (women\'s public holiday).',
  },
  {
    id: 'np-2083-constitution-day',
    bsYear: 2083,
    bsMonth: 6,
    bsDay: 3,
    titleEn: 'Constitution Day (Sambidhan Diwas)',
    titleNe: 'संविधान दिवस',
    category: 'Public',
    description: 'National holiday commemorating the promulgation of the Constitution of Nepal in 2072 BS.',
  },
  {
    id: 'np-2083-indra-jatra',
    bsYear: 2083,
    bsMonth: 6,
    bsDay: 9,
    titleEn: 'Indra Jatra (Yenya Punhi)',
    titleNe: 'इन्द्र जात्रा',
    category: 'Regional',
    scope: 'kathmandu-valley',
    description: 'Chariot procession of Kumari, Ganesh, and Bhairav in Kathmandu Valley.',
  },
  {
    id: 'np-2083-ghatasthapana',
    bsYear: 2083,
    bsMonth: 6,
    bsDay: 25,
    titleEn: 'Ghatasthapana (Dashain Begins)',
    titleNe: 'घटस्थापना',
    category: 'Public',
    description: 'First day of Bada Dashain marking the sowing of sacred barley seeds (Jamara).',
  },
  {
    id: 'np-2083-phulpati',
    bsYear: 2083,
    bsMonth: 6,
    bsDay: 31,
    titleEn: 'Phulpati (Dashain)',
    titleNe: 'फूलपाती',
    category: 'Public',
    description: 'Seventh day of Dashain when the ceremonial Phulpati procession arrives at Hanuman Dhoka.',
  },
  {
    id: 'np-2083-maha-ashtami',
    bsYear: 2083,
    bsMonth: 7,
    bsDay: 1,
    titleEn: 'Maha Ashtami',
    titleNe: 'महाअष्टमी',
    category: 'Public',
    description: 'Eighth day of Dashain dedicated to Goddess Durga and Kali.',
  },
  {
    id: 'np-2083-maha-navami',
    bsYear: 2083,
    bsMonth: 7,
    bsDay: 3,
    titleEn: 'Maha Navami',
    titleNe: 'महानवमी',
    category: 'Public',
    description: 'Ninth day of Dashain when Taleju Temple in Kathmandu opens once a year to devotees.',
  },
  {
    id: 'np-2083-bijaya-dashami',
    bsYear: 2083,
    bsMonth: 7,
    bsDay: 4,
    titleEn: 'Bijaya Dashami (Dashain Tika)',
    titleNe: 'विजया दशमी',
    category: 'Public',
    description: 'Main day of Bada Dashain celebrating the victory of good over evil with Tika and Jamara blessings.',
  },
  {
    id: 'np-2083-kojagrat',
    bsYear: 2083,
    bsMonth: 7,
    bsDay: 8,
    titleEn: 'Kojagrat Purnima',
    titleNe: 'कोजाग्रत पूर्णिमा',
    category: 'Cultural',
    description: 'Full moon day concluding the fifteen-day Bada Dashain festival.',
  },
  {
    id: 'np-2083-laxmi-puja',
    bsYear: 2083,
    bsMonth: 7,
    bsDay: 23,
    titleEn: 'Tihar — Laxmi Puja (Kukur Tihar)',
    titleNe: 'तिहार — लक्ष्मी पूजा (कुकुर तिहार)',
    category: 'Public',
    description: 'Festival of lights honoring Goddess Laxmi with oil lamps, rangoli, and Bhailo songs.',
  },
  {
    id: 'np-2083-govardhan-puja',
    bsYear: 2083,
    bsMonth: 7,
    bsDay: 24,
    titleEn: 'Govardhan Puja & Mha Puja (Nepal Sambat)',
    titleNe: 'गोवर्धन पूजा तथा म्हः पूजा',
    category: 'Public',
    description: 'Honors cows, oxen, and marks Newar New Year (Nepal Sambat) with Mha Puja.',
  },
  {
    id: 'np-2083-bhai-tika',
    bsYear: 2083,
    bsMonth: 7,
    bsDay: 25,
    titleEn: 'Bhai Tika (Kija Puja)',
    titleNe: 'भाइटीका (किजा पूजा)',
    category: 'Public',
    description: 'Final and most significant day of Tihar celebrating the bond between brothers and sisters.',
  },
  {
    id: 'np-2083-chhath',
    bsYear: 2083,
    bsMonth: 7,
    bsDay: 29,
    titleEn: 'Chhath Parva',
    titleNe: 'छठ पर्व',
    category: 'Public',
    description: 'Sacred solar worship festival observed across the Terai and Kathmandu with riverbank evening offerings.',
  },
  {
    id: 'np-2083-udhauli',
    bsYear: 2083,
    bsMonth: 9,
    bsDay: 9,
    titleEn: 'Udhauli Parva / Yomari Punhi',
    titleNe: 'उधौली पर्व / योमरी पुन्ही',
    category: 'Public',
    description: 'Celebrated by Kirat communities for the winter migration and by Newar communities with sweet Yomari dumplings (Dhanya Purnima).',
  },
  {
    id: 'np-2083-christmas',
    bsYear: 2083,
    bsMonth: 9,
    bsDay: 10,
    titleEn: 'Christmas Day',
    titleNe: 'क्रिसमस डे',
    category: 'Public',
    description: 'Observed on December 25 celebrating the birth of Jesus Christ.',
  },
  {
    id: 'np-2083-tamu-lhosar',
    bsYear: 2083,
    bsMonth: 9,
    bsDay: 15,
    titleEn: 'Tamu Lhosar',
    titleNe: 'तमु ल्होसार',
    category: 'Public',
    scope: 'community',
    description: 'Traditional New Year festival of the Gurung community.',
  },
  {
    id: 'np-2083-prithvi-jayanti',
    bsYear: 2083,
    bsMonth: 9,
    bsDay: 27,
    titleEn: 'Prithvi Jayanti (National Unity Day)',
    titleNe: 'पृथ्वी जयन्ती (राष्ट्रिय एकता दिवस)',
    category: 'Public',
    description: 'Marks the birth anniversary of King Prithvi Narayan Shah, unifier of modern Nepal.',
  },
  {
    id: 'np-2083-maghe-sankranti',
    bsYear: 2083,
    bsMonth: 10,
    bsDay: 1,
    titleEn: 'Maghe Sankranti (Maghi)',
    titleNe: 'माघे संक्रान्ति (माघी)',
    category: 'Public',
    description: 'First day of Magh marking the sun\'s northward journey, celebrated with ghee, chaku, yams, and Tharu Maghi New Year.',
  },
  {
    id: 'np-2083-martyrs-day',
    bsYear: 2083,
    bsMonth: 10,
    bsDay: 16,
    titleEn: 'Martyrs\' Day (Shahid Diwas)',
    titleNe: 'शहीद दिवस',
    category: 'Cultural',
    description: 'Honors the martyrs who sacrificed their lives for democracy in Nepal.',
  },
  {
    id: 'np-2083-sonam-lhosar',
    bsYear: 2083,
    bsMonth: 10,
    bsDay: 24,
    titleEn: 'Sonam Lhosar',
    titleNe: 'सोनाम ल्होसार',
    category: 'Public',
    scope: 'community',
    description: 'New Year festival celebrated by the Tamang and Hyolmo communities.',
  },
  {
    id: 'np-2083-democracy-day',
    bsYear: 2083,
    bsMonth: 11,
    bsDay: 7,
    titleEn: 'Democracy Day (Prajatantra Diwas)',
    titleNe: 'प्रजातन्त्र दिवस',
    category: 'Public',
    description: 'Commemorates the establishment of democracy in Nepal in 2007 BS.',
  },
  {
    id: 'np-2083-maha-shivaratri',
    bsYear: 2083,
    bsMonth: 11,
    bsDay: 22,
    titleEn: 'Maha Shivaratri',
    titleNe: 'महाशिवरात्रि',
    category: 'Public',
    description: 'Major Hindu festival dedicated to Lord Shiva, drawing pilgrims to Pashupatinath Temple.',
  },
  {
    id: 'np-2083-womens-day',
    bsYear: 2083,
    bsMonth: 11,
    bsDay: 24,
    titleEn: 'International Women\'s Day',
    titleNe: 'अन्तर्राष्ट्रिय महिला दिवस',
    category: 'Public',
    description: 'Observed on March 8 celebrating women\'s achievements and equality.',
  },
  {
    id: 'np-2083-gyalpo-lhosar',
    bsYear: 2083,
    bsMonth: 11,
    bsDay: 25,
    titleEn: 'Gyalpo Lhosar',
    titleNe: 'ग्याल्पो ल्होसार',
    category: 'Public',
    scope: 'community',
    description: 'Traditional Tibetan/Sherpa New Year celebrated across Himalayan communities.',
  },
  {
    id: 'np-2083-holi-hills',
    bsYear: 2083,
    bsMonth: 12,
    bsDay: 7,
    titleEn: 'Holi / Fagu Purnima (Hills)',
    titleNe: 'फागु पूर्णिमा / होली (पहाड)',
    category: 'Public',
    scope: 'hills',
    description: 'Festival of colors celebrating the arrival of spring across the hill and mountain districts.',
  },
  {
    id: 'np-2083-holi-terai',
    bsYear: 2083,
    bsMonth: 12,
    bsDay: 8,
    titleEn: 'Holi / Fagu Purnima (Terai)',
    titleNe: 'फागु पूर्णिमा / होली (तराई)',
    category: 'Public',
    scope: 'terai',
    description: 'Festival of colors observed in the Terai plains the day after Fagu Purnima.',
  },
  {
    id: 'np-2083-ghode-jatra',
    bsYear: 2083,
    bsMonth: 12,
    bsDay: 23,
    titleEn: 'Ghode Jatra',
    titleNe: 'घोडे जात्रा',
    category: 'Regional',
    scope: 'kathmandu-valley',
    description: 'Annual horse parade festival held at Tundikhel in Kathmandu Valley.',
  },
];

// Fixed solar BS holidays that repeat on the exact same BS date every year
const FIXED_SOLAR_HOLIDAYS: Array<Omit<Holiday, 'id' | 'bsYear' | 'isProjected'>> = [
  {
    bsMonth: 1,
    bsDay: 1,
    titleEn: 'Nepali New Year',
    titleNe: 'नयाँ वर्ष',
    category: 'Public',
    description: 'First day of the Bikram Sambat calendar year.',
  },
  {
    bsMonth: 1,
    bsDay: 11,
    titleEn: 'Loktantra Diwas',
    titleNe: 'लोकतन्त्र दिवस',
    category: 'Cultural',
    description: 'Restoration of democracy commemoration.',
  },
  {
    bsMonth: 2,
    bsDay: 15,
    titleEn: 'Republic Day (Ganatantra Diwas)',
    titleNe: 'गणतन्त्र दिवस',
    category: 'Public',
    description: 'Federal Democratic Republic Day of Nepal.',
  },
  {
    bsMonth: 3,
    bsDay: 15,
    titleEn: 'National Paddy Day (Asar 15)',
    titleNe: 'राष्ट्रिय धान दिवस',
    category: 'Cultural',
    description: 'Traditional monsoon rice planting and Dahi-Chiura day.',
  },
  {
    bsMonth: 6,
    bsDay: 3,
    titleEn: 'Constitution Day (Sambidhan Diwas)',
    titleNe: 'संविधान दिवस',
    category: 'Public',
    description: 'Promulgation of the Constitution of Nepal.',
  },
  {
    bsMonth: 9,
    bsDay: 15,
    titleEn: 'Tamu Lhosar',
    titleNe: 'तमु ल्होसार',
    category: 'Public',
    scope: 'community',
    description: 'Gurung New Year festival observed annually on Poush 15.',
  },
  {
    bsMonth: 9,
    bsDay: 27,
    titleEn: 'Prithvi Jayanti (National Unity Day)',
    titleNe: 'पृथ्वी जयन्ती (राष्ट्रिय एकता दिवस)',
    category: 'Public',
    description: 'Birth anniversary of King Prithvi Narayan Shah.',
  },
  {
    bsMonth: 10,
    bsDay: 1,
    titleEn: 'Maghe Sankranti (Maghi)',
    titleNe: 'माघे संक्रान्ति (माघी)',
    category: 'Public',
    description: 'First day of Magh celebrating the winter solstice transition and Tharu Maghi.',
  },
  {
    bsMonth: 10,
    bsDay: 16,
    titleEn: 'Martyrs\' Day (Shahid Diwas)',
    titleNe: 'शहीद दिवस',
    category: 'Cultural',
    description: 'Tribute to the martyrs of Nepal.',
  },
  {
    bsMonth: 11,
    bsDay: 7,
    titleEn: 'Democracy Day (Prajatantra Diwas)',
    titleNe: 'प्रजातन्त्र दिवस',
    category: 'Public',
    description: 'Commemorates the 2007 BS democratic revolution.',
  },
];

// Additional key fixed AD-date holidays projected into any BS year safely
function getFixedAdHolidaysForBsYear(bsYear: number): Holiday[] {
  const results: Holiday[] = [];
  const startAdYear = bsYear - 57;
  const candidates = [
    { adYear: startAdYear, adMonth: 5, adDay: 1, key: 'may-day', titleEn: 'International Labour Day', titleNe: 'अन्तर्राष्ट्रिय श्रमिक दिवस', category: 'Public' as const, desc: 'Observed worldwide on May 1 honoring workers.' },
    { adYear: startAdYear, adMonth: 12, adDay: 25, key: 'christmas', titleEn: 'Christmas Day', titleNe: 'क्रिसमस डे', category: 'Public' as const, desc: 'Observed on December 25.' },
    { adYear: startAdYear + 1, adMonth: 3, adDay: 8, key: 'womens-day', titleEn: 'International Women\'s Day', titleNe: 'अन्तर्राष्ट्रिय महिला दिवस', category: 'Public' as const, desc: 'Observed on March 8 celebrating women\'s equality.' },
  ];

  for (const c of candidates) {
    try {
      const bs = adToBs({ year: c.adYear, month: c.adMonth, day: c.adDay });
      if (bs.year === bsYear) {
        results.push({
          id: `proj-${bsYear}-${c.key}`,
          bsYear: bs.year,
          bsMonth: bs.month,
          bsDay: bs.day,
          titleEn: c.titleEn,
          titleNe: c.titleNe,
          category: c.category,
          description: c.desc,
          isProjected: true,
        });
      }
    } catch {
      // Outside supported BS range
    }
  }
  return results;
}

const BUILT_IN_HOLIDAYS_CACHE = new Map<number, Holiday[]>();
const MERGED_HOLIDAYS_CACHE = new WeakMap<Holiday[], Map<number, Holiday[]>>();

export function hasCuratedHolidaysForYear(bsYear: number): boolean {
  return bsYear === 2083;
}

export function getBuiltInHolidaysForYear(bsYear: number): Holiday[] {
  if (bsYear === 2083) {
    return NEPAL_HOLIDAYS_2083;
  }

  const cached = BUILT_IN_HOLIDAYS_CACHE.get(bsYear);
  if (cached) return cached;

  const fixed: Holiday[] = FIXED_SOLAR_HOLIDAYS.map((item) => {
    const maxDay = daysInBsMonth(bsYear, item.bsMonth);
    return {
      ...item,
      id: `proj-${bsYear}-${item.bsMonth}-${item.bsDay}-${item.titleEn.slice(0, 8).toLowerCase()}`,
      bsYear,
      bsDay: Math.min(item.bsDay, maxDay),
      isProjected: true,
    };
  });

  const fixedAd = getFixedAdHolidaysForBsYear(bsYear);
  const combined = [...fixed, ...fixedAd].sort(
    (a, b) => a.bsMonth - b.bsMonth || a.bsDay - b.bsDay,
  );
  if (BUILT_IN_HOLIDAYS_CACHE.size >= 140) {
    const oldest = BUILT_IN_HOLIDAYS_CACHE.keys().next().value;
    if (oldest !== undefined) BUILT_IN_HOLIDAYS_CACHE.delete(oldest);
  }
  BUILT_IN_HOLIDAYS_CACHE.set(bsYear, combined);
  return combined;
}

export function getMergedHolidaysForYear(bsYear: number, customHolidays: Holiday[]): Holiday[] {
  let byYear = MERGED_HOLIDAYS_CACHE.get(customHolidays);
  if (byYear) {
    const cached = byYear.get(bsYear);
    if (cached) return cached;
  } else {
    byYear = new Map<number, Holiday[]>();
    MERGED_HOLIDAYS_CACHE.set(customHolidays, byYear);
  }

  const builtIn = getBuiltInHolidaysForYear(bsYear);
  if (customHolidays.length === 0) {
    byYear.set(bsYear, builtIn);
    return builtIn;
  }

  const customForYear = customHolidays.filter((h) => h.bsYear === bsYear);
  const merged =
    customForYear.length === 0
      ? builtIn
      : [...builtIn, ...customForYear].sort((a, b) => a.bsMonth - b.bsMonth || a.bsDay - b.bsDay);
  byYear.set(bsYear, merged);
  return merged;
}
