import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { BsDate, Holiday, HolidayCategory } from '../types/calendar';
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
  const [category, setCategory] = useState<HolidayCategory>('Public');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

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
      setCategory('Cultural');
      setDescription('');
    } else {
      setTitleEn('');
      setTitleNe('');
      setBsYear(String(defaultYear));
      setBsMonth(1);
      setBsDay('1');
      setCategory('Cultural');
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
    if (!isValidBsYear(parsedYear) || !Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > maxDays) {
      return null;
    }
    try {
      return bsToAd({ year: parsedYear, month: bsMonth, day: parsedDay });
    } catch {
      return null;
    }
  }, [parsedYear, bsMonth, parsedDay, maxDays]);

  if (!open) return null;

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

    onSave(
      {
        titleEn: titleEn.trim(),
        titleNe: titleNe.trim(),
        bsYear: parsedYear,
        bsMonth,
        bsDay: parsedDay,
        category,
        description: description.trim() || undefined,
      },
      editingHoliday?.id,
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#11240A]/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="holiday-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-modal-enter max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] border border-[#E3E9DE] bg-white p-6 shadow-2xl sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E9EEE4] pb-4">
          <div>
            <h2
              id="holiday-modal-title"
              className="font-display text-xl font-extrabold text-[#11240A]"
            >
              {editingHoliday ? 'Edit Custom Holiday' : 'Add Custom Holiday'}
            </h2>
            <p className="mt-0.5 text-xs text-[#566450] sm:text-sm">
              Saved locally on your device and displayed on the calendar grid.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F4F7F0] text-[#566450] hover:bg-[#E6EFE0] hover:text-[#123104]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4 pb-[env(safe-area-inset-bottom)]" noValidate>
          {error && (
            <p role="alert" className="rounded-2xl bg-[#FDECF0] px-3.5 py-2.5 text-xs font-semibold text-[#C82348]">
              {error}
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="hol-title-en" className="block text-sm font-semibold text-[#11240A]">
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
                className="mt-1.5 h-11 w-full rounded-2xl border border-[#DCE4D5] bg-[#FAFDF8] px-3.5 text-sm text-[#11240A] focus:border-[#123104] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="hol-title-ne" className="block text-sm font-semibold text-[#11240A]">
                Nepali Title <span className="font-normal text-[#566450]">(optional)</span>
              </label>
              <input
                id="hol-title-ne"
                type="text"
                value={titleNe}
                onChange={(e) => setTitleNe(e.target.value)}
                placeholder="e.g. स्थानीय जात्रा"
                className="mt-1.5 h-11 w-full rounded-2xl border border-[#DCE4D5] bg-[#FAFDF8] px-3.5 text-sm text-[#11240A] focus:border-[#123104] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="hol-year" className="block text-sm font-semibold text-[#11240A]">
                BS Year
              </label>
              <input
                id="hol-year"
                type="number"
                min={BS_MIN_YEAR}
                max={BS_MAX_YEAR}
                value={bsYear}
                onChange={(e) => setBsYear(e.target.value)}
                className="tabular-nums mt-1.5 h-11 w-full rounded-2xl border border-[#DCE4D5] bg-[#FAFDF8] px-3.5 text-sm text-[#11240A] focus:border-[#123104] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="hol-month" className="block text-sm font-semibold text-[#11240A]">
                BS Month
              </label>
              <select
                id="hol-month"
                value={bsMonth}
                onChange={(e) => setBsMonth(Number(e.target.value))}
                className="mt-1.5 h-11 w-full rounded-2xl border border-[#DCE4D5] bg-[#FAFDF8] px-3 text-sm text-[#11240A] focus:border-[#123104] focus:bg-white focus:outline-none"
              >
                {BS_MONTHS.map((m) => (
                  <option key={m.index} value={m.index}>
                    {m.en} ({m.ne})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="hol-day" className="block text-sm font-semibold text-[#11240A]">
                BS Day (1–{maxDays})
              </label>
              <input
                id="hol-day"
                type="number"
                min={1}
                max={maxDays}
                value={bsDay}
                onChange={(e) => setBsDay(e.target.value)}
                className="tabular-nums mt-1.5 h-11 w-full rounded-2xl border border-[#DCE4D5] bg-[#FAFDF8] px-3.5 text-sm text-[#11240A] focus:border-[#123104] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {previewAd && (
            <p className="tabular-nums rounded-2xl bg-[#EFF4E9] px-4 py-2.5 text-xs text-[#566450]">
              Equivalent AD date:{' '}
              <span className="font-bold text-[#123104]">
                {formatAdDateFull(previewAd)}
              </span>
            </p>
          )}

          <div>
            <label htmlFor="hol-category" className="block text-sm font-semibold text-[#11240A]">
              Category
            </label>
            <select
              id="hol-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as HolidayCategory)}
              className="mt-1.5 h-11 w-full rounded-2xl border border-[#DCE4D5] bg-[#FAFDF8] px-3.5 text-sm text-[#11240A] focus:border-[#123104] focus:bg-white focus:outline-none"
            >
              <option value="Public">Public Holiday</option>
              <option value="Cultural">Cultural Observance</option>
              <option value="Optional">Optional / Regional</option>
            </select>
          </div>

          <div>
            <label htmlFor="hol-desc" className="block text-sm font-semibold text-[#11240A]">
              Description <span className="font-normal text-[#566450]">(optional)</span>
            </label>
            <textarea
              id="hol-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short details about this observance..."
              className="mt-1.5 w-full rounded-2xl border border-[#DCE4D5] bg-[#FAFDF8] px-3.5 py-2.5 text-sm text-[#11240A] focus:border-[#123104] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#E9EEE4] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="h-11 rounded-full border border-[#DCE4D5] bg-white px-5 text-sm font-semibold text-[#11240A] hover:bg-[#F4F7F0]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-11 rounded-full bg-[#123104] px-6 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(18,49,4,0.2)] hover:bg-[#1D460B]"
            >
              {editingHoliday ? 'Save Changes' : 'Add Holiday'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
