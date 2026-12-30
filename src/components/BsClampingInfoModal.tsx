import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarRange, HelpCircle, X } from 'lucide-react';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';
import { useOverlayPresence } from '../utils/motion';

interface BsClampingInfoModalProps {
  open: boolean;
  onClose: () => void;
}

export const BsClampingInfoModal: React.FC<BsClampingInfoModalProps> = ({ open, onClose }) => {
  const { present, backdropClass, panelClass, dialogRef, overlayId } = useOverlayPresence(open, onClose, 'modal');
  const swipe = useSwipeToDismiss({
    open,
    onDismiss: onClose,
    overlayId,
  });

  if (!present || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={dialogRef}
      className="fixed inset-0 z-[80] flex items-center justify-center p-4"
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
        aria-labelledby="bs-clamping-help-title"
        data-testid="bs-clamping-info-modal"
        className={`${panelClass} relative z-10 w-full max-w-md rounded-[28px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 pb-5 pt-2.5 shadow-[var(--modal-shadow)] sm:pt-5`}
      >
        <div
          {...swipe.handleProps}
          aria-hidden="true"
          className="flex cursor-grab touch-none justify-center pb-2.5 active:cursor-grabbing sm:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>
        <div {...swipe.handleProps} className="flex touch-none items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)]">
              <CalendarRange aria-hidden="true" className="h-4 w-4" />
            </span>
            <h3
              id="bs-clamping-help-title"
              className="font-display text-base font-extrabold text-[var(--text-ink)]"
            >
              Why BS Birthday Days Adjust
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close explanation"
            className="pressable inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3.5 space-y-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          <p>
            Unlike Gregorian months, <strong className="text-[var(--text-ink)]">Bikram Sambat (BS) months vary between 29 and 32 days</strong> from
            year to year based on exact solar transitions (Sankranti).
          </p>
          <p>
            For example, a person born on <strong className="text-[var(--text-ink)]">day 31 or 32</strong> of a BS month may hit a year where that
            month only has 30 days.
          </p>
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] p-3">
            <p className="font-semibold text-[var(--text-ink)]">How आयुषिक handles this automatically:</p>
            <p className="mt-1 text-[var(--text-muted)]">
              When the saved birth day exceeds the current year&apos;s month length, this year&apos;s celebration shifts to the{' '}
              <strong className="text-[var(--text-ink)]">last day of that BS month</strong> without altering the original birth date saved in your profile.
            </p>
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="pressable min-h-[40px] rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
          >
            Got it
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

interface BsClampingHelpButtonProps {
  className?: string;
}

export const BsClampingHelpButton: React.FC<BsClampingHelpButtonProps> = ({ className = '' }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        data-testid="bs-clamping-help-btn"
        aria-label="Explain why BS birthday day adjusted"
        title="Why did this day adjust?"
        className={`pressable inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-ink)] ${className}`}
      >
        <HelpCircle aria-hidden="true" className="h-3.5 w-3.5" />
      </button>
      <BsClampingInfoModal open={open} onClose={() => setOpen(false)} />
    </>
  );
};
