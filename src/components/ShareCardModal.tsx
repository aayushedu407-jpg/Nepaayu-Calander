import { Check, Copy, Download, Share2, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type {
  CalendarCellData,
  DayOffClassification,
  DigitScript,
  Holiday,
  UpcomingBirthday,
  UpcomingReminder,
} from '../types/calendar';
import { formatBsDateFull } from '../utils/bsCalendar';
import { triggerHapticConfirm, triggerHapticSelection } from '../utils/haptics';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';
import { useLatchedValue, useOverlayPresence } from '../utils/motion';
import { getPanchangaForDate } from '../utils/panchanga';
import {
  buildShareBirthdayFilename,
  buildShareDateFilename,
  buildShareDateText,
  buildShareHolidayFilename,
  type ShareCardFocusKind,
  type ShareCardPalette,
} from '../utils/shareDateCard';
import { renderShareDateCardCanvas } from '../utils/shareDateCardCanvas';

interface ShareCardModalProps {
  open: boolean;
  cell: CalendarCellData | null;
  status: DayOffClassification | null;
  reminders: UpcomingReminder[];
  focusKind?: ShareCardFocusKind;
  highlightHoliday?: Holiday | null;
  highlightBirthday?: UpcomingBirthday | null;
  digitScript: DigitScript;
  isDarkTheme: boolean;
  onClose: () => void;
  onToast?: (text: string, tone?: 'success' | 'info' | 'warning' | 'error') => void;
}

export function ShareCardModal({
  open,
  cell,
  status,
  reminders,
  focusKind = 'date',
  highlightHoliday = null,
  highlightBirthday = null,
  digitScript,
  isDarkTheme,
  onClose,
  onToast,
}: ShareCardModalProps) {
  const headingId = useId();
  const overlay = useOverlayPresence(open && Boolean(cell && status), onClose, 'modal');
  const swipe = useSwipeToDismiss({
    open: open && Boolean(cell && status),
    onDismiss: onClose,
    overlayId: overlay.overlayId,
  });
  const latchedData = useLatchedValue(
    open && Boolean(cell && status),
    cell && status
      ? {
          cell,
          status,
          reminders,
          focusKind,
          highlightHoliday: highlightHoliday ?? undefined,
          highlightBirthday: highlightBirthday ?? undefined,
        }
      : null,
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [palette, setPalette] = useState<ShareCardPalette>(isDarkTheme ? 'forest' : 'ivory');
  const [script, setScript] = useState<DigitScript>(digitScript);
  const [includePanchanga, setIncludePanchanga] = useState(true);
  const [includeBirthdays, setIncludeBirthdays] = useState(true);
  const [includeReminders, setIncludeReminders] = useState(true);
  const [copiedText, setCopiedText] = useState(false);

  useEffect(() => {
    if (open) {
      setPalette(isDarkTheme ? 'forest' : 'ivory');
      setScript(digitScript);
      setCopiedText(false);
    }
  }, [open, isDarkTheme, digitScript]);

  const panchanga = useMemo(() => {
    if (!latchedData) return null;
    return getPanchangaForDate(latchedData.cell.ad, latchedData.cell.bs);
  }, [latchedData]);

  const shareText = useMemo(() => {
    if (!latchedData || !panchanga) return '';
    return buildShareDateText(
      {
        cell: latchedData.cell,
        status: latchedData.status,
        reminders: latchedData.reminders,
        panchanga,
        focusKind: latchedData.focusKind,
        highlightHoliday: latchedData.highlightHoliday,
        highlightBirthday: latchedData.highlightBirthday,
      },
      { script, includePanchanga, includeBirthdays, includeReminders },
    );
  }, [latchedData, panchanga, script, includePanchanga, includeBirthdays, includeReminders]);

  useEffect(() => {
    if (!overlay.present || !latchedData || !panchanga || !canvasRef.current) return;
    renderShareDateCardCanvas(
      canvasRef.current,
      {
        cell: latchedData.cell,
        status: latchedData.status,
        reminders: latchedData.reminders,
        panchanga,
        focusKind: latchedData.focusKind,
        highlightHoliday: latchedData.highlightHoliday,
        highlightBirthday: latchedData.highlightBirthday,
      },
      { palette, script, includePanchanga, includeBirthdays, includeReminders },
    );
  }, [
    overlay.present,
    latchedData,
    panchanga,
    palette,
    script,
    includePanchanga,
    includeBirthdays,
    includeReminders,
  ]);

  if (!overlay.present || !latchedData) return null;

  const { cell: activeCell } = latchedData;
  const isHolidayFocus = latchedData.focusKind === 'holiday' && Boolean(latchedData.highlightHoliday);
  const isBirthdayFocus =
    latchedData.focusKind === 'birthday' && Boolean(latchedData.highlightBirthday);

  const filename =
    isHolidayFocus && latchedData.highlightHoliday
      ? buildShareHolidayFilename(latchedData.highlightHoliday, activeCell.bs)
      : isBirthdayFocus && latchedData.highlightBirthday
        ? buildShareBirthdayFilename(latchedData.highlightBirthday)
        : buildShareDateFilename(activeCell.bs);

  const modalTitle = isHolidayFocus
    ? 'Share Holiday Card'
    : isBirthdayFocus
      ? 'Share Birthday Card'
      : 'Share Date Card';
  const modalSubtitle = isHolidayFocus && latchedData.highlightHoliday
    ? `Export ${latchedData.highlightHoliday.titleEn} (${formatBsDateFull(activeCell.bs, script)}) as PNG or note.`
    : isBirthdayFocus && latchedData.highlightBirthday
      ? `Export birthday card for ${latchedData.highlightBirthday.name} as PNG or note.`
      : `Export ${formatBsDateFull(activeCell.bs, script)} as a clean PNG card or text note.`;

  const handleCopyText = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      triggerHapticConfirm();
      setCopiedText(true);
      onToast?.('Copied card details to clipboard.');
      window.setTimeout(() => setCopiedText(false), 1800);
    } catch {
      onToast?.('Could not access clipboard on this browser.', 'warning');
    }
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      triggerHapticConfirm();
      onToast?.(`Saved ${filename}`);
    } catch {
      onToast?.('Could not export image card.', 'error');
    }
  };

  const handleNativeShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const shareTitle =
      isHolidayFocus && latchedData.highlightHoliday
        ? `${latchedData.highlightHoliday.titleEn} — आयुषिक`
        : isBirthdayFocus && latchedData.highlightBirthday
          ? `${latchedData.highlightBirthday.name}'s Birthday — आयुषिक`
          : `${formatBsDateFull(activeCell.bs, script)} — आयुषिक`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/png'),
        );
        if (blob) {
          const file = new File([blob], filename, { type: 'image/png' });
          if (navigator.canShare?.({ files: [file] })) {
            await navigator.share({
              title: shareTitle,
              text: shareText,
              files: [file],
            });
            triggerHapticConfirm();
            return;
          }
        }
        await navigator.share({
          title: shareTitle,
          text: shareText,
        });
        triggerHapticConfirm();
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }

    handleDownloadPng();
  };

  return (
    <div
      ref={overlay.dialogRef}
      data-testid="share-card-modal"
      className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
    >
      <div
        ref={swipe.backdropRef}
        aria-hidden="true"
        onClick={onClose}
        className={`${overlay.backdropClass} absolute inset-0 bg-[var(--bg-scrim)]`}
      />
      <div
        ref={swipe.panelRef}
        {...swipe.bodyProps}
        className={`${overlay.panelClass} relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-[28px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-2.5 shadow-[var(--modal-shadow)] sm:rounded-[28px] sm:p-5`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          {...swipe.handleProps}
          aria-hidden="true"
          className="flex cursor-grab touch-none justify-center pb-2.5 active:cursor-grabbing sm:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>
        <div {...swipe.handleProps} className="flex touch-none items-start justify-between gap-3">
          <div>
            <h2
              id={headingId}
              className="font-display text-lg font-extrabold tracking-tight text-[var(--text-ink)]"
            >
              {modalTitle}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">{modalSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share card"
            className="pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <X aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        {/* Live Canvas Preview */}
        <div className="mt-3.5 overflow-hidden rounded-[20px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2">
          <canvas
            ref={canvasRef}
            data-testid="share-card-canvas"
            aria-label={`Preview card for ${formatBsDateFull(activeCell.bs, 'en')}`}
            className="mx-auto block h-auto max-h-[42vh] w-auto max-w-full rounded-[14px]"
          />
        </div>

        {/* Controls */}
        <div className="mt-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="group" aria-label="Card theme" className="inline-flex rounded-full bg-[var(--bg-subtle)] p-0.5">
              {(
                [
                  { id: 'ivory', label: 'Warm Ivory' },
                  { id: 'forest', label: 'Forest Dark' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={palette === opt.id}
                  onClick={() => {
                    triggerHapticSelection();
                    setPalette(opt.id);
                  }}
                  className={`pressable min-h-[40px] whitespace-nowrap rounded-full px-3 text-xs font-semibold ${
                    palette === opt.id
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div role="group" aria-label="Card numeral script" className="inline-flex rounded-full bg-[var(--bg-subtle)] p-0.5">
              {(
                [
                  { id: 'ne', label: 'नेपाली' },
                  { id: 'en', label: 'English' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={script === opt.id}
                  onClick={() => {
                    triggerHapticSelection();
                    setScript(opt.id);
                  }}
                  className={`pressable min-h-[40px] whitespace-nowrap rounded-full px-3 text-xs font-semibold ${
                    script === opt.id
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={includePanchanga}
              onClick={() => {
                triggerHapticSelection();
                setIncludePanchanga((v) => !v);
              }}
              className={`pressable min-h-[40px] rounded-full border px-3 text-xs font-semibold ${
                includePanchanga
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)]'
              }`}
            >
              Panchanga
            </button>
            {!isHolidayFocus && !isBirthdayFocus && activeCell.birthdays.length > 0 && (
              <button
                type="button"
                aria-pressed={includeBirthdays}
                onClick={() => {
                  triggerHapticSelection();
                  setIncludeBirthdays((v) => !v);
                }}
                className={`pressable min-h-[40px] rounded-full border px-3 text-xs font-semibold ${
                  includeBirthdays
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                }`}
              >
                Birthdays
              </button>
            )}
            {!isHolidayFocus && !isBirthdayFocus && latchedData.reminders.length > 0 && (
              <button
                type="button"
                aria-pressed={includeReminders}
                onClick={() => {
                  triggerHapticSelection();
                  setIncludeReminders((v) => !v);
                }}
                className={`pressable min-h-[40px] rounded-full border px-3 text-xs font-semibold ${
                  includeReminders
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                }`}
              >
                Reminders
              </button>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          <button
            type="button"
            data-testid="share-card-copy-text"
            onClick={() => void handleCopyText()}
            className="pressable inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-bold text-[var(--text-ink)] hover:border-[var(--border-subtle)]"
          >
            {copiedText ? (
              <Check aria-hidden="true" className="h-4 w-4 text-[var(--success)]" />
            ) : (
              <Copy aria-hidden="true" className="h-4 w-4" />
            )}
            <span>{copiedText ? 'Copied' : 'Copy text'}</span>
          </button>

          <button
            type="button"
            data-testid="share-card-download-png"
            onClick={handleDownloadPng}
            className="pressable inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-bold text-[var(--text-ink)] hover:border-[var(--border-subtle)]"
          >
            <Download aria-hidden="true" className="h-4 w-4" />
            <span>Save PNG</span>
          </button>

          <button
            type="button"
            data-testid="share-card-native-share"
            onClick={() => void handleNativeShare()}
            className="pressable inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl bg-[var(--accent)] px-3 text-xs font-bold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
          >
            <Share2 aria-hidden="true" className="h-4 w-4" />
            <span>Share</span>
          </button>
        </div>
      </div>
    </div>
  );
}
