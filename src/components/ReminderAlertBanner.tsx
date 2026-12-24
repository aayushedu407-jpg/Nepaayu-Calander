import { BellRing, CalendarPlus, X } from 'lucide-react';
import type { DigitScript, UpcomingBirthday } from '../types/calendar';
import { formatCountdownLabel } from '../utils/birthdays';
import { formatAdDateShort, formatBsDateFull } from '../utils/bsCalendar';

interface ReminderAlertBannerProps {
  birthdays: UpcomingBirthday[];
  digitScript: DigitScript;
  onDismiss: () => void;
  onViewBirthdays: () => void;
  onExportIcs: (birthday: UpcomingBirthday) => void;
}

export function ReminderAlertBanner({
  birthdays,
  digitScript,
  onDismiss,
  onViewBirthdays,
  onExportIcs,
}: ReminderAlertBannerProps) {
  if (birthdays.length === 0) return null;

  const first = birthdays[0];
  const moreCount = birthdays.length - 1;

  return (
    <div
      role="alert"
      className="animate-fade-slide mx-auto mt-3 w-full max-w-6xl px-4 sm:px-6"
    >
      <div className="flex flex-col gap-2.5 rounded-[22px] border border-[var(--holiday-border)] bg-[var(--holiday-soft)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3 sm:items-center">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--holiday)] sm:mt-0">
            <BellRing className="h-4 w-4" strokeWidth={2} />
          </span>
          <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm text-[var(--text-ink)]">
            <span className="font-bold">
              {first.name} — {formatCountdownLabel(first.daysUntil)}
            </span>
            <span className="tabular-nums whitespace-nowrap text-xs text-[var(--text-muted)]">
              {formatBsDateFull(first.nextBs, digitScript)} ({formatAdDateShort(first.nextAd)})
            </span>
            {first.turningAge > 0 && (
              <span className="tabular-nums whitespace-nowrap text-xs text-[var(--text-muted)]">
                · Turning {first.turningAge}
              </span>
            )}
            {moreCount > 0 && (
              <span className="whitespace-nowrap text-xs font-semibold text-[var(--holiday-ink)]">
                +{moreCount} more reminder{moreCount > 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
          <button
            type="button"
            onClick={() => onExportIcs(first)}
            className="pressable inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-ink)]"
          >
            <CalendarPlus className="h-3.5 w-3.5 text-[var(--holiday)]" />
            <span>Save .ics</span>
          </button>
          <button
            type="button"
            onClick={onViewBirthdays}
            className="pressable whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold text-[var(--holiday-ink)] hover:bg-[var(--holiday)]/10"
          >
            View all
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss reminder banner"
            className="pressable flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface)]/70 hover:text-[var(--text-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
