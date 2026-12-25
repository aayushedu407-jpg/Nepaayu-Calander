import { useEffect, useMemo, useState } from 'react';
import type {
  AppPreferences,
  Holiday,
  KathmanduDateTime,
  ResolvedFestivalId,
} from '../types/calendar';
import {
  detectActiveFestival,
  detectDynamicColorSupport,
  getHolidayColorTokens,
  resolveFestivalTheme,
  resolveThemeMode,
} from '../utils/themes';

export interface UseThemeParams {
  preferences: AppPreferences;
  nowKtm: KathmanduDateTime;
  currentYearHolidays: Holiday[];
}

export interface ThemeController {
  dynamicColorSupported: boolean;
  detectedFestival: ResolvedFestivalId;
  activeFestival: ResolvedFestivalId;
  resolvedMode: 'light' | 'dark';
}

export function useTheme({
  preferences,
  nowKtm,
  currentYearHolidays,
}: UseThemeParams): ThemeController {
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  const dynamicColorInfo = useMemo(() => detectDynamicColorSupport(), []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const detectedFestival = useMemo(
    () => detectActiveFestival(nowKtm.bs, nowKtm.ad, currentYearHolidays),
    [nowKtm.bs, nowKtm.ad, currentYearHolidays],
  );

  const activeFestival = useMemo(
    () => resolveFestivalTheme(preferences.festivalTheme, nowKtm.bs, nowKtm.ad, currentYearHolidays),
    [preferences.festivalTheme, nowKtm.bs, nowKtm.ad, currentYearHolidays],
  );

  const resolvedMode = useMemo(
    () => resolveThemeMode(preferences.themeMode, systemPrefersDark),
    [preferences.themeMode, systemPrefersDark],
  );

  // Sync theme mode, pitch-black AMOLED mode, festival theme, holiday color preset, dynamic color fallback, and theme-color meta
  useEffect(() => {
    const root = document.documentElement;
    const isDark = resolvedMode === 'dark';
    root.classList.toggle('dark', isDark);
    root.classList.toggle('pitch-black', isDark && preferences.pitchBlack);

    if (activeFestival !== 'none') {
      root.setAttribute('data-festival', activeFestival);
    } else {
      root.removeAttribute('data-festival');
    }

    const holidayPreset = getHolidayColorTokens(preferences.holidayColorPreset);
    const holidayPalette = isDark ? holidayPreset.dark : holidayPreset.light;
    root.style.setProperty('--holiday', holidayPalette.holiday);
    root.style.setProperty('--holiday-ink', holidayPalette.ink);
    root.style.setProperty('--holiday-soft', holidayPalette.soft);
    root.style.setProperty('--holiday-border', holidayPalette.border);

    if (preferences.useDynamicColors && dynamicColorInfo.supported && dynamicColorInfo.accentHex) {
      const hex = dynamicColorInfo.accentHex.trim().replace(/^#/, '');
      const fullHex = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
      root.style.setProperty('--accent', dynamicColorInfo.accentHex);
      root.style.setProperty('--accent-ink', dynamicColorInfo.accentHex);
      if (/^[0-9a-fA-F]{6}$/.test(fullHex)) {
        const r = parseInt(fullHex.slice(0, 2), 16);
        const g = parseInt(fullHex.slice(2, 4), 16);
        const b = parseInt(fullHex.slice(4, 6), 16);
        const toLinear = (v: number) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        };
        const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
        const whiteContrast = 1.05 / (lum + 0.05);
        const darkContrast = (lum + 0.05) / 0.0556;
        root.style.setProperty(
          '--accent-contrast',
          whiteContrast >= darkContrast ? '#ffffff' : '#111111',
        );
        root.style.setProperty('--accent-soft', `rgba(${r}, ${g}, ${b}, ${isDark ? 0.16 : 0.11})`);
      } else {
        root.style.removeProperty('--accent-contrast');
        root.style.removeProperty('--accent-soft');
      }
    } else {
      root.style.removeProperty('--accent');
      root.style.removeProperty('--accent-ink');
      root.style.removeProperty('--accent-contrast');
      root.style.removeProperty('--accent-soft');
    }

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      const bgCanvas = getComputedStyle(root).getPropertyValue('--bg-canvas').trim();
      if (bgCanvas) themeMeta.setAttribute('content', bgCanvas);
    }
  }, [
    resolvedMode,
    preferences.pitchBlack,
    preferences.holidayColorPreset,
    activeFestival,
    preferences.useDynamicColors,
    dynamicColorInfo,
  ]);

  return {
    dynamicColorSupported: dynamicColorInfo.supported,
    detectedFestival,
    activeFestival,
    resolvedMode,
  };
}
