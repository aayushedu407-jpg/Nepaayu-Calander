import { BellRing, CalendarDays, ChevronDown, ChevronRight, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { BsDate, DigitScript, UpcomingBirthday } from '../types/calendar';
import { formatCountdownLabel, getReminderLeadLabel } from '../utils/birthdays';
import { formatAdDateShort, formatBsDateFull } from '../utils/bsCalendar';

interface ReminderAlertBannerProps {
  birthdays: UpcomingBirthday[];
  digitScript: DigitScript;
  onOpenDetail: () => void;
  onViewAll: () => void;
}

export function ReminderAlertBanner({
  birthdays,
  onOpenDetail,
  onViewAll,
}: ReminderAlertBannerProps) {
  const [collapsed, setCollapsed] = useState(false);

  if (birthdays.length === 0) return null;

  const first = birthdays[0];
  const moreCount = birthdays.length - 1;
  const statusText = first.daysUntil === 0 ? 'Today' : formatCountdownLabel(first.daysUntil);

  return (
    <div
      role="region"
      aria-label="Active reminders"
      className="mx-auto mt-1.5 w-full max-w-6xl px-4 sm:mt-2 sm:px-6"
    >
      <div className="overflow-hidden rounded-[18px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[0_1px_4px_rgba(18,49,4,0.04)]">
        {collapsed ? (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-expanded="false"
            className="pressable flex h-8 w-full items-center justify-between gap-2 px-3 text-left text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <BellRing className="h-3.5 w-3.5 shrink-0 text-[var(--holiday)]" strokeWidth={2} />
              <span className="truncate">
                {birthdays.length} reminder{birthdays.length === 1 ? '' : 's'} · {statusText}
              </span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0" />
          </button>
        ) : (
          <div className="flex h-11 items-center gap-1.5 pl-2.5 pr-1.5">
            <button
              type="button"
              onClick={onOpenDetail}
              className="pressable flex min-w-0 flex-1 items-center gap-2 rounded-xl py-1 text-left"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--holiday-soft)] text-[var(--holiday)]">
                <BellRing className="h-3.5 w-3.5" strokeWidth={2} />
              </span>
              <span className="min-w-0 flex-1 truncate text-xs font-bold text-[var(--text-ink)]">
                {first.name}
                {moreCount > 0 && (
                  <span className="ml-1 font-semibold text-[var(--text-muted)]">
                    +{moreCount}
                  </span>
                )}
              </span>
              <span
                className={`shrink-0 whitespace-nowrap text-[11px] font-semibold ${
                  first.daysUntil === 0 ? 'text-[var(--holiday)]' : 'text-[var(--accent-ink)]'
                }`}
              >
                {statusText}
              </span>
            </button>

            <span aria-hidden="true" className="h-4 w-px shrink-0 bg-[var(--border-hairline)]" />

            <button
              type="button"
              onClick={onViewAll}
              className="pressable inline-flex h-8 shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full px-2 text-[11px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
            >
              <span>View all</span>
              <ChevronRight className="h-3 w-3" strokeWidth={2.2} />
            </button>

            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-expanded="true"
              aria-label="Collapse reminder strip"
              className="pressable flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]"
            >
              <ChevronDown className="h-3.5 w-3.5 rotate-180" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

interface ReminderDetailSheetProps {
  open: boolean;
  birthdays: UpcomingBirthday[];
  digitScript: DigitScript;
  onClose: () => void;
  onOpenDate: (bs: BsDate) => void;
  onViewAll: () => void;
}

export function ReminderDetailSheet({
  open,
  birthdays,
  digitScript,
  onClose,
  onOpenDate,
  onViewAll,
}: ReminderDetailSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="animate-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-black/42 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Reminder details"
      onClick={onClose}
    >
      <div
        className="animate-sheet-enter safe-sheet-pad w-full max-w-md rounded-t-[28px] bg-[var(--bg-surface)] p-5 shadow-[0_18px_50px_rgba(18,49,4,0.22)] sm:rounded-[28px] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-strong)] sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-extrabold tracking-tight text-[var(--text-ink)]">
              Today&apos;s Reminders
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {birthdays.length} active birthday alert{birthdays.length === 1 ? '' : 's'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reminder details"
            className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="mt-4 divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[20px] border border-[var(--border-hairline)]">
          {birthdays.map((b) => (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDate(b.nextBs);
                }}
                className="pressable flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-surface-alt)]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--holiday-soft)] text-[var(--holiday)]">
                    <CalendarDays className="h-4 w-4" strokeWidth={1.9} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[var(--text-ink)]">{b.name}</p>
                    <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                      {formatBsDateFull(b.nextBs, digitScript)} · {formatAdDateShort(b.nextAd)}
                      {b.turningAge > 0 ? ` · Turns ${b.turningAge}` : ''}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {getReminderLeadLabel(b.remindDaysBefore)}
                    </p>
                  </div>
                </div>
                <span
                  className={`tabular-nums shrink-0 text-xs font-bold ${
                    b.daysUntil === 0 ? 'text-[var(--holiday)]' : 'text-[var(--accent-ink)]'
                  }`}
                >
                  {b.daysUntil === 0 ? 'Today' : formatCountdownLabel(b.daysUntil)}
                </span>
              </button>
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={() => {
            onClose();
            onViewAll();
          }}
          className="pressable mt-4 inline-flex h-11 w-full items-center justify-center rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
        >
          Open All Alerts
        </button>
      </div>
    </div>
  );
}
