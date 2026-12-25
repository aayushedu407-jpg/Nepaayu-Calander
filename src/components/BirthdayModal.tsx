import { Camera, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useExitPresence } from '../utils/useExitPresence';
import type { Birthday, BsDate, ReminderLeadDays } from '../types/calendar';
import {
  REMINDER_LEAD_OPTIONS,
  computeUpcomingBirthday,
  getMaxPossibleDaysForBsMonth,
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
import { sanitizePhoneNumber } from '../utils/contactBirthdays';
import { compressLocalEventPhoto } from '../utils/eventMedia';
import { ContactAvatar } from './ContactAvatar';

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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { present, closing } = useExitPresence(open, 300);
  const [name, setName] = useState('');
  const [knowBirthYear, setKnowBirthYear] = useState(true);
  const [bsBirthYear, setBsBirthYear] = useState('2055');
  const [bsMonth, setBsMonth] = useState(1);
  const [bsDay, setBsDay] = useState('1');
  const [phone, setPhone] = useState('');
  const [relationship, setRelationship] = useState('');
  const [note, setNote] = useState('');
  const [customPhotoDataUrl, setCustomPhotoDataUrl] = useState<string | undefined>(undefined);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [remindDaysBefore, setRemindDaysBefore] = useState<ReminderLeadDays>(1);
  const [errors, setErrors] = useState<
    Partial<Record<'name' | 'bsBirthYear' | 'bsMonth' | 'bsDay', string>>
  >({});

  useEffect(() => {
    if (!open) return;
    setPhotoError(null);
    if (editingBirthday) {
      const hasYr =
        typeof editingBirthday.bsBirthYear === 'number' &&
        isValidBsYear(editingBirthday.bsBirthYear);
      setName(editingBirthday.name);
      setKnowBirthYear(hasYr);
      setBsBirthYear(
        hasYr ? String(editingBirthday.bsBirthYear) : String(Math.min(todayBs.year, 2055)),
      );
      setBsMonth(editingBirthday.bsMonth);
      setBsDay(String(editingBirthday.bsDay));
      setPhone(editingBirthday.phone ?? '');
      setRelationship(editingBirthday.relationship ?? '');
      setNote(editingBirthday.note ?? '');
      setCustomPhotoDataUrl(editingBirthday.customPhotoDataUrl);
      setRemindDaysBefore(editingBirthday.remindDaysBefore);
    } else if (initialBsDate) {
      setName('');
      setKnowBirthYear(true);
      setBsBirthYear(String(Math.min(todayBs.year, 2055)));
      setBsMonth(initialBsDate.month);
      setBsDay(String(initialBsDate.day));
      setPhone('');
      setRelationship('');
      setNote('');
      setCustomPhotoDataUrl(undefined);
      setRemindDaysBefore(1);
    } else {
      setName('');
      setKnowBirthYear(true);
      setBsBirthYear(String(Math.min(todayBs.year, 2055)));
      setBsMonth(todayBs.month);
      setBsDay(String(todayBs.day));
      setPhone('');
      setRelationship('');
      setNote('');
      setCustomPhotoDataUrl(undefined);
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
  const effectiveBirthYear = knowBirthYear ? parsedYear : null;

  const maxDaysInBirthMonth = useMemo(() => {
    if (knowBirthYear && isValidBsYear(parsedYear) && bsMonth >= 1 && bsMonth <= 12) {
      return daysInBsMonth(parsedYear, bsMonth);
    }
    return getMaxPossibleDaysForBsMonth(bsMonth);
  }, [knowBirthYear, parsedYear, bsMonth]);

  const previewInfo = useMemo(() => {
    if (
      (knowBirthYear && !isValidBsYear(parsedYear)) ||
      !Number.isInteger(parsedDay) ||
      parsedDay < 1 ||
      parsedDay > maxDaysInBirthMonth
    ) {
      return null;
    }
    try {
      const birthAd = knowBirthYear
        ? bsToAd({ year: parsedYear, month: bsMonth, day: parsedDay })
        : null;
      const upcoming = computeUpcomingBirthday(
        {
          id: 'preview',
          name: name || 'Preview',
          bsBirthYear: effectiveBirthYear,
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
  }, [
    knowBirthYear,
    parsedYear,
    parsedDay,
    maxDaysInBirthMonth,
    bsMonth,
    name,
    effectiveBirthYear,
    remindDaysBefore,
    todayBs,
    todayAd,
  ]);

  if (!present) return null;

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    try {
      const dataUrl = await compressLocalEventPhoto(file, 512, 160_000);
      setCustomPhotoDataUrl(dataUrl);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to read photo.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateBirthdayInput({
      name,
      bsBirthYear: effectiveBirthYear,
      bsMonth,
      bsDay: parsedDay,
    });
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }
    const cleanedPhone = sanitizePhoneNumber(phone);
    onSave(
      {
        name: name.trim(),
        bsBirthYear: effectiveBirthYear,
        bsMonth,
        bsDay: parsedDay,
        phone: cleanedPhone || undefined,
        relationship: relationship.trim() || undefined,
        note: note.trim() || undefined,
        customPhotoDataUrl,
        photoPreference: customPhotoDataUrl
          ? 'custom'
          : editingBirthday?.photoPreference === 'custom'
            ? editingBirthday.googlePhotoUrl && !editingBirthday.googlePhotoDefault
              ? 'google'
              : 'initials'
            : editingBirthday?.photoPreference,
        bsConversionVerified: true,
        remindDaysBefore,
        updatedAt: new Date().toISOString(),
      },
      editingBirthday?.id,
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
      aria-labelledby="birthday-modal-title"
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

        <form
          onSubmit={handleSubmit}
          className="mt-5 space-y-4 pb-[env(safe-area-inset-bottom)]"
          noValidate
        >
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

          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--text-ink)]">Include BS birth year</p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Turn off if you only know the BS month and day.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={knowBirthYear}
              aria-label="Include BS birth year"
              onClick={() => {
                setKnowBirthYear((prev) => !prev);
                setErrors((prev) => ({ ...prev, bsBirthYear: undefined, bsDay: undefined }));
              }}
              className={`pressable relative inline-flex h-6 w-11 shrink-0 items-center rounded-full ${
                knowBirthYear ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-4 w-4 transform rounded-full shadow-xs transition-transform duration-200 ${
                  knowBirthYear
                    ? 'translate-x-6 bg-[var(--accent-contrast)]'
                    : 'translate-x-1 bg-white'
                }`}
              />
            </button>
          </div>

          <div
            className={`grid grid-cols-1 gap-3 ${knowBirthYear ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}
          >
            {knowBirthYear && (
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
                  <p className="mt-1 text-xs font-semibold text-[var(--holiday)]">
                    {errors.bsBirthYear}
                  </p>
                )}
              </div>
            )}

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
                {previewInfo.birthAd ? (
                  <>
                    <span className="font-bold text-[var(--accent-ink)]">Born AD:</span>{' '}
                    {formatAdDateFull(previewInfo.birthAd)}
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                  </>
                ) : (
                  <>
                    <span className="font-bold text-[var(--accent-ink)]">Year unknown:</span> Age
                    omitted
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                  </>
                )}
                <span className="font-bold text-[var(--accent-ink)]">Next celebration:</span>{' '}
                {previewInfo.upcoming.nextBs.day}{' '}
                {getBsMonthName(previewInfo.upcoming.nextBs.month, 'en')}{' '}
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
            knowBirthYear &&
            isValidBsYear(parsedYear) && (
              <p className="text-xs text-[var(--text-muted)]">
                {getBsMonthName(bsMonth, 'en')} {parsedYear} BS has {maxDaysInBirthMonth} days.
              </p>
            )
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="bday-phone" className="block text-sm font-semibold text-[var(--text-ink)]">
                Phone <span className="font-normal text-[var(--text-muted)]">(optional)</span>
              </label>
              <input
                id="bday-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. +977 98..."
                className="tabular-nums mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="bday-rel" className="block text-sm font-semibold text-[var(--text-ink)]">
                Relationship <span className="font-normal text-[var(--text-muted)]">(optional)</span>
              </label>
              <input
                id="bday-rel"
                type="text"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                placeholder="e.g. Sister, Friend"
                className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-3">
              <ContactAvatar
                birthday={{
                  name: name || 'New',
                  customPhotoDataUrl,
                  googlePhotoUrl: editingBirthday?.googlePhotoUrl,
                  googlePhotoDataUrl: editingBirthday?.googlePhotoDataUrl,
                  googlePhotoDefault: editingBirthday?.googlePhotoDefault,
                  photoPreference: customPhotoDataUrl
                    ? 'custom'
                    : editingBirthday?.photoPreference,
                }}
                size="sm"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--text-ink)]">Contact Photo</p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">
                  {customPhotoDataUrl ? 'Custom local photo saved' : 'Optional avatar picture'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="hidden"
              />
              {customPhotoDataUrl && (
                <button
                  type="button"
                  onClick={() => setCustomPhotoDataUrl(undefined)}
                  className="pressable rounded-full px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--holiday)]"
                >
                  Remove
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="pressable inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] px-3 py-1.5 text-[11px] font-semibold text-[var(--accent-ink)] ring-1 ring-[var(--border-hairline)]"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>{customPhotoDataUrl ? 'Change' : 'Choose'}</span>
              </button>
            </div>
          </div>
          {photoError && (
            <p className="text-xs font-semibold text-[var(--holiday)]">{photoError}</p>
          )}

          <div>
            <label htmlFor="bday-note" className="block text-sm font-semibold text-[var(--text-ink)]">
              Note <span className="font-normal text-[var(--text-muted)]">(optional)</span>
            </label>
            <input
              id="bday-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Gift idea or celebration plan"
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
