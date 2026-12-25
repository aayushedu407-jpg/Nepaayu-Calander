import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { focusFirstInvalidField } from '../utils/accessibility';
import { triggerHapticError } from '../utils/haptics';
import { scrollFocusedFieldIntoView, useOverlayPresence } from '../utils/motion';
import type { BsDate, Holiday, HolidayCategory, HolidayScope } from '../types/calendar';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  BS_MONTHS,
  bsToAd,
  daysInBsMonth,
  formatAdDateFull,
  isValidBsYear,
} from '../utils/bsCalendar';

interface HolidayModalProps {
  open: boolean;
  editingHoliday: Holiday | null;
  initialBsDate: BsDate | null;
  defaultYear: number;
  onClose: () => void;
  onSave: (data: Omit<Holiday, 'id' | 'isCustom'>, existingId?: string) => void;
}

export function HolidayModal({
  open,
  editingHoliday,
  initialBsDate,
  defaultYear,
  onClose,
  onSave,
}: HolidayModalProps) {
  const [titleEn, setTitleEn] = useState('');
  const [titleNe, setTitleNe] = useState('');
  const [bsYear, setBsYear] = useState(String(defaultYear));
  const [bsMonth, setBsMonth] = useState(1);
  const [bsDay, setBsDay] = useState('1');
  const [category, setCategory] = useState<HolidayCategory>('Personal');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<'title' | 'year' | 'day' | null>(null);
  const { present, backdropClass, panelClass, dialogRef } = useOverlayPresence(open, onClose, 'modal');

  useEffect(() => {
    if (!open) return;
    if (editingHoliday) {
      setTitleEn(editingHoliday.titleEn);
      setTitleNe(editingHoliday.titleNe ?? '');
      setBsYear(String(editingHoliday.bsYear));
      setBsMonth(editingHoliday.bsMonth);
      setBsDay(String(editingHoliday.bsDay));
      setCategory(editingHoliday.category);
      setDescription(editingHoliday.description ?? '');
    } else if (initialBsDate) {
      setTitleEn('');
      setTitleNe('');
      setBsYear(String(initialBsDate.year));
      setBsMonth(initialBsDate.month);
      setBsDay(String(initialBsDate.day));
      setCategory('Personal');
      setDescription('');
    } else {
      setTitleEn('');
      setTitleNe('');
      setBsYear(String(defaultYear));
      setBsMonth(1);
      setBsDay('1');
      setCategory('Personal');
      setDescription('');
    }
    setError(null);
    setErrorField(null);
  }, [open, editingHoliday, initialBsDate, defaultYear]);

  const parsedYear = Number(bsYear);
  const parsedDay = Number(bsDay);
  const maxDays = useMemo(() => {
    if (isValidBsYear(parsedYear) && bsMonth >= 1 && bsMonth <= 12) {
      return daysInBsMonth(parsedYear, bsMonth);
    }
    return 32;
  }, [parsedYear, bsMonth]);

  const previewAd = useMemo(() => {
    if (
      !isValidBsYear(parsedYear) ||
      !Number.isInteger(parsedDay) ||
      parsedDay < 1 ||
      parsedDay > maxDays
    ) {
      return null;
    }
    try {
      return bsToAd({ year: parsedYear, month: bsMonth, day: parsedDay });
    } catch {
      return null;
    }
  }, [parsedYear, bsMonth, parsedDay, maxDays]);

  if (!present) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleEn.trim()) {
      triggerHapticError();
      setErrorField('title');
      setError(
        category === 'Personal'
          ? 'Please enter an event title.'
          : 'Please enter an English holiday title.',
      );
      window.requestAnimationFrame(() => focusFirstInvalidField(dialogRef.current));
      return;
    }
    if (!isValidBsYear(parsedYear)) {
      triggerHapticError();
      setErrorField('year');
      setError(`BS year must be between ${BS_MIN_YEAR} and ${BS_MAX_YEAR}.`);
      window.requestAnimationFrame(() => focusFirstInvalidField(dialogRef.current));
      return;
    }
    if (!Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > maxDays) {
      triggerHapticError();
      setErrorField('day');
      setError(`Day must be between 1 and ${maxDays} for the selected month and year.`);
      window.requestAnimationFrame(() => focusFirstInvalidField(dialogRef.current));
      return;
    }
    setErrorField(null);

    const scope: HolidayScope =
      category === 'Personal'
        ? 'personal'
        : category === 'Regional' || category === 'Optional'
          ? 'community'
          : 'national';

    onSave(
      {
        titleEn: titleEn.trim(),
        titleNe: titleNe.trim(),
        bsYear: parsedYear,
        bsMonth,
        bsDay: parsedDay,
        category,
        scope,
        description: description.trim() || undefined,
      },
      editingHoliday?.id,
    );
    onClose();
  };

  return (
    <div
      ref={dialogRef}
      className={`${backdropClass} fixed inset-0 z-50 flex items-end justify-center bg-[var(--bg-scrim)] p-0 sm:items-center sm:p-4`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="holiday-modal-title"
      onClick={onClose}
    >
      <div
        className={`${panelClass} flex max-h-[min(92dvh,calc(var(--app-vvh,100dvh)-0.75rem))] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--modal-shadow)] sm:rounded-[28px]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--border-hairline)] px-5 pb-3.5 pt-4 sm:px-6 sm:pt-5">
          <div>
            <h2
              id="holiday-modal-title"
              className="font-display text-xl font-extrabold text-[var(--text-ink)]"
            >
              {editingHoliday
                ? category === 'Personal'
                  ? 'Edit Personal Event'
                  : 'Edit Custom Holiday'
                : category === 'Personal'
                  ? 'Add Personal Event'
                  : 'Add Custom Holiday'}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)] sm:text-sm">
              {category === 'Personal'
                ? 'Saved locally on your device for both the BS and Gregorian date.'
                : 'Saved locally on your device and shown on the calendar grid.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
          <div
            onFocusCapture={(e) => scrollFocusedFieldIntoView(e.target)}
            className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6"
          >
            {error && (
              <p
                id="holiday-form-error"
                role="alert"
                className="rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--danger-ink)]"
              >
                {error}
              </p>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="hol-title-en" className="block text-sm font-semibold text-[var(--text-ink)]">
                  English Title
                </label>
                <input
                  id="hol-title-en"
                  type="text"
                  required
                  aria-invalid={errorField === 'title' ? true : undefined}
                  aria-describedby={errorField === 'title' ? 'holiday-form-error' : undefined}
                  value={titleEn}
                onChange={(e) => {
                  setTitleEn(e.target.value);
                  if (errorField === 'title') {
                    setError(null);
                    setErrorField(null);
                  }
                }}
                placeholder={category === 'Personal' ? 'e.g. Family Dinner' : 'e.g. Local Jatra'}
                className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3.5 text-sm text-[var(--text-ink)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="hol-title-ne" className="block text-sm font-semibold text-[var(--text-ink)]">
                Nepali Title <span className="font-normal text-[var(--text-muted)]">(optional)</span>
              </label>
              <input
                id="hol-title-ne"
                type="text"
                value={titleNe}
                onChange={(e) => setTitleNe(e.target.value)}
                placeholder="e.g. स्थानीय जात्रा"
                className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3.5 text-sm text-[var(--text-ink)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="hol-year" className="block text-sm font-semibold text-[var(--text-ink)]">
                BS Year
              </label>
              <input
                id="hol-year"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                aria-invalid={errorField === 'year' ? true : undefined}
                aria-describedby={errorField === 'year' ? 'holiday-form-error' : undefined}
                value={bsYear}
                onChange={(e) => {
                  setBsYear(e.target.value.replace(/\D/g, '').slice(0, 4));
                  if (errorField === 'year' || errorField === 'day') {
                    setError(null);
                    setErrorField(null);
                  }
                }}
                className="tabular-nums mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="hol-month" className="block text-sm font-semibold text-[var(--text-ink)]">
                BS Month
              </label>
              <select
                id="hol-month"
                value={bsMonth}
                onChange={(e) => {
                  setBsMonth(Number(e.target.value));
                  if (errorField === 'day') {
                    setError(null);
                    setErrorField(null);
                  }
                }}
                className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:outline-none"
              >
                {BS_MONTHS.map((m) => (
                  <option key={m.index} value={m.index}>
                    {m.en} ({m.ne})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="hol-day" className="block text-sm font-semibold text-[var(--text-ink)]">
                BS Day (1–{maxDays})
              </label>
              <input
                id="hol-day"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={2}
                aria-invalid={errorField === 'day' ? true : undefined}
                aria-describedby={errorField === 'day' ? 'holiday-form-error' : undefined}
                value={bsDay}
                onChange={(e) => {
                  setBsDay(e.target.value.replace(/\D/g, '').slice(0, 2));
                  if (errorField === 'day') {
                    setError(null);
                    setErrorField(null);
                  }
                }}
                className="tabular-nums mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:outline-none"
              />
            </div>
          </div>

          {previewAd && (
            <p className="tabular-nums rounded-2xl bg-[var(--bg-subtle)] px-4 py-2.5 text-xs text-[var(--text-muted)]">
              Equivalent AD date:{' '}
              <span className="font-bold text-[var(--accent-ink)]">
                {formatAdDateFull(previewAd)}
              </span>
            </p>
          )}

          <div>
            <label htmlFor="hol-category" className="block text-sm font-semibold text-[var(--text-ink)]">
              Category
            </label>
            <select
              id="hol-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as HolidayCategory)}
              className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:outline-none"
            >
              <option value="Personal">Personal Event / Holiday</option>
              <option value="Regional">Regional / District / Community</option>
              <option value="Public">National Public Holiday</option>
              <option value="Cultural">Cultural Observance</option>
              <option value="Optional">Optional Holiday</option>
            </select>
          </div>

          <div>
            <label htmlFor="hol-desc" className="block text-sm font-semibold text-[var(--text-ink)]">
              Description <span className="font-normal text-[var(--text-muted)]">(optional)</span>
            </label>
            <textarea
              id="hol-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short details about this observance..."
              className="mt-1.5 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3.5 py-2.5 text-sm text-[var(--text-ink)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:outline-none"
            />
          </div>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
            <button
              type="button"
              onClick={onClose}
              className="pressable h-11 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-5 text-sm font-semibold text-[var(--text-ink)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="pressable h-11 rounded-full bg-[var(--accent)] px-6 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              {editingHoliday
                ? 'Save Changes'
                : category === 'Personal'
                  ? 'Add Event'
                  : 'Add Holiday'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
