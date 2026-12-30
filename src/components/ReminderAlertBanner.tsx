import { Bell, BellRing, CalendarDays, ChevronDown, ChevronRight, X } from 'lucide-react';
import { useState } from 'react';
import type { BsDate, DigitScript, UpcomingBirthday, UpcomingReminder } from '../types/calendar';
import { formatCountdownLabel, getReminderLeadLabel } from '../utils/birthdays';
import { formatAdDateShort, formatBsDateFull } from '../utils/bsCalendar';
import { triggerHapticLight } from '../utils/haptics';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';
import { useOverlayPresence } from '../utils/motion';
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
      className="mx-auto mt-2 w-full max-w-6xl px-3.5 sm:mt-2.5 sm:px-6"
    >
      <div className="botanical-card overflow-hidden rounded-[20px]">
        {collapsed ? (
          <button
            type="button"
            onClick={() => {
              triggerHapticLight();
              setCollapsed(false);
            }}
            aria-expanded="false"
            className="pressable flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 text-left text-[12px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-ink)]"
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
                    isToday ? 'font-semibold text-[var(--holiday)]' : 'font-semibold text-[var(--accent-ink)]'
                  }
                >
                  {statusText}
                </span>
              </span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-75" />
          </button>
        ) : (
          <div className="flex items-center gap-2 px-3 py-2.5">
            <button
              type="button"
              onClick={onOpenDetail}
              className="pressable flex min-w-0 flex-1 items-center gap-3 rounded-2xl text-left focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                  isToday
                    ? 'bg-[var(--holiday-soft)] text-[var(--holiday)]'
                    : 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                }`}
              >
                <BellRing className="h-[17px] w-[17px]" strokeWidth={2} />
              </span>

              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-1.5">
                  <span className="truncate font-display text-[13px] font-bold tracking-tight text-[var(--text-ink)]">
                    {primaryTitle}
                  </span>
                  <span
                    className={`shrink-0 whitespace-nowrap text-[12px] font-semibold ${
                      isToday ? 'text-[var(--holiday)]' : 'text-[var(--accent-ink)]'
                    }`}
                  >
                    · {statusText}
                  </span>
                </span>
                <span className="mt-0.5 block truncate text-[12px] text-[var(--text-muted)]">
                  {subtitleText}
                </span>
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-0.5 pl-1">
              <button
                type="button"
                onClick={onViewAll}
                className="pressable inline-flex h-10 shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full px-3 text-[12px] font-semibold text-[var(--accent-ink)] transition-colors hover:bg-[var(--accent-soft)]"
              >
                <span>All</span>
                <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.2} />
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHapticLight();
                  setCollapsed(true);
                }}
                aria-expanded="true"
                aria-label="Collapse reminder strip"
                className="pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
              >
                <ChevronDown className="h-4 w-4 rotate-180" strokeWidth={2} />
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
  const { present, backdropClass, panelClass, dialogRef, overlayId } = useOverlayPresence(open, onClose, 'sheet');
  const swipe = useSwipeToDismiss({
    open,
    onDismiss: onClose,
    overlayId,
  });

  if (!present) return null;

  const totalCount = birthdays.length + dueReminders.length;

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Reminder details"
    >
      <div
        ref={swipe.backdropRef}
        aria-hidden="true"
        onClick={onClose}
        className={`${backdropClass} absolute inset-0 bg-[var(--bg-scrim)]`}
      />
      <div
        ref={swipe.panelRef}
        {...swipe.bodyProps}
        className={`${panelClass} safe-sheet-pad relative z-10 max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-[28px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 pb-5 pt-2.5 shadow-[var(--modal-shadow)] sm:rounded-[28px] sm:p-6`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          {...swipe.handleProps}
          aria-hidden="true"
          className="flex cursor-grab touch-none justify-center pb-2.5 active:cursor-grabbing sm:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>

        <div {...swipe.handleProps} className="flex touch-none items-start justify-between gap-3">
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
            className="pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ul className="mt-3 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
          {birthdays.map((b) => (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDate(b.nextBs);
                }}
                className="pressable flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:opacity-85"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--holiday-soft)] text-[var(--holiday)]">
                    <CalendarDays className="h-4 w-4" strokeWidth={1.9} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--text-ink)]">{b.name}</p>
                    <p className="tabular-nums mt-0.5 text-[12px] text-[var(--text-muted)]">
                      {formatBsDateFull(b.nextBs, digitScript)} · {formatAdDateShort(b.nextAd)}
                      {b.turningAge !== null && b.turningAge > 0 ? ` · Turns ${b.turningAge}` : ''}
                    </p>
                    <p className="text-[12px] text-[var(--text-muted)]">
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
                  className="pressable flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:opacity-85"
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
