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
  Share2,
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
import {
  formatCountdownLabel,
  formatTurningAgeLabel,
  getReminderLeadLabel,
} from '../utils/birthdays';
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
import {
  triggerHapticConfirm,
  triggerHapticError,
  triggerHapticLight,
  triggerHapticSelection,
} from '../utils/haptics';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';
import { useLatchedValue, useOverlayPresence } from '../utils/motion';
import { BsClampingHelpButton } from './BsClampingInfoModal';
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
  onShareBirthday?: (birthday: UpcomingBirthday) => void;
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
  onShareBirthday,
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

  const { present, backdropClass, panelClass, dialogRef, overlayId } = useOverlayPresence(open, onClose, 'modal');
  const swipe = useSwipeToDismiss({
    open,
    onDismiss: onClose,
    overlayId,
    canDismissDirectly: !busyAction,
  });
  const activeBirthday = useLatchedValue(open, birthday);

  useEffect(() => {
    if (!open) return;
    setConfirmPushPhoto(false);
    setConfirmDeleteGooglePhoto(false);
    setConfirmDeleteBirthday(false);
    setActionError(null);
  }, [open, birthday?.id]);

  if (!present || !activeBirthday) return null;

  const isLinked = Boolean(activeBirthday.googleContact?.resourceName);
  const hasPhone = Boolean(activeBirthday.phone && activeBirthday.phone.replace(/\D/g, '').length >= 3);
  const hasGooglePhoto = Boolean(
    !activeBirthday.googlePhotoDefault &&
      (activeBirthday.googlePhotoDataUrl || activeBirthday.googlePhotoUrl),
  );
  const hasCustomPhoto = Boolean(activeBirthday.customPhotoDataUrl);
  const currentPref: BirthdayPhotoPreference =
    activeBirthday.photoPreference ??
    (hasGooglePhoto ? 'google' : hasCustomPhoto ? 'custom' : 'initials');

  const bsBirthLabel = formatBsSnapshotLabel({
    year: activeBirthday.bsBirthYear,
    month: activeBirthday.bsMonth,
    day: activeBirthday.bsDay,
  });

  const syncStatusLabel = !isLinked
    ? 'Local only · Not linked to Google Contacts'
    : activeBirthday.googleContact?.syncStatus === 'conflict'
      ? 'Sync conflict detected · Review recommended'
      : activeBirthday.googleContact?.syncStatus === 'missing-remote'
        ? 'Missing in Google Contacts'
        : activeBirthday.googleContact?.syncStatus === 'pending-push'
          ? 'Updated locally · Pending sync to Google'
          : activeBirthday.googleContact?.lastSyncedAt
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
      onUpdateBirthday(activeBirthday.id, {
        customPhotoDataUrl: dataUrl,
        photoPreference: 'custom',
        updatedAt: new Date().toISOString(),
      });
      triggerHapticSelection();
    } catch (err) {
      triggerHapticError();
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
      triggerHapticError();
      setActionError(err instanceof Error ? err.message : 'Operation failed. Please try again.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-profile-title"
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
        className={`${panelClass} relative z-10 max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 pb-5 pt-2.5 shadow-[var(--modal-shadow)] sm:rounded-[28px] sm:p-6`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          {...swipe.handleProps}
          aria-hidden="true"
          className="flex cursor-grab touch-none justify-center pb-2.5 active:cursor-grabbing sm:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>
        {/* Header */}
        <div {...swipe.handleProps} className="flex touch-none items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3.5">
            <ContactAvatar birthday={activeBirthday} size="lg" showSyncDot={isLinked} />
            <div className="min-w-0">
              <h2
                id="contact-profile-title"
                className="font-display truncate text-xl font-extrabold text-[var(--text-ink)]"
              >
                {activeBirthday.name}
              </h2>
              <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                {[
                  activeBirthday.relationship,
                  activeBirthday.turningAge !== null && activeBirthday.turningAge > 0
                    ? formatTurningAgeLabel(activeBirthday.turningAge, digitScript)
                    : null,
                  formatCountdownLabel(activeBirthday.daysUntil, digitScript),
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
            className="pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* User-initiated Quick Actions (Dialer / SMS / Google Contacts / Sync) */}
        <div className="mt-4 grid grid-cols-4 gap-2">
          <button
            type="button"
            disabled={!hasPhone}
            onClick={() => void openDialerForContact(activeBirthday.phone)}
            className="pressable disabled-control flex flex-col items-center justify-center gap-1 rounded-2xl bg-[var(--bg-elevated-alt)] py-2.5 text-[11px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
          >
            <Phone className="h-4 w-4 text-[var(--accent-ink)]" />
            <span>Call</span>
          </button>

          <button
            type="button"
            disabled={!hasPhone}
            onClick={() =>
              void openSmsComposerForContact(
                activeBirthday.phone,
                `Happy Birthday ${activeBirthday.name}!`,
              )
            }
            className="pressable disabled-control flex flex-col items-center justify-center gap-1 rounded-2xl bg-[var(--bg-elevated-alt)] py-2.5 text-[11px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
          >
            <MessageSquare className="h-4 w-4 text-[var(--accent-ink)]" />
            <span>SMS</span>
          </button>

          {isLinked ? (
            <button
              type="button"
              onClick={() => void openInGoogleContacts(activeBirthday.googleContact?.resourceName)}
              className="pressable flex flex-col items-center justify-center gap-1 rounded-2xl bg-[var(--bg-elevated-alt)] py-2.5 text-[11px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
            >
              <ExternalLink className="h-4 w-4 text-[var(--accent-ink)]" />
              <span>Google</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                onLinkGoogle(activeBirthday);
              }}
              className="pressable flex flex-col items-center justify-center gap-1 rounded-2xl bg-[var(--bg-elevated-alt)] py-2.5 text-[11px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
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
                void runAsync('sync-one', () => onSyncSingleContact(activeBirthday))
              }
              className="pressable disabled-control flex flex-col items-center justify-center gap-1 rounded-2xl bg-[var(--bg-elevated-alt)] py-2.5 text-[11px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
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
                onEdit(activeBirthday);
              }}
              className="pressable flex flex-col items-center justify-center gap-1 rounded-2xl bg-[var(--bg-elevated-alt)] py-2.5 text-[11px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
            >
              <Pencil className="h-4 w-4 text-[var(--accent-ink)]" />
              <span>Edit</span>
            </button>
          )}
        </div>

        {actionError && (
          <div className="mt-3 flex items-center gap-2 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--danger-ink)]">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--danger)]" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Verification Warning for yearless/leap-day/out-of-range Google birthdays */}
        {activeBirthday.bsConversionVerified === false && (
          <div className="mt-3.5 rounded-2xl border border-[var(--warning-border)] bg-[var(--warning-soft)] p-3.5">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
              <div className="min-w-0 flex-1 text-xs">
                <p className="font-bold text-[var(--warning-ink)]">
                  BS Birthday Verification Needed
                </p>
                <p className="mt-0.5 leading-relaxed text-[var(--text-ink)]">
                  {activeBirthday.bsConversionNote ??
                    'This birthday was imported without a full AD birth year or needs manual BS verification.'}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHapticSelection();
                      onUpdateBirthday(activeBirthday.id, {
                        bsConversionVerified: true,
                        updatedAt: new Date().toISOString(),
                      });
                    }}
                    className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-contrast)]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Confirm BS Date</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEdit(activeBirthday);
                    }}
                    className="pressable inline-flex min-h-[40px] items-center rounded-full bg-[var(--bg-elevated)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-ink)]"
                  >
                    Adjust BS Date
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Birthday & Contact Details */}
        <div className="mt-4 space-y-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] p-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-muted)]">BS Birthday</span>
            <span className="tabular-nums font-bold text-[var(--text-ink)]">
              {bsBirthLabel}
              <span className="ml-1.5 text-[11px] font-medium text-[var(--accent-ink)]">
                ({activeBirthday.dateSource === 'ad-imported' ? 'Converted from AD' : 'Original BS'})
              </span>
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-muted)]">Next Celebration</span>
            <span className="tabular-nums font-semibold text-[var(--text-ink)]">
              {formatBsDateFull(activeBirthday.nextBs, digitScript)} ·{' '}
              {formatAdDateFull(activeBirthday.nextAd)}
            </span>
          </div>

          {activeBirthday.originalAdBirthdate && (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[var(--text-muted)]">Google AD Birthdate</span>
              <span className="tabular-nums font-semibold text-[var(--text-ink)]">
                {formatGregorianBirthdayLabel(activeBirthday.originalAdBirthdate)}
              </span>
            </div>
          )}

          {activeBirthday.phone && (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[var(--text-muted)]">Phone</span>
              <span className="tabular-nums font-semibold text-[var(--text-ink)]">
                {activeBirthday.phone}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-muted)]">Alert Schedule</span>
            <span className="font-semibold text-[var(--text-ink)]">
              {getReminderLeadLabel(activeBirthday.remindDaysBefore)} (8:00 AM NPT)
            </span>
          </div>

          {activeBirthday.wasClamped && (
            <div className="flex items-start justify-between gap-2 text-[11px] font-semibold text-[var(--warning-ink)]">
              <p>
                Note: {getBsMonthName(activeBirthday.nextBs.month, 'en')}{' '}
                {activeBirthday.nextBs.year} BS has {activeBirthday.nextBs.day} days, so this
                year&apos;s celebration adjusts from day {activeBirthday.bsDay}.
              </p>
              <BsClampingHelpButton />
            </div>
          )}

          {activeBirthday.note && (
            <p className="border-t border-[var(--border-hairline)] pt-2 text-xs leading-relaxed text-[var(--text-ink)]">
              {activeBirthday.note}
            </p>
          )}
        </div>

        {/* Profile Photo Controls */}
        <div className="mt-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] p-4">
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
              className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--bg-elevated)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-ink)] ring-1 ring-[var(--border-hairline)]"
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
                onClick={() => {
                  triggerHapticSelection();
                  onUpdateBirthday(activeBirthday.id, {
                    photoPreference: opt.id,
                    updatedAt: new Date().toISOString(),
                  });
                }}
                className={`pressable disabled-control min-h-[40px] rounded-lg py-2 text-xs font-semibold ${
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
                    onClick={() => {
                      triggerHapticConfirm();
                      void runAsync('push-photo', async () => {
                        await onUploadPhotoToGoogle(
                          activeBirthday,
                          activeBirthday.customPhotoDataUrl as string,
                        );
                        setConfirmPushPhoto(false);
                      });
                    }}
                    className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-contrast)]"
                  >
                    {busyAction === 'push-photo' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>Confirm Upload to Google</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmPushPhoto(false)}
                    className="pressable inline-flex min-h-[40px] items-center rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)]"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    triggerHapticLight();
                    setConfirmPushPhoto(true);
                  }}
                  className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--bg-elevated)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-ink)] ring-1 ring-[var(--border-hairline)]"
                >
                  <Upload className="h-3.5 w-3.5" />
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
                    onClick={() => {
                      triggerHapticConfirm();
                      void runAsync('del-google-photo', async () => {
                        await onDeletePhotoFromGoogle(activeBirthday);
                        setConfirmDeleteGooglePhoto(false);
                      });
                    }}
                    className="pressable disabled-control inline-flex min-h-[40px] items-center rounded-full bg-[var(--danger)] px-3.5 py-1.5 text-xs font-bold text-[var(--danger-contrast)]"
                  >
                    Confirm Delete Google Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteGooglePhoto(false)}
                    className="pressable inline-flex min-h-[40px] items-center rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)]"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    triggerHapticLight();
                    setConfirmDeleteGooglePhoto(true);
                  }}
                  className="pressable inline-flex min-h-[40px] items-center rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--danger-ink)]"
                >
                  Delete Google Photo
                </button>
              )
            )}

            {hasCustomPhoto && (
              <button
                type="button"
                onClick={() => {
                  triggerHapticLight();
                  onUpdateBirthday(activeBirthday.id, {
                    customPhotoDataUrl: undefined,
                    photoPreference: hasGooglePhoto ? 'google' : 'initials',
                    updatedAt: new Date().toISOString(),
                  });
                }}
                className="pressable inline-flex min-h-[40px] items-center rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--danger-ink)]"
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
                onOpenDate(activeBirthday);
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
                onEdit(activeBirthday);
              }}
              className="pressable inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-ink)]"
            >
              <Pencil className="h-3.5 w-3.5 text-[var(--accent-ink)]" />
              <span>Edit</span>
            </button>

            {onShareBirthday && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onShareBirthday(activeBirthday);
                }}
                className="pressable inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-ink)]"
              >
                <Share2 className="h-3.5 w-3.5 text-[var(--accent-ink)]" />
                <span>Share</span>
              </button>
            )}

            {isLinked && (
              <button
                type="button"
                onClick={() => onUnlinkGoogle(activeBirthday)}
                className="pressable inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--danger-ink)]"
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
                    triggerHapticConfirm();
                    onClose();
                    onDelete(activeBirthday);
                  }}
                  className="pressable rounded-full bg-[var(--danger)] px-3.5 py-2 text-xs font-bold text-[var(--danger-contrast)]"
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
                onClick={() => {
                  triggerHapticLight();
                  setConfirmDeleteBirthday(true);
                }}
                aria-label={`Delete ${activeBirthday.name}`}
                className="pressable inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--danger-ink)]"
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
