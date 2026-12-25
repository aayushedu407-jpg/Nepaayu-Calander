import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { getMergedHolidaysForYear } from '../data/nepalHolidays';
import type { AppPreferences, Holiday } from '../types/calendar';
import { BS_MAX_YEAR, BS_MIN_YEAR } from '../utils/bsCalendar';
import { triggerHapticLight, triggerHapticSuccess } from '../utils/haptics';
import {
  cancelHolidayNotification,
  isNativeNotificationsSupported,
} from '../utils/nativeNotifications';
import { loadCustomHolidays, scheduleCustomHolidaysSave } from '../utils/storage';

export interface UseHolidaysParams {
  initialYear: number;
  preferencesRef: MutableRefObject<AppPreferences>;
  showToast: (text: string, tone?: 'success' | 'info') => void;
}

function makeHolidayId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `hol-${crypto.randomUUID()}`;
  }
  return `hol-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function clampHolidayYear(year: number): number {
  return Math.max(BS_MIN_YEAR, Math.min(BS_MAX_YEAR, year));
}

export function useHolidays({ initialYear, preferencesRef, showToast }: UseHolidaysParams) {
  const safeInitialYear = clampHolidayYear(initialYear);
  const [customHolidays, setCustomHolidays] = useState<Holiday[]>(() => loadCustomHolidays());
  const [holidayYear, setHolidayYear] = useState<number>(safeInitialYear);
  const [holidayMonthFilter, setHolidayMonthFilter] = useState<number>(0);
  const didMountHolidaysRef = useRef(false);
  const lastAutoYearRef = useRef(safeInitialYear);

  useEffect(() => {
    if (safeInitialYear === lastAutoYearRef.current) return;
    const prevAutoYear = lastAutoYearRef.current;
    lastAutoYearRef.current = safeInitialYear;
    setHolidayYear((prev) => (prev === prevAutoYear ? safeInitialYear : prev));
  }, [safeInitialYear]);

  useEffect(() => {
    if (!didMountHolidaysRef.current) {
      didMountHolidaysRef.current = true;
      return;
    }
    scheduleCustomHolidaysSave(customHolidays, (ok) => {
      if (!ok) {
        showToast('Storage full: could not save custom holidays locally.', 'info');
      }
    });
  }, [customHolidays, showToast]);

  const holidayViewList = useMemo(
    () => getMergedHolidaysForYear(holidayYear, customHolidays),
    [holidayYear, customHolidays],
  );

  const handleSaveHoliday = useCallback(
    (data: Omit<Holiday, 'id' | 'isCustom'>, existingId?: string) => {
      if (existingId) {
        setCustomHolidays((prev) =>
          prev.map((h) => (h.id === existingId ? { ...h, ...data, isCustom: true } : h)),
        );
        showToast(`Updated holiday "${data.titleEn}".`);
      } else {
        const next: Holiday = {
          ...data,
          id: makeHolidayId(),
          isCustom: true,
        };
        setCustomHolidays((prev) => [...prev, next]);
        setHolidayYear(data.bsYear);
        showToast(`Added holiday "${data.titleEn}".`);
      }
      triggerHapticSuccess(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
    },
    [preferencesRef, showToast],
  );

  const handleDeleteHoliday = useCallback(
    (h: Holiday) => {
      setCustomHolidays((prev) => prev.filter((item) => item.id !== h.id));
      if (isNativeNotificationsSupported()) {
        void cancelHolidayNotification(h.id);
      }
      triggerHapticLight(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      showToast(`Removed holiday "${h.titleEn}".`, 'info');
    },
    [preferencesRef, showToast],
  );

  return {
    customHolidays,
    setCustomHolidays,
    holidayYear,
    setHolidayYear,
    holidayMonthFilter,
    setHolidayMonthFilter,
    holidayViewList,
    handleSaveHoliday,
    handleDeleteHoliday,
  };
}
