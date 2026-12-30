import { AlertTriangle, ArrowRight, Check, Link2Off, Loader2, RefreshCw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ContactSyncConflict } from '../types/calendar';
import { formatBsSnapshotLabel } from '../utils/contactBirthdays';
import { formatGoogleOperationError } from '../utils/googleAuthErrors';
import { triggerHapticConfirm, triggerHapticError } from '../utils/haptics';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';
import { useOverlayPresence } from '../utils/motion';
import { GoogleSetupHelpCard } from './GoogleSetupHelpCard';

interface ConflictResolutionModalProps {
  open: boolean;
  conflicts: ContactSyncConflict[];
  googleConnected: boolean;
  onClose: () => void;
  onConnectGoogle: () => Promise<string | null>;
  onResolve: (
    conflict: ContactSyncConflict,
    choice: 'keep-nepaayu' | 'use-google' | 'unlink',
  ) => Promise<void>;
}

export function ConflictResolutionModal({
  open,
  conflicts,
  googleConnected,
  onClose,
  onConnectGoogle,
  onResolve,
}: ConflictResolutionModalProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const { present, backdropClass, panelClass, dialogRef, overlayId } = useOverlayPresence(open, onClose, 'modal');
  const swipe = useSwipeToDismiss({
    open,
    onDismiss: onClose,
    overlayId,
    canDismissDirectly: !busyId,
  });

  useEffect(() => {
    if (!open) return;
    setErrorText(null);
  }, [open]);

  if (!present) return null;

  const handleAction = async (
    conflict: ContactSyncConflict,
    choice: 'keep-nepaayu' | 'use-google' | 'unlink',
  ) => {
    triggerHapticConfirm();
    setBusyId(conflict.id);
    setErrorText(null);
    try {
      await onResolve(conflict, choice);
    } catch (err) {
      triggerHapticError();
      setErrorText(formatGoogleOperationError(err, 'Could not resolve conflict.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="conflict-modal-title"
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
        className={`${panelClass} relative z-10 max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-[28px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 pb-5 pt-2.5 shadow-[var(--modal-shadow)] sm:rounded-[28px] sm:p-6`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          {...swipe.handleProps}
          aria-hidden="true"
          className="flex cursor-grab touch-none justify-center pb-2.5 active:cursor-grabbing sm:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>
        <div {...swipe.handleProps} className="flex touch-none items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div className="min-w-0">
            <h2
              id="conflict-modal-title"
              className="font-display text-xl font-extrabold text-[var(--text-ink)]"
            >
              Review Contact Conflicts
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              आयुषिक never overwrites conflicting BS birthdays, custom photos, or deleted contacts silently.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close conflict resolution"
            className="pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {!googleConnected && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] px-4 py-3">
            <p className="text-xs text-[var(--text-muted)]">
              Reconnect your Google account to push आयुषिक changes directly back to Google Contacts.
            </p>
            <button
              type="button"
              onClick={() => void onConnectGoogle()}
              className="pressable rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-contrast)]"
            >
              Reconnect Google
            </button>
          </div>
        )}

        {errorText && (
          <div className="mt-4">
            <GoogleSetupHelpCard compact message={errorText} />
          </div>
        )}

        {conflicts.length === 0 ? (
          <div className="py-10 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--success-soft)] text-[var(--success-ink)]">
              <Check className="h-6 w-6" />
            </span>
            <p className="mt-3 text-sm font-bold text-[var(--text-ink)]">All conflicts resolved</p>
            <button
              type="button"
              onClick={onClose}
              className="pressable mt-4 rounded-full bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-[var(--accent-contrast)]"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3.5 pb-[env(safe-area-inset-bottom)]">
            {conflicts.map((conflict) => {
              const isBusy = busyId === conflict.id;
              const isPhoto = conflict.kind === 'photo';
              const isMissingContact = conflict.kind === 'missing-remote';

              return (
                <div
                  key={conflict.id}
                  className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[var(--text-ink)]">{conflict.contactName}</p>
                      <p className="mt-0.5 text-[11px] font-semibold text-[var(--warning-ink)]">
                        {conflict.kind === 'birthday'
                          ? 'Birthday difference'
                          : conflict.kind === 'photo'
                            ? 'Profile photo difference'
                            : conflict.kind === 'missing-remote-birthday'
                              ? 'Birthday removed in Google Contacts'
                              : 'Contact missing in Google Contacts'}
                      </p>
                    </div>
                  </div>

                  {isPhoto ? (
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 text-center">
                        <p className="text-[11px] font-bold text-[var(--accent-ink)]">आयुषिक Custom</p>
                        {conflict.nepaayuPhotoUrl && (
                          <img
                            src={conflict.nepaayuPhotoUrl}
                            alt="आयुषिक custom photo"
                            className="mx-auto mt-2 h-14 w-14 rounded-full object-cover ring-1 ring-[var(--border-hairline)]"
                          />
                        )}
                      </div>
                      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 text-center">
                        <p className="text-[11px] font-bold text-[var(--text-muted)]">Google Photo</p>
                        {conflict.googlePhotoUrl && (
                          <img
                            src={conflict.googlePhotoUrl}
                            alt="Google Contacts photo"
                            referrerPolicy="no-referrer"
                            className="mx-auto mt-2 h-14 w-14 rounded-full object-cover ring-1 ring-[var(--border-hairline)]"
                          />
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--accent-ink)]">
                          आयुषिक Version
                        </p>
                        <p className="tabular-nums mt-1 text-xs font-bold text-[var(--text-ink)]">
                          {conflict.nepaayuSummary}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                          Google Contacts Version
                        </p>
                        <p className="tabular-nums mt-1 text-xs font-bold text-[var(--text-ink)]">
                          {conflict.googleSummary}
                        </p>
                        {conflict.googleBsConverted && (
                          <p className="tabular-nums mt-0.5 text-[11px] text-[var(--text-muted)]">
                            Converts to:{' '}
                            {formatBsSnapshotLabel({
                              year: conflict.googleBsConverted.bsBirthYear,
                              month: conflict.googleBsConverted.bsMonth,
                              day: conflict.googleBsConverted.bsDay,
                            })}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy || (!isPhoto && !isMissingContact && !googleConnected)}
                      onClick={() => void handleAction(conflict, 'keep-nepaayu')}
                      className="pressable disabled-control inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-contrast)]"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ArrowRight className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isMissingContact
                          ? 'Keep Local & Unlink'
                          : isPhoto
                            ? 'Keep Custom Photo'
                            : 'Keep आयुषिक & Push'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || (isMissingContact && !googleConnected)}
                      onClick={() => void handleAction(conflict, 'use-google')}
                      className="pressable disabled-control inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-ink)]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>
                        {isMissingContact
                          ? 'Re-create in Google'
                          : isPhoto
                            ? 'Use Google Photo'
                            : 'Use Google Version'}
                      </span>
                    </button>

                    {!isMissingContact && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAction(conflict, 'unlink')}
                        className="pressable disabled-control inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--danger-ink)]"
                      >
                        <Link2Off className="h-3.5 w-3.5" />
                        <span>Keep Local &amp; Unlink</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
