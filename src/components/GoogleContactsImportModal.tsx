import {
  AlertTriangle,
  Cake,
  Check,
  CheckSquare,
  Download,
  Loader2,
  Search,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AdDate, Birthday, BsDate } from '../types/calendar';
import {
  convertGoogleAdBirthdayToBs,
  formatBsSnapshotLabel,
  formatGregorianBirthdayLabel,
} from '../utils/contactBirthdays';
import {
  fetchGoogleContactsConnections,
  type GoogleContactSummary,
} from '../utils/googleContactsApi';
import {
  findDuplicateBirthdayForGoogleContact,
  importGoogleContactsIntoBirthdays,
} from '../utils/googleContactsSync';
import { formatGoogleOperationError } from '../utils/googleAuthErrors';
import { triggerHapticError, triggerHapticSelection } from '../utils/haptics';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';
import { useOverlayPresence } from '../utils/motion';
import { ContactAvatar } from './ContactAvatar';
import { GoogleSetupHelpCard } from './GoogleSetupHelpCard';

interface GoogleContactsImportModalProps {
  open: boolean;
  accessToken: string | null;
  authError?: string | null;
  existingBirthdays: Birthday[];
  todayBs: BsDate;
  todayAd: AdDate;
  onClose: () => void;
  onConnectGoogle: () => Promise<string | null>;
  onImported: (result: {
    nextBirthdays: Birthday[];
    importedCount: number;
    updatedCount: number;
  }) => void;
}

export function GoogleContactsImportModal({
  open,
  accessToken,
  authError = null,
  existingBirthdays,
  todayBs,
  todayAd,
  onClose,
  onConnectGoogle,
  onImported,
}: GoogleContactsImportModalProps) {
  const [contacts, setContacts] = useState<GoogleContactSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [withBirthdaysOnly, setWithBirthdaysOnly] = useState(true);
  const [selectedResources, setSelectedResources] = useState<Set<string>>(() => new Set());
  const loadSeqRef = useRef(0);
  const isOpenRef = useRef(open);
  isOpenRef.current = open;

  const { present, backdropClass, panelClass, dialogRef, overlayId } = useOverlayPresence(open, onClose, 'modal');
  const swipe = useSwipeToDismiss({
    open,
    onDismiss: onClose,
    overlayId,
    canDismissDirectly: !importing,
  });

  const loadContacts = useCallback(async (token: string) => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setErrorText(null);
    try {
      const res = await fetchGoogleContactsConnections({ accessToken: token, pageSize: 200 });
      if (loadSeqRef.current !== seq || !isOpenRef.current) return;
      const active = res.contacts.filter((c) => !c.deleted);
      setContacts(active);

      // Pre-select contacts that have birthdays and are not already linked
      const initialSelect = new Set<string>();
      for (const c of active) {
        if (!c.birthday) continue;
        const dup = findDuplicateBirthdayForGoogleContact(existingBirthdays, c, todayAd);
        if (!dup) initialSelect.add(c.resourceName);
      }
      setSelectedResources(initialSelect);
    } catch (err) {
      if (loadSeqRef.current !== seq || !isOpenRef.current) return;
      triggerHapticError();
      setErrorText(formatGoogleOperationError(err, 'Unable to load contacts from Google.'));
    } finally {
      if (loadSeqRef.current === seq || !isOpenRef.current) {
        setLoading(false);
      }
    }
  }, [existingBirthdays, todayAd]);

  useEffect(() => {
    if (!open) {
      loadSeqRef.current += 1;
      setLoading(false);
      setImporting(false);
      return;
    }
    setSearch('');
    setWithBirthdaysOnly(true);
    setErrorText(null);
    setImporting(false);
    if (accessToken) {
      void loadContacts(accessToken);
    } else {
      loadSeqRef.current += 1;
      setLoading(false);
      setContacts([]);
      setSelectedResources(new Set());
    }
  }, [open, accessToken, loadContacts]);

  const contactsWithBirthdaysCount = useMemo(
    () => contacts.filter((c) => c.birthday !== null).length,
    [contacts],
  );

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (withBirthdaysOnly && !c.birthday) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.phone ?? '').toLowerCase().includes(q) ||
        (c.relationship ?? '').toLowerCase().includes(q)
      );
    });
  }, [contacts, withBirthdaysOnly, search]);

  if (!present) return null;

  const toggleSelect = (resourceName: string) => {
    triggerHapticSelection();
    setSelectedResources((prev) => {
      const next = new Set(prev);
      if (next.has(resourceName)) next.delete(resourceName);
      else next.add(resourceName);
      return next;
    });
  };

  const handleImportList = async (listToImport: GoogleContactSummary[]) => {
    if (listToImport.length === 0) return;
    setImporting(true);
    setErrorText(null);
    try {
      const result = await importGoogleContactsIntoBirthdays({
        selectedContacts: listToImport,
        existingBirthdays,
        todayBs,
        todayAd,
        cachePhotos: true,
      });
      onImported({
        nextBirthdays: result.nextBirthdays,
        importedCount: result.importedCount,
        updatedCount: result.updatedCount,
      });
      onClose();
    } catch (err) {
      triggerHapticError();
      setErrorText(formatGoogleOperationError(err, 'Failed to import selected contacts.'));
    } finally {
      setImporting(false);
    }
  };

  const selectedContacts = contacts.filter((c) => selectedResources.has(c.resourceName));
  const newBirthdayContacts = contacts.filter(
    (c) =>
      c.birthday !== null &&
      !findDuplicateBirthdayForGoogleContact(existingBirthdays, c, todayAd),
  );

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-contacts-title"
    >
      <div
        ref={swipe.backdropRef}
        aria-hidden="true"
        onClick={onClose}
        className={`${backdropClass} absolute inset-0 bg-[var(--bg-scrim)]`}
      />
      <div
        ref={swipe.panelRef}
        className={`${panelClass} relative z-10 flex max-h-[min(92dvh,calc(var(--app-vvh,100dvh)-0.75rem))] w-full max-w-2xl flex-col overflow-hidden rounded-t-[28px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--modal-shadow)] sm:rounded-[28px]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          {...swipe.handleProps}
          aria-hidden="true"
          className="flex shrink-0 cursor-grab touch-none justify-center pt-2.5 pb-0.5 active:cursor-grabbing sm:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>
        <div
          {...swipe.handleProps}
          className="flex touch-none items-start justify-between gap-4 border-b border-[var(--border-hairline)] px-5 pb-3.5 pt-2 sm:px-6 sm:py-4"
        >
          <div className="min-w-0">
            <h2
              id="import-contacts-title"
              className="font-display text-xl font-extrabold text-[var(--text-ink)]"
            >
              Import from Google Contacts
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Preview Gregorian-to-BS birthday conversions and photos before importing.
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

        {!accessToken ? (
          <div className="p-6 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]">
              <Cake className="h-6 w-6" />
            </span>
            <h3 className="mt-3 text-base font-bold text-[var(--text-ink)]">
              Connect your Google Account
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-muted)]">
              आयुषिक requests access to Google Contacts solely to import birthdays, display contact
              photos, and sync birthday updates two-way. Your access token stays strictly in memory
              and is never saved to storage.
            </p>
            {authError && (
              <div className="mx-auto mt-3 max-w-md text-left">
                <GoogleSetupHelpCard
                  message={authError}
                  onRetry={() => void onConnectGoogle()}
                />
              </div>
            )}
            <button
              type="button"
              onClick={() => void onConnectGoogle()}
              className="pressable mt-4 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-2.5 text-xs font-semibold text-[var(--accent-contrast)]"
            >
              <span>Sign in with Google</span>
            </button>
          </div>
        ) : (
          <>
            {/* Search & Filter Toolbar */}
            <div className="flex flex-col gap-2.5 border-b border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name or phone number..."
                  className="h-10 w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] pl-10 pr-4 text-sm text-[var(--text-ink)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={withBirthdaysOnly}
                  onClick={() => {
                    triggerHapticSelection();
                    setWithBirthdaysOnly((prev) => !prev);
                  }}
                  className={`pressable inline-flex h-10 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold ${
                    withBirthdaysOnly
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                  }`}
                >
                  <span>With birthdays only ({contactsWithBirthdaysCount})</span>
                </button>
              </div>
            </div>

            {errorText && (
              <div className="mx-5 mt-3 sm:mx-6">
                <GoogleSetupHelpCard
                  compact
                  message={errorText}
                  onRetry={accessToken ? () => void loadContacts(accessToken) : undefined}
                  retryLabel="Retry Loading Contacts"
                />
              </div>
            )}

            {/* Contact list */}
            <div {...swipe.bodyProps} className="flex-1 overflow-y-auto overscroll-contain px-5 py-3 sm:px-6">
              {loading ? (
                <div className="flex flex-col items-center justify-center gap-2 py-12 text-xs text-[var(--text-muted)]">
                  <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
                  <span>Loading your Google Contacts...</span>
                </div>
              ) : filteredContacts.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm font-bold text-[var(--text-ink)]">
                    {contacts.length === 0
                      ? 'No Google Contacts found'
                      : withBirthdaysOnly
                        ? 'No matching contacts with birthdays'
                        : 'No contacts match your search'}
                  </p>
                  {withBirthdaysOnly && contacts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setWithBirthdaysOnly(false)}
                      className="pressable mt-3 rounded-full bg-[var(--accent-soft)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-ink)]"
                    >
                      Show all contacts ({contacts.length})
                    </button>
                  )}
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)]">
                  {filteredContacts.map((contact) => {
                    const checked = selectedResources.has(contact.resourceName);
                    const dup = findDuplicateBirthdayForGoogleContact(
                      existingBirthdays,
                      contact,
                      todayAd,
                    );
                    const converted = contact.birthday
                      ? convertGoogleAdBirthdayToBs(contact.birthday, todayAd)
                      : null;

                    return (
                      <li key={contact.resourceName}>
                        <button
                          type="button"
                          onClick={() => toggleSelect(contact.resourceName)}
                          className={`pressable flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors ${
                            checked ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-elevated)]'
                          }`}
                        >
                          <span className="shrink-0 text-[var(--accent-ink)]">
                            {checked ? (
                              <CheckSquare className="h-4 w-4" />
                            ) : (
                              <Square className="h-4 w-4 text-[var(--text-muted)]" />
                            )}
                          </span>

                          <ContactAvatar
                            birthday={{
                              name: contact.name,
                              googlePhotoUrl: contact.photoUrl,
                              googlePhotoDefault: contact.photoDefault,
                              photoPreference: contact.photoDefault ? 'initials' : 'google',
                            }}
                            size="md"
                          />

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2">
                              <p className="truncate text-sm font-bold text-[var(--text-ink)]">
                                {contact.name}
                              </p>
                              {dup && (
                                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--accent-ink)]">
                                  <Check className="h-3 w-3" />
                                  {dup.googleContact ? 'Already linked' : 'Matches local'}
                                </span>
                              )}
                            </div>

                            {contact.birthday && converted ? (
                              <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                                <span className="font-semibold text-[var(--accent-ink)]">
                                  {formatBsSnapshotLabel({
                                    year: converted.bsBirthYear,
                                    month: converted.bsMonth,
                                    day: converted.bsDay,
                                  })}
                                </span>
                                <span className="mx-1.5" aria-hidden="true">·</span>
                                <span>{formatGregorianBirthdayLabel(contact.birthday)}</span>
                                {!converted.verified && (
                                  <>
                                    <span className="mx-1.5" aria-hidden="true">·</span>
                                    <span className="font-semibold text-[var(--warning-ink)]">
                                      Verify BS date
                                    </span>
                                  </>
                                )}
                              </p>
                            ) : (
                              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                                No birthday set in Google Contacts
                              </p>
                            )}

                            {contact.phone && (
                              <p className="tabular-nums mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                                {contact.phone}
                              </p>
                            )}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:px-6">
              <div className="flex items-center gap-2">
                {newBirthdayContacts.length > 0 && (
                  <button
                    type="button"
                    disabled={importing || loading}
                    onClick={() => void handleImportList(newBirthdayContacts)}
                    className="pressable disabled-control inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3.5 text-xs font-bold text-[var(--accent-ink)]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Import Birthdays Only ({newBirthdayContacts.length})</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="pressable h-10 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-4 text-xs font-semibold text-[var(--text-ink)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={selectedContacts.length === 0 || importing || loading}
                  onClick={() => void handleImportList(selectedContacts)}
                  className="pressable disabled-control inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-contrast)]"
                >
                  {importing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  <span>Import Selected ({selectedContacts.length})</span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
