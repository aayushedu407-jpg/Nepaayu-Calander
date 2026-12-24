import type {
  DayOffClassification,
  DigitScript,
  Holiday,
  KathmanduDateTime,
} from '../types/calendar';
import {
  WEEKDAYS,
  formatAdDateFull,
  formatBsDateFull,
  formatKathmanduClock,
} from '../utils/bsCalendar';

interface TodayBannerProps {
  nowKtm: KathmanduDateTime;
  digitScript: DigitScript;
  onChangeDigitScript: (script: DigitScript) => void;
  todayHolidays: Holiday[];
  todayStatus: DayOffClassification;
  onJumpToday: () => void;
  onOpenTodayDetails?: () => void;
}

function getPrimaryHoliday(holidays: Holiday[]): Holiday | null {
  if (holidays.length === 0) return null;
  const priority: Record<string, number> = {
    national: 0,
    public: 0,
    government: 1,
    regional: 2,
    district: 2,
    community: 3,
    cultural: 3,
    personal: 4,
  };
  return [...holidays].sort((a, b) => {
    const pa = priority[a.category ?? 'national'] ?? 3;
    const pb = priority[b.category ?? 'national'] ?? 3;
    return pa - pb;
  })[0];
}

export function TodayBanner({
  nowKtm,
  digitScript,
  onChangeDigitScript,
  todayHolidays,
  todayStatus,
  onJumpToday,
  onOpenTodayDetails,
}: TodayBannerProps) {
  const weekday = WEEKDAYS[nowKtm.weekdayIndex];
  const primaryBs = formatBsDateFull(nowKtm.bs, digitScript);
  const adLabel = formatAdDateFull(nowKtm.ad);
  const clockLabel = formatKathmanduClock(nowKtm.hours, nowKtm.minutes, digitScript);
  const primaryHoliday = getPrimaryHoliday(todayHolidays);

  const showDayOffPill = todayStatus.isDayOff && Boolean(todayStatus.shortLabel);
  const dayOffPillClass =
    todayStatus.isNationalHoliday || todayStatus.isSaturdayOff
      ? 'bg-[var(--holiday-soft)] text-[var(--holiday)]'
      : todayStatus.isSundayGovOff
        ? 'bg-[var(--weekly-sun-soft)] text-[var(--weekly-sun-ink)]'
        : 'bg-[var(--regional-soft)] text-[var(--regional-ink)]';

  const holidayTitle = primaryHoliday
    ? digitScript === 'ne' && primaryHoliday.titleNe
      ? primaryHoliday.titleNe
      : primaryHoliday.titleEn
    : null;

  const holidayTextClass =
    todayStatus.isNationalHoliday || todayStatus.isSaturdayOff
      ? 'text-[var(--holiday)]'
      : todayStatus.isSundayGovOff
        ? 'text-[var(--weekly-sun-ink)]'
        : 'text-[var(--accent-ink)]';

  return (
    <section
      aria-label="Today in Nepal"
      className="mx-auto w-full max-w-6xl px-4 pb-1.5 pt-2 sm:px-6 sm:pb-2 sm:pt-4"
    >
      {/* Subtle secondary line: location + time */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)] sm:text-xs">
          <button
            type="button"
            onClick={onJumpToday}
            className="whitespace-nowrap font-semibold text-[var(--text-muted)] transition-colors hover:text-[var(--accent-ink)]"
          >
            Kathmandu
          </button>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums whitespace-nowrap">{clockLabel} NPT</span>
        </div>

        {/* Compact numeral script switcher */}
        <div
          role="group"
          aria-label="Number script"
          className="inline-flex shrink-0 items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5"
        >
          <button
            type="button"
            aria-pressed={digitScript === 'ne'}
            onClick={() => onChangeDigitScript('ne')}
            className={`pressable h-6 whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold leading-none ${
              digitScript === 'ne'
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
            }`}
          >
            ने
          </button>
          <button
            type="button"
            aria-pressed={digitScript === 'en'}
            onClick={() => onChangeDigitScript('en')}
            className={`pressable h-6 whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold leading-none ${
              digitScript === 'en'
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
            }`}
          >
            EN
          </button>
        </div>
      </div>

      {/* Primary BS date heading + small DAY OFF pill */}
      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <h1 className="tabular-nums font-display text-[28px] font-extrabold leading-[1.12] tracking-tight text-[var(--text-ink)] sm:text-[34px]">
          {primaryBs}
        </h1>
        {showDayOffPill && (
          <span
            className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.04em] ${dayOffPillClass}`}
          >
            {todayStatus.shortLabel}
          </span>
        )}
      </div>

      {/* Gregorian date and weekday underneath */}
      <p className="tabular-nums mt-0.5 text-xs font-medium text-[var(--text-muted)] sm:text-sm">
        <span>{digitScript === 'ne' ? weekday.ne : weekday.en}</span>
        <span className="mx-1.5" aria-hidden="true">·</span>
        <span>{adLabel}</span>
      </p>

      {/* Only the single most important holiday name */}
      {holidayTitle && (
        <button
          type="button"
          onClick={onOpenTodayDetails}
          className={`mt-1 block max-w-full truncate text-left text-xs font-semibold transition-opacity hover:opacity-75 ${holidayTextClass}`}
        >
          {holidayTitle}
        </button>
      )}
    </section>
  );
}
