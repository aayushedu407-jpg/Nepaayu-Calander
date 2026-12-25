import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useExitPresence } from '../utils/useExitPresence';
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
  const { present, closing } = useExitPresence(open, 300);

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
  }, [open, editingHoliday, initialBsDate, defaultYear]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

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
      setError('Please enter an English holiday title.');
      return;
    }
    if (!isValidBsYear(parsedYear)) {
      setError(`BS year must be between ${BS_MIN_YEAR} and ${BS_MAX_YEAR}.`);
      return;
    }
    if (!Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > maxDays) {
      setError(`Day must be between 1 and ${maxDays} for the selected month and year.`);
      return;
    }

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
      className={`${
        closing ? 'animate-backdrop-exit pointer-events-none' : 'animate-backdrop-enter'
      } fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="holiday-modal-title"
      onClick={onClose}
    >
      <div
        className={`${
          closing ? 'animate-modal-exit' : 'animate-modal-enter'
        } max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-2xl sm:rounded-[28px]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <h2
              id="holiday-modal-title"
              className="font-display text-xl font-extrabold text-[var(--text-ink)]"
            >
              {editingHoliday ? 'Edit Custom Holiday' : 'Add Custom Holiday'}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)] sm:text-sm">
              Saved locally on your device and shown on the calendar grid.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4 pb-[env(safe-area-inset-bottom)]" noValidate>
          {error && (
            <p role="alert" className="rounded-2xl bg-[var(--holiday-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--holiday-ink)]">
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
                autoFocus
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                placeholder="e.g. Local Jatra"
                className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none"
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
                className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none"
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
                type="number"
                min={BS_MIN_YEAR}
                max={BS_MAX_YEAR}
                value={bsYear}
                onChange={(e) => setBsYear(e.target.value)}
                className="tabular-nums mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="hol-month" className="block text-sm font-semibold text-[var(--text-ink)]">
                BS Month
              </label>
              <select
                id="hol-month"
                value={bsMonth}
                onChange={(e) => setBsMonth(Number(e.target.value))}
                className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none"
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
                type="number"
                min={1}
                max={maxDays}
                value={bsDay}
                onChange={(e) => setBsDay(e.target.value)}
                className="tabular-nums mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none"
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
              className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none"
            >
              <option value="Personal">Personal Holiday</option>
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
              className="mt-1.5 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 py-2.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border-hairline)] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="pressable h-11 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--text-ink)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="pressable h-11 rounded-full bg-[var(--accent)] px-6 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              {editingHoliday ? 'Save Changes' : 'Add Holiday'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
