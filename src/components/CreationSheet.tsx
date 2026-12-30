import React from 'react';
import { createPortal } from 'react-dom';
import { Bell, Cake, CalendarPlus, ChevronRight, X } from 'lucide-react';
import type { BsDate, DigitScript } from '../types/calendar';
import { formatBsDateFull } from '../utils/bsCalendar';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';
import { useLatchedValue, useOverlayPresence } from '../utils/motion';

interface CreationSheetProps {
  open: boolean;
  targetDate: BsDate;
  digitScript: DigitScript;
  onClose: () => void;
  onAddBirthday: (date: BsDate) => void;
  onAddReminder: (date: BsDate) => void;
  onAddPersonalEvent: (date: BsDate) => void;
}

export const CreationSheet: React.FC<CreationSheetProps> = ({
  open,
  targetDate,
  digitScript,
  onClose,
  onAddBirthday,
  onAddReminder,
  onAddPersonalEvent,
}) => {
  const { present, backdropClass, panelClass, dialogRef, overlayId } = useOverlayPresence(open, onClose, 'sheet');
  const swipe = useSwipeToDismiss({
    open,
    onDismiss: onClose,
    overlayId,
  });
  const latchedDate = useLatchedValue(open, targetDate) ?? targetDate;

  if (!present || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={dialogRef}
      data-testid="creation-sheet-backdrop"
      className="fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-4"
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
        role="dialog"
        aria-modal="true"
        aria-labelledby="creation-sheet-title"
        data-testid="creation-sheet"
        className={`${panelClass} relative z-10 w-full max-w-md rounded-t-[28px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 pb-5 pt-2.5 shadow-[var(--modal-shadow)] sm:rounded-[28px] sm:pt-5`}
      >
        <div
          {...swipe.handleProps}
          aria-hidden="true"
          className="flex cursor-grab touch-none justify-center pb-2.5 active:cursor-grabbing sm:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>
        <div {...swipe.handleProps} className="mb-3 flex touch-none items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-ink)]">
              Create on {formatBsDateFull(latchedDate, digitScript)}
            </p>
            <h2
              id="creation-sheet-title"
              className="mt-0.5 font-display text-lg font-extrabold tracking-tight text-[var(--text-ink)]"
            >
              What would you like to add?
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create menu"
            className="pressable inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2.5 pb-[env(safe-area-inset-bottom)]">
          <button
            type="button"
            data-testid="create-option-birthday"
            onClick={() => {
              onClose();
              onAddBirthday(latchedDate);
            }}
            className="pressable flex min-h-[56px] w-full items-center gap-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] px-4 py-3 text-left transition-colors hover:border-[var(--birthday-border)] hover:bg-[var(--birthday-soft)]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--birthday-soft)] text-[var(--birthday-ink)]">
              <Cake aria-hidden="true" className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-[var(--text-ink)]">BS Birthday</span>
              <span className="block text-xs text-[var(--text-muted)]">
                Annual Bikram Sambat birthday with age tracking &amp; Google sync
              </span>
            </span>
            <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          </button>

          <button
            type="button"
            data-testid="create-option-reminder"
            onClick={() => {
              onClose();
              onAddReminder(latchedDate);
            }}
            className="pressable flex min-h-[56px] w-full items-center gap-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] px-4 py-3 text-left transition-colors hover:border-[var(--personal-border)] hover:bg-[var(--personal-soft)]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--personal-soft)] text-[var(--personal-ink)]">
              <Bell aria-hidden="true" className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-[var(--text-ink)]">Reminder or Note</span>
              <span className="block text-xs text-[var(--text-muted)]">
                Time alert, recurring reminder, or personal note for this date
              </span>
            </span>
            <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          </button>

          <button
            type="button"
            data-testid="create-option-personal-event"
            onClick={() => {
              onClose();
              onAddPersonalEvent(latchedDate);
            }}
            className="pressable flex min-h-[56px] w-full items-center gap-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] px-4 py-3 text-left transition-colors hover:border-[var(--accent)]/40 hover:bg-[var(--accent-soft)]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)]">
              <CalendarPlus aria-hidden="true" className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-[var(--text-ink)]">
                Personal Holiday or Custom Event
              </span>
              <span className="block text-xs text-[var(--text-muted)]">
                Add a custom family day, observance, or recurring annual event
              </span>
            </span>
            <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
