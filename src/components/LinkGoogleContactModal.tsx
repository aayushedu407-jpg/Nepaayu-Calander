import { AlertTriangle, Check, Link2, Loader2, Search, UserPlus, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { AdDate, Birthday, BsDate } from '../types/calendar';
import {
  convertNepaayuBirthdayToGoogleAd,
  formatBsSnapshotLabel,
  formatGregorianBirthdayLabel,
} from '../utils/contactBirthdays';
import {
  fetchGoogleContactsConnections,
  searchGoogleContacts,
  type GoogleContactSummary,
} from '../utils/googleContactsApi';
import {
  exportBirthdayAsNewGoogleContact,
  linkBirthdayToExistingGoogleContact,
} from '../utils/googleContactsSync';
import { formatGoogleOperationError } from '../utils/googleAuthErrors';
import {
  triggerHapticConfirm,
  triggerHapticError,
  triggerHapticSelection,
} from '../utils/haptics';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';
import { scrollFocusedFieldIntoView, useLatchedValue, useOverlayPresence } from '../utils/motion';
import { ContactAvatar } from './ContactAvatar';
import { GoogleSetupHelpCard } from './GoogleSetupHelpCard';

interface LinkGoogleContactModalProps {
  open: boolean;
  birthday: Birthday | null;
  accessToken: string | null;
  todayBs: BsDate;
  todayAd: AdDate;
  onClose: () => void;
  onConnectGoogle: () => Promise<string | null>;
  onLinked: (updated: Birthday, message: string) => void;
}

export function LinkGoogleContactModal({
  open,
  birthday,
  accessToken,
  todayBs,
  todayAd,
  onClose,
  onConnectGoogle,
  onLinked,
}: LinkGoogleContactModalProps) {
  const [mode, setMode] = useState<'existing' | 'create'>('existing');
  const [query, setQuery] = useState('');
  const [contacts, setContacts] = useState<GoogleContactSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [selectedContact, setSelectedContact] = useState<GoogleContactSummary | null>(null);
  const [linkDirection, setLinkDirection] = useState<
    'push-nepaayu' | 'use-google' | 'link-keep-nepaayu'
  >('push-nepaayu');

  const { present, backdropClass, panelClass, dialogRef, overlayId } = useOverlayPresence(open, onClose, 'modal');
  const swipe = useSwipeToDismiss({
    open,
    onDismiss: onClose,
    overlayId,
    canDismissDirectly: !submitting,
  });
  const activeBirthday = useLatchedValue(open, birthday);

  useEffect(() => {
    if (!open || !birthday) {
      setLoading(false);
      setSubmitting(false);
      return;
    }
    setMode('existing');
    setQuery(birthday.name);
    setSelectedContact(null);
    setLinkDirection('push-nepaayu');
    setErrorText(null);
    setSubmitting(false);
  }, [open, birthday]);

  useEffect(() => {
    if (!open || !accessToken || mode !== 'existing') {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setErrorText(null);

    const trimmed = query.trim();
    const timer = window.setTimeout(() => {
      const runner = trimmed
        ? searchGoogleContacts(accessToken, trimmed, 25)
        : fetchGoogleContactsConnections({ accessToken, pageSize: 50 }).then((r) =>
            r.contacts.filter((c) => !c.deleted),
          );

      void runner
        .then((list) => {
          if (!cancelled) setContacts(list);
        })
        .catch((err) => {
          if (!cancelled) {
            triggerHapticError();
            setErrorText(formatGoogleOperationError(err, 'Could not load Google Contacts.'));
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, trimmed ? 200 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, accessToken, mode, query]);

  const plannedAdDate = useMemo(() => {
    if (!activeBirthday) return null;
    return convertNepaayuBirthdayToGoogleAd(activeBirthday, todayBs, todayAd);
  }, [activeBirthday, todayBs, todayAd]);

  if (!present || !activeBirthday) return null;

  const handleConfirmLinkExisting = async () => {
    if (!selectedContact) return;
    const token = accessToken ?? (await onConnectGoogle());
    if (!token) return;
    triggerHapticConfirm();
    setSubmitting(true);
    setErrorText(null);
    try {
      const updated = await linkBirthdayToExistingGoogleContact({
        accessToken: token,
        birthday: activeBirthday,
        contact: selectedContact,
        direction: linkDirection,
        todayBs,
        todayAd,
      });
      onLinked(
        updated,
        `Linked "${activeBirthday.name}" with Google Contact "${selectedContact.name}".`,
      );
      onClose();
    } catch (err) {
      triggerHapticError();
      setErrorText(formatGoogleOperationError(err, 'Failed to link Google Contact.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCreateNew = async () => {
    const token = accessToken ?? (await onConnectGoogle());
    if (!token) return;
    triggerHapticConfirm();
    setSubmitting(true);
    setErrorText(null);
    try {
      const updated = await exportBirthdayAsNewGoogleContact({
        accessToken: token,
        birthday: activeBirthday,
        todayBs,
        todayAd,
      });
      onLinked(
        updated,
        `Created Google Contact for "${activeBirthday.name}" and linked two-way sync.`,
      );
      onClose();
    } catch (err) {
      triggerHapticError();
      setErrorText(formatGoogleOperationError(err, 'Failed to create Google Contact.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="link-contact-modal-title"
    >
      <div
        ref={swipe.backdropRef}
        aria-hidden="true"
        onClick={onClose}
        className={`${backdropClass} absolute inset-0 bg-[var(--bg-scrim)]`}
      />
      <div
        ref={swipe.panelRef}
        className={`${panelClass} relative z-10 flex max-h-[min(92dvh,calc(var(--app-vvh,100dvh)-0.75rem))] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--modal-shadow)] sm:rounded-[28px]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          {...swipe.handleProps}
          aria-hidden="true"
          className="flex shrink-0 cursor-grab touch-none justify-center pt-2.5 pb-0.5 active:cursor-grabbing sm:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>
        <div {...swipe.handleProps} className="shrink-0 touch-none px-5 pt-2 sm:px-6 sm:pt-6">
          <div className="flex items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
            <div className="min-w-0">
              <h2
                id="link-contact-modal-title"
                className="font-display text-xl font-extrabold text-[var(--text-ink)]"
              >
                Link to Google Contacts
              </h2>
              <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                Connect {activeBirthday.name} ({formatBsSnapshotLabel({ year: activeBirthday.bsBirthYear, month: activeBirthday.bsMonth, day: activeBirthday.bsDay })})
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-[var(--bg-subtle)] p-1">
            <button
              type="button"
              aria-pressed={mode === 'existing'}
              onClick={() => {
                triggerHapticSelection();
                setMode('existing');
              }}
              className={`pressable inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold ${
                mode === 'existing'
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>Existing Contact</span>
            </button>
            <button
              type="button"
              aria-pressed={mode === 'create'}
              onClick={() => {
                triggerHapticSelection();
                setMode('create');
              }}
              className={`pressable inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold ${
                mode === 'create'
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Create New</span>
            </button>
          </div>
        </div>

        <div
          {...swipe.bodyProps}
          onFocusCapture={(e) => scrollFocusedFieldIntoView(e.target)}
          className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6"
        >
        {!accessToken ? (
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] p-4 text-center">
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Sign in with Google to search your contacts or create a linked contact entry.
            </p>
            <button
              type="button"
              onClick={() => void onConnectGoogle()}
              className="pressable mt-3 rounded-full bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-[var(--accent-contrast)]"
            >
              Sign in with Google
            </button>
          </div>
        ) : (
          <>
            {errorText && (
              <div className="mb-3">
                <GoogleSetupHelpCard compact message={errorText} />
              </div>
            )}

            {mode === 'existing' ? (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search Google Contacts by name or phone..."
                    className="h-10 w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] pl-10 pr-4 text-sm text-[var(--text-ink)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:outline-none"
                  />
                </div>

                {loading ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--text-muted)]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Searching Google Contacts...</span>
                  </div>
                ) : contacts.length === 0 ? (
                  <p className="rounded-2xl bg-[var(--bg-elevated-alt)] px-4 py-6 text-center text-xs text-[var(--text-muted)]">
                    No matching Google Contacts found. Switch to Create New to add this person.
                  </p>
                ) : (
                  <ul className="max-h-56 divide-y divide-[var(--border-hairline)] overflow-y-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)]">
                    {contacts.map((c) => {
                      const active = selectedContact?.resourceName === c.resourceName;
                      return (
                        <li key={c.resourceName}>
                          <button
                            type="button"
                            onClick={() => {
                              triggerHapticSelection();
                              setSelectedContact(c);
                            }}
                            className={`pressable flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left ${
                              active ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-elevated)]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <ContactAvatar
                                birthday={{
                                  name: c.name,
                                  googlePhotoUrl: c.photoUrl,
                                  googlePhotoDefault: c.photoDefault,
                                  photoPreference: c.photoDefault ? 'initials' : 'google',
                                }}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-[var(--text-ink)]">
                                  {c.name}
                                </p>
                                <p className="truncate text-[11px] text-[var(--text-muted)]">
                                  {c.phone ? `${c.phone} · ` : ''}
                                  {c.birthday
                                    ? formatGregorianBirthdayLabel(c.birthday)
                                    : 'No birthday set'}
                                </p>
                              </div>
                            </div>
                            {active && <Check className="h-4 w-4 shrink-0 text-[var(--accent-ink)]" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {selectedContact && (
                  <div className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] p-3.5">
                    <p className="text-xs font-bold text-[var(--text-ink)]">
                      How should birthdays match after linking?
                    </p>
                    {(
                      [
                        {
                          id: 'push-nepaayu',
                          label: `Push आयुषिक date to Google (${plannedAdDate ? formatGregorianBirthdayLabel(plannedAdDate) : ''})`,
                        },
                        ...(selectedContact.birthday
                          ? [
                              {
                                id: 'use-google' as const,
                                label: `Use Google birthday (${formatGregorianBirthdayLabel(selectedContact.birthday)})`,
                              },
                            ]
                          : []),
                        {
                          id: 'link-keep-nepaayu',
                          label: 'Link now without changing either birthday yet',
                        },
                      ] as const
                    ).map((opt) => (
                      <label
                        key={opt.id}
                        className="flex cursor-pointer items-center gap-2.5 text-xs text-[var(--text-ink)]"
                      >
                        <input
                          type="radio"
                          name="link-direction"
                          checked={linkDirection === opt.id}
                          onChange={() => {
                            triggerHapticSelection();
                            setLinkDirection(opt.id);
                          }}
                          className="accent-[var(--accent)]"
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                )}

              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] p-4 text-xs">
                  <p className="font-bold text-[var(--text-ink)]">
                    Confirm creating new Google Contact
                  </p>
                  <p className="mt-1 text-[var(--text-muted)]">
                    This will write a new contact entry to your Google Contacts account:
                  </p>
                  <dl className="mt-3 space-y-1.5 text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="text-[var(--text-muted)]">Name</dt>
                      <dd className="font-semibold text-[var(--text-ink)]">{activeBirthday.name}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[var(--text-muted)]">Gregorian Birthday</dt>
                      <dd className="tabular-nums font-semibold text-[var(--text-ink)]">
                        {plannedAdDate ? formatGregorianBirthdayLabel(plannedAdDate) : '—'}
                      </dd>
                    </div>
                    {activeBirthday.phone && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-[var(--text-muted)]">Phone</dt>
                        <dd className="tabular-nums font-semibold text-[var(--text-ink)]">
                          {activeBirthday.phone}
                        </dd>
                      </div>
                    )}
                    {activeBirthday.note && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-[var(--text-muted)]">Note</dt>
                        <dd className="truncate font-semibold text-[var(--text-ink)]">
                          {activeBirthday.note}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              </div>
            )}
          </>
        )}
        </div>

        {accessToken && (
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
            <button
              type="button"
              onClick={onClose}
              className="pressable h-10 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-4 text-xs font-semibold text-[var(--text-ink)]"
            >
              Cancel
            </button>
            {mode === 'existing' ? (
              <button
                type="button"
                disabled={!selectedContact || submitting}
                onClick={() => void handleConfirmLinkExisting()}
                className="pressable disabled-control inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-contrast)]"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Confirm Link</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmCreateNew()}
                className="pressable disabled-control inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-contrast)]"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5" />
                )}
                <span>Create in Google Contacts</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
