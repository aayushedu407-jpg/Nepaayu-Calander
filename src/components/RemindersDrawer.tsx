import { Bell, BellRing, CalendarPlus, CheckCircle2, X } from 'lucide-react';
import { useEffect } from 'react';
import type { DigitScript, UpcomingBirthday } from '../types/calendar';
import { formatCountdownLabel, getReminderLeadLabel } from '../utils/birthdays';
import { formatAdDateShort, formatBsDateFull } from '../utils/bsCalendar';

interface RemindersDrawerProps {
  open: boolean;
  isNativePlatform?: boolean;
  permission: NotificationPermission | 'unsupported';
  notificationsEnabled: boolean;
  dueBirthdays: UpcomingBirthday[];
  upcomingSoon: UpcomingBirthday[];
  digitScript: DigitScript;
  onClose: () => void;
  onRequestPermission: () => void;
  onTestNotification: () => void;
  onToggleNotifications: (enabled: boolean) => void;
  onExportIcs: (birthday: UpcomingBirthday) => void;
}

export function RemindersDrawer({
  open,
  isNativePlatform = false,
  permission,
  notificationsEnabled,
  dueBirthdays,
  upcomingSoon,
  digitScript,
  onClose,
  onRequestPermission,
  onTestNotification,
  onToggleNotifications,
  onExportIcs,
}: RemindersDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const permissionLabel = isNativePlatform ? 'Device alerts' : 'Browser permission';
  const permissionCopy =
    permission === 'granted'
      ? isNativePlatform
        ? 'Allowed (scheduled at 8:00 AM NPT)'
        : 'Allowed by browser'
      : permission === 'denied'
        ? isNativePlatform
          ? 'Blocked in app settings'
          : 'Blocked in browser settings'
        : permission === 'unsupported'
          ? 'Not supported here (in-app alerts active)'
          : 'Not requested yet';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#11240A]/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reminders-drawer-title"
      onClick={onClose}
    >
      <div
        className="animate-drawer-enter safe-top flex h-full w-full max-w-md flex-col border-l border-[#E3E9DE] bg-[#FAFDF8] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E9EEE4] px-6 py-5">
          <div>
            <h2
              id="reminders-drawer-title"
              className="font-display text-lg font-extrabold text-[#11240A]"
            >
              Reminders &amp; Notifications
            </h2>
            <p className="mt-0.5 text-xs text-[#566450]">
              {isNativePlatform
                ? 'Scheduled offline at 8:00 AM NPT (Asia/Kathmandu).'
                : 'Checked automatically against Kathmandu time (UTC+05:45).'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reminders panel"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#566450] shadow-xs hover:bg-[#E6EFE0] hover:text-[#123104]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5 pb-12">
          {/* Notification Settings */}
          <section aria-label="Notification settings" className="space-y-4">
            <div className="botanical-card flex items-center justify-between gap-4 rounded-[22px] p-4">
              <div>
                <p className="text-sm font-bold text-[#11240A]">
                  Automatic Birthday Reminders
                </p>
                <p className="mt-0.5 text-xs text-[#566450]">
                  {isNativePlatform
                    ? 'Fires offline at 8:00 AM NPT on each reminder day.'
                    : 'Alert once per day on web; Android schedules at 8:00 AM NPT.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notificationsEnabled}
                onClick={() => onToggleNotifications(!notificationsEnabled)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  notificationsEnabled ? 'bg-[#123104]' : 'bg-[#CBD5C5]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                    notificationsEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="rounded-[22px] border border-[#E3E9DE] bg-[#EFF4E9]/80 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#11240A]">
                {permission === 'granted' ? (
                  <CheckCircle2 className="h-4 w-4 text-[#167A34]" />
                ) : (
                  <Bell className="h-4 w-4 text-[#566450]" />
                )}
                <span>{permissionLabel}: {permissionCopy}</span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {permission === 'default' && (
                  <button
                    type="button"
                    onClick={onRequestPermission}
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#123104] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1D460B]"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    <span>Enable Notifications</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onTestNotification}
                  className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#DCE4D5] bg-white px-4 text-xs font-semibold text-[#11240A] transition-colors hover:bg-[#F4F7F0]"
                >
                  <span>Test Notification</span>
                </button>
              </div>
              {permission === 'denied' && (
                <p className="mt-2.5 text-xs text-[#566450]">
                  {isNativePlatform
                    ? 'To receive morning alerts, enable Notifications for this app in your device settings. In-app banners still appear when open.'
                    : "To allow browser popups, update the Notification permission in your browser's site settings. In-app banners still appear automatically."}
                </p>
              )}
              {!isNativePlatform && permission !== 'denied' && (
                <p className="mt-2.5 text-xs text-[#566450]">
                  Stored 100% offline. In the Android APK, reminders schedule natively at 8:00 AM NPT (Asia/Kathmandu).
                </p>
              )}
            </div>
          </section>

          {/* Active Due Reminders */}
          <section aria-label="Due today">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#566450]">
              Active Reminders Today ({dueBirthdays.length})
            </h3>
            {dueBirthdays.length === 0 ? (
              <p className="mt-2 rounded-2xl bg-white px-4 py-3 text-sm text-[#566450]">
                No birthdays match their reminder lead time today.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-2.5">
                {dueBirthdays.map((b) => (
                  <li
                    key={b.id}
                    className="flex items-start justify-between gap-3 rounded-2xl bg-[#FDECF0]/90 p-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#11240A]">
                        {b.name}
                      </p>
                      <p className="tabular-nums mt-0.5 text-xs font-semibold text-[#C82348]">
                        {formatCountdownLabel(b.daysUntil)} · {formatBsDateFull(b.nextBs, digitScript)} ({formatAdDateShort(b.nextAd)})
                      </p>
                      <p className="mt-0.5 text-xs text-[#566450]">
                        Rule: {getReminderLeadLabel(b.remindDaysBefore)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onExportIcs(b)}
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#11240A] shadow-2xs hover:bg-[#FAFBF9]"
                    >
                      <CalendarPlus className="h-3.5 w-3.5 text-[#123104]" />
                      <span>.ics</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Upcoming 14 Days */}
          <section aria-label="Upcoming in next 14 days">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#566450]">
              Upcoming in 14 Days ({upcomingSoon.length})
            </h3>
            {upcomingSoon.length === 0 ? (
              <p className="mt-2 rounded-2xl bg-white px-4 py-3 text-sm text-[#566450]">
                No birthdays coming up in the next two weeks.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-2">
                {upcomingSoon.map((b) => (
                  <li
                    key={b.id}
                    className="botanical-card flex items-center justify-between gap-3 rounded-2xl px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#11240A]">
                        {b.name}
                      </p>
                      <p className="tabular-nums text-xs text-[#566450]">
                        {formatBsDateFull(b.nextBs, digitScript)} · {formatAdDateShort(b.nextAd)}
                      </p>
                    </div>
                    <span className="tabular-nums shrink-0 rounded-full bg-[#E6EFE0] px-2.5 py-1 text-xs font-bold text-[#123104]">
                      {formatCountdownLabel(b.daysUntil)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
