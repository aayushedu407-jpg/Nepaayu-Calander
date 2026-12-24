import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Birthday, BsDate, ReminderLeadDays } from '../types/calendar';
import {
  REMINDER_LEAD_OPTIONS,
  computeUpcomingBirthday,
  validateBirthdayInput,
} from '../utils/birthdays';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  BS_MONTHS,
  bsToAd,
  daysInBsMonth,
  formatAdDateFull,
  getBsMonthName,
  isValidBsYear,
} from '../utils/bsCalendar';

interface BirthdayModalProps {
  open: boolean;
  editingBirthday: Birthday | null;
  initialBsDate: BsDate | null;
  todayBs: BsDate;
  todayAd: { year: number; month: number; day: number };
  onClose: () => void;
  onSave: (data: Omit<Birthday, 'id' | 'createdAt'>, existingId?: string) => void;
}

export function BirthdayModal({
  open,
  editingBirthday,
  initialBsDate,
  todayBs,
  todayAd,
  onClose,
  onSave,
}: BirthdayModalProps) {
  const [name, setName] = useState('');
  const [bsBirthYear, setBsBirthYear] = useState('2055');
  const [bsMonth, setBsMonth] = useState(1);
  const [bsDay, setBsDay] = useState('1');
  const [note, setNote] = useState('');
  const [remindDaysBefore, setRemindDaysBefore] = useState<ReminderLeadDays>(1);
  const [errors, setErrors] = useState<Partial<Record<'name' | 'bsBirthYear' | 'bsMonth' | 'bsDay', string>>>({});

  useEffect(() => {
    if (!open) return;
    if (editingBirthday) {
      setName(editingBirthday.name);
      setBsBirthYear(String(editingBirthday.bsBirthYear));
      setBsMonth(editingBirthday.bsMonth);
      setBsDay(String(editingBirthday.bsDay));
      setNote(editingBirthday.note ?? '');
      setRemindDaysBefore(editingBirthday.remindDaysBefore);
    } else if (initialBsDate) {
      setName('');
      setBsBirthYear(String(Math.min(todayBs.year, 2055)));
      setBsMonth(initialBsDate.month);
      setBsDay(String(initialBsDate.day));
      setNote('');
      setRemindDaysBefore(1);
    } else {
      setName('');
      setBsBirthYear(String(Math.min(todayBs.year, 2055)));
      setBsMonth(todayBs.month);
      setBsDay(String(todayBs.day));
      setNote('');
      setRemindDaysBefore(1);
    }
    setErrors({});
  }, [open, editingBirthday, initialBsDate, todayBs]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const parsedYear = Number(bsBirthYear);
  const parsedDay = Number(bsDay);

  const maxDaysInBirthMonth = useMemo(() => {
    if (isValidBsYear(parsedYear) && bsMonth >= 1 && bsMonth <= 12) {
      return daysInBsMonth(parsedYear, bsMonth);
    }
    return 32;
  }, [parsedYear, bsMonth]);

  const previewInfo = useMemo(() => {
    if (
      !isValidBsYear(parsedYear) ||
      !Number.isInteger(parsedDay) ||
      parsedDay < 1 ||
      parsedDay > maxDaysInBirthMonth
    ) {
      return null;
    }
    try {
      const birthAd = bsToAd({ year: parsedYear, month: bsMonth, day: parsedDay });
      const upcoming = computeUpcomingBirthday(
        {
          id: 'preview',
          name: name || 'Preview',
          bsBirthYear: parsedYear,
          bsMonth,
          bsDay: parsedDay,
          remindDaysBefore,
          createdAt: '',
        },
        todayBs,
        todayAd,
      );
      return { birthAd, upcoming };
    } catch {
      return null;
    }
  }, [parsedYear, bsMonth, parsedDay, maxDaysInBirthMonth, name, remindDaysBefore, todayBs, todayAd]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateBirthdayInput({
      name,
      bsBirthYear: parsedYear,
      bsMonth,
      bsDay: parsedDay,
    });
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }
    onSave(
      {
        name: name.trim(),
        bsBirthYear: parsedYear,
        bsMonth,
        bsDay: parsedDay,
        note: note.trim() || undefined,
        remindDaysBefore,
      },
      editingBirthday?.id,
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="birthday-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-modal-enter max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-2xl sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <h2
              id="birthday-modal-title"
              className="font-display text-xl font-extrabold text-[var(--text-ink)]"
            >
              {editingBirthday ? 'Edit BS Birthday' : 'Add BS Birthday'}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)] sm:text-sm">
              Validated against exact Bikram Sambat month lengths (1970–2100 BS).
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
          <div>
            <label htmlFor="bday-name" className="block text-sm font-semibold text-[var(--text-ink)]">
              Person&apos;s Name
            </label>
            <input
              id="bday-name"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="e.g. Anisha Karki"
              className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none"
            />
            {errors.name && (
              <p className="mt-1 text-xs font-semibold text-[var(--holiday)]">{errors.name}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="bday-year" className="block text-sm font-semibold text-[var(--text-ink)]">
                BS Birth Year
              </label>
              <input
                id="bday-year"
                type="number"
                min={BS_MIN_YEAR}
                max={BS_MAX_YEAR}
                step={1}
                value={bsBirthYear}
                onChange={(e) => {
                  setBsBirthYear(e.target.value);
                  if (errors.bsBirthYear || errors.bsDay) {
                    setErrors((prev) => ({ ...prev, bsBirthYear: undefined, bsDay: undefined }));
                  }
                }}
                className="tabular-nums mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none"
              />
              {errors.bsBirthYear && (
                <p className="mt-1 text-xs font-semibold text-[var(--holiday)]">{errors.bsBirthYear}</p>
              )}
            </div>

            <div>
              <label htmlFor="bday-month" className="block text-sm font-semibold text-[var(--text-ink)]">
                BS Month
              </label>
              <select
                id="bday-month"
                value={bsMonth}
                onChange={(e) => {
                  setBsMonth(Number(e.target.value));
                  if (errors.bsDay) setErrors((prev) => ({ ...prev, bsDay: undefined }));
                }}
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
              <label htmlFor="bday-day" className="block text-sm font-semibold text-[var(--text-ink)]">
                BS Day (1–{maxDaysInBirthMonth})
              </label>
              <input
                id="bday-day"
                type="number"
                min={1}
                max={32}
                step={1}
                value={bsDay}
                onChange={(e) => {
                  setBsDay(e.target.value);
                  if (errors.bsDay) setErrors((prev) => ({ ...prev, bsDay: undefined }));
                }}
                className="tabular-nums mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none"
              />
              {errors.bsDay && (
                <p className="mt-1 text-xs font-semibold text-[var(--holiday)]">{errors.bsDay}</p>
              )}
            </div>
          </div>

          {previewInfo ? (
            <div className="rounded-2xl bg-[var(--bg-subtle)] px-4 py-3 text-xs text-[var(--text-muted)]">
              <p className="tabular-nums">
                <span className="font-bold text-[var(--accent-ink)]">Born AD:</span>{' '}
                {formatAdDateFull(previewInfo.birthAd)}{' '}
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>{' '}
                <span className="font-bold text-[var(--accent-ink)]">Next celebration:</span>{' '}
                {previewInfo.upcoming.nextBs.day} {getBsMonthName(previewInfo.upcoming.nextBs.month, 'en')}{' '}
                {previewInfo.upcoming.nextBs.year} BS ({formatAdDateFull(previewInfo.upcoming.nextAd)})
              </p>
              {previewInfo.upcoming.wasClamped && (
                <p className="mt-1 font-semibold text-[var(--holiday)]">
                  Note: {getBsMonthName(bsMonth, 'en')} {previewInfo.upcoming.nextBs.year} BS only has{' '}
                  {previewInfo.upcoming.nextBs.day} days, so celebration adjusts automatically to day{' '}
                  {previewInfo.upcoming.nextBs.day}.
                </p>
              )}
            </div>
          ) : (
            isValidBsYear(parsedYear) && (
              <p className="text-xs text-[var(--text-muted)]">
                {getBsMonthName(bsMonth, 'en')} {parsedYear} BS has {maxDaysInBirthMonth} days.
              </p>
            )
          )}

          <div>
            <label htmlFor="bday-note" className="block text-sm font-semibold text-[var(--text-ink)]">
              Relationship / Note <span className="font-normal text-[var(--text-muted)]">(optional)</span>
            </label>
            <input
              id="bday-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Sister, college friend, gift idea"
              className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="bday-lead" className="block text-sm font-semibold text-[var(--text-ink)]">
              Reminder Lead Time (8:00 AM NPT)
            </label>
            <select
              id="bday-lead"
              value={remindDaysBefore}
              onChange={(e) => setRemindDaysBefore(Number(e.target.value) as ReminderLeadDays)}
              className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none"
            >
              {REMINDER_LEAD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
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
              {editingBirthday ? 'Save Changes' : 'Save Birthday'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
