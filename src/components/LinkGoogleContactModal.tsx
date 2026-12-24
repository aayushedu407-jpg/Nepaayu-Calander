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
import { ContactAvatar } from './ContactAvatar';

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

  useEffect(() => {
    if (!open || !birthday) return;
    setMode('existing');
    setQuery(birthday.name);
    setSelectedContact(null);
    setLinkDirection('push-nepaayu');
    setErrorText(null);
  }, [open, birthday]);

  useEffect(() => {
    if (!open || !accessToken || mode !== 'existing') return;
    let cancelled = false;
    setLoading(true);
    setErrorText(null);

    const trimmed = query.trim();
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
          setErrorText(err instanceof Error ? err.message : 'Could not load Google Contacts.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, accessToken, mode, query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const plannedAdDate = useMemo(() => {
    if (!birthday) return null;
    return convertNepaayuBirthdayToGoogleAd(birthday, todayBs, todayAd);
  }, [birthday, todayBs, todayAd]);

  if (!open || !birthday) return null;

  const handleConfirmLinkExisting = async () => {
    if (!selectedContact) return;
    const token = accessToken ?? (await onConnectGoogle());
    if (!token) return;
    setSubmitting(true);
    setErrorText(null);
    try {
      const updated = await linkBirthdayToExistingGoogleContact({
        accessToken: token,
        birthday,
        contact: selectedContact,
        direction: linkDirection,
        todayBs,
        todayAd,
      });
      onLinked(updated, `Linked "${birthday.name}" with Google Contact "${selectedContact.name}".`);
      onClose();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Failed to link Google Contact.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCreateNew = async () => {
    const token = accessToken ?? (await onConnectGoogle());
    if (!token) return;
    setSubmitting(true);
    setErrorText(null);
    try {
      const updated = await exportBirthdayAsNewGoogleContact({
        accessToken: token,
        birthday,
        todayBs,
        todayAd,
      });
      onLinked(updated, `Created Google Contact for "${birthday.name}" and linked two-way sync.`);
      onClose();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Failed to create Google Contact.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="link-contact-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-modal-enter max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-2xl sm:rounded-[28px] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div className="min-w-0">
            <h2
              id="link-contact-modal-title"
              className="font-display text-xl font-extrabold text-[var(--text-ink)]"
            >
              Link to Google Contacts
            </h2>
            <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
              Connect {birthday.name} ({formatBsSnapshotLabel({ year: birthday.bsBirthYear, month: birthday.bsMonth, day: birthday.bsDay })})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-[var(--bg-subtle)] p-1">
          <button
            type="button"
            aria-pressed={mode === 'existing'}
            onClick={() => setMode('existing')}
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
            onClick={() => setMode('create')}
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

        {!accessToken ? (
          <div className="mt-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] p-4 text-center">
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
              <div className="mt-3 flex items-center gap-2 rounded-2xl bg-[var(--holiday-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--holiday-ink)]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{errorText}</span>
              </div>
            )}

            {mode === 'existing' ? (
              <div className="mt-4 space-y-3 pb-[env(safe-area-inset-bottom)]">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search Google Contacts by name or phone..."
                    className="h-10 w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] pl-10 pr-4 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none"
                  />
                </div>

                {loading ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--text-muted)]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Searching Google Contacts...</span>
                  </div>
                ) : contacts.length === 0 ? (
                  <p className="rounded-2xl bg-[var(--bg-surface-alt)] px-4 py-6 text-center text-xs text-[var(--text-muted)]">
                    No matching Google Contacts found. Switch to Create New to add this person.
                  </p>
                ) : (
                  <ul className="max-h-56 divide-y divide-[var(--border-hairline)] overflow-y-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)]">
                    {contacts.map((c) => {
                      const active = selectedContact?.resourceName === c.resourceName;
                      return (
                        <li key={c.resourceName}>
                          <button
                            type="button"
                            onClick={() => setSelectedContact(c)}
                            className={`pressable flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left ${
                              active ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-surface)]'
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
                  <div className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] p-3.5">
                    <p className="text-xs font-bold text-[var(--text-ink)]">
                      How should birthdays match after linking?
                    </p>
                    {(
                      [
                        {
                          id: 'push-nepaayu',
                          label: `Push Nepaayu date to Google (${plannedAdDate ? formatGregorianBirthdayLabel(plannedAdDate) : ''})`,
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
                          onChange={() => setLinkDirection(opt.id)}
                          className="accent-[var(--accent)]"
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="pressable h-10 rounded-full border border-[var(--border-strong)] px-4 text-xs font-semibold text-[var(--text-ink)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!selectedContact || submitting}
                    onClick={() => void handleConfirmLinkExisting()}
                    className="pressable inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-contrast)] disabled:opacity-45"
                  >
                    {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Confirm Link</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-4 pb-[env(safe-area-inset-bottom)]">
                <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] p-4 text-xs">
                  <p className="font-bold text-[var(--text-ink)]">
                    Confirm creating new Google Contact
                  </p>
                  <p className="mt-1 text-[var(--text-muted)]">
                    This will write a new contact entry to your Google Contacts account:
                  </p>
                  <dl className="mt-3 space-y-1.5 text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="text-[var(--text-muted)]">Name</dt>
                      <dd className="font-semibold text-[var(--text-ink)]">{birthday.name}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[var(--text-muted)]">Gregorian Birthday</dt>
                      <dd className="tabular-nums font-semibold text-[var(--text-ink)]">
                        {plannedAdDate ? formatGregorianBirthdayLabel(plannedAdDate) : '—'}
                      </dd>
                    </div>
                    {birthday.phone && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-[var(--text-muted)]">Phone</dt>
                        <dd className="tabular-nums font-semibold text-[var(--text-ink)]">
                          {birthday.phone}
                        </dd>
                      </div>
                    )}
                    {birthday.note && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-[var(--text-muted)]">Note</dt>
                        <dd className="truncate font-semibold text-[var(--text-ink)]">{birthday.note}</dd>
                      </div>
                    )}
                  </dl>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="pressable h-10 rounded-full border border-[var(--border-strong)] px-4 text-xs font-semibold text-[var(--text-ink)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleConfirmCreateNew()}
                    className="pressable inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-contrast)] disabled:opacity-45"
                  >
                    {submitting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <UserPlus className="h-3.5 w-3.5" />
                    )}
                    <span>Create in Google Contacts</span>
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
