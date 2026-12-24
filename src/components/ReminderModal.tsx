import { X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { BsDate, CustomReminder } from '../types/calendar';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  BS_MONTHS,
  bsToAd,
  daysInBsMonth,
  formatAdDateFull,
  isValidBsYear,
} from '../utils/bsCalendar';
import { hasDuplicateReminder } from '../utils/reminders';

interface ReminderModalProps {
  open: boolean;
  editingReminder: CustomReminder | null;
  initialBsDate: BsDate | null;
  defaultBsDate: BsDate;
  existingReminders: CustomReminder[];
  onClose: () => void;
  onSave: (data: Omit<CustomReminder, 'id' | 'createdAt'>, existingId?: string) => void;
}

export function ReminderModal({
  open,
  editingReminder,
  initialBsDate,
  defaultBsDate,
  existingReminders,
  onClose,
  onSave,
}: ReminderModalProps) {
  const [title, setTitle] = useState('');
  const [bsYear, setBsYear] = useState(String(defaultBsDate.year));
  const [bsMonth, setBsMonth] = useState(defaultBsDate.month);
  const [bsDay, setBsDay] = useState(String(defaultBsDate.day));
  const [time, setTime] = useState('08:00');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingReminder) {
      setTitle(editingReminder.title);
      setBsYear(String(editingReminder.bsYear));
      setBsMonth(editingReminder.bsMonth);
      setBsDay(String(editingReminder.bsDay));
      setTime(editingReminder.time ?? '08:00');
      setNote(editingReminder.note ?? '');
    } else {
      const seed = initialBsDate ?? defaultBsDate;
      setTitle('');
      setBsYear(String(seed.year));
      setBsMonth(seed.month);
      setBsDay(String(seed.day));
      setTime('08:00');
      setNote('');
    }
    setError(null);
  }, [open, editingReminder, initialBsDate, defaultBsDate]);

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

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Please enter a reminder title.');
      return;
    }
    if (!isValidBsYear(parsedYear)) {
      setError(`Year must be between ${BS_MIN_YEAR} and ${BS_MAX_YEAR} BS.`);
      return;
    }
    if (!Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > maxDays) {
      setError(`Enter a valid day between 1 and ${maxDays} for this month.`);
      return;
    }
    if (
      hasDuplicateReminder(
        existingReminders,
        trimmedTitle,
        { year: parsedYear, month: bsMonth, day: parsedDay },
        editingReminder?.id,
      )
    ) {
      setError('A reminder with this title already exists on this date.');
      return;
    }

    onSave(
      {
        title: trimmedTitle,
        bsYear: parsedYear,
        bsMonth,
        bsDay: parsedDay,
        time: time && /^\d{2}:\d{2}$/.test(time) ? time : undefined,
        note: note.trim() || undefined,
      },
      editingReminder?.id,
    );
    onClose();
  };

  return (
    <div
      className="animate-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingReminder ? 'Edit reminder' : 'Add reminder'}
      onClick={onClose}
    >
      <div
        className="animate-sheet-enter safe-sheet-pad max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[28px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[0_18px_50px_rgba(0,0,0,0.28)] sm:rounded-[28px] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-strong)] sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-extrabold tracking-tight text-[var(--text-ink)]">
              {editingReminder ? 'Edit Reminder' : 'Add Reminder'}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Saved offline on your device for this BS date.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reminder form"
            className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor="reminder-title"
              className="mb-1.5 block text-xs font-semibold text-[var(--text-ink)]"
            >
              Title
            </label>
            <input
              id="reminder-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setError(null);
              }}
              placeholder="e.g., Pay electricity bill"
              maxLength={80}
              className="h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 text-sm text-[var(--text-ink)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label
                htmlFor="reminder-year"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-ink)]"
              >
                BS Year
              </label>
              <input
                id="reminder-year"
                type="number"
                inputMode="numeric"
                min={BS_MIN_YEAR}
                max={BS_MAX_YEAR}
                value={bsYear}
                onChange={(e) => {
                  setBsYear(e.target.value);
                  setError(null);
                }}
                className="tabular-nums h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="reminder-month"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-ink)]"
              >
                Month
              </label>
              <select
                id="reminder-month"
                value={bsMonth}
                onChange={(e) => {
                  setBsMonth(Number(e.target.value));
                  setError(null);
                }}
                className="h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-2.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:outline-none"
              >
                {BS_MONTHS.map((m) => (
                  <option key={m.index} value={m.index}>
                    {m.en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="reminder-day"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-ink)]"
              >
                Day (1–{maxDays})
              </label>
              <input
                id="reminder-day"
                type="number"
                inputMode="numeric"
                min={1}
                max={maxDays}
                value={bsDay}
                onChange={(e) => {
                  setBsDay(e.target.value);
                  setError(null);
                }}
                className="tabular-nums h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          {previewAd && (
            <p className="tabular-nums rounded-2xl bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-ink)]">
              Gregorian equivalent: {formatAdDateFull(previewAd)}
            </p>
          )}

          <div>
            <label
              htmlFor="reminder-time"
              className="mb-1.5 block text-xs font-semibold text-[var(--text-ink)]"
            >
              Time (optional)
            </label>
            <input
              id="reminder-time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="tabular-nums h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="reminder-note"
              className="mb-1.5 block text-xs font-semibold text-[var(--text-ink)]"
            >
              Note (optional)
            </label>
            <textarea
              id="reminder-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional details..."
              maxLength={200}
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] p-3 text-sm text-[var(--text-ink)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-2xl bg-[var(--holiday-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--holiday-ink)]"
            >
              {error}
            </p>
          )}

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="pressable h-11 flex-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] text-sm font-semibold text-[var(--text-ink)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="pressable h-11 flex-1 rounded-full bg-[var(--accent)] text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              {editingReminder ? 'Save Changes' : 'Save Reminder'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
