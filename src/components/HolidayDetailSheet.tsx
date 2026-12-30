import { CalendarArrowUp, MapPin, Pencil, Share2, Trash2, X } from 'lucide-react';
import { memo, useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import type { BsDate, DigitScript, Holiday } from '../types/calendar';
import {
  WEEKDAYS,
  formatAdDateFull,
  formatBsDateFull,
} from '../utils/bsCalendar';
import {
  triggerHapticConfirm,
  triggerHapticLight,
  triggerHapticSelection,
} from '../utils/haptics';
import {
  type EnrichedHolidayItem,
  formatHolidayCountdown,
  getHolidayLunarLabel,
  getHolidayScopeLabel,
  isNationalPublicHoliday,
} from '../utils/holidayGrouping';
import { getHolidayCategoryLabel, isPersonalHoliday } from '../utils/holidayRules';
import type { SpecialLunarBadge } from '../utils/panchanga';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';
import { useOverlayPresence } from '../utils/motion';

interface HolidayDetailSheetProps {
  open: boolean;
  item: EnrichedHolidayItem | null;
  digitScript: DigitScript;
  onClose: () => void;
  onJumpToDate: (bs: BsDate) => void;
  onShare?: (holiday: Holiday) => void;
  onEdit?: (holiday: Holiday) => void;
  onDelete?: (holiday: Holiday) => void;
}

export function LunarMarkerIcon({ badge }: { badge: Exclude<SpecialLunarBadge, null> }) {
  if (badge === 'purnima') {
    return (
      <svg aria-hidden="true" viewBox="0 0 10 10" className="h-2.5 w-2.5 shrink-0">
        <circle cx="5" cy="5" r="3.9" className="fill-[var(--weekly-sun)]" />
      </svg>
    );
  }
  if (badge === 'ekadashi') {
    return (
      <svg aria-hidden="true" viewBox="0 0 10 10" className="h-2.5 w-2.5 shrink-0 fill-[var(--cultural)]">
        <path d="M5 0.6 6.4 3.6 9.4 5 6.4 6.4 5 9.4 3.6 6.4 0.6 5 3.6 3.6Z" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 10 10" className="h-2.5 w-2.5 shrink-0">
      <circle
        cx="5"
        cy="5"
        r="3.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        className="text-[var(--text-muted)]"
      />
    </svg>
  );
}

export const HolidayDetailSheet = memo(function HolidayDetailSheet({
  open,
  item,
  digitScript,
  onClose,
  onJumpToDate,
  onShare,
  onEdit,
  onDelete,
}: HolidayDetailSheetProps) {
  const titleId = useId();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const overlay = useOverlayPresence(open && Boolean(item), onClose, 'sheet');
  const swipe = useSwipeToDismiss({
    open: open && Boolean(item),
    onDismiss: onClose,
    overlayId: overlay.overlayId,
  });

  useEffect(() => {
    if (!open) {
      setConfirmingDelete(false);
    }
  }, [open, item?.holiday.id]);

  if (!overlay.present || !item || typeof document === 'undefined') return null;

  const { holiday: h, bsDate, adDate, weekdayIndex, isSaturday, daysFromToday, specialBadge } =
    item;
  const weekday = WEEKDAYS[weekdayIndex];
  const isNational = isNationalPublicHoliday(h);
  const isPersonal = isPersonalHoliday(h);
  const isCultural = h.category === 'Cultural';

  const pillClass = isNational
    ? 'bg-[var(--holiday-soft)] text-[var(--holiday-ink)]'
    : isPersonal
      ? 'bg-[var(--personal-soft)] text-[var(--personal-ink)]'
      : isCultural
        ? 'bg-[var(--cultural-soft)] text-[var(--cultural-ink)]'
        : 'bg-[var(--regional-soft)] text-[var(--regional-ink)]';

  const dotClass = isNational
    ? 'bg-[var(--holiday)]'
    : isPersonal
      ? 'bg-[var(--personal)]'
      : isCultural
        ? 'bg-[var(--cultural)]'
        : 'bg-[var(--regional)]';

  const primaryTitle = digitScript === 'ne' && h.titleNe ? h.titleNe : h.titleEn;
  const secondaryTitle = h.titleNe
    ? digitScript === 'ne'
      ? h.titleEn
      : h.titleNe
    : null;
  const lunarLabel = getHolidayLunarLabel(specialBadge, digitScript);
  const scopeLabel = getHolidayScopeLabel(h, digitScript);
  const countdown = formatHolidayCountdown(daysFromToday, digitScript);
  const noteText =
    h.description?.trim() ||
    (isNational
      ? 'Official nationwide public holiday observed across Nepal under the Nepal Gazette schedule.'
      : isPersonal
        ? 'Custom personal event or day off stored locally on this device.'
        : isCultural
          ? 'Cultural or religious observance marked on the Nepali calendar.'
          : 'Regional, valley, or community holiday that may apply only to specific provinces, districts, or groups.');

  const handleJumpToCalendar = () => {
    triggerHapticSelection();
    onClose();
    onJumpToDate(bsDate);
  };

  return createPortal(
    <div
      ref={overlay.dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-testid="holiday-detail-sheet"
      className="fixed inset-0 z-[65] flex items-end justify-center p-0 sm:items-center sm:p-4"
    >
      <div
        ref={swipe.backdropRef}
        aria-hidden="true"
        onClick={onClose}
        className={`${overlay.backdropClass} absolute inset-0 bg-[var(--bg-scrim)]`}
      />

      <div
        ref={swipe.panelRef}
        className={`${overlay.panelClass} relative z-10 flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[16px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] shadow-[var(--modal-shadow)] sm:rounded-[12px]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          {...swipe.handleProps}
          aria-hidden="true"
          className="flex shrink-0 cursor-grab touch-none justify-center pt-2.5 pb-0.5 active:cursor-grabbing sm:hidden"
        >
          <span className="h-1 w-9 rounded-full bg-[var(--border-strong)]" />
        </div>

        {/* Header */}
        <div
          {...swipe.handleProps}
          className="flex shrink-0 touch-none items-start justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-5 pb-3.5 pt-2.5 sm:px-6 sm:pt-5"
        >
          <div className="min-w-0">
            <h2
              id={titleId}
              className="font-display text-[22px] font-bold leading-snug tracking-[-0.015em] text-[var(--text-ink)]"
            >
              {primaryTitle}
            </h2>
            {secondaryTitle && (
              <p className="mt-0.5 text-[13.5px] font-medium text-[var(--text-muted)]">
                {secondaryTitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close holiday details"
            className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <X className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Details */}
        <div
          {...swipe.bodyProps}
          className="flex-1 space-y-4 overflow-y-auto overscroll-contain bg-[var(--bg-elevated)] px-5 py-4 sm:px-6"
        >
          {/* Date & Countdown Block */}
          <div className="flex items-center justify-between gap-3 rounded-[8px] border border-[var(--border-hairline)] border-l-[3px] border-l-[var(--sindoor)] bg-[var(--bg-surface-alt)] px-4 py-3">
            <div className="min-w-0">
              <p className="tabular-nums font-display text-[17px] font-bold text-[var(--text-ink)]">
                {formatBsDateFull(bsDate, digitScript)}
              </p>
              <p className="tabular-nums mt-0.5 text-[12.5px] text-[var(--text-muted)]">
                {formatAdDateFull(adDate)} · {digitScript === 'ne' ? weekday.ne : weekday.en}
              </p>
            </div>
            <span
              className={`tabular-nums shrink-0 whitespace-nowrap rounded-[4px] px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.04em] ${
                daysFromToday === 0
                  ? 'bg-[var(--holiday-soft)] text-[var(--sindoor)]'
                  : daysFromToday > 0 && daysFromToday <= 14
                    ? 'bg-[var(--saffron-soft)] text-[var(--saffron-ink)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
              }`}
            >
              {countdown}
            </span>
          </div>

          {/* Semantic Badges */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-[4px] px-2 py-0.5 text-[11px] font-semibold ${pillClass}`}
            >
              <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
              {getHolidayCategoryLabel(h)}
            </span>

            {isSaturday && (
              <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--holiday-soft)]/80 px-2 py-0.5 text-[11px] font-semibold text-[var(--sindoor)]">
                {digitScript === 'ne' ? 'शनिबार' : 'Saturday'}
              </span>
            )}

            {specialBadge && lunarLabel && (
              <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                <LunarMarkerIcon badge={specialBadge} />
                {lunarLabel}
              </span>
            )}
          </div>

          {/* Scope */}
          <div className="flex items-start gap-2.5 text-[13px] text-[var(--text-ink)]">
            <MapPin
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]"
              strokeWidth={2}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                {digitScript === 'ne' ? 'लागू क्षेत्र' : 'Observance Scope'}
              </p>
              <p className="mt-0.5 font-medium text-[var(--text-ink)]">{scopeLabel}</p>
            </div>
          </div>

          {/* Cultural / Gazette Note */}
          <div className="border-t border-[var(--border-hairline)] pt-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-[var(--text-muted)]">
              {digitScript === 'ne' ? 'विवरण / टिप्पणी' : 'Cultural & Gazette Note'}
            </p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
              {noteText}
            </p>
            {h.isProjected && (
              <p className="mt-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-3 py-2 text-[11.5px] text-[var(--text-muted)]">
                Projected date based on annual solar/fixed rules; verify against the official Nepal Gazette notice.
              </p>
            )}
          </div>

          {/* Custom Holiday Edit / Delete Controls */}
          {h.isCustom && (onEdit || onDelete) && (
            <div className="border-t border-[var(--border-hairline)] pt-3">
              {confirmingDelete ? (
                <div className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3.5 py-2.5">
                  <p className="text-[12px] font-semibold text-[var(--danger-ink)]">
                    Delete this custom holiday?
                  </p>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="detail-confirm-delete-holiday"
                      onClick={() => {
                        triggerHapticConfirm();
                        setConfirmingDelete(false);
                        onClose();
                        onDelete?.(h);
                      }}
                      className="pressable inline-flex h-8 items-center rounded-[8px] bg-[var(--danger)] px-3 text-[12px] font-semibold text-[var(--danger-contrast)]"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(false)}
                      className="pressable inline-flex h-8 items-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-[12px] font-semibold text-[var(--text-muted)]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  {onEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onEdit(h);
                      }}
                      className="pressable inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-3.5 text-[12.5px] font-semibold text-[var(--text-ink)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  )}
                  {onDelete && (
                    <button
                      type="button"
                      data-testid="detail-delete-holiday"
                      onClick={() => {
                        triggerHapticLight();
                        setConfirmingDelete(true);
                      }}
                      className="pressable inline-flex h-9 items-center gap-1.5 rounded-[8px] px-3 text-[12.5px] font-semibold text-[var(--danger-ink)] hover:bg-[var(--danger-soft)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Safe-Area Action Footer */}
        <div className="flex shrink-0 items-center gap-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-5 py-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
          {onShare && (
            <button
              type="button"
              data-testid={`share-holiday-detail-${h.id}`}
              onClick={() => {
                onClose();
                onShare(h);
              }}
              aria-label={`Share holiday card for ${h.titleEn}`}
              className="pressable inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-4 text-[13px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
            >
              <Share2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Share</span>
            </button>
          )}
          <button
            type="button"
            data-testid="holiday-jump-to-calendar"
            onClick={handleJumpToCalendar}
            className="pressable inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-[8px] bg-[var(--accent)] px-5 text-[13.5px] font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
          >
            <CalendarArrowUp className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
            <span>
              {digitScript === 'ne' ? 'क्यालेन्डरमा जानुहोस्' : 'Jump to date in Calendar'}
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
});
