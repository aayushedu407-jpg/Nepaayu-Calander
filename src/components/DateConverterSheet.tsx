import { AlertCircle, ArrowLeftRight, Calendar, Plus, RotateCcw, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { AdDate, BsDate, DigitScript } from '../types/calendar';
import {
  AD_MONTHS,
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  BS_MONTHS,
  WEEKDAYS,
  adToBs,
  bsToAd,
  daysInBsMonth,
  formatAdDateFull,
  formatAdIso,
  formatBsDateFull,
  formatBsIso,
  formatDigit,
  getBsMonthName,
  getWeekdayIndex,
  isValidBsYear,
} from '../utils/bsCalendar';
import { triggerHapticLight, triggerHapticSelection } from '../utils/haptics';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';
import { scrollFocusedFieldIntoView, useOverlayPresence } from '../utils/motion';
import {
  formatNepalSambat,
  formatTithiSummary,
  getPanchangaForDate,
} from '../utils/panchanga';
import { MoonPhaseIcon } from './MoonPhaseIcon';
import { AayushikBrandLockup } from './NepaayuLogo';
import { PickerSelectButton, PickerSheet, type PickerOption, type PickerSheetLayout } from './PickerSheet';

type ConvertMode = 'bs-to-ad' | 'ad-to-bs';

interface DateConverterSheetProps {
  open: boolean;
  todayBs: BsDate;
  todayAd: AdDate;
  digitScript: DigitScript;
  onClose: () => void;
  onOpenDate?: (bs: BsDate) => void;
  onCreateEvent?: (bs: BsDate) => void;
}

const MIN_AD = bsToAd({ year: BS_MIN_YEAR, month: 1, day: 1 });
const MAX_AD = bsToAd({
  year: BS_MAX_YEAR,
  month: 12,
  day: daysInBsMonth(BS_MAX_YEAR, 12),
});

interface ConversionResult {
  ok: true;
  bs: BsDate;
  ad: AdDate;
  weekdayIndex: number;
}

interface ConversionError {
  ok: false;
  message: string;
}

type ConversionState = ConversionResult | ConversionError;

function parseWholeNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const num = Number(trimmed);
  return Number.isSafeInteger(num) ? num : null;
}

function sanitizeDigitsOnly(raw: string, maxLength: number): string {
  return raw.replace(/\D/g, '').slice(0, maxLength);
}

function blockNonDigitKeys(e: KeyboardEvent<HTMLInputElement>): void {
  if (e.key === 'e' || e.key === 'E' || e.key === '+' || e.key === '-' || e.key === '.') {
    e.preventDefault();
  }
}

/**
 * Bottom sheet BS ↔ AD date converter reusing src/utils/bsCalendar.ts helpers.
 */
export function DateConverterSheet({
  open,
  todayBs,
  todayAd,
  digitScript,
  onClose,
  onOpenDate,
  onCreateEvent,
}: DateConverterSheetProps) {
  const { present, backdropClass, panelClass, dialogRef, overlayId } = useOverlayPresence(open, onClose, 'sheet');
  const swipe = useSwipeToDismiss({
    open,
    onDismiss: onClose,
    overlayId,
  });

  const [mode, setMode] = useState<ConvertMode>('bs-to-ad');

  const [bsYearInput, setBsYearInput] = useState(() => String(todayBs.year));
  const [bsMonth, setBsMonth] = useState(() => todayBs.month);
  const [bsDayInput, setBsDayInput] = useState(() => String(todayBs.day));

  const [adYearInput, setAdYearInput] = useState(() => String(todayAd.year));
  const [adMonth, setAdMonth] = useState(() => todayAd.month);
  const [adDayInput, setAdDayInput] = useState(() => String(todayAd.day));
  const [activePicker, setActivePicker] = useState<'bsMonth' | 'adMonth' | null>(null);

  const todayKey = `${todayAd.year}-${todayAd.month}-${todayAd.day}`;
  const lastSyncedTodayKeyRef = useRef(todayKey);
  const hasUserEditedRef = useRef(false);

  // Because the sheet stays mounted after first open, refresh defaults when rolling past
  // midnight Kathmandu time (on next open, or immediately while the user hasn't edited).
  useEffect(() => {
    const dayChanged = lastSyncedTodayKeyRef.current !== todayKey;
    if (!dayChanged) return;
    if (open && hasUserEditedRef.current) return;
    lastSyncedTodayKeyRef.current = todayKey;
    hasUserEditedRef.current = false;
    setBsYearInput(String(todayBs.year));
    setBsMonth(todayBs.month);
    setBsDayInput(String(todayBs.day));
    setAdYearInput(String(todayAd.year));
    setAdMonth(todayAd.month);
    setAdDayInput(String(todayAd.day));
  }, [open, todayKey, todayBs.year, todayBs.month, todayBs.day, todayAd.year, todayAd.month, todayAd.day]);

  useEffect(() => {
    if (!open) setActivePicker(null);
  }, [open]);

  const conversion = useMemo<ConversionState>(() => {
    if (mode === 'bs-to-ad') {
      const year = parseWholeNumber(bsYearInput);
      const day = parseWholeNumber(bsDayInput);

      if (year === null) {
        return {
          ok: false,
          message: `Enter a BS year between ${BS_MIN_YEAR} and ${BS_MAX_YEAR}.`,
        };
      }
      if (!isValidBsYear(year)) {
        return {
          ok: false,
          message: `BS year ${year} is out of range. Supported years are ${BS_MIN_YEAR}–${BS_MAX_YEAR} BS.`,
        };
      }
      if (!Number.isInteger(bsMonth) || bsMonth < 1 || bsMonth > 12) {
        return { ok: false, message: 'Select a valid Nepali month.' };
      }

      const maxDays = daysInBsMonth(year, bsMonth);
      if (day === null) {
        return {
          ok: false,
          message: `Enter a day from 1 to ${maxDays} for ${getBsMonthName(bsMonth, 'en')} ${year}.`,
        };
      }
      if (day < 1 || day > maxDays) {
        return {
          ok: false,
          message: `${getBsMonthName(bsMonth, 'en')} ${year} has ${maxDays} days. Enter a day from 1 to ${maxDays}.`,
        };
      }

      try {
        const bs: BsDate = { year, month: bsMonth, day };
        const ad = bsToAd(bs);
        return {
          ok: true,
          bs,
          ad,
          weekdayIndex: getWeekdayIndex(ad),
        };
      } catch {
        return {
          ok: false,
          message: `Date is out of the supported range (${BS_MIN_YEAR}–${BS_MAX_YEAR} BS).`,
        };
      }
    }

    const year = parseWholeNumber(adYearInput);
    const day = parseWholeNumber(adDayInput);

    if (year === null) {
      return {
        ok: false,
        message: `Enter an AD year between ${MIN_AD.year} and ${MAX_AD.year}.`,
      };
    }
    if (!Number.isInteger(adMonth) || adMonth < 1 || adMonth > 12) {
      return { ok: false, message: 'Select a valid Gregorian month.' };
    }
    if (year < MIN_AD.year || year > MAX_AD.year) {
      return {
        ok: false,
        message: `AD date is out of range. Supported range is ${formatAdDateFull(MIN_AD)} – ${formatAdDateFull(MAX_AD)} (${BS_MIN_YEAR}–${BS_MAX_YEAR} BS).`,
      };
    }
    if (day === null || day < 1 || day > 31) {
      return {
        ok: false,
        message: `Enter a valid day for ${AD_MONTHS[adMonth - 1]?.en ?? 'that month'} ${year}.`,
      };
    }

    try {
      const ad: AdDate = { year, month: adMonth, day };
      const bs = adToBs(ad);
      return {
        ok: true,
        bs,
        ad,
        weekdayIndex: getWeekdayIndex(ad),
      };
    } catch (error) {
      const text = error instanceof Error ? error.message : '';
      if (text.includes('out of supported BS range')) {
        return {
          ok: false,
          message: `AD date is out of range. Supported range is ${formatAdDateFull(MIN_AD)} – ${formatAdDateFull(MAX_AD)} (${BS_MIN_YEAR}–${BS_MAX_YEAR} BS).`,
        };
      }
      return {
        ok: false,
        message: `${AD_MONTHS[adMonth - 1]?.en ?? ''} ${day}, ${year} is not a valid calendar date.`,
      };
    }
  }, [mode, bsYearInput, bsMonth, bsDayInput, adYearInput, adMonth, adDayInput]);

  const activeBsMaxDay = useMemo(() => {
    const year = parseWholeNumber(bsYearInput);
    if (year !== null && isValidBsYear(year) && bsMonth >= 1 && bsMonth <= 12) {
      return daysInBsMonth(year, bsMonth);
    }
    return 32;
  }, [bsYearInput, bsMonth]);

  const handleSwitchMode = (nextMode: ConvertMode) => {
    if (nextMode === mode) return;
    if (conversion.ok) {
      if (nextMode === 'ad-to-bs') {
        setAdYearInput(String(conversion.ad.year));
        setAdMonth(conversion.ad.month);
        setAdDayInput(String(conversion.ad.day));
      } else {
        setBsYearInput(String(conversion.bs.year));
        setBsMonth(conversion.bs.month);
        setBsDayInput(String(conversion.bs.day));
      }
    }
    triggerHapticSelection();
    setMode(nextMode);
  };

  const handleResetToday = () => {
    triggerHapticLight();
    hasUserEditedRef.current = false;
    lastSyncedTodayKeyRef.current = todayKey;
    setBsYearInput(String(todayBs.year));
    setBsMonth(todayBs.month);
    setBsDayInput(String(todayBs.day));
    setAdYearInput(String(todayAd.year));
    setAdMonth(todayAd.month);
    setAdDayInput(String(todayAd.day));
  };

  const selectedBsMonthLabel = useMemo(() => {
    const found = BS_MONTHS.find((m) => m.index === bsMonth);
    if (!found) return '';
    return digitScript === 'ne' ? `${found.ne} (${found.en})` : `${found.en} (${found.ne})`;
  }, [bsMonth, digitScript]);

  const selectedAdMonthLabel = useMemo(
    () => AD_MONTHS[adMonth - 1]?.en ?? '',
    [adMonth],
  );

  const pickerConfig = useMemo<{
    title: string;
    subtitle?: string;
    layout: PickerSheetLayout;
    options: PickerOption<number>[];
    selectedValue: number;
    onSelect: (value: number) => void;
  } | null>(() => {
    if (activePicker === 'bsMonth') {
      return {
        title: 'Select Nepali Month',
        subtitle: 'Bikram Sambat (BS)',
        layout: 'month-grid',
        options: BS_MONTHS.map((m) => ({
          value: m.index,
          label: digitScript === 'ne' ? m.ne : m.en,
          sublabel: digitScript === 'ne' ? m.en : m.ne,
        })),
        selectedValue: bsMonth,
        onSelect: (val) => {
          triggerHapticSelection();
          hasUserEditedRef.current = true;
          setBsMonth(val);
        },
      };
    }
    if (activePicker === 'adMonth') {
      return {
        title: 'Select Gregorian Month',
        subtitle: 'AD Month',
        layout: 'month-grid',
        options: AD_MONTHS.map((m, idx) => ({
          value: idx + 1,
          label: m.en,
        })),
        selectedValue: adMonth,
        onSelect: (val) => {
          triggerHapticSelection();
          hasUserEditedRef.current = true;
          setAdMonth(val);
        },
      };
    }
    return null;
  }, [activePicker, bsMonth, adMonth, digitScript]);

  const lastPickerConfigRef = useRef<typeof pickerConfig>(null);
  if (pickerConfig) {
    lastPickerConfigRef.current = pickerConfig;
  }
  const latchedPickerConfig = pickerConfig ?? lastPickerConfigRef.current;

  if (!present) return null;

  const weekday = conversion.ok ? WEEKDAYS[conversion.weekdayIndex] : null;
  const isSaturday = conversion.ok && conversion.weekdayIndex === 6;

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="BS to AD date converter"
    >
      <div
        ref={swipe.backdropRef}
        aria-hidden="true"
        onClick={onClose}
        className={`${backdropClass} absolute inset-0 bg-[var(--bg-scrim)]`}
      />
      <div
        ref={swipe.panelRef}
        className={`${panelClass} relative z-10 flex max-h-[min(88dvh,calc(var(--app-vvh,100dvh)-0.75rem))] w-full max-w-md flex-col overflow-hidden rounded-t-[16px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] shadow-[var(--modal-shadow)] sm:rounded-[12px]`}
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
          className="flex shrink-0 touch-none items-start justify-between gap-3 border-b border-[var(--border-hairline)] px-5 pb-3.5 pt-2.5 sm:pt-5"
        >
          <div className="min-w-0">
            <AayushikBrandLockup
              logoSize={22}
              wordmarkClassName="text-[17px] pt-[1px]"
              className="mb-1"
            />
            <h2 className="font-display text-[22px] font-bold leading-tight tracking-[-0.015em] text-[var(--text-ink)]">
              Date Converter
            </h2>
            <p className="tabular-nums mt-0.5 text-xs font-medium text-[var(--text-muted)]">
              BS ↔ AD · {formatDigit(BS_MIN_YEAR, digitScript)}–{formatDigit(BS_MAX_YEAR, digitScript)} BS ({MIN_AD.year}–{MAX_AD.year} AD)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close date converter"
            className="pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div
          {...swipe.bodyProps}
          onFocusCapture={(e) => scrollFocusedFieldIntoView(e.target)}
          className="safe-sheet-pad flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4"
        >
          {/* Direction switch */}
          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Conversion direction"
              className="grid flex-1 grid-cols-2 gap-1 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1"
            >
              <button
                type="button"
                aria-pressed={mode === 'bs-to-ad'}
                onClick={() => handleSwitchMode('bs-to-ad')}
                className={`pressable min-h-[38px] rounded-[4px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                  mode === 'bs-to-ad'
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                }`}
              >
                BS → AD
              </button>
              <button
                type="button"
                aria-pressed={mode === 'ad-to-bs'}
                onClick={() => handleSwitchMode('ad-to-bs')}
                className={`pressable min-h-[38px] rounded-[4px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                  mode === 'ad-to-bs'
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                }`}
              >
                AD → BS
              </button>
            </div>

            <button
              type="button"
              onClick={handleResetToday}
              aria-label="Reset to today"
              title="Today"
              className="pressable inline-flex h-[46px] shrink-0 items-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-3 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.1} />
              <span>Today</span>
            </button>
          </div>

          {/* Date input fields */}
          {mode === 'bs-to-ad' ? (
            <div className="grid grid-cols-[1.1fr_1.45fr_0.85fr] gap-2.5">
              <div>
                <label
                  htmlFor="converter-bs-year"
                  className="mb-1 block text-[12px] font-semibold uppercase tracking-wide text-[var(--text-muted)]"
                >
                  BS Year
                </label>
                <input
                  id="converter-bs-year"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={bsYearInput}
                  onKeyDown={blockNonDigitKeys}
                  onChange={(e) => {
                    hasUserEditedRef.current = true;
                    setBsYearInput(sanitizeDigitsOnly(e.target.value, 4));
                  }}
                  placeholder={String(todayBs.year)}
                  className="tabular-nums h-11 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-sm font-semibold text-[var(--text-ink)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="converter-bs-month"
                  className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]"
                >
                  Month
                </label>
                <PickerSelectButton
                  id="converter-bs-month"
                  valueLabel={selectedBsMonthLabel}
                  expanded={activePicker === 'bsMonth'}
                  onClick={() => {
                    triggerHapticSelection();
                    setActivePicker('bsMonth');
                  }}
                  className="h-11 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 text-sm font-semibold text-[var(--text-ink)]"
                />
              </div>

              <div>
                <label
                  htmlFor="converter-bs-day"
                  className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]"
                >
                  Day
                </label>
                <input
                  id="converter-bs-day"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={bsDayInput}
                  onKeyDown={blockNonDigitKeys}
                  onChange={(e) => {
                    hasUserEditedRef.current = true;
                    setBsDayInput(sanitizeDigitsOnly(e.target.value, 2));
                  }}
                  placeholder={`1–${activeBsMaxDay}`}
                  className="tabular-nums h-11 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-sm font-semibold text-[var(--text-ink)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-[1.1fr_1.45fr_0.85fr] gap-2.5">
              <div>
                <label
                  htmlFor="converter-ad-year"
                  className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]"
                >
                  AD Year
                </label>
                <input
                  id="converter-ad-year"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={adYearInput}
                  onKeyDown={blockNonDigitKeys}
                  onChange={(e) => {
                    hasUserEditedRef.current = true;
                    setAdYearInput(sanitizeDigitsOnly(e.target.value, 4));
                  }}
                  placeholder={String(todayAd.year)}
                  className="tabular-nums h-11 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-sm font-semibold text-[var(--text-ink)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="converter-ad-month"
                  className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]"
                >
                  Month
                </label>
                <PickerSelectButton
                  id="converter-ad-month"
                  valueLabel={selectedAdMonthLabel}
                  expanded={activePicker === 'adMonth'}
                  onClick={() => {
                    triggerHapticSelection();
                    setActivePicker('adMonth');
                  }}
                  className="h-11 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 text-sm font-semibold text-[var(--text-ink)]"
                />
              </div>

              <div>
                <label
                  htmlFor="converter-ad-day"
                  className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]"
                >
                  Day
                </label>
                <input
                  id="converter-ad-day"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={adDayInput}
                  onKeyDown={blockNonDigitKeys}
                  onChange={(e) => {
                    hasUserEditedRef.current = true;
                    setAdDayInput(sanitizeDigitsOnly(e.target.value, 2));
                  }}
                  placeholder="1–31"
                  className="tabular-nums h-11 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-sm font-semibold text-[var(--text-ink)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Converted output or clear validation error */}
          {conversion.ok ? (
            <div className="rounded-[8px] border border-[var(--border-hairline)] border-t-2 border-t-[var(--sindoor)] bg-[var(--bg-surface-alt)] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  <ArrowLeftRight className="h-3.5 w-3.5 text-[var(--sindoor)]" strokeWidth={2.2} />
                  {mode === 'bs-to-ad' ? 'Gregorian Date (AD)' : 'Bikram Sambat (BS)'}
                </span>
                {weekday && (
                  <span
                    className={`rounded-[4px] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-semibold ${
                      isSaturday
                        ? 'text-[var(--sindoor)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {digitScript === 'ne' ? `${weekday.ne} · ${weekday.en}` : `${weekday.en} · ${weekday.ne}`}
                  </span>
                )}
              </div>

              <p className="font-display tabular-nums mt-2 text-[28px] font-bold leading-tight tracking-[-0.015em] text-[var(--text-ink)]">
                {mode === 'bs-to-ad'
                  ? formatAdDateFull(conversion.ad)
                  : formatBsDateFull(conversion.bs, digitScript)}
              </p>

              <p className="tabular-nums mt-1 text-xs font-medium text-[var(--text-muted)]">
                {mode === 'bs-to-ad'
                  ? `${formatBsDateFull(conversion.bs, digitScript)} BS (${formatBsIso(conversion.bs)})`
                  : `${formatAdDateFull(conversion.ad)} AD (${formatAdIso(conversion.ad)})`}
              </p>

              {(() => {
                const panchanga = getPanchangaForDate(conversion.ad, conversion.bs);
                return (
                  <div
                    data-testid="converter-panchanga-preview"
                    className="mt-3 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[var(--text-ink)]">
                      <MoonPhaseIcon phaseAngle={panchanga.moonPhaseAngle} size={14} />
                      <span className="font-semibold text-[var(--accent-ink)]">
                        {formatTithiSummary(panchanga, digitScript)}
                      </span>
                      <span aria-hidden="true" className="text-[var(--text-faint)]">
                        ·
                      </span>
                      <span className="text-[var(--text-secondary)]">
                        {digitScript === 'ne'
                          ? `${panchanga.nakshatraNe} नक्षत्र`
                          : `${panchanga.nakshatraEn} Nakshatra`}
                      </span>
                    </div>
                    <p className="tabular-nums mt-1 text-[11px] text-[var(--text-muted)]">
                      {formatNepalSambat(panchanga.nepalSambatYear, digitScript)} ·{' '}
                      {digitScript === 'ne'
                        ? `सूर्योदय ${panchanga.sunriseNe} · सूर्यास्त ${panchanga.sunsetNe}`
                        : `Sunrise ${panchanga.sunriseEn} · Sunset ${panchanga.sunsetEn}`}
                    </p>
                  </div>
                );
              })()}

              {(onOpenDate || onCreateEvent) && (
                <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {onOpenDate && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDate(conversion.bs);
                      }}
                      className="pressable inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
                    >
                      <Calendar className="h-4 w-4" strokeWidth={2} />
                      <span>Open in Calendar</span>
                    </button>
                  )}
                  {onCreateEvent && (
                    <button
                      type="button"
                      data-testid="converter-create-event"
                      onClick={() => {
                        onClose();
                        onCreateEvent(conversion.bs);
                      }}
                      className="pressable inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[8px] bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
                    >
                      <Plus className="h-4 w-4" strokeWidth={2.2} />
                      <span>Create event</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[8px] border border-[var(--danger-border)] bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger-ink)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" strokeWidth={2.2} />
              <p className="font-medium leading-snug">{conversion.message}</p>
            </div>
          )}

          <p className="text-center text-[12px] font-medium text-[var(--text-faint)]">
            Supported range: {formatAdDateFull(MIN_AD)} – {formatAdDateFull(MAX_AD)} ({BS_MIN_YEAR}–{BS_MAX_YEAR} BS)
          </p>
        </div>
      </div>

      {latchedPickerConfig && (
        <PickerSheet
          open={activePicker !== null}
          title={latchedPickerConfig.title}
          subtitle={latchedPickerConfig.subtitle}
          layout={latchedPickerConfig.layout}
          options={latchedPickerConfig.options}
          selectedValue={latchedPickerConfig.selectedValue}
          onSelect={latchedPickerConfig.onSelect}
          onClose={() => setActivePicker(null)}
        />
      )}
    </div>
  );
}
