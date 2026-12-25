import { useEffect, useMemo, useState } from 'react';
import type {
  AppPreferences,
  FestivalThemeId,
  Holiday,
  KathmanduDateTime,
  ResolvedFestivalId,
} from '../types/calendar';
import {
  detectActiveFestival,
  detectDynamicColorSupport,
  getHolidayColorTokens,
  hexToRgb,
  pickReadableContrast,
  resolveFestivalTheme,
  resolveThemeMode,
} from '../utils/themes';

export interface UseThemeParams {
  preferences: AppPreferences;
  nowKtm: KathmanduDateTime;
  currentYearHolidays: Holiday[];
  previewFestivalTheme?: FestivalThemeId | null;
  splashActive?: boolean;
}

export interface ThemeController {
  dynamicColorSupported: boolean;
  detectedFestival: ResolvedFestivalId;
  activeFestival: ResolvedFestivalId;
  resolvedMode: 'light' | 'dark';
  isPreviewingFestival: boolean;
}

export function useTheme({
  preferences,
  nowKtm,
  currentYearHolidays,
  previewFestivalTheme = null,
  splashActive = false,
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

  const effectiveFestivalTheme = previewFestivalTheme ?? preferences.festivalTheme;
  const isPreviewingFestival = Boolean(
    previewFestivalTheme && previewFestivalTheme !== preferences.festivalTheme,
  );

  const activeFestival = useMemo(
    () => resolveFestivalTheme(effectiveFestivalTheme, nowKtm.bs, nowKtm.ad, currentYearHolidays),
    [effectiveFestivalTheme, nowKtm.bs, nowKtm.ad, currentYearHolidays],
  );

  const resolvedMode = useMemo(
    () => resolveThemeMode(preferences.themeMode, systemPrefersDark),
    [preferences.themeMode, systemPrefersDark],
  );

  // Sync theme mode, pitch-black AMOLED mode, festival theme, holiday color preset, dynamic color fallback, and theme-color meta
  useEffect(() => {
    const root = document.documentElement;
    const isDark = resolvedMode === 'dark';
    root.style.colorScheme = isDark ? 'dark' : 'light';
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
    root.style.setProperty('--holiday-badge', holidayPalette.badge);
    root.style.setProperty('--holiday-contrast', holidayPalette.contrast);

    if (preferences.useDynamicColors && dynamicColorInfo.supported && dynamicColorInfo.accentHex) {
      root.style.setProperty('--accent', dynamicColorInfo.accentHex);
      root.style.setProperty('--accent-ink', dynamicColorInfo.accentHex);
      const rgb = hexToRgb(dynamicColorInfo.accentHex);
      if (rgb) {
        root.style.setProperty(
          '--accent-contrast',
          pickReadableContrast(dynamicColorInfo.accentHex),
        );
        root.style.setProperty(
          '--accent-soft',
          `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${isDark ? 0.16 : 0.11})`,
        );
        root.style.setProperty(
          '--focus-ring',
          `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${isDark ? 0.28 : 0.22})`,
        );
        root.style.setProperty('--accent-hover', dynamicColorInfo.accentHex);
      } else {
        root.style.removeProperty('--accent-contrast');
        root.style.removeProperty('--accent-soft');
        root.style.removeProperty('--focus-ring');
        root.style.removeProperty('--accent-hover');
      }
    } else {
      root.style.removeProperty('--accent');
      root.style.removeProperty('--accent-ink');
      root.style.removeProperty('--accent-contrast');
      root.style.removeProperty('--accent-soft');
      root.style.removeProperty('--focus-ring');
      root.style.removeProperty('--accent-hover');
    }

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      if (splashActive) {
        themeMeta.setAttribute('content', '#FAF6EE');
      } else {
        const bgCanvas = getComputedStyle(root).getPropertyValue('--bg-canvas').trim();
        if (bgCanvas) themeMeta.setAttribute('content', bgCanvas);
      }
    }
  }, [
    resolvedMode,
    preferences.pitchBlack,
    preferences.holidayColorPreset,
    activeFestival,
    preferences.useDynamicColors,
    dynamicColorInfo,
    splashActive,
  ]);

  return {
    dynamicColorSupported: dynamicColorInfo.supported,
    detectedFestival,
    activeFestival,
    resolvedMode,
    isPreviewingFestival,
  };
}
