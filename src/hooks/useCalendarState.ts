import { useCallback, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { getMergedHolidaysForYear } from '../data/nepalHolidays';
import type {
  AppPreferences,
  BsDate,
  Holiday,
  KathmanduDateTime,
  TabId,
  UpcomingBirthday,
} from '../types/calendar';
import { buildMonthGrid, shiftBsMonth } from '../utils/bsCalendar';
import { triggerHapticLight, triggerHapticSelection } from '../utils/haptics';

export interface UseCalendarStateParams {
  nowKtm: KathmanduDateTime;
  refreshNowKtm: () => KathmanduDateTime;
  customHolidays: Holiday[];
  upcomingBirthdays: UpcomingBirthday[];
  preferences: AppPreferences;
  preferencesRef: MutableRefObject<AppPreferences>;
  activeTabRef: MutableRefObject<TabId>;
  navigateToTab: (nextTab: TabId) => void;
  onCloseSearch: () => void;
  onOpenMobileSheet: () => void;
}

export function useCalendarState({
  nowKtm,
  refreshNowKtm,
  customHolidays,
  upcomingBirthdays,
  preferences,
  preferencesRef,
  activeTabRef,
  navigateToTab,
  onCloseSearch,
  onOpenMobileSheet,
}: UseCalendarStateParams) {
  const [viewYear, setViewYear] = useState<number>(() => nowKtm.bs.year);
  const [viewMonth, setViewMonth] = useState<number>(() => nowKtm.bs.month);
  const [monthDirection, setMonthDirection] = useState<'next' | 'prev' | 'none'>('none');
  const [selectedDate, setSelectedDate] = useState<BsDate>(() => nowKtm.bs);
  const [yearlyViewYear, setYearlyViewYear] = useState<number>(() => nowKtm.bs.year);

  const viewYearRef = useRef<number>(viewYear);
  const viewMonthRef = useRef<number>(viewMonth);
  viewYearRef.current = viewYear;
  viewMonthRef.current = viewMonth;

  const calendarHolidays = useMemo(
    () => getMergedHolidaysForYear(viewYear, customHolidays),
    [viewYear, customHolidays],
  );

  const currentYearHolidays = useMemo(
    () =>
      viewYear === nowKtm.bs.year
        ? calendarHolidays
        : getMergedHolidaysForYear(nowKtm.bs.year, customHolidays),
    [calendarHolidays, customHolidays, nowKtm.bs.year, viewYear],
  );

  const todayHolidays = useMemo(
    () =>
      currentYearHolidays.filter(
        (h) => h.bsMonth === nowKtm.bs.month && h.bsDay === nowKtm.bs.day,
      ),
    [currentYearHolidays, nowKtm.bs.day, nowKtm.bs.month],
  );

  const calendarCells = useMemo(
    () =>
      buildMonthGrid(
        viewYear,
        viewMonth,
        nowKtm.bs,
        calendarHolidays,
        upcomingBirthdays,
        preferences.weekStartsOn,
      ),
    [viewYear, viewMonth, nowKtm.bs, calendarHolidays, upcomingBirthdays, preferences.weekStartsOn],
  );

  const handleJumpToday = useCallback(() => {
    const fresh = refreshNowKtm();
    setMonthDirection('none');
    viewYearRef.current = fresh.bs.year;
    viewMonthRef.current = fresh.bs.month;
    setViewYear(fresh.bs.year);
    setViewMonth(fresh.bs.month);
    setSelectedDate(fresh.bs);
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
    if (activeTabRef.current !== 'calendar') {
      navigateToTab('calendar');
    }
  }, [activeTabRef, navigateToTab, preferencesRef, refreshNowKtm]);

  const handleOpenDate = useCallback(
    (bs: BsDate) => {
      onCloseSearch();
      setMonthDirection('none');
      viewYearRef.current = bs.year;
      viewMonthRef.current = bs.month;
      setViewYear(bs.year);
      setViewMonth(bs.month);
      setSelectedDate(bs);
      triggerHapticLight(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      navigateToTab('calendar');
    },
    [navigateToTab, onCloseSearch, preferencesRef],
  );

  const handleSelectDate = useCallback(
    (bs: BsDate, openSheet = false) => {
      setSelectedDate(bs);
      triggerHapticLight(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      if (openSheet) {
        onOpenMobileSheet();
      }
    },
    [onOpenMobileSheet, preferencesRef],
  );

  const handlePrevMonth = useCallback(() => {
    const next = shiftBsMonth(viewYearRef.current, viewMonthRef.current, -1);
    viewYearRef.current = next.year;
    viewMonthRef.current = next.month;
    setMonthDirection('prev');
    setViewYear(next.year);
    setViewMonth(next.month);
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
  }, [preferencesRef]);

  const handleNextMonth = useCallback(() => {
    const next = shiftBsMonth(viewYearRef.current, viewMonthRef.current, 1);
    viewYearRef.current = next.year;
    viewMonthRef.current = next.month;
    setMonthDirection('next');
    setViewYear(next.year);
    setViewMonth(next.month);
    triggerHapticLight(
      preferencesRef.current.hapticsEnabled,
      preferencesRef.current.hapticIntensity,
    );
  }, [preferencesRef]);

  const handleChangeMonthYear = useCallback(
    (year: number, month: number) => {
      const goingForward =
        year > viewYearRef.current || (year === viewYearRef.current && month > viewMonthRef.current);
      viewYearRef.current = year;
      viewMonthRef.current = month;
      setMonthDirection(goingForward ? 'next' : 'prev');
      setViewYear(year);
      setViewMonth(month);
      triggerHapticSelection(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
    },
    [preferencesRef],
  );

  const handleSelectYearlyMonth = useCallback(
    (yr: number, mo: number) => {
      setMonthDirection('none');
      viewYearRef.current = yr;
      viewMonthRef.current = mo;
      setViewYear(yr);
      setViewMonth(mo);
      setSelectedDate({ year: yr, month: mo, day: 1 });
      triggerHapticSelection(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      navigateToTab('calendar');
    },
    [navigateToTab, preferencesRef],
  );

  const handleOpenYearlyOverview = useCallback(() => {
    setYearlyViewYear(viewYearRef.current);
    navigateToTab('yearly');
  }, [navigateToTab]);

  const handleChangeYearlyViewYear = useCallback(
    (nextYr: number) => {
      setYearlyViewYear(nextYr);
      triggerHapticSelection(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
    },
    [preferencesRef],
  );

  return {
    viewYear,
    viewMonth,
    monthDirection,
    selectedDate,
    yearlyViewYear,
    setYearlyViewYear,
    calendarHolidays,
    currentYearHolidays,
    todayHolidays,
    calendarCells,
    handleJumpToday,
    handleOpenDate,
    handleSelectDate,
    handlePrevMonth,
    handleNextMonth,
    handleChangeMonthYear,
    handleSelectYearlyMonth,
    handleOpenYearlyOverview,
    handleChangeYearlyViewYear,
  };
}
