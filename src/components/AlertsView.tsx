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
import { memo, useMemo, useRef, useState } from 'react';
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
import {
  triggerHapticConfirm,
  triggerHapticLight,
  triggerHapticSelection,
} from '../utils/haptics';
import { useCollapseRemoval } from '../utils/motion';
import type {
  NotificationSyncResult,
  UnifiedNotificationPermission,
} from '../utils/nativeNotifications';
import {
  formatReminderTime,
  getEventCategoryLabel,
  getRepeatLabel,
} from '../utils/reminders';
import { useScrollBlurCards } from '../hooks/useScrollBlurCards';
import { CollapsingPageHeader } from './CollapsingPageHeader';

interface AlertsViewProps {
  isNativePlatform: boolean;
  permission: UnifiedNotificationPermission;
  notificationsEnabled: boolean;
  birthdayNotificationsEnabled?: boolean;
  holidayNotificationsEnabled?: boolean;
  reminderNotificationsEnabled?: boolean;
  notificationSound?: NotificationSoundMode;
  syncResult?: NotificationSyncResult | null;
  pendingNativeCount?: number | null;
  dueBirthdays: UpcomingBirthday[];
  upcomingSoon: UpcomingBirthday[];
  customReminders: UpcomingReminder[];
  reminderLog: Record<string, ReminderLogEntry>;
  digitScript: DigitScript;
  onToggleNotifications: (enabled: boolean) => void;
  onToggleCategoryNotification?: (
    category: 'birthday' | 'holiday' | 'reminder',
    enabled: boolean,
  ) => void;
  onRequestPermission: () => void;
  onTestNotification: () => void;
  onAddReminder?: () => void;
  onOpenDate: (bs: BsDate) => void;
  onEditReminder: (reminder: CustomReminder) => void;
  onDeleteReminder: (reminder: CustomReminder) => void;
  onToggleReminderComplete?: (reminder: CustomReminder) => void;
  onSnoozeReminder?: (reminder: CustomReminder, minutes: number) => void;
  onClearPastLog: () => void;
  onHeaderCollapseChange?: (title: string | null) => void;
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

export const AlertsView = memo(function AlertsView({
  isNativePlatform,
  permission,
  notificationsEnabled,
  birthdayNotificationsEnabled = true,
  holidayNotificationsEnabled = true,
  reminderNotificationsEnabled = true,
  notificationSound = 'default',
  syncResult = null,
  pendingNativeCount = null,
  dueBirthdays,
  upcomingSoon,
  customReminders,
  reminderLog,
  digitScript,
  onToggleNotifications,
  onToggleCategoryNotification,
  onRequestPermission,
  onTestNotification,
  onAddReminder,
  onOpenDate,
  onEditReminder,
  onDeleteReminder,
  onToggleReminderComplete,
  onSnoozeReminder,
  onClearPastLog,
  onHeaderCollapseChange,
}: AlertsViewProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [batteryHelpOpen, setBatteryHelpOpen] = useState(false);
  const viewContainerRef = useRef<HTMLDivElement | null>(null);
  const { removingIds, triggerRemoval } = useCollapseRemoval(onDeleteReminder);

  const handleDeleteWithCollapse = (rem: UpcomingReminder) => {
    setConfirmDeleteId(null);
    triggerHapticConfirm();
    triggerRemoval(rem);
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
      return 'Turn on alerts to schedule birthday, holiday, and custom date reminders.';
    }
    if (!birthdayNotificationsEnabled && !holidayNotificationsEnabled && !reminderNotificationsEnabled) {
      return 'All alert categories are turned off below.';
    }
    if (isNativePlatform) {
      if (permission === 'denied') {
        return 'Android notification permission is off. Enable notifications in App Info to receive offline alerts.';
      }
      if (syncResult?.failed) {
        return 'Unable to verify native alarm schedule. Tap Send Test Alert or check battery settings.';
      }
      const counts = syncResult?.counts;
      if (counts && pendingNativeCount !== null) {
        return `${pendingNativeCount} queued offline (Birthdays ${counts.birthdays} · Holidays ${counts.holidays} · Reminders ${counts.reminders}). Exact delivery time depends on Android battery settings.`;
      }
      if (pendingNativeCount !== null) {
        return `${pendingNativeCount} offline device alert${pendingNativeCount === 1 ? '' : 's'} queued in Kathmandu time. Delivery may vary with battery optimization.`;
      }
      if (syncResult && syncResult.attempted) {
        return `${syncResult.scheduledCount} offline alert${syncResult.scheduledCount === 1 ? '' : 's'} queued for Kathmandu time. Delivery may vary with battery optimization.`;
      }
      return 'Queued offline in Asia/Kathmandu time. Delivery timing may vary with Android battery settings.';
    }
    if (permission === 'denied') {
      return 'Browser notifications are blocked in site settings; in-app alerts remain active.';
    }
    return permission === 'granted'
      ? 'Checked automatically against Kathmandu time while the app is open.'
      : 'System alerts require permission; in-app banners remain active automatically.';
  }, [
    notificationsEnabled,
    birthdayNotificationsEnabled,
    holidayNotificationsEnabled,
    reminderNotificationsEnabled,
    isNativePlatform,
    permission,
    syncResult,
    pendingNativeCount,
  ]);

  const renderReminderActions = (rem: UpcomingReminder, confirming: boolean) => {
    if (confirming) {
      return (
        <>
          <button
            type="button"
            onClick={() => handleDeleteWithCollapse(rem)}
            className="pressable inline-flex min-h-[40px] items-center rounded-full bg-[var(--danger)] px-3.5 text-[12px] font-bold text-[var(--danger-contrast)]"
          >
            Confirm
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteId(null)}
            className="pressable inline-flex min-h-[40px] items-center rounded-full bg-[var(--bg-subtle)] px-3.5 text-[12px] font-semibold text-[var(--text-muted)]"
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
            className={`pressable inline-flex h-10 items-center gap-1 rounded-full px-3.5 text-[12px] font-semibold ${
              rem.isCompleted
                ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--accent-ink)]'
            }`}
          >
            {rem.isCompleted ? (
              <>
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                <span>Reopen</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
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
            className="pressable inline-flex h-10 items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-3.5 text-[12px] font-semibold text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
          >
            <Clock className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            <span>+1h</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onEditReminder(rem)}
          aria-label={`Edit reminder ${rem.title}`}
          className="pressable flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-ink)]"
        >
          <Pencil className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => {
            triggerHapticLight();
            setConfirmDeleteId(rem.id);
          }}
          aria-label={`Delete reminder ${rem.title}`}
          className="pressable flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--danger-ink)]"
        >
          <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </button>
      </>
    );
  };

  const renderReminderMeta = (rem: UpcomingReminder) => {
    const timeLabel = formatReminderTime(rem.time, digitScript);
    const hasRepeat = rem.repeat && rem.repeat !== 'none';
    const hasCategory = rem.category && rem.category !== 'general';
    return (
      <div className="min-w-0 flex-1">
        <p
          className={`truncate text-[14px] font-semibold ${
            rem.isCompleted ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-ink)]'
          }`}
        >
          {rem.title}
        </p>
        <p className="tabular-nums mt-0.5 text-[12px] text-[var(--text-muted)]">
          <button
            type="button"
            onClick={() => onOpenDate(rem.occurrenceBs)}
            className="pressable -my-2 inline-flex min-h-[40px] items-center py-1 font-medium text-[var(--accent-ink)] underline-offset-2 hover:underline"
          >
            {formatBsDateFull(rem.occurrenceBs, digitScript)}
          </button>
          <span className="mx-1.5" aria-hidden="true">
            ·
          </span>
          <span>{formatAdDateShort(rem.ad)}</span>
          {timeLabel ? ` · ${timeLabel}` : ''}
          {hasCategory ? (
            <span className="font-medium text-[var(--personal-ink)]">
              {` · ${getEventCategoryLabel(rem.category)}`}
            </span>
          ) : null}
          {hasRepeat ? (
            <span className="font-medium text-[var(--accent-ink)]">
              {` · ${getRepeatLabel(rem.repeat)}`}
            </span>
          ) : null}
          {rem.isSnoozed ? (
            <span className="font-medium text-[var(--weekly-sun-ink)]">
              {' · Snoozed'}
            </span>
          ) : null}
          {rem.advanceDays && rem.advanceDays > 0 ? ` · ${rem.advanceDays}d early` : ''}
        </p>
        {(rem.location || rem.note) && (
          <p className="mt-0.5 flex items-center gap-1 truncate text-[12px] text-[var(--text-muted)]">
            {rem.location && <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />}
            <span className="truncate">{rem.location || rem.note}</span>
          </p>
        )}
      </div>
    );
  };

  useScrollBlurCards(
    viewContainerRef,
    `${dueBirthdays.length}-${todayCustomReminders.length}-${upcomingCustomReminders.length}-${upcomingLater.length}-${pastOrCompletedReminders.length}-${pastEntries.length}`,
  );

  return (
    <div
      ref={viewContainerRef}
      className="mx-auto w-full max-w-6xl space-y-4 px-3.5 py-3.5 sm:space-y-5 sm:px-6 sm:py-6"
    >
      <CollapsingPageHeader compactTitle="Alerts" onCollapseChange={onHeaderCollapseChange}>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-2xl tracking-tight text-[var(--text-ink)] sm:text-[28px]">
              <span className="font-light text-[var(--text-muted)]">BS</span>{' '}
              <span className="font-extrabold">Alerts</span>
            </h2>
            <p className="mt-0.5 truncate text-[12px] font-medium text-[var(--text-muted)] sm:text-[13px]">
              {totalDueToday === 0
                ? 'No alerts due today'
                : `${totalDueToday} alert${totalDueToday === 1 ? '' : 's'} due today`}
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span>
                {upcomingCustomReminders.length + upcomingLater.length} upcoming ·{' '}
                {notificationsEnabled ? 'Local alerts active' : 'Alerts paused'}
              </span>
            </p>
          </div>

          {onAddReminder && (
            <button
              type="button"
              onClick={onAddReminder}
              className="pressable inline-flex h-10 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              <Plus className="h-4 w-4" strokeWidth={2.3} aria-hidden="true" />
              <span>Add</span>
            </button>
          )}
        </div>
      </CollapsingPageHeader>

      {/* Notification status, truthful queue health & MIUI battery tip */}
      <section
        aria-label="Notification controls"
        className="botanical-card rounded-[22px] p-4 sm:p-5"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                !notificationsEnabled
                  ? 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                  : permission === 'denied' || syncResult?.failed
                    ? 'bg-[var(--danger-soft)] text-[var(--danger-ink)]'
                    : permission === 'granted'
                      ? 'bg-[var(--success-soft)] text-[var(--success-ink)]'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
              }`}
            >
              {!notificationsEnabled ? (
                <BellOff className="h-[18px] w-[18px]" strokeWidth={1.9} />
              ) : permission === 'denied' || syncResult?.failed ? (
                <ShieldAlert className="h-[18px] w-[18px]" strokeWidth={1.9} />
              ) : permission === 'granted' ? (
                <CheckCircle2 className="h-[18px] w-[18px]" strokeWidth={1.9} />
              ) : (
                <Bell className="h-[18px] w-[18px]" strokeWidth={1.9} />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-[var(--text-ink)]">{statusHeadline}</p>
              <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">{statusDetail}</p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={notificationsEnabled}
            aria-label="Toggle birthday and smart reminders"
            onClick={() => onToggleNotifications(!notificationsEnabled)}
            className="toggle-track shrink-0"
          >
            <span aria-hidden="true" className="toggle-thumb" />
          </button>
        </div>

        {onToggleCategoryNotification && (
          <div className="mt-3.5 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] pt-1">
            {(
              [
                {
                  key: 'birthday' as const,
                  title: 'Birthday reminders',
                  desc: 'Alert around 8:00 AM NPT based on each birthday lead time.',
                  checked: birthdayNotificationsEnabled,
                },
                {
                  key: 'holiday' as const,
                  title: 'Holiday notifications',
                  desc: 'Upcoming public, regional, and personal holidays (next 90 days).',
                  checked: holidayNotificationsEnabled,
                },
                {
                  key: 'reminder' as const,
                  title: 'Custom event reminders',
                  desc: 'Personal events, lead days, snoozes, and recurring alerts.',
                  checked: reminderNotificationsEnabled,
                },
              ] as const
            ).map((item) => (
              <div
                key={item.key}
                className={`flex items-center justify-between gap-4 py-2.5 ${
                  !notificationsEnabled ? 'opacity-55' : ''
                }`}
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[var(--text-ink)]">{item.title}</p>
                  <p className="mt-0.5 text-[11.5px] leading-snug text-[var(--text-muted)]">
                    {item.desc}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  disabled={!notificationsEnabled}
                  aria-checked={item.checked && notificationsEnabled}
                  aria-label={`Toggle ${item.title.toLowerCase()}`}
                  onClick={() => onToggleCategoryNotification(item.key, !item.checked)}
                  className="toggle-track disabled-control shrink-0"
                >
                  <span aria-hidden="true" className="toggle-thumb" />
                </button>
              </div>
            ))}
          </div>
        )}

        {permission === 'default' && notificationsEnabled && (
          <div className="mt-3.5 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-3.5 py-3 text-[12px] leading-relaxed text-[var(--text-muted)]">
            <p className="font-semibold text-[var(--text-ink)]">
              Enable offline device notifications when ready
            </p>
            <p className="mt-0.5">
              Tap <strong>Allow Alerts</strong> below to schedule local 8:00 AM NPT birthday,
              Nepali holiday, and personal event alerts. You can change or pause categories anytime.
            </p>
          </div>
        )}

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            {permission === 'default' && (
              <button
                type="button"
                onClick={onRequestPermission}
                className="pressable inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--accent)] px-4 text-[12px] font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
              >
                <BellRing className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                <span>Allow Alerts</span>
              </button>
            )}
            <button
              type="button"
              onClick={onTestNotification}
              className="pressable inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--bg-subtle)] px-4 text-[12px] font-semibold text-[var(--text-ink)] hover:opacity-90"
            >
              <span>Send Test Alert</span>
            </button>
          </div>

          <button
            type="button"
            aria-expanded={batteryHelpOpen}
            onClick={() => {
              triggerHapticSelection();
              setBatteryHelpOpen((prev) => !prev);
            }}
            className="pressable inline-flex min-h-[40px] items-center gap-1 rounded-full px-2.5 text-[12px] font-medium text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
          >
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Delivery &amp; Battery Tips</span>
            <ChevronDown
              aria-hidden="true"
              className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                batteryHelpOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        <div className="accordion-grid" data-open={batteryHelpOpen} inert={!batteryHelpOpen || undefined}>
          <div className="accordion-inner">
            <div className="mt-3 space-y-1.5 border-t border-[var(--border-hairline)] pt-3 text-[12px] leading-relaxed text-[var(--text-muted)]">
              <p className="font-semibold text-[var(--text-ink)]">
                Why delivery times can vary on Android
              </p>
              <p>
                Nepaayu Calendar schedules standard offline alarms so it does not require Android&apos;s
                restricted exact-alarm permission. Doze mode, battery saver, or HyperOS/MIUI
                background limits can delay notifications by several minutes or longer.
              </p>
              <p>
                For the most reliable morning alerts on Redmi Note 12 / HyperOS / MIUI, open Android
                App Info → Nepaayu Calendar, set <strong>Battery saver</strong> to{' '}
                <strong>No restrictions</strong>, and enable <strong>Autostart</strong>. If
                notifications are blocked, re-enable them under <strong>App Info → Notifications</strong>.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Today's Alerts */}
      <section aria-labelledby="alerts-today-heading" className="space-y-2">
        <h3
          id="alerts-today-heading"
          className="px-1 text-[12px] font-semibold tracking-wide text-[var(--text-muted)]"
        >
          Today&apos;s Alerts
        </h3>
        {totalDueToday === 0 ? (
          <div className="botanical-card rounded-[22px] px-4 py-4 text-[13px] text-[var(--text-muted)]">
            You&apos;re all caught up — no alerts are due today.
          </div>
        ) : (
          <ul className="space-y-2.5 sm:space-y-3">
            {dueBirthdays.map((b, idx) => {
              const staggerClass = idx < 8 ? `animate-list-item stagger-${idx}` : '';
              return (
              <li
                key={`b-${b.id}`}
                data-scroll-blur-card="true"
                className={`${staggerClass} scroll-blur-card botanical-card flex items-center justify-between gap-3 overflow-hidden rounded-[20px] !border-[var(--birthday)]/30 bg-[var(--birthday-soft)]/35 px-4 py-3.5 sm:px-5`}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[var(--text-ink)]">{b.name}</p>
                  <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                    <button
                      type="button"
                      onClick={() => onOpenDate(b.nextBs)}
                      className="pressable -my-2 inline-flex min-h-[40px] items-center py-1 font-semibold text-[var(--birthday-ink)] underline-offset-2 hover:underline"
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
                <span className="tabular-nums shrink-0 text-xs font-bold text-[var(--birthday-ink)]">
                  {formatCountdownLabel(b.daysUntil, digitScript)}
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
                  data-scroll-blur-card="true"
                  className={`collapse-row scroll-blur-card botanical-card overflow-hidden rounded-[20px] ${staggerClass}`}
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
          className="px-1 text-[12px] font-semibold tracking-wide text-[var(--text-muted)]"
        >
          Upcoming Reminders
        </h3>
        {upcomingLater.length === 0 && upcomingCustomReminders.length === 0 ? (
          <div className="botanical-card rounded-[22px] px-4 py-4 text-[13px] text-[var(--text-muted)]">
            No additional reminders scheduled.
          </div>
        ) : (
          <ul className="space-y-2.5 sm:space-y-3">
            {upcomingCustomReminders.map((rem, idx) => {
              const confirming = confirmDeleteId === rem.id;
              const isRemoving = removingIds.has(rem.id);
              const staggerClass = idx < 8 ? `animate-list-item stagger-${idx}` : '';
              return (
                <li
                  key={`ur-${rem.id}`}
                  data-removing={isRemoving || undefined}
                  data-scroll-blur-card="true"
                  className={`collapse-row scroll-blur-card botanical-card overflow-hidden rounded-[20px] ${staggerClass}`}
                >
                  <div className="collapse-row-inner">
                    <div className="flex flex-col gap-2.5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span
                          aria-hidden="true"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                        >
                          <Bell className="h-4 w-4" strokeWidth={1.9} />
                        </span>
                        {renderReminderMeta(rem)}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-12 sm:pl-0">
                        <span className="tabular-nums mr-1 text-[12px] font-semibold text-[var(--accent-ink)]">
                          {formatCountdownLabel(rem.daysUntil, digitScript)}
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
                data-scroll-blur-card="true"
                className={`${staggerClass} scroll-blur-card botanical-card flex items-center justify-between gap-3 overflow-hidden rounded-[20px] px-4 py-3.5 transition-colors hover:bg-[var(--bg-surface-alt)] sm:px-5`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--birthday-soft)] text-[var(--birthday-ink)]"
                  >
                    <CalendarDays className="h-4 w-4" strokeWidth={1.9} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-[var(--text-ink)]">{b.name}</p>
                    <p className="tabular-nums mt-0.5 text-[12px] text-[var(--text-muted)]">
                      <button
                        type="button"
                        onClick={() => onOpenDate(b.nextBs)}
                        className="pressable -my-2 inline-flex min-h-[40px] items-center py-1 font-medium text-[var(--birthday-ink)] underline-offset-2 hover:underline"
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
                <span className="tabular-nums shrink-0 text-[12px] font-semibold text-[var(--birthday-ink)]">
                  {formatCountdownLabel(b.daysUntil, digitScript)}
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
            className="text-[12px] font-semibold tracking-wide text-[var(--text-muted)]"
          >
            Past &amp; Completed
          </h3>
          {pastEntries.length > 0 && (
            <button
              type="button"
              onClick={onClearPastLog}
              className="pressable inline-flex min-h-[40px] items-center gap-1 rounded-full px-3 text-[12px] font-semibold text-[var(--text-muted)] hover:text-[var(--danger-ink)]"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>Clear history</span>
            </button>
          )}
        </div>
        {pastEntries.length === 0 && pastOrCompletedReminders.length === 0 ? (
          <div className="botanical-card rounded-[22px] px-4 py-4 text-[13px] text-[var(--text-muted)]">
            Completed and past reminders will appear here automatically.
          </div>
        ) : (
          <ul className="space-y-2.5 sm:space-y-3">
            {pastOrCompletedReminders.map((rem, idx) => {
              const confirming = confirmDeleteId === rem.id;
              const isRemoving = removingIds.has(rem.id);
              const staggerClass = idx < 8 ? `animate-list-item stagger-${idx}` : '';
              return (
                <li
                  key={`pr-${rem.id}`}
                  data-removing={isRemoving || undefined}
                  data-past="true"
                  data-scroll-blur-card="true"
                  className={`collapse-row scroll-blur-card botanical-card overflow-hidden rounded-[20px] ${staggerClass}`}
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
                data-past="true"
                data-scroll-blur-card="true"
                className={`${staggerClass} scroll-blur-card botanical-card flex items-center justify-between gap-3 overflow-hidden rounded-[20px] px-4 py-3 sm:px-5`}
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
});
