import { Cake, CalendarDays, ChevronRight, Sun } from 'lucide-react';
import type { DigitScript, Holiday, KathmanduDateTime, UpcomingBirthday } from '../types/calendar';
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
  todayBirthdays: UpcomingBirthday[];
  onAddBirthday: () => void;
  onJumpToday: () => void;
  showQuickAdd?: boolean;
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
  onAddBirthday,
  onJumpToday,
  showQuickAdd = true,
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

  const highlightParts: string[] = [];
  if (todayHolidays.length > 0) {
    highlightParts.push(todayHolidays.map((h) => h.titleEn).join(' · '));
  }
  if (todayBirthdays.length > 0) {
    const names = todayBirthdays.map((b) => b.name).join(', ');
    highlightParts.push(
      todayBirthdays.length === 1 ? `Birthday: ${names}` : `Birthdays: ${names}`,
    );
  }

  return (
    <section aria-label="Today in Nepal" className="mx-auto w-full max-w-6xl px-4 pb-1 pt-3.5 sm:px-6 sm:pt-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        {/* Left: Calm greeting + Light/Bold BS Hero Typography */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#566450]">
            <Sun className="h-3.5 w-3.5 text-[#123104]" strokeWidth={2} />
            <span>{greeting}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onJumpToday}
              className="whitespace-nowrap font-semibold text-[#123104] transition-opacity hover:opacity-75"
            >
              Kathmandu
            </button>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums whitespace-nowrap">{clockLabel} NPT</span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h1 className="tabular-nums font-display text-[30px] font-extrabold leading-tight tracking-tight text-[#11240A] sm:text-[36px]">
              {primaryBs}
            </h1>
            <span className="font-display text-lg font-light text-[#566450] sm:text-xl">
              {digitScript === 'ne' ? weekday.ne : weekday.en}
            </span>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#566450] sm:text-sm">
            <span className="tabular-nums whitespace-nowrap">{adLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums whitespace-nowrap">{secondaryBs}</span>
          </div>

          {highlightParts.length > 0 && (
            <div className="mt-2 inline-flex max-w-full items-center gap-2 rounded-full bg-[#FDECF0] px-3 py-1 text-xs font-semibold text-[#C82348]">
              <CalendarDays className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              <span className="truncate">{highlightParts.join(' · ')}</span>
            </div>
          )}
        </div>

        {/* Right: Pill digit script toggle */}
        <div className="flex shrink-0 items-center justify-between gap-2.5 sm:justify-end">
          <div
            role="group"
            aria-label="Number script"
            className="inline-flex items-center rounded-full border border-[#E3E9DE] bg-white/90 p-0.5 shadow-[0_2px_10px_rgba(18,49,4,0.03)]"
          >
            <button
              type="button"
              aria-pressed={digitScript === 'ne'}
              onClick={() => onChangeDigitScript('ne')}
              className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                digitScript === 'ne'
                  ? 'bg-[#123104] text-white shadow-xs'
                  : 'text-[#566450] hover:text-[#123104]'
              }`}
            >
              नेपाली ०-९
            </button>
            <button
              type="button"
              aria-pressed={digitScript === 'en'}
              onClick={() => onChangeDigitScript('en')}
              className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                digitScript === 'en'
                  ? 'bg-[#123104] text-white shadow-xs'
                  : 'text-[#566450] hover:text-[#123104]'
              }`}
            >
              English 0-9
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Quick Action Card (Calendar home, echoes "Create New Task" card from reference screenshot) */}
      {showQuickAdd && (
        <button
          type="button"
          onClick={onAddBirthday}
          className="botanical-card mt-3.5 flex w-full items-center gap-3.5 rounded-[22px] px-4 py-2.5 text-left transition-transform active:scale-[0.99] md:hidden"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#123104] text-white shadow-[0_4px_12px_rgba(18,49,4,0.2)]">
            <Cake className="h-5 w-5" strokeWidth={2} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="font-display block text-sm font-bold text-[#11240A]">
              Add BS Birthday
            </span>
            <span className="block truncate text-xs text-[#566450]">
              Offline 8:00 AM NPT birthday alerts
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#566450]" strokeWidth={2.2} />
        </button>
      )}
    </section>
  );
}
