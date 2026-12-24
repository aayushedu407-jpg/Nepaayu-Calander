import { Bell, BellRing, CalendarDays, ChevronDown, ChevronRight, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { BsDate, DigitScript, UpcomingBirthday, UpcomingReminder } from '../types/calendar';
import { formatCountdownLabel, getReminderLeadLabel } from '../utils/birthdays';
import { formatAdDateShort, formatBsDateFull } from '../utils/bsCalendar';
import { formatReminderTime } from '../utils/reminders';

interface ReminderAlertBannerProps {
  birthdays: UpcomingBirthday[];
  dueReminders?: UpcomingReminder[];
  digitScript: DigitScript;
  onOpenDetail: () => void;
  onViewAll: () => void;
}

export function ReminderAlertBanner({
  birthdays,
  dueReminders = [],
  onOpenDetail,
  onViewAll,
}: ReminderAlertBannerProps) {
  const [collapsed, setCollapsed] = useState(false);

  const totalAlerts = birthdays.length + dueReminders.length;
  if (totalAlerts === 0) return null;

  const firstBirthday = birthdays[0];
  const firstReminder = dueReminders[0];
  const primaryTitle = firstBirthday ? firstBirthday.name : firstReminder.title;
  const moreCount = totalAlerts - 1;
  const isToday = firstBirthday ? firstBirthday.daysUntil === 0 : true;
  const statusText = firstBirthday
    ? isToday
      ? 'Today'
      : formatCountdownLabel(firstBirthday.daysUntil)
    : formatReminderTime(firstReminder.time) || 'Today';

  const subtitleText = firstBirthday
    ? moreCount > 0
      ? isToday
        ? `Birthday today · +${moreCount} more alert${moreCount === 1 ? '' : 's'}`
        : `Upcoming birthday · +${moreCount} more`
      : isToday
        ? 'Birthday celebration today'
        : 'Upcoming birthday reminder'
    : moreCount > 0
      ? `Reminder due today · +${moreCount} more`
      : firstReminder.location?.trim() || 'Smart reminder due today';

  return (
    <div
      role="region"
      aria-label="Active reminders"
      className="mx-auto mt-2 w-full max-w-6xl px-4 sm:mt-2.5 sm:px-6"
    >
      <div
        className={`relative overflow-hidden rounded-[20px] border bg-[var(--bg-surface)] transition-colors ${
          isToday
            ? 'border-[var(--holiday)]/25 shadow-[0_3px_12px_rgba(180,35,24,0.06)] dark:border-[var(--holiday)]/30 dark:shadow-none'
            : 'border-[var(--border-hairline)] shadow-[0_2px_10px_rgba(18,49,4,0.05)] dark:shadow-none'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute inset-y-2.5 left-0 w-[3px] rounded-r-full ${
            isToday ? 'bg-[var(--holiday)]' : 'bg-[var(--accent)]'
          }`}
        />

        {collapsed ? (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-expanded="false"
            className="pressable flex h-9 w-full items-center justify-between gap-2 pl-4 pr-3 text-left text-[11px] font-semibold text-[var(--text-muted)] transition-colors hover:text-[var(--text-ink)]"
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              <BellRing
                className={`h-3.5 w-3.5 shrink-0 ${
                  isToday ? 'text-[var(--holiday)]' : 'text-[var(--accent-ink)]'
                }`}
                strokeWidth={2}
              />
              <span className="truncate">
                {totalAlerts} active reminder{totalAlerts === 1 ? '' : 's'}
                <span aria-hidden="true" className="mx-1.5 opacity-50">
                  ·
                </span>
                <span
                  className={
                    isToday ? 'font-bold text-[var(--holiday)]' : 'font-bold text-[var(--accent-ink)]'
                  }
                >
                  {statusText}
                </span>
              </span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-75" />
          </button>
        ) : (
          <div className="flex items-center gap-2 py-2.5 pl-3.5 pr-2">
            <button
              type="button"
              onClick={onOpenDetail}
              className="pressable flex min-w-0 flex-1 items-center gap-3 rounded-2xl text-left focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ring-1 ring-inset ${
                  isToday
                    ? 'bg-[var(--holiday-soft)] text-[var(--holiday)] ring-[var(--holiday)]/18'
                    : 'bg-[var(--accent-soft)] text-[var(--accent-ink)] ring-[var(--accent)]/18'
                }`}
              >
                <BellRing className="h-[17px] w-[17px]" strokeWidth={2} />
              </span>

              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate font-display text-[13px] font-bold tracking-tight text-[var(--text-ink)]">
                    {primaryTitle}
                  </span>
                  <span
                    className={`shrink-0 whitespace-nowrap rounded-full px-1.5 py-[2px] text-[10px] font-bold leading-none ${
                      isToday
                        ? 'bg-[var(--holiday-soft)] text-[var(--holiday)]'
                        : 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                    }`}
                  >
                    {statusText}
                  </span>
                </span>
                <span className="mt-0.5 block truncate text-[11px] font-medium text-[var(--text-muted)]">
                  {subtitleText}
                </span>
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-1 pl-1">
              <button
                type="button"
                onClick={onViewAll}
                className="pressable inline-flex h-8 shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-2.5 text-[11px] font-semibold text-[var(--accent-ink)] transition-colors hover:bg-[var(--accent-soft)]"
              >
                <span>All</span>
                <ChevronRight className="h-3 w-3" strokeWidth={2.2} />
              </button>

              <button
                type="button"
                onClick={() => setCollapsed(true)}
                aria-expanded="true"
                aria-label="Collapse reminder strip"
                className="pressable flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
              >
                <ChevronDown className="h-3.5 w-3.5 rotate-180" strokeWidth={2} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface ReminderDetailSheetProps {
  open: boolean;
  birthdays: UpcomingBirthday[];
  dueReminders?: UpcomingReminder[];
  digitScript: DigitScript;
  onClose: () => void;
  onOpenDate: (bs: BsDate) => void;
  onViewAll: () => void;
}

export function ReminderDetailSheet({
  open,
  birthdays,
  dueReminders = [],
  digitScript,
  onClose,
  onOpenDate,
  onViewAll,
}: ReminderDetailSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const totalCount = birthdays.length + dueReminders.length;

  return (
    <div
      className="animate-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-black/42 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Reminder details"
      onClick={onClose}
    >
      <div
        className="animate-sheet-enter safe-sheet-pad max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-[var(--bg-surface)] p-5 shadow-[0_18px_50px_rgba(18,49,4,0.22)] sm:rounded-[28px] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-strong)] sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-extrabold tracking-tight text-[var(--text-ink)]">
              Today&apos;s Reminders
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {totalCount} active alert{totalCount === 1 ? '' : 's'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reminder details"
            className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="mt-4 divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[20px] border border-[var(--border-hairline)]">
          {birthdays.map((b) => (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDate(b.nextBs);
                }}
                className="pressable flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-surface-alt)]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--holiday-soft)] text-[var(--holiday)]">
                    <CalendarDays className="h-4 w-4" strokeWidth={1.9} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[var(--text-ink)]">{b.name}</p>
                    <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                      {formatBsDateFull(b.nextBs, digitScript)} · {formatAdDateShort(b.nextAd)}
                      {b.turningAge !== null && b.turningAge > 0 ? ` · Turns ${b.turningAge}` : ''}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {getReminderLeadLabel(b.remindDaysBefore)}
                    </p>
                  </div>
                </div>
                <span
                  className={`tabular-nums shrink-0 text-xs font-bold ${
                    b.daysUntil === 0 ? 'text-[var(--holiday)]' : 'text-[var(--accent-ink)]'
                  }`}
                >
                  {b.daysUntil === 0 ? 'Today' : formatCountdownLabel(b.daysUntil)}
                </span>
              </button>
            </li>
          ))}

          {dueReminders.map((rem) => {
            const timeLabel = formatReminderTime(rem.time);
            return (
              <li key={`rem-${rem.id}`}>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDate(rem.occurrenceBs);
                  }}
                  className="pressable flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-surface-alt)]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]">
                      <Bell className="h-4 w-4" strokeWidth={1.9} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[var(--text-ink)]">{rem.title}</p>
                      <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                        {formatBsDateFull(rem.occurrenceBs, digitScript)}
                        {timeLabel ? ` · ${timeLabel}` : ''}
                        {rem.location ? ` · ${rem.location}` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="tabular-nums shrink-0 text-xs font-bold text-[var(--accent-ink)]">
                    Today
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <button
          type="button"
          onClick={() => {
            onClose();
            onViewAll();
          }}
          className="pressable mt-4 inline-flex h-11 w-full items-center justify-center rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
        >
          Open All Alerts
        </button>
      </div>
    </div>
  );
}
