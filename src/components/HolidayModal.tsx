import { X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { focusFirstInvalidField } from '../utils/accessibility';
import { triggerHapticError, triggerHapticLight, triggerHapticSelection } from '../utils/haptics';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';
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
import { PickerSelectButton, PickerSheet, type PickerOption, type PickerSheetLayout } from './PickerSheet';

const HOLIDAY_CATEGORY_OPTIONS: Array<{ value: HolidayCategory; label: string }> = [
  { value: 'Personal', label: 'Personal Event / Holiday' },
  { value: 'Regional', label: 'Regional / District / Community' },
  { value: 'Public', label: 'National Public Holiday' },
  { value: 'Cultural', label: 'Cultural Observance' },
  { value: 'Optional', label: 'Optional Holiday' },
];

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
  const [activePicker, setActivePicker] = useState<'month' | 'category' | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const initialSnapshotRef = useRef('');
  const { present, backdropClass, panelClass, dialogRef, overlayId } = useOverlayPresence(open, onClose, 'modal');

  const currentSnapshot = JSON.stringify({
    titleEn,
    titleNe,
    bsYear,
    bsMonth,
    bsDay,
    category,
    description,
  });
  const isDirty = open && initialSnapshotRef.current !== '' && currentSnapshot !== initialSnapshotRef.current;

  const swipe = useSwipeToDismiss({
    open,
    onDismiss: onClose,
    overlayId,
    canDismissDirectly: !isDirty,
    onGuardedDismiss: () => {
      triggerHapticLight();
      setConfirmDiscard(true);
    },
  });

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
    if (editingHoliday) {
      initialSnapshotRef.current = JSON.stringify({
        titleEn: editingHoliday.titleEn,
        titleNe: editingHoliday.titleNe ?? '',
        bsYear: String(editingHoliday.bsYear),
        bsMonth: editingHoliday.bsMonth,
        bsDay: String(editingHoliday.bsDay),
        category: editingHoliday.category,
        description: editingHoliday.description ?? '',
      });
    } else if (initialBsDate) {
      initialSnapshotRef.current = JSON.stringify({
        titleEn: '',
        titleNe: '',
        bsYear: String(initialBsDate.year),
        bsMonth: initialBsDate.month,
        bsDay: String(initialBsDate.day),
        category: 'Personal',
        description: '',
      });
    } else {
      initialSnapshotRef.current = JSON.stringify({
        titleEn: '',
        titleNe: '',
        bsYear: String(defaultYear),
        bsMonth: 1,
        bsDay: '1',
        category: 'Personal',
        description: '',
      });
    }
    setError(null);
    setErrorField(null);
    setActivePicker(null);
    setConfirmDiscard(false);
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

  const selectedBsMonthLabel = useMemo(() => {
    const found = BS_MONTHS.find((m) => m.index === bsMonth);
    return found ? `${found.en} (${found.ne})` : '';
  }, [bsMonth]);

  const selectedCategoryLabel = useMemo(
    () => HOLIDAY_CATEGORY_OPTIONS.find((opt) => opt.value === category)?.label ?? '',
    [category],
  );

  const pickerConfig = useMemo<{
    title: string;
    subtitle?: string;
    layout: PickerSheetLayout;
    options: PickerOption<string | number>[];
    selectedValue: string | number;
    onSelect: (value: string | number) => void;
  } | null>(() => {
    if (activePicker === 'month') {
      return {
        title: 'Select BS Month',
        subtitle: 'Choose Bikram Sambat month',
        layout: 'month-grid',
        options: BS_MONTHS.map((m) => ({
          value: m.index,
          label: m.en,
          sublabel: m.ne,
        })),
        selectedValue: bsMonth,
        onSelect: (val) => {
          triggerHapticSelection();
          setBsMonth(Number(val));
          if (errorField === 'day') {
            setError(null);
            setErrorField(null);
          }
        },
      };
    }
    if (activePicker === 'category') {
      return {
        title: 'Select Category',
        layout: 'list',
        options: HOLIDAY_CATEGORY_OPTIONS,
        selectedValue: category,
        onSelect: (val) => {
          triggerHapticSelection();
          setCategory(String(val) as HolidayCategory);
        },
      };
    }
    return null;
  }, [activePicker, bsMonth, errorField, category]);

  const lastPickerConfigRef = useRef<typeof pickerConfig>(null);
  if (pickerConfig) {
    lastPickerConfigRef.current = pickerConfig;
  }
  const latchedPickerConfig = pickerConfig ?? lastPickerConfigRef.current;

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
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="holiday-modal-title"
    >
      <div
        ref={swipe.backdropRef}
        aria-hidden="true"
        onClick={onClose}
        className={`${backdropClass} absolute inset-0 bg-[var(--bg-scrim)]`}
      />
      <div
        ref={swipe.panelRef}
        className={`${panelClass} relative z-10 flex max-h-[min(92dvh,calc(var(--app-vvh,100dvh)-0.75rem))] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--modal-shadow)] sm:rounded-[28px]`}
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
          className="flex shrink-0 touch-none items-start justify-between gap-4 border-b border-[var(--border-hairline)] px-5 pb-3.5 pt-2.5 sm:px-6 sm:pt-5"
        >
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

        {confirmDiscard && (
          <div
            role="alert"
            className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--warning-border)] bg-[var(--warning-soft)] px-5 py-2.5 sm:px-6"
          >
            <p className="text-xs font-semibold text-[var(--warning-ink)]">
              Discard unsaved changes?
            </p>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="pressable inline-flex h-8 items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-ink)]"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscard(false);
                  onClose();
                }}
                className="pressable inline-flex h-8 items-center rounded-full bg-[var(--danger)] px-3 text-xs font-bold text-[var(--danger-contrast)]"
              >
                Discard
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
          <div
            {...swipe.bodyProps}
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
              <PickerSelectButton
                id="hol-month"
                valueLabel={selectedBsMonthLabel}
                expanded={activePicker === 'month'}
                onClick={() => {
                  triggerHapticSelection();
                  setActivePicker('month');
                }}
                className="mt-1.5 h-11 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3 text-sm text-[var(--text-ink)]"
              />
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
            <PickerSelectButton
              id="hol-category"
              valueLabel={selectedCategoryLabel}
              expanded={activePicker === 'category'}
              onClick={() => {
                triggerHapticSelection();
                setActivePicker('category');
              }}
              className="mt-1.5 h-11 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3.5 text-sm text-[var(--text-ink)]"
            />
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
