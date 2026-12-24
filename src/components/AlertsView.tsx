import {
  Bell,
  BellOff,
  BellRing,
  CalendarDays,
  CheckCircle2,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  BsDate,
  CustomReminder,
  DigitScript,
  ReminderLogEntry,
  UpcomingBirthday,
  UpcomingReminder,
} from '../types/calendar';
import {
  formatCountdownLabel,
  getPastReminderEntries,
  getReminderLeadLabel,
} from '../utils/birthdays';
import { formatAdDateShort, formatBsDateFull } from '../utils/bsCalendar';
import type { UnifiedNotificationPermission } from '../utils/nativeNotifications';
import { formatReminderTime } from '../utils/reminders';

interface AlertsViewProps {
  isNativePlatform: boolean;
  permission: UnifiedNotificationPermission;
  notificationsEnabled: boolean;
  dueBirthdays: UpcomingBirthday[];
  upcomingSoon: UpcomingBirthday[];
  customReminders: UpcomingReminder[];
  reminderLog: Record<string, ReminderLogEntry>;
  digitScript: DigitScript;
  onToggleNotifications: (enabled: boolean) => void;
  onRequestPermission: () => void;
  onTestNotification: () => void;
  onOpenDate: (bs: BsDate) => void;
  onEditReminder: (reminder: CustomReminder) => void;
  onDeleteReminder: (reminder: CustomReminder) => void;
  onClearPastLog: () => void;
}

function formatSentTimestamp(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

export function AlertsView({
  isNativePlatform,
  permission,
  notificationsEnabled,
  dueBirthdays,
  upcomingSoon,
  customReminders,
  reminderLog,
  digitScript,
  onToggleNotifications,
  onRequestPermission,
  onTestNotification,
  onOpenDate,
  onEditReminder,
  onDeleteReminder,
  onClearPastLog,
}: AlertsViewProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const dueIds = useMemo(() => new Set(dueBirthdays.map((b) => b.id)), [dueBirthdays]);
  const upcomingLater = useMemo(
    () => upcomingSoon.filter((b) => !dueIds.has(b.id)),
    [upcomingSoon, dueIds],
  );
  const todayCustomReminders = useMemo(
    () => customReminders.filter((r) => r.daysUntil === 0),
    [customReminders],
  );
  const upcomingCustomReminders = useMemo(
    () => customReminders.filter((r) => r.daysUntil > 0),
    [customReminders],
  );
  const pastCustomReminders = useMemo(
    () => customReminders.filter((r) => r.daysUntil < 0).sort((a, b) => b.daysUntil - a.daysUntil),
    [customReminders],
  );
  const pastEntries = useMemo(() => getPastReminderEntries(reminderLog, 15), [reminderLog]);

  const totalDueToday = dueBirthdays.length + todayCustomReminders.length;

  const statusHeadline = !notificationsEnabled
    ? 'Reminders paused'
    : permission === 'granted'
      ? isNativePlatform
        ? 'Active · 8:00 AM NPT'
        : 'Browser alerts allowed'
      : permission === 'denied'
        ? 'Blocked in system settings'
        : permission === 'unsupported'
          ? 'In-app alerts active'
          : 'Permission not requested';

  const statusDetail = !notificationsEnabled
    ? 'Turn on reminders to get birthday and date alerts.'
    : isNativePlatform
      ? 'Scheduled offline on your device.'
      : 'Checked automatically against Kathmandu time.';

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-4 sm:space-y-5 sm:px-6 sm:py-6">
      {/* Unified header matching Birthdays & Calendar (single Settings gear stays in top header) */}
      <div className="min-w-0">
        <h2 className="font-display text-2xl tracking-tight text-[var(--text-ink)] sm:text-[28px]">
          <span className="font-light text-[var(--text-muted)]">BS</span>{' '}
          <span className="font-extrabold">Alerts</span>
        </h2>
        <p className="mt-0.5 text-xs text-[var(--text-muted)] sm:text-sm">
          {totalDueToday === 0
            ? 'No alerts due today'
            : `${totalDueToday} alert${totalDueToday === 1 ? '' : 's'} due today`}
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span>{statusHeadline}</span>
        </p>
      </div>

      {/* Notification status & controls */}
      <section
        aria-label="Notification controls"
        className="botanical-card rounded-[24px] p-4 sm:p-5"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                notificationsEnabled && permission === 'granted'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
              }`}
            >
              {!notificationsEnabled ? (
                <BellOff className="h-[18px] w-[18px]" strokeWidth={1.9} />
              ) : permission === 'granted' ? (
                <CheckCircle2 className="h-[18px] w-[18px]" strokeWidth={1.9} />
              ) : (
                <Bell className="h-[18px] w-[18px]" strokeWidth={1.9} />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[var(--text-ink)]">{statusHeadline}</p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">{statusDetail}</p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={notificationsEnabled}
            aria-label="Toggle birthday reminders"
            onClick={() => onToggleNotifications(!notificationsEnabled)}
            className={`pressable relative inline-flex h-7 w-12 shrink-0 items-center rounded-full ${
              notificationsEnabled ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                notificationsEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="mt-3.5 flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--border-hairline)]">
          {permission === 'default' && (
            <button
              type="button"
              onClick={onRequestPermission}
              className="pressable inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              <BellRing className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Allow Alerts</span>
            </button>
          )}
          <button
            type="button"
            onClick={onTestNotification}
            className="pressable inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--bg-subtle)] px-4 text-xs font-semibold text-[var(--text-ink)] hover:opacity-90"
          >
            <span>Send Test Alert</span>
          </button>
        </div>
      </section>

      {/* Today's Alerts */}
      <section aria-labelledby="alerts-today-heading" className="space-y-2">
        <h3
          id="alerts-today-heading"
          className="px-1 text-xs font-bold tracking-wide text-[var(--text-muted)]"
        >
          Today&apos;s Alerts
        </h3>
        {totalDueToday === 0 ? (
          <div className="botanical-card rounded-[22px] px-4 py-4 text-sm text-[var(--text-muted)]">
            You&apos;re all caught up — no alerts are due today.
          </div>
        ) : (
          <ul className="botanical-card divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[22px]">
            {dueBirthdays.map((b) => (
              <li
                key={`b-${b.id}`}
                className="flex items-center justify-between gap-3 bg-[var(--holiday-soft)]/55 px-4 py-3.5 sm:px-5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[var(--text-ink)]">{b.name}</p>
                  <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                    <button
                      type="button"
                      onClick={() => onOpenDate(b.nextBs)}
                      className="font-semibold text-[var(--holiday-ink)] underline-offset-2 hover:underline"
                    >
                      {formatBsDateFull(b.nextBs, digitScript)}
                    </button>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{formatAdDateShort(b.nextAd)}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{getReminderLeadLabel(b.remindDaysBefore)}</span>
                  </p>
                </div>
                <span className="tabular-nums shrink-0 text-xs font-bold text-[var(--holiday)]">
                  {formatCountdownLabel(b.daysUntil)}
                </span>
              </li>
            ))}

            {todayCustomReminders.map((rem) => {
              const timeLabel = formatReminderTime(rem.time);
              const confirming = confirmDeleteId === rem.id;
              return (
                <li
                  key={`r-${rem.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[var(--text-ink)]">{rem.title}</p>
                    <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenDate({ year: rem.bsYear, month: rem.bsMonth, day: rem.bsDay })
                        }
                        className="font-semibold text-[var(--accent-ink)] underline-offset-2 hover:underline"
                      >
                        {formatBsDateFull(
                          { year: rem.bsYear, month: rem.bsMonth, day: rem.bsDay },
                          digitScript,
                        )}
                      </button>
                      {timeLabel ? ` · ${timeLabel}` : ''}
                      {rem.note ? ` · ${rem.note}` : ''}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeleteReminder(rem);
                          }}
                          className="pressable rounded-full bg-[var(--holiday)] px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="pressable rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)]"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="mr-1 text-xs font-bold text-[var(--accent-ink)]">Today</span>
                        <button
                          type="button"
                          onClick={() => onEditReminder(rem)}
                          aria-label={`Edit reminder ${rem.title}`}
                          className="pressable flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
                        >
                          <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(rem.id)}
                          aria-label={`Delete reminder ${rem.title}`}
                          className="pressable flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--holiday)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Upcoming Reminders */}
      <section aria-labelledby="alerts-upcoming-heading" className="space-y-2">
        <h3
          id="alerts-upcoming-heading"
          className="px-1 text-xs font-bold tracking-wide text-[var(--text-muted)]"
        >
          Upcoming Reminders
        </h3>
        {upcomingLater.length === 0 && upcomingCustomReminders.length === 0 ? (
          <div className="botanical-card rounded-[22px] px-4 py-4 text-sm text-[var(--text-muted)]">
            No additional reminders in the next 14 days.
          </div>
        ) : (
          <ul className="botanical-card divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[22px]">
            {upcomingCustomReminders.map((rem) => {
              const timeLabel = formatReminderTime(rem.time);
              const confirming = confirmDeleteId === rem.id;
              return (
                <li
                  key={`ur-${rem.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]">
                      <Bell className="h-4 w-4" strokeWidth={1.9} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[var(--text-ink)]">
                        {rem.title}
                      </p>
                      <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenDate({ year: rem.bsYear, month: rem.bsMonth, day: rem.bsDay })
                          }
                          className="font-semibold text-[var(--accent-ink)] underline-offset-2 hover:underline"
                        >
                          {formatBsDateFull(
                            { year: rem.bsYear, month: rem.bsMonth, day: rem.bsDay },
                            digitScript,
                          )}
                        </button>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{formatAdDateShort(rem.ad)}</span>
                        {timeLabel ? ` · ${timeLabel}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 pl-12 sm:pl-0">
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeleteReminder(rem);
                          }}
                          className="pressable rounded-full bg-[var(--holiday)] px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="pressable rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)]"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="tabular-nums mr-1 text-xs font-semibold text-[var(--accent-ink)]">
                          {formatCountdownLabel(rem.daysUntil)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onEditReminder(rem)}
                          aria-label={`Edit reminder ${rem.title}`}
                          className="pressable flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
                        >
                          <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(rem.id)}
                          aria-label={`Delete reminder ${rem.title}`}
                          className="pressable flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--holiday)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}

            {upcomingLater.map((b) => (
              <li
                key={`ub-${b.id}`}
                className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--bg-surface-alt)] sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--birthday-soft)] text-[var(--birthday-ink)]">
                    <CalendarDays className="h-4 w-4" strokeWidth={1.9} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[var(--text-ink)]">{b.name}</p>
                    <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                      <button
                        type="button"
                        onClick={() => onOpenDate(b.nextBs)}
                        className="font-semibold text-[var(--birthday-ink)] underline-offset-2 hover:underline"
                      >
                        {formatBsDateFull(b.nextBs, digitScript)}
                      </button>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{formatAdDateShort(b.nextAd)}</span>
                    </p>
                  </div>
                </div>
                <span className="tabular-nums shrink-0 text-xs font-semibold text-[var(--birthday-ink)]">
                  {formatCountdownLabel(b.daysUntil)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Past & Completed Reminders */}
      <section aria-labelledby="alerts-past-heading" className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h3
            id="alerts-past-heading"
            className="text-xs font-bold tracking-wide text-[var(--text-muted)]"
          >
            Past &amp; Completed
          </h3>
          {pastEntries.length > 0 && (
            <button
              type="button"
              onClick={onClearPastLog}
              className="pressable inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--holiday)]"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Clear</span>
            </button>
          )}
        </div>
        {pastEntries.length === 0 && pastCustomReminders.length === 0 ? (
          <div className="botanical-card rounded-[22px] px-4 py-4 text-sm text-[var(--text-muted)]">
            Delivered reminders will appear here automatically.
          </div>
        ) : (
          <ul className="botanical-card divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[22px]">
            {pastCustomReminders.map((rem) => {
              const timeLabel = formatReminderTime(rem.time);
              const confirming = confirmDeleteId === rem.id;
              return (
                <li
                  key={`pr-${rem.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--text-ink)]">
                      {rem.title}
                    </p>
                    <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenDate({ year: rem.bsYear, month: rem.bsMonth, day: rem.bsDay })
                        }
                        className="font-semibold text-[var(--personal-ink)] underline-offset-2 hover:underline"
                      >
                        {formatBsDateFull(
                          { year: rem.bsYear, month: rem.bsMonth, day: rem.bsDay },
                          digitScript,
                        )}
                      </button>
                      {timeLabel ? ` · ${timeLabel}` : ''}
                      {` · ${Math.abs(rem.daysUntil)}d ago`}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeleteReminder(rem);
                          }}
                          className="pressable rounded-full bg-[var(--holiday)] px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="pressable rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)]"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onEditReminder(rem)}
                          aria-label={`Edit reminder ${rem.title}`}
                          className="pressable flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
                        >
                          <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(rem.id)}
                          aria-label={`Delete reminder ${rem.title}`}
                          className="pressable flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--holiday)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}

            {pastEntries.map((entry) => (
              <li
                key={entry.key}
                className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--text-ink)]">
                    {entry.birthdayName}
                  </p>
                  <p className="tabular-nums text-xs text-[var(--text-muted)]">
                    {entry.daysUntil === 0
                      ? 'Birthday alert'
                      : `${entry.daysUntil}-day advance reminder`}
                    {formatSentTimestamp(entry.sentAt)
                      ? ` · Sent ${formatSentTimestamp(entry.sentAt)}`
                      : ''}
                  </p>
                </div>
                <span className="shrink-0 text-xs font-medium text-[var(--text-faint)]">
                  Completed
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
