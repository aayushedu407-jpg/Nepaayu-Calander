import {
  AlertTriangle,
  Calendar,
  Camera,
  CheckCircle2,
  ExternalLink,
  Link2,
  Link2Off,
  Loader2,
  MessageSquare,
  Pencil,
  Phone,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  BirthdayPhotoPreference,
  DigitScript,
  UpcomingBirthday,
} from '../types/calendar';
import { formatCountdownLabel, getReminderLeadLabel } from '../utils/birthdays';
import { formatAdDateFull, formatBsDateFull, getBsMonthName } from '../utils/bsCalendar';
import {
  formatBsSnapshotLabel,
  formatGregorianBirthdayLabel,
} from '../utils/contactBirthdays';
import {
  openDialerForContact,
  openInGoogleContacts,
  openSmsComposerForContact,
} from '../utils/contactsBridge';
import { compressLocalEventPhoto } from '../utils/eventMedia';
import { ContactAvatar } from './ContactAvatar';

interface ContactProfileModalProps {
  open: boolean;
  birthday: UpcomingBirthday | null;
  digitScript: DigitScript;
  googleConnected: boolean;
  onClose: () => void;
  onEdit: (birthday: UpcomingBirthday) => void;
  onDelete: (birthday: UpcomingBirthday) => void;
  onOpenDate: (birthday: UpcomingBirthday) => void;
  onUpdateBirthday: (birthdayId: string, patch: Partial<UpcomingBirthday>) => void;
  onLinkGoogle: (birthday: UpcomingBirthday) => void;
  onUnlinkGoogle: (birthday: UpcomingBirthday) => void;
  onSyncSingleContact: (birthday: UpcomingBirthday) => Promise<void>;
  onUploadPhotoToGoogle: (birthday: UpcomingBirthday, dataUrl: string) => Promise<void>;
  onDeletePhotoFromGoogle: (birthday: UpcomingBirthday) => Promise<void>;
}

export function ContactProfileModal({
  open,
  birthday,
  digitScript,
  googleConnected,
  onClose,
  onEdit,
  onDelete,
  onOpenDate,
  onUpdateBirthday,
  onLinkGoogle,
  onUnlinkGoogle,
  onSyncSingleContact,
  onUploadPhotoToGoogle,
  onDeletePhotoFromGoogle,
}: ContactProfileModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmPushPhoto, setConfirmPushPhoto] = useState(false);
  const [confirmDeleteGooglePhoto, setConfirmDeleteGooglePhoto] = useState(false);
  const [confirmDeleteBirthday, setConfirmDeleteBirthday] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setConfirmPushPhoto(false);
    setConfirmDeleteGooglePhoto(false);
    setConfirmDeleteBirthday(false);
    setActionError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, birthday?.id]);

  if (!open || !birthday) return null;

  const isLinked = Boolean(birthday.googleContact?.resourceName);
  const hasPhone = Boolean(birthday.phone && birthday.phone.replace(/\D/g, '').length >= 3);
  const hasGooglePhoto = Boolean(
    !birthday.googlePhotoDefault && (birthday.googlePhotoDataUrl || birthday.googlePhotoUrl),
  );
  const hasCustomPhoto = Boolean(birthday.customPhotoDataUrl);
  const currentPref: BirthdayPhotoPreference =
    birthday.photoPreference ?? (hasGooglePhoto ? 'google' : hasCustomPhoto ? 'custom' : 'initials');

  const bsBirthLabel = formatBsSnapshotLabel({
    year: birthday.bsBirthYear,
    month: birthday.bsMonth,
    day: birthday.bsDay,
  });

  const syncStatusLabel = !isLinked
    ? 'Local only · Not linked to Google Contacts'
    : birthday.googleContact?.syncStatus === 'conflict'
      ? 'Sync conflict detected · Review recommended'
      : birthday.googleContact?.syncStatus === 'missing-remote'
        ? 'Missing in Google Contacts'
        : birthday.googleContact?.syncStatus === 'pending-push'
          ? 'Updated locally · Pending sync to Google'
          : birthday.googleContact?.lastSyncedAt
            ? `Synced with Google Contacts`
            : 'Linked to Google Contacts';

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusyAction('photo-upload-local');
    setActionError(null);
    try {
      const dataUrl = await compressLocalEventPhoto(file, 512, 160_000);
      onUpdateBirthday(birthday.id, {
        customPhotoDataUrl: dataUrl,
        photoPreference: 'custom',
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not process selected photo.');
    } finally {
      setBusyAction(null);
    }
  };

  const runAsync = async (key: string, fn: () => Promise<void>) => {
    setBusyAction(key);
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Operation failed. Please try again.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-profile-title"
      onClick={onClose}
    >
      <div
        className="animate-modal-enter max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-2xl sm:rounded-[28px] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3.5">
            <ContactAvatar birthday={birthday} size="lg" showSyncDot={isLinked} />
            <div className="min-w-0">
              <h2
                id="contact-profile-title"
                className="font-display truncate text-xl font-extrabold text-[var(--text-ink)]"
              >
                {birthday.name}
              </h2>
              <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                {[
                  birthday.relationship,
                  birthday.turningAge !== null && birthday.turningAge > 0
                    ? `Turns ${birthday.turningAge}`
                    : null,
                  formatCountdownLabel(birthday.daysUntil),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-[var(--accent-ink)]">
                {syncStatusLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close contact profile"
            className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* User-initiated Quick Actions (Dialer / SMS / Google Contacts / Sync) */}
        <div className="mt-4 grid grid-cols-4 gap-2">
          <button
            type="button"
            disabled={!hasPhone}
            onClick={() => void openDialerForContact(birthday.phone)}
            className="pressable flex flex-col items-center justify-center gap-1 rounded-2xl bg-[var(--bg-surface-alt)] py-2.5 text-[11px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
          >
            <Phone className="h-4 w-4 text-[var(--accent-ink)]" />
            <span>Call</span>
          </button>

          <button
            type="button"
            disabled={!hasPhone}
            onClick={() =>
              void openSmsComposerForContact(
                birthday.phone,
                `Happy Birthday ${birthday.name}!`,
              )
            }
            className="pressable flex flex-col items-center justify-center gap-1 rounded-2xl bg-[var(--bg-surface-alt)] py-2.5 text-[11px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
          >
            <MessageSquare className="h-4 w-4 text-[var(--accent-ink)]" />
            <span>SMS</span>
          </button>

          {isLinked ? (
            <button
              type="button"
              onClick={() => void openInGoogleContacts(birthday.googleContact?.resourceName)}
              className="pressable flex flex-col items-center justify-center gap-1 rounded-2xl bg-[var(--bg-surface-alt)] py-2.5 text-[11px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
            >
              <ExternalLink className="h-4 w-4 text-[var(--accent-ink)]" />
              <span>Google</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                onLinkGoogle(birthday);
              }}
              className="pressable flex flex-col items-center justify-center gap-1 rounded-2xl bg-[var(--bg-surface-alt)] py-2.5 text-[11px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
            >
              <Link2 className="h-4 w-4 text-[var(--accent-ink)]" />
              <span>Link Google</span>
            </button>
          )}

          {isLinked && googleConnected ? (
            <button
              type="button"
              disabled={busyAction === 'sync-one'}
              onClick={() =>
                void runAsync('sync-one', () => onSyncSingleContact(birthday))
              }
              className="pressable flex flex-col items-center justify-center gap-1 rounded-2xl bg-[var(--bg-surface-alt)] py-2.5 text-[11px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] disabled:opacity-45"
            >
              {busyAction === 'sync-one' ? (
                <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-ink)]" />
              ) : (
                <RefreshCw className="h-4 w-4 text-[var(--accent-ink)]" />
              )}
              <span>Sync Now</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(birthday);
              }}
              className="pressable flex flex-col items-center justify-center gap-1 rounded-2xl bg-[var(--bg-surface-alt)] py-2.5 text-[11px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
            >
              <Pencil className="h-4 w-4 text-[var(--accent-ink)]" />
              <span>Edit</span>
            </button>
          )}
        </div>

        {actionError && (
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-[var(--holiday-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--holiday-ink)]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Verification Warning for yearless/leap-day/out-of-range Google birthdays */}
        {birthday.bsConversionVerified === false && (
          <div className="mt-3.5 rounded-2xl border border-[var(--holiday-border)] bg-[var(--holiday-soft)] p-3.5">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--holiday)]" />
              <div className="min-w-0 flex-1 text-xs">
                <p className="font-bold text-[var(--holiday-ink)]">
                  BS Birthday Verification Needed
                </p>
                <p className="mt-0.5 leading-relaxed text-[var(--text-ink)]">
                  {birthday.bsConversionNote ??
                    'This birthday was imported without a full AD birth year or needs manual BS verification.'}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBirthday(birthday.id, {
                        bsConversionVerified: true,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    className="pressable inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-contrast)]"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Confirm BS Date</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEdit(birthday);
                    }}
                    className="pressable rounded-full bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-semibold text-[var(--text-ink)]"
                  >
                    Adjust BS Date
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Birthday & Contact Details */}
        <div className="mt-4 space-y-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] p-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-muted)]">BS Birthday</span>
            <span className="tabular-nums font-bold text-[var(--text-ink)]">
              {bsBirthLabel}
              <span className="ml-1.5 text-[11px] font-medium text-[var(--accent-ink)]">
                ({birthday.dateSource === 'ad-imported' ? 'Converted from AD' : 'Original BS'})
              </span>
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-muted)]">Next Celebration</span>
            <span className="tabular-nums font-semibold text-[var(--text-ink)]">
              {formatBsDateFull(birthday.nextBs, digitScript)} · {formatAdDateFull(birthday.nextAd)}
            </span>
          </div>

          {birthday.originalAdBirthdate && (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[var(--text-muted)]">Google AD Birthdate</span>
              <span className="tabular-nums font-semibold text-[var(--text-ink)]">
                {formatGregorianBirthdayLabel(birthday.originalAdBirthdate)}
              </span>
            </div>
          )}

          {birthday.phone && (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[var(--text-muted)]">Phone</span>
              <span className="tabular-nums font-semibold text-[var(--text-ink)]">
                {birthday.phone}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-muted)]">Alert Schedule</span>
            <span className="font-semibold text-[var(--text-ink)]">
              {getReminderLeadLabel(birthday.remindDaysBefore)} (8:00 AM NPT)
            </span>
          </div>

          {birthday.wasClamped && (
            <p className="text-[11px] font-semibold text-[var(--holiday)]">
              Note: {getBsMonthName(birthday.nextBs.month, 'en')} {birthday.nextBs.year} BS has{' '}
              {birthday.nextBs.day} days, so this year&apos;s celebration adjusts from day{' '}
              {birthday.bsDay}.
            </p>
          )}

          {birthday.note && (
            <p className="border-t border-[var(--border-hairline)] pt-2 text-xs leading-relaxed text-[var(--text-ink)]">
              {birthday.note}
            </p>
          )}
        </div>

        {/* Profile Photo Controls */}
        <div className="mt-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[var(--text-ink)]">Contact Photo</p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Choose Google photo, local custom photo, or initials.
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="pressable inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)] px-3 py-1.5 text-[11px] font-semibold text-[var(--accent-ink)] ring-1 ring-[var(--border-hairline)]"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Upload Photo</span>
            </button>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-[var(--bg-subtle)] p-1">
            {(
              [
                { id: 'google', label: 'Google', enabled: hasGooglePhoto },
                { id: 'custom', label: 'Custom', enabled: hasCustomPhoto },
                { id: 'initials', label: 'Initials', enabled: true },
              ] as Array<{ id: BirthdayPhotoPreference; label: string; enabled: boolean }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={!opt.enabled}
                aria-pressed={currentPref === opt.id}
                onClick={() =>
                  onUpdateBirthday(birthday.id, {
                    photoPreference: opt.id,
                    updatedAt: new Date().toISOString(),
                  })
                }
                className={`pressable rounded-lg py-1.5 text-[11px] font-semibold disabled:opacity-40 ${
                  currentPref === opt.id
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Explicit Push / Remove Photo Controls */}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {hasCustomPhoto && isLinked && googleConnected && (
              confirmPushPhoto ? (
                <>
                  <button
                    type="button"
                    disabled={busyAction === 'push-photo'}
                    onClick={() =>
                      void runAsync('push-photo', async () => {
                        await onUploadPhotoToGoogle(
                          birthday,
                          birthday.customPhotoDataUrl as string,
                        );
                        setConfirmPushPhoto(false);
                      })
                    }
                    className="pressable inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-contrast)]"
                  >
                    {busyAction === 'push-photo' ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Upload className="h-3 w-3" />
                    )}
                    <span>Confirm Upload to Google</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmPushPhoto(false)}
                    className="pressable rounded-full px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)]"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmPushPhoto(true)}
                  className="pressable inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-semibold text-[var(--text-ink)] ring-1 ring-[var(--border-hairline)]"
                >
                  <Upload className="h-3 w-3" />
                  <span>Push Photo to Google</span>
                </button>
              )
            )}

            {hasGooglePhoto && isLinked && googleConnected && (
              confirmDeleteGooglePhoto ? (
                <>
                  <button
                    type="button"
                    disabled={busyAction === 'del-google-photo'}
                    onClick={() =>
                      void runAsync('del-google-photo', async () => {
                        await onDeletePhotoFromGoogle(birthday);
                        setConfirmDeleteGooglePhoto(false);
                      })
                    }
                    className="pressable rounded-full bg-[var(--holiday)] px-3 py-1 text-[11px] font-bold text-white"
                  >
                    Confirm Delete Google Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteGooglePhoto(false)}
                    className="pressable rounded-full px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)]"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteGooglePhoto(true)}
                  className="pressable rounded-full px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--holiday)]"
                >
                  Delete Google Photo
                </button>
              )
            )}

            {hasCustomPhoto && (
              <button
                type="button"
                onClick={() =>
                  onUpdateBirthday(birthday.id, {
                    customPhotoDataUrl: undefined,
                    photoPreference: hasGooglePhoto ? 'google' : 'initials',
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="pressable rounded-full px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--holiday)]"
              >
                Remove Local Photo
              </button>
            )}
          </div>
        </div>

        {/* Footer Management */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-4 pb-[env(safe-area-inset-bottom)]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenDate(birthday);
              }}
              className="pressable inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-ink)]"
            >
              <Calendar className="h-3.5 w-3.5 text-[var(--accent-ink)]" />
              <span>View Date</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(birthday);
              }}
              className="pressable inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-ink)]"
            >
              <Pencil className="h-3.5 w-3.5 text-[var(--accent-ink)]" />
              <span>Edit</span>
            </button>

            {isLinked && (
              <button
                type="button"
                onClick={() => onUnlinkGoogle(birthday)}
                className="pressable inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--holiday)]"
              >
                <Link2Off className="h-3.5 w-3.5" />
                <span>Unlink</span>
              </button>
            )}
          </div>

          <div>
            {confirmDeleteBirthday ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDelete(birthday);
                  }}
                  className="pressable rounded-full bg-[var(--holiday)] px-3.5 py-2 text-xs font-bold text-white"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteBirthday(false)}
                  className="pressable rounded-full bg-[var(--bg-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteBirthday(true)}
                aria-label={`Delete ${birthday.name}`}
                className="pressable inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--holiday)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
