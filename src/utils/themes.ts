import type {
  AdDate,
  BsDate,
  FestivalThemeId,
  Holiday,
  ResolvedFestivalId,
  ThemeMode,
} from '../types/calendar';

export interface FestivalThemeMeta {
  id: Exclude<FestivalThemeId, 'auto'>;
  label: string;
  nepaliLabel: string;
  description: string;
  swatches: [string, string, string];
}

export const FESTIVAL_THEMES: FestivalThemeMeta[] = [
  {
    id: 'none',
    label: 'Default Sage & Forest',
    nepaliLabel: 'सामान्य',
    description: 'Signature botanical sage-green and deep forest-green palette.',
    swatches: ['#F4F7F0', '#123104', '#C82348'],
  },
  {
    id: 'dashain',
    label: 'Dashain',
    nepaliLabel: 'दशैं',
    description: 'Restrained warm vermilion and muted gold accents for Bada Dashain.',
    swatches: ['#FAF4EE', '#8E2028', '#B88424'],
  },
  {
    id: 'tihar',
    label: 'Tihar',
    nepaliLabel: 'तिहार',
    description: 'Warm diya marigold and amber highlights for the festival of lights.',
    swatches: ['#FBF6EA', '#8C4E07', '#C98A1A'],
  },
  {
    id: 'christmas',
    label: 'Christmas',
    nepaliLabel: 'क्रिसमस',
    description: 'Balanced pine green with subtle festive crimson touches.',
    swatches: ['#F4F7F2', '#174A2E', '#B3263A'],
  },
  {
    id: 'holi',
    label: 'Holi',
    nepaliLabel: 'होली',
    description: 'Soft plum-rose and cool teal accents for Fagu Purnima.',
    swatches: ['#F8F4F8', '#6B245C', '#0F707A'],
  },
  {
    id: 'newyear',
    label: 'Nepali New Year',
    nepaliLabel: 'नयाँ वर्ष',
    description: 'Fresh crimson and spring forest pairing for Baisakh 1.',
    swatches: ['#F6F5F0', '#961C34', '#274E19'],
  },
  {
    id: 'losar',
    label: 'Losar',
    nepaliLabel: 'ल्होसार',
    description: 'Calm saffron and deep slate-indigo touches for Lhosar celebrations.',
    swatches: ['#F7F5EE', '#243B6B', '#B87A14'],
  },
];

/**
 * Automatically detects an active festive occasion strictly from actual
 * calendar dates (and matching holiday dataset records) so the app switches
 * seamlessly into the festival accent and returns to Sage & Forest afterward.
 */
export function detectActiveFestival(
  todayBs: BsDate,
  todayAd: AdDate,
  yearHolidays: Holiday[],
): ResolvedFestivalId {
  // 1. Nepali New Year window: Baisakh 1-3
  if (todayBs.month === 1 && todayBs.day >= 1 && todayBs.day <= 3) {
    return 'newyear';
  }

  // 2. Christmas window: Dec 24-26 AD
  if (todayAd.month === 12 && todayAd.day >= 24 && todayAd.day <= 26) {
    return 'christmas';
  }

  // Helper: check proximity to any holiday matching keywords (same BS year)
  const isNearHoliday = (
    keywords: string[],
    daysBefore: number,
    daysAfter: number,
  ): boolean => {
    const todayOrdinal = bsRoughOrdinal(todayBs);
    for (const h of yearHolidays) {
      if (h.bsYear !== todayBs.year) continue;
      const title = `${h.titleEn} ${h.titleNe}`.toLowerCase();
      if (keywords.some((kw) => title.includes(kw))) {
        const holOrdinal = bsRoughOrdinal({
          year: h.bsYear,
          month: h.bsMonth,
          day: h.bsDay,
        });
        const diff = todayOrdinal - holOrdinal;
        if (diff >= -daysBefore && diff <= daysAfter) {
          return true;
        }
      }
    }
    return false;
  };

  // 3. Dashain: Ghatasthapana through Kojagrat Purnima
  const ghatasthapana = yearHolidays.find(
    (h) => h.bsYear === todayBs.year && h.titleEn.toLowerCase().includes('ghatasthapana'),
  );
  const kojagrat = yearHolidays.find(
    (h) => h.bsYear === todayBs.year && h.titleEn.toLowerCase().includes('kojagrat'),
  );
  if (ghatasthapana && kojagrat) {
    const cur = bsRoughOrdinal(todayBs);
    const start = bsRoughOrdinal({
      year: ghatasthapana.bsYear,
      month: ghatasthapana.bsMonth,
      day: ghatasthapana.bsDay,
    });
    const end = bsRoughOrdinal({
      year: kojagrat.bsYear,
      month: kojagrat.bsMonth,
      day: kojagrat.bsDay,
    });
    if (cur >= start && cur <= end) return 'dashain';
  } else if (isNearHoliday(['bijaya dashami', 'phulpati'], 3, 2)) {
    return 'dashain';
  }

  // 4. Tihar: 2 days before Laxmi Puja through 1 day after Bhai Tika
  if (isNearHoliday(['laxmi puja', 'kukur tihar'], 2, 1) || isNearHoliday(['bhai tika'], 2, 1)) {
    return 'tihar';
  }

  // 5. Holi / Fagu Purnima window: day before through day after
  if (isNearHoliday(['holi', 'fagu purnima'], 1, 1)) {
    return 'holi';
  }

  // 6. Losar window: day of through next day
  if (isNearHoliday(['lhosar', 'losar'], 0, 1)) {
    return 'losar';
  }

  return 'none';
}

function bsRoughOrdinal(bs: BsDate): number {
  return bs.year * 372 + bs.month * 31 + bs.day;
}

export function resolveFestivalTheme(
  setting: FestivalThemeId,
  todayBs: BsDate,
  todayAd: AdDate,
  yearHolidays: Holiday[],
): ResolvedFestivalId {
  if (setting === 'none') return 'none';
  if (setting === 'auto') return detectActiveFestival(todayBs, todayAd, yearHolidays);
  return setting;
}

export function resolveThemeMode(mode: ThemeMode, systemPrefersDark: boolean): 'light' | 'dark' {
  if (mode === 'system') return systemPrefersDark ? 'dark' : 'light';
  return mode;
}

/**
 * Checks whether the current runtime exposes Android/system dynamic colors
 * (via Capacitor native theme bridge CSS vars or Chromium AccentColor support).
 */
export function detectDynamicColorSupport(): {
  supported: boolean;
  accentHex: string | null;
} {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { supported: false, accentHex: null };
  }

  const rootStyles = window.getComputedStyle(document.documentElement);
  const nativeAccent = rootStyles.getPropertyValue('--android-dynamic-accent').trim();
  if (nativeAccent) {
    return { supported: true, accentHex: nativeAccent };
  }

  const win = window as unknown as { __NP_DYNAMIC_ACCENT__?: string };
  if (typeof win.__NP_DYNAMIC_ACCENT__ === 'string' && win.__NP_DYNAMIC_ACCENT__.trim()) {
    return { supported: true, accentHex: win.__NP_DYNAMIC_ACCENT__.trim() };
  }

  return { supported: false, accentHex: null };
}

export function getFestivalMeta(id: ResolvedFestivalId): FestivalThemeMeta {
  return FESTIVAL_THEMES.find((f) => f.id === id) ?? FESTIVAL_THEMES[0];
}
