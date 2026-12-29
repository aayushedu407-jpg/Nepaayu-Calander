import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { getMergedHolidaysForYear } from '../data/nepalHolidays';
import type {
  AppPreferences,
  BsDate,
  Holiday,
  KathmanduDateTime,
  TabId,
  UpcomingBirthday,
} from '../types/calendar';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  buildMonthGrid,
  sameBsDate,
  shiftBsMonth,
} from '../utils/bsCalendar';
import { triggerHapticLight, triggerHapticSelection } from '../utils/haptics';

function clampBsYear(year: number): number {
  return Math.max(BS_MIN_YEAR, Math.min(BS_MAX_YEAR, year));
}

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
  const [viewYear, setViewYear] = useState<number>(() => clampBsYear(nowKtm.bs.year));
  const [viewMonth, setViewMonth] = useState<number>(() => nowKtm.bs.month);
  const [monthDirection, setMonthDirection] = useState<'next' | 'prev' | 'none'>('none');
  const [enteredFromYearly, setEnteredFromYearly] = useState<boolean>(false);
  const [selectedDate, setSelectedDate] = useState<BsDate>(() => ({
    ...nowKtm.bs,
    year: clampBsYear(nowKtm.bs.year),
  }));
  const [yearlyViewYear, setYearlyViewYear] = useState<number>(() => clampBsYear(nowKtm.bs.year));

  const viewYearRef = useRef<number>(viewYear);
  const viewMonthRef = useRef<number>(viewMonth);
  const lastAutoTodayRef = useRef<BsDate>({
    ...nowKtm.bs,
    year: clampBsYear(nowKtm.bs.year),
  });
  viewYearRef.current = viewYear;
  viewMonthRef.current = viewMonth;

  // Keep calendar anchored to today when Kathmandu date rolls past midnight or resumes,
  // unless the user has manually navigated to a different month/date.
  useEffect(() => {
    const nextToday: BsDate = {
      ...nowKtm.bs,
      year: clampBsYear(nowKtm.bs.year),
    };
    const prevToday = lastAutoTodayRef.current;
    if (sameBsDate(prevToday, nextToday)) return;

    lastAutoTodayRef.current = nextToday;

    if (viewYearRef.current === prevToday.year && viewMonthRef.current === prevToday.month) {
      viewYearRef.current = nextToday.year;
      viewMonthRef.current = nextToday.month;
      setMonthDirection('none');
      setEnteredFromYearly(false);
      setViewYear(nextToday.year);
      setViewMonth(nextToday.month);
    }
    setSelectedDate((prev) => (sameBsDate(prev, prevToday) ? nextToday : prev));
    setYearlyViewYear((prev) => (prev === prevToday.year ? nextToday.year : prev));
  }, [nowKtm.bs]);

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
    setEnteredFromYearly(false);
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
      setEnteredFromYearly(false);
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
    setEnteredFromYearly(false);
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
    setEnteredFromYearly(false);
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
      setEnteredFromYearly(false);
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
      setEnteredFromYearly(true);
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
    enteredFromYearly,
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
