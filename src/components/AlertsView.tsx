import {
  Bell,
  BellOff,
  BellRing,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  BsDate,
  CustomReminder,
  DigitScript,
  NotificationSoundMode,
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
import type {
  NotificationSyncResult,
  UnifiedNotificationPermission,
} from '../utils/nativeNotifications';
import {
  formatReminderTime,
  getEventCategoryLabel,
  getRepeatLabel,
} from '../utils/reminders';

interface AlertsViewProps {
  isNativePlatform: boolean;
  permission: UnifiedNotificationPermission;
  notificationsEnabled: boolean;
  notificationSound?: NotificationSoundMode;
  syncResult?: NotificationSyncResult | null;
  pendingNativeCount?: number | null;
  dueBirthdays: UpcomingBirthday[];
  upcomingSoon: UpcomingBirthday[];
  customReminders: UpcomingReminder[];
  reminderLog: Record<string, ReminderLogEntry>;
  digitScript: DigitScript;
  onToggleNotifications: (enabled: boolean) => void;
  onRequestPermission: () => void;
  onTestNotification: () => void;
  onAddReminder?: () => void;
  onOpenDate: (bs: BsDate) => void;
  onEditReminder: (reminder: CustomReminder) => void;
  onDeleteReminder: (reminder: CustomReminder) => void;
  onToggleReminderComplete?: (reminder: CustomReminder) => void;
  onSnoozeReminder?: (reminder: CustomReminder, minutes: number) => void;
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
  notificationSound = 'default',
  syncResult = null,
  pendingNativeCount = null,
  dueBirthdays,
  upcomingSoon,
  customReminders,
  reminderLog,
  digitScript,
  onToggleNotifications,
  onRequestPermission,
  onTestNotification,
  onAddReminder,
  onOpenDate,
  onEditReminder,
  onDeleteReminder,
  onToggleReminderComplete,
  onSnoozeReminder,
  onClearPastLog,
}: AlertsViewProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [batteryHelpOpen, setBatteryHelpOpen] = useState(false);
  const [removingIds, setRemovingIds] = useState<Set<string>>(() => new Set());
  const removeTimersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const timers = removeTimersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  const handleDeleteWithCollapse = (rem: UpcomingReminder) => {
    setConfirmDeleteId(null);
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia) &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      onDeleteReminder(rem);
      return;
    }
    if (removeTimersRef.current.has(rem.id)) return;
    setRemovingIds((prev) => {
      const next = new Set(prev);
      next.add(rem.id);
      return next;
    });
    const timer = window.setTimeout(() => {
      removeTimersRef.current.delete(rem.id);
      setRemovingIds((prev) => {
        const next = new Set(prev);
        next.delete(rem.id);
        return next;
      });
      onDeleteReminder(rem);
    }, 280);
    removeTimersRef.current.set(rem.id, timer);
  };

  const dueIds = useMemo(() => new Set(dueBirthdays.map((b) => b.id)), [dueBirthdays]);
  const upcomingLater = useMemo(
    () => upcomingSoon.filter((b) => !dueIds.has(b.id)),
    [upcomingSoon, dueIds],
  );
  const activeCustomReminders = useMemo(
    () => customReminders.filter((r) => !r.isCompleted),
    [customReminders],
  );
  const todayCustomReminders = useMemo(
    () => activeCustomReminders.filter((r) => r.daysUntil === 0),
    [activeCustomReminders],
  );
  const upcomingCustomReminders = useMemo(
    () => activeCustomReminders.filter((r) => r.daysUntil > 0),
    [activeCustomReminders],
  );
  const pastOrCompletedReminders = useMemo(
    () =>
      customReminders
        .filter((r) => r.isCompleted || r.daysUntil < 0)
        .sort((a, b) => Number(b.isCompleted) - Number(a.isCompleted) || b.daysUntil - a.daysUntil),
    [customReminders],
  );
  const pastEntries = useMemo(() => getPastReminderEntries(reminderLog, 15), [reminderLog]);

  const totalDueToday = dueBirthdays.length + todayCustomReminders.length;

  const statusHeadline = !notificationsEnabled
    ? 'Reminders paused'
    : permission === 'granted'
      ? isNativePlatform
        ? notificationSound === 'silent'
          ? 'Active · Silent mode'
          : 'Active · Local Android alerts'
        : 'Browser alerts allowed'
      : permission === 'denied'
        ? 'Blocked in system settings'
        : permission === 'unsupported'
          ? 'In-app alerts active'
          : 'Permission not requested';

  const statusDetail = useMemo(() => {
    if (!notificationsEnabled) {
      return 'Turn on reminders to schedule birthday and smart date alerts.';
    }
    if (isNativePlatform) {
      if (permission === 'denied') {
        return 'Android notification permission is off. Enable notifications in App Info to receive offline alerts.';
      }
      if (syncResult?.failed) {
        return 'Unable to verify native alarm schedule. Tap Send Test Alert or check battery settings.';
      }
      if (pendingNativeCount !== null) {
        return `${pendingNativeCount} offline device alert${pendingNativeCount === 1 ? '' : 's'} queued in Kathmandu time.`;
      }
      if (syncResult && syncResult.attempted) {
        return `${syncResult.scheduledCount} offline alert${syncResult.scheduledCount === 1 ? '' : 's'} scheduled for Kathmandu time.`;
      }
      return 'Scheduled offline in Asia/Kathmandu time.';
    }
    return permission === 'granted'
      ? 'Checked automatically against Kathmandu time while the app is open.'
      : 'System alerts require permission; in-app banners remain active automatically.';
  }, [notificationsEnabled, isNativePlatform, permission, syncResult, pendingNativeCount]);

  const renderReminderActions = (rem: UpcomingReminder, confirming: boolean) => {
    if (confirming) {
      return (
        <>
          <button
            type="button"
            onClick={() => handleDeleteWithCollapse(rem)}
            className="pressable rounded-full bg-[var(--holiday)] px-2.5 py-1 text-[12px] font-bold text-white"
          >
            Confirm
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteId(null)}
            className="pressable rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-[12px] font-semibold text-[var(--text-muted)]"
          >
            Cancel
          </button>
        </>
      );
    }

    return (
      <>
        {onToggleReminderComplete && (
          <button
            type="button"
            onClick={() => onToggleReminderComplete(rem)}
            aria-label={rem.isCompleted ? `Reopen ${rem.title}` : `Mark ${rem.title} complete`}
            className={`pressable inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold ${
              rem.isCompleted
                ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--accent-ink)]'
            }`}
          >
            {rem.isCompleted ? (
              <>
                <RotateCcw className="h-3 w-3" strokeWidth={2} />
                <span>Reopen</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3 w-3" strokeWidth={2} />
                <span>Done</span>
              </>
            )}
          </button>
        )}
        {onSnoozeReminder && !rem.isCompleted && (
          <button
            type="button"
            onClick={() => onSnoozeReminder(rem, 60)}
            aria-label={`Snooze ${rem.title} by 1 hour`}
            className="pressable inline-flex h-8 items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-2.5 text-[12px] font-semibold text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
          >
            <Clock className="h-3 w-3" strokeWidth={2} />
            <span>+1h</span>
          </button>
        )}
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
    );
  };

  const renderReminderMeta = (rem: UpcomingReminder) => {
    const timeLabel = formatReminderTime(rem.time);
    const hasRepeat = rem.repeat && rem.repeat !== 'none';
    const hasCategory = rem.category && rem.category !== 'general';
    return (
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p
            className={`truncate text-sm font-bold text-[var(--text-ink)] ${
              rem.isCompleted ? 'line-through opacity-75' : ''
            }`}
          >
            {rem.title}
          </p>
          {hasCategory && (
            <span className="rounded-full bg-[var(--personal-soft)] px-2 py-0.5 text-[12px] font-bold text-[var(--personal-ink)]">
              {getEventCategoryLabel(rem.category)}
            </span>
          )}
          {hasRepeat && (
            <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[12px] font-bold text-[var(--accent-ink)]">
              {getRepeatLabel(rem.repeat)}
            </span>
          )}
          {rem.isSnoozed && (
            <span className="rounded-full bg-[var(--weekly-sun-soft)] px-2 py-0.5 text-[12px] font-bold text-[var(--weekly-sun-ink)]">
              Snoozed
            </span>
          )}
        </div>
        <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
          <button
            type="button"
            onClick={() => onOpenDate(rem.occurrenceBs)}
            className="pressable font-semibold text-[var(--accent-ink)] underline-offset-2 hover:underline"
          >
            {formatBsDateFull(rem.occurrenceBs, digitScript)}
          </button>
          <span className="mx-1.5" aria-hidden="true">
            ·
          </span>
          <span>{formatAdDateShort(rem.ad)}</span>
          {timeLabel ? ` · ${timeLabel}` : ''}
          {rem.advanceDays && rem.advanceDays > 0 ? ` · ${rem.advanceDays}d early` : ''}
        </p>
        {(rem.location || rem.note) && (
          <p className="mt-0.5 flex items-center gap-1 truncate text-[12px] text-[var(--text-muted)]">
            {rem.location && <MapPin className="h-3 w-3 shrink-0" />}
            <span className="truncate">{rem.location || rem.note}</span>
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-2xl tracking-tight text-[var(--text-ink)] sm:text-[28px]">
            <span className="font-light text-[var(--text-muted)]">BS</span>{' '}
            <span className="font-extrabold">Alerts</span>
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)] sm:text-sm">
            {totalDueToday === 0
              ? 'No alerts due today'
              : `${totalDueToday} alert${totalDueToday === 1 ? '' : 's'} due today`}
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>{statusHeadline}</span>
          </p>
        </div>

        {onAddReminder && (
          <button
            type="button"
            onClick={onAddReminder}
            className="pressable inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-4 w-4" strokeWidth={2.3} />
            <span>Reminder</span>
          </button>
        )}
      </div>

      {/* Notification status, truthful queue health & MIUI battery tip */}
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
            aria-label="Toggle birthday and smart reminders"
            onClick={() => onToggleNotifications(!notificationsEnabled)}
            className={`pressable relative inline-flex h-7 w-12 shrink-0 items-center rounded-full ${
              notificationsEnabled ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-block h-5 w-5 transform rounded-full shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                notificationsEnabled
                  ? 'translate-x-6 bg-[var(--accent-contrast)]'
                  : 'translate-x-1 bg-white'
              }`}
            />
          </button>
        </div>

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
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

          <button
            type="button"
            aria-expanded={batteryHelpOpen}
            onClick={() => setBatteryHelpOpen((prev) => !prev)}
            className="pressable inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>Redmi / MIUI Tips</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                batteryHelpOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        {batteryHelpOpen && (
          <div className="mt-3 rounded-2xl bg-[var(--bg-surface-alt)] p-3.5 text-xs leading-relaxed text-[var(--text-muted)]">
            <p className="font-bold text-[var(--text-ink)]">
              Reliable background alerts on Redmi Note 12 / HyperOS / MIUI
            </p>
            <p className="mt-1">
              For reliable morning notifications after device reboots or Doze sleep, open Android
              App Info for Nepaayu Calendar and set <strong>Battery saver</strong> to{' '}
              <strong>No restrictions</strong> and enable <strong>Autostart</strong>.
            </p>
          </div>
        )}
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
          <div className="botanical-card rounded-[24px] px-4 py-4 text-sm text-[var(--text-muted)]">
            You&apos;re all caught up — no alerts are due today.
          </div>
        ) : (
          <ul className="botanical-card divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[24px]">
            {dueBirthdays.map((b, idx) => {
              const staggerClass = idx < 8 ? `animate-list-item stagger-${idx}` : '';
              return (
              <li
                key={`b-${b.id}`}
                className={`${staggerClass} flex items-center justify-between gap-3 bg-[var(--holiday-soft)]/55 px-4 py-3.5 sm:px-5`}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[var(--text-ink)]">{b.name}</p>
                  <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                    <button
                      type="button"
                      onClick={() => onOpenDate(b.nextBs)}
                      className="pressable font-semibold text-[var(--holiday-ink)] underline-offset-2 hover:underline"
                    >
                      {formatBsDateFull(b.nextBs, digitScript)}
                    </button>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>{formatAdDateShort(b.nextAd)}</span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>{getReminderLeadLabel(b.remindDaysBefore)}</span>
                  </p>
                </div>
                <span className="tabular-nums shrink-0 text-xs font-bold text-[var(--holiday)]">
                  {formatCountdownLabel(b.daysUntil)}
                </span>
              </li>
              );
            })}

            {todayCustomReminders.map((rem, idx) => {
              const confirming = confirmDeleteId === rem.id;
              const isRemoving = removingIds.has(rem.id);
              const listIdx = dueBirthdays.length + idx;
              const staggerClass = listIdx < 8 ? `animate-list-item stagger-${listIdx}` : '';
              return (
                <li
                  key={`r-${rem.id}`}
                  data-removing={isRemoving || undefined}
                  className={`collapse-row ${staggerClass}`}
                >
                  <div className="collapse-row-inner">
                    <div className="flex flex-col gap-2.5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                      {renderReminderMeta(rem)}
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {renderReminderActions(rem, confirming)}
                      </div>
                    </div>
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
          <div className="botanical-card rounded-[24px] px-4 py-4 text-sm text-[var(--text-muted)]">
            No additional reminders scheduled.
          </div>
        ) : (
          <ul className="botanical-card divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[24px]">
            {upcomingCustomReminders.map((rem, idx) => {
              const confirming = confirmDeleteId === rem.id;
              const isRemoving = removingIds.has(rem.id);
              const staggerClass = idx < 8 ? `animate-list-item stagger-${idx}` : '';
              return (
                <li
                  key={`ur-${rem.id}`}
                  data-removing={isRemoving || undefined}
                  className={`collapse-row ${staggerClass}`}
                >
                  <div className="collapse-row-inner">
                    <div className="flex flex-col gap-2.5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]">
                          <Bell className="h-4 w-4" strokeWidth={1.9} />
                        </span>
                        {renderReminderMeta(rem)}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-12 sm:pl-0">
                        <span className="tabular-nums mr-1 text-xs font-semibold text-[var(--accent-ink)]">
                          {formatCountdownLabel(rem.daysUntil)}
                        </span>
                        {renderReminderActions(rem, confirming)}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}

            {upcomingLater.map((b, idx) => {
              const listIdx = upcomingCustomReminders.length + idx;
              const staggerClass = listIdx < 8 ? `animate-list-item stagger-${listIdx}` : '';
              return (
              <li
                key={`ub-${b.id}`}
                className={`${staggerClass} flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--bg-surface-alt)] sm:px-5`}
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
                        className="pressable font-semibold text-[var(--birthday-ink)] underline-offset-2 hover:underline"
                      >
                        {formatBsDateFull(b.nextBs, digitScript)}
                      </button>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span>{formatAdDateShort(b.nextAd)}</span>
                    </p>
                  </div>
                </div>
                <span className="tabular-nums shrink-0 text-xs font-semibold text-[var(--birthday-ink)]">
                  {formatCountdownLabel(b.daysUntil)}
                </span>
              </li>
              );
            })}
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
              <span>Clear history</span>
            </button>
          )}
        </div>
        {pastEntries.length === 0 && pastOrCompletedReminders.length === 0 ? (
          <div className="botanical-card rounded-[24px] px-4 py-4 text-sm text-[var(--text-muted)]">
            Completed and past reminders will appear here automatically.
          </div>
        ) : (
          <ul className="botanical-card divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[24px]">
            {pastOrCompletedReminders.map((rem, idx) => {
              const confirming = confirmDeleteId === rem.id;
              const isRemoving = removingIds.has(rem.id);
              const staggerClass = idx < 8 ? `animate-list-item stagger-${idx}` : '';
              return (
                <li
                  key={`pr-${rem.id}`}
                  data-removing={isRemoving || undefined}
                  className={`collapse-row ${staggerClass}`}
                >
                  <div className="collapse-row-inner">
                    <div className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                      {renderReminderMeta(rem)}
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {renderReminderActions(rem, confirming)}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}

            {pastEntries.map((entry, idx) => {
              const listIdx = pastOrCompletedReminders.length + idx;
              const staggerClass = listIdx < 8 ? `animate-list-item stagger-${listIdx}` : '';
              return (
              <li
                key={entry.key}
                className={`${staggerClass} flex items-center justify-between gap-3 px-4 py-3 sm:px-5`}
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
                  Delivered
                </span>
              </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
