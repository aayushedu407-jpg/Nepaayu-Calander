import type {
  DayOffClassification,
  DigitScript,
  Holiday,
  KathmanduDateTime,
  ResolvedFestivalId,
  UpcomingBirthday,
} from '../types/calendar';
import {
  WEEKDAYS,
  formatAdDateFull,
  formatBsDateFull,
  formatKathmanduClock,
} from '../utils/bsCalendar';
import { getFestivalMeta } from '../utils/themes';

interface TodayBannerProps {
  nowKtm: KathmanduDateTime;
  digitScript: DigitScript;
  onChangeDigitScript: (script: DigitScript) => void;
  todayHolidays: Holiday[];
  todayBirthdays: UpcomingBirthday[];
  todayStatus: DayOffClassification;
  activeFestival: ResolvedFestivalId;
  onJumpToday: () => void;
}

function getGreeting(hours: number): string {
  if (hours < 12) return 'Good Morning';
  if (hours < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function TodayBanner({
  nowKtm,
  digitScript,
  onChangeDigitScript,
  todayHolidays,
  todayBirthdays,
  todayStatus,
  activeFestival,
  onJumpToday,
}: TodayBannerProps) {
  const weekday = WEEKDAYS[nowKtm.weekdayIndex];
  const primaryBs = formatBsDateFull(nowKtm.bs, digitScript);
  const secondaryBs =
    digitScript === 'ne'
      ? `${formatBsDateFull(nowKtm.bs, 'en')} BS`
      : `${formatBsDateFull(nowKtm.bs, 'ne')} बि.सं.`;
  const adLabel = formatAdDateFull(nowKtm.ad);
  const clockLabel = formatKathmanduClock(nowKtm.hours, nowKtm.minutes, digitScript);
  const greeting = getGreeting(nowKtm.hours);

  const summaryParts: string[] = [];
  if (todayStatus.isDayOff && todayStatus.shortLabel) {
    summaryParts.push(todayStatus.shortLabel);
  }
  if (todayHolidays.length > 0) {
    summaryParts.push(todayHolidays.map((h) => h.titleEn).join(' · '));
  } else if (todayStatus.isDayOff && todayStatus.reasonText) {
    summaryParts.push(todayStatus.reasonText);
  }
  if (todayBirthdays.length > 0) {
    const names = todayBirthdays.map((b) => b.name).join(', ');
    summaryParts.push(
      todayBirthdays.length === 1 ? `Birthday: ${names}` : `Birthdays: ${names}`,
    );
  }

  const festivalMeta = activeFestival !== 'none' ? getFestivalMeta(activeFestival) : null;

  return (
    <section
      aria-label="Today in Nepal"
      className="mx-auto w-full max-w-6xl px-4 pb-1 pt-3 sm:px-6 sm:pt-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        {/* Left: Calm, uncluttered BS hero date */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-[var(--text-muted)]">
            <span>{greeting}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onJumpToday}
              className="whitespace-nowrap font-semibold text-[var(--accent-ink)] transition-opacity hover:opacity-75"
            >
              Kathmandu
            </button>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums whitespace-nowrap">{clockLabel} NPT</span>
            {festivalMeta && (
              <>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap font-semibold text-[var(--accent-ink)]">
                  {festivalMeta.label}
                </span>
              </>
            )}
          </div>

          <div className="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h1 className="tabular-nums font-display text-[28px] font-extrabold leading-tight tracking-tight text-[var(--text-ink)] sm:text-[34px]">
              {primaryBs}
            </h1>
            <span className="font-display text-base font-normal text-[var(--text-muted)] sm:text-lg">
              {digitScript === 'ne' ? weekday.ne : weekday.en}
            </span>
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)] sm:text-sm">
            <span className="tabular-nums whitespace-nowrap">{adLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums whitespace-nowrap">{secondaryBs}</span>
          </div>

          {summaryParts.length > 0 && (
            <p
              className={`mt-1.5 text-xs font-semibold leading-snug ${
                todayStatus.isNationalHoliday || todayStatus.isSaturdayOff
                  ? 'text-[var(--holiday)]'
                  : todayStatus.isSundayGovOff
                    ? 'text-[var(--weekly-sun)]'
                    : 'text-[var(--accent-ink)]'
              }`}
            >
              {summaryParts.join(' · ')}
            </p>
          )}
        </div>

        {/* Right: Clean script toggle */}
        <div className="flex shrink-0 items-center justify-end">
          <div
            role="group"
            aria-label="Number script"
            className="inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5"
          >
            <button
              type="button"
              aria-pressed={digitScript === 'ne'}
              onClick={() => onChangeDigitScript('ne')}
              className={`pressable whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${
                digitScript === 'ne'
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
              }`}
            >
              नेपाली ०-९
            </button>
            <button
              type="button"
              aria-pressed={digitScript === 'en'}
              onClick={() => onChangeDigitScript('en')}
              className={`pressable whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${
                digitScript === 'en'
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
              }`}
            >
              English 0-9
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
