import { ArrowLeftRight, Bell, Cake, Clock, Search, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  BsDate,
  DigitScript,
  Holiday,
  UpcomingBirthday,
  UpcomingReminder,
} from '../types/calendar';
import { triggerHapticSelection } from '../utils/haptics';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';
import { useOverlayPresence } from '../utils/motion';
import {
  clearRecentSearches,
  loadRecentSearches,
  removeRecentSearch,
  runUniversalSearch,
  saveRecentSearch,
  splitMatchSegments,
  type SearchResultItem,
} from '../utils/search';

interface SearchModalProps {
  open: boolean;
  activeYear: number;
  customHolidays: Holiday[];
  upcomingBirthdays: UpcomingBirthday[];
  upcomingReminders: UpcomingReminder[];
  digitScript: DigitScript;
  onClose: () => void;
  onSelectDate: (bs: BsDate) => void;
  onOpenConverter?: () => void;
}

const SUGGESTIONS = ['Dashain', 'Tihar', 'Baisakh', '2083', 'Asar'];

function HighlightedText({ text, query }: { text: string; query: string }) {
  const segments = useMemo(() => splitMatchSegments(text, query), [text, query]);
  return (
    <>
      {segments.map((seg, i) =>
        seg.matched ? (
          <mark
            key={i}
            className="rounded bg-[var(--accent-soft)] px-0.5 font-bold text-[var(--accent-ink)]"
          >
            {seg.text}
          </mark>
        ) : (
          <span key={i}>{seg.text}</span>
        ),
      )}
    </>
  );
}

function ResultRow({
  item,
  query,
  onSelect,
}: {
  item: SearchResultItem;
  query: string;
  onSelect: (bs: BsDate) => void;
}) {
  const iconBox =
    item.category === 'birthday'
      ? 'bg-[var(--birthday-soft)] text-[var(--birthday-ink)]'
      : item.category === 'holiday'
        ? 'bg-[var(--holiday-soft)] text-[var(--holiday-ink)]'
        : 'bg-[var(--personal-soft)] text-[var(--personal-ink)]';

  const Icon =
    item.category === 'birthday' ? Cake : item.category === 'holiday' ? Sparkles : Bell;

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(item.bs)}
        className="pressable flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--bg-elevated)]"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${iconBox}`}>
            <Icon className="h-4 w-4" strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-[var(--text-ink)]">
              <HighlightedText text={item.title} query={query} />
              {item.secondaryTitle ? (
                <span className="ml-1.5 text-xs font-normal text-[var(--text-muted)]">
                  <HighlightedText text={item.secondaryTitle} query={query} />
                </span>
              ) : null}
            </p>
            <p className="tabular-nums truncate text-xs text-[var(--text-muted)]">
              <HighlightedText text={item.subtitle} query={query} />
            </p>
          </div>
        </div>
        {item.badgeText && (
          <span className="tabular-nums shrink-0 whitespace-nowrap rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-[10.5px] font-semibold text-[var(--text-muted)]">
            {item.badgeText}
          </span>
        )}
      </button>
    </li>
  );
}

export function SearchModal({
  open,
  activeYear,
  customHolidays,
  upcomingBirthdays,
  upcomingReminders,
  digitScript,
  onClose,
  onSelectDate,
  onOpenConverter,
}: SearchModalProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { present, backdropClass, panelClass, dialogRef, overlayId } = useOverlayPresence(open, onClose, 'modal');
  const swipe = useSwipeToDismiss({
    open,
    onDismiss: onClose,
    overlayId,
  });

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setDebouncedQuery('');
    setRecentSearches(loadRecentSearches());
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    return () => {
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  useEffect(() => {
    if (!query.trim()) {
      setDebouncedQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
    }, 130);
    return () => {
      window.clearTimeout(timer);
    };
  }, [query]);

  const results = useMemo(
    () =>
      runUniversalSearch({
        query: debouncedQuery,
        activeYear,
        customHolidays,
        upcomingBirthdays,
        upcomingReminders,
        digitScript,
      }),
    [debouncedQuery, activeYear, customHolidays, upcomingBirthdays, upcomingReminders, digitScript],
  );

  if (!present) return null;

  const handleSelect = (bs: BsDate) => {
    if (debouncedQuery.trim().length >= 2) {
      setRecentSearches(saveRecentSearch(debouncedQuery));
    }
    onClose();
    onSelectDate(bs);
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-start sm:p-6 sm:pt-14"
      role="dialog"
      aria-modal="true"
      aria-label="Universal calendar search"
    >
      <div
        ref={swipe.backdropRef}
        aria-hidden="true"
        onClick={onClose}
        className={`${backdropClass} absolute inset-0 bg-[var(--bg-scrim)]`}
      />
      <div
        ref={swipe.panelRef}
        data-testid="search-modal-panel"
        className={`${panelClass} safe-sheet-pad relative z-10 flex max-h-[min(86dvh,calc(var(--app-vvh,100dvh)-1rem))] w-full max-w-xl flex-col-reverse overflow-hidden rounded-t-[28px] border border-b-0 border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--modal-shadow)] sm:max-h-[min(88dvh,calc(var(--app-vvh,100dvh)-0.75rem))] sm:flex-col sm:rounded-[28px] sm:border-b`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Bar — thumb-reachable at bottom on mobile, top bar on desktop */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (query.trim().length >= 2) {
              setRecentSearches(saveRecentSearch(query));
              setDebouncedQuery(query);
            }
          }}
          className="shrink-0 border-t border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:border-b sm:border-t-0 sm:px-5 sm:py-3.5"
        >
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <label htmlFor="universal-search-input" className="sr-only">
                Search birthdays, holidays, festivals, reminders, or BS/AD dates
              </label>
              <input
                ref={inputRef}
                id="universal-search-input"
                type="search"
                data-autofocus="true"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search holidays, birthdays, notes, BS/AD dates..."
                className="h-11 w-full rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] pl-10 pr-11 text-sm text-[var(--text-ink)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setDebouncedQuery('');
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="pressable absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close search"
              className="pressable flex h-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] px-3.5 text-xs font-semibold text-[var(--text-ink)]"
            >
              Cancel
            </button>
          </div>
        </form>

        {/* Body */}
        <div
          {...swipe.bodyProps}
          className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5"
        >
          {!debouncedQuery.trim() ? (
            <div className="space-y-4">
              {recentSearches.length > 0 && (
                <div data-testid="recent-searches-strip">
                  <div className="flex items-center justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-[var(--text-muted)]">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Recent searches</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHapticSelection();
                        setRecentSearches(clearRecentSearches());
                      }}
                      className="pressable text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--danger-ink)]"
                    >
                      Clear all
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {recentSearches.map((term) => (
                      <div
                        key={term}
                        className="inline-flex min-h-[40px] items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] pl-3.5 pr-1"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            triggerHapticSelection();
                            setQuery(term);
                            setDebouncedQuery(term);
                          }}
                          className="pressable py-1 text-xs font-semibold text-[var(--text-ink)] hover:text-[var(--accent-ink)]"
                        >
                          {term}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRecentSearches(removeRecentSearch(term))}
                          aria-label={`Remove recent search ${term}`}
                          className="pressable ml-1 flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="text-xs font-bold tracking-wide text-[var(--text-muted)]">
                  Try searching for
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {SUGGESTIONS.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => {
                        triggerHapticSelection();
                        setQuery(term);
                        setDebouncedQuery(term);
                        setRecentSearches(saveRecentSearch(term));
                      }}
                      className="pressable min-h-[40px] rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] px-3.5 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>

              {onOpenConverter && (
                <button
                  type="button"
                  data-testid="search-open-converter-btn"
                  onClick={() => {
                    triggerHapticSelection();
                    onOpenConverter();
                  }}
                  className="pressable flex min-h-[44px] w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-4 py-2.5 text-left transition-colors hover:border-[var(--accent)]/40 hover:bg-[var(--accent-soft)]/50"
                >
                  <span className="flex items-center gap-2.5 text-xs font-semibold text-[var(--text-ink)]">
                    <ArrowLeftRight className="h-4 w-4 text-[var(--accent-ink)]" aria-hidden="true" />
                    <span>Need to convert an exact Bikram Sambat ↔ Gregorian date?</span>
                  </span>
                  <span className="shrink-0 text-xs font-bold text-[var(--accent-ink)]">
                    Open Converter
                  </span>
                </button>
              )}

              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                Matches birthdays, Nepali festivals, public &amp; custom holidays, smart reminders,
                personal notes, contacts, locations, and BS or AD dates.
              </p>
            </div>
          ) : results.totalCount === 0 ? (
            <div className="py-10 text-center">
              <p className="font-display text-sm font-bold text-[var(--text-ink)]">
                No matches for &ldquo;{debouncedQuery.trim()}&rdquo;
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Try another keyword, Nepali festival, contact name, or BS/AD month.
              </p>
              {onOpenConverter && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHapticSelection();
                    onOpenConverter();
                  }}
                  className="pressable mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-4 text-xs font-semibold text-[var(--accent-ink)]"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open BS ↔ AD Date Converter</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4" data-testid="search-results">
              {results.birthdays.length > 0 && (
                <section aria-label="Birthday results">
                  <h3 className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Birthdays ({results.birthdays.length})
                  </h3>
                  <ul className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)]">
                    {results.birthdays.map((item) => (
                      <ResultRow
                        key={item.id}
                        item={item}
                        query={debouncedQuery}
                        onSelect={handleSelect}
                      />
                    ))}
                  </ul>
                </section>
              )}

              {results.holidays.length > 0 && (
                <section aria-label="Holiday results">
                  <h3 className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Holidays &amp; Festivals ({results.holidays.length})
                  </h3>
                  <ul className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)]">
                    {results.holidays.map((item) => (
                      <ResultRow
                        key={item.id}
                        item={item}
                        query={debouncedQuery}
                        onSelect={handleSelect}
                      />
                    ))}
                  </ul>
                </section>
              )}

              {results.reminders.length > 0 && (
                <section aria-label="Reminder results">
                  <h3 className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Reminders &amp; Personal Notes ({results.reminders.length})
                  </h3>
                  <ul className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)]">
                    {results.reminders.map((item) => (
                      <ResultRow
                        key={item.id}
                        item={item}
                        query={debouncedQuery}
                        onSelect={handleSelect}
                      />
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </div>
        {/* Mobile top drag handle (last in DOM so flex-col-reverse pins it visually at the top edge) */}
        <div
          {...swipe.handleProps}
          data-testid="search-modal-drag-handle"
          aria-hidden="true"
          className="flex shrink-0 cursor-grab touch-none justify-center bg-[var(--bg-elevated)] pt-2.5 pb-1 active:cursor-grabbing sm:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>
      </div>
    </div>
  );
}
