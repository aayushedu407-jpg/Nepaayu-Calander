import { Camera, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { focusFirstInvalidField } from '../utils/accessibility';
import { triggerHapticConfirm, triggerHapticError, triggerHapticLight, triggerHapticSelection } from '../utils/haptics';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';
import { scrollFocusedFieldIntoView, useOverlayPresence } from '../utils/motion';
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
import { BsClampingHelpButton } from './BsClampingInfoModal';
import { ContactAvatar } from './ContactAvatar';
import { PickerSelectButton, PickerSheet, type PickerOption, type PickerSheetLayout } from './PickerSheet';

interface BirthdayModalProps {
  open: boolean;
  editingBirthday: Birthday | null;
  initialBsDate: BsDate | null;
  todayBs: BsDate;
  todayAd: { year: number; month: number; day: number };
  onClose: () => void;
  onSave: (data: Omit<Birthday, 'id' | 'createdAt'>, existingId?: string) => void;
  onDelete?: (birthday: Birthday) => void;
}

export function BirthdayModal({
  open,
  editingBirthday,
  initialBsDate,
  todayBs,
  todayAd,
  onClose,
  onSave,
  onDelete,
}: BirthdayModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { present, backdropClass, panelClass, dialogRef, overlayId } = useOverlayPresence(open, onClose, 'sheet');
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
  const [activePicker, setActivePicker] = useState<'month' | 'lead' | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const initialSnapshotRef = useRef('');
  const [errors, setErrors] = useState<
    Partial<Record<'name' | 'bsBirthYear' | 'bsMonth' | 'bsDay', string>>
  >({});

  const currentSnapshot = JSON.stringify({
    name,
    knowBirthYear,
    bsBirthYear,
    bsMonth,
    bsDay,
    phone,
    relationship,
    note,
    customPhotoDataUrl: customPhotoDataUrl ?? '',
    remindDaysBefore,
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
      const seedYear = String(Math.min(todayBs.year, 2055));
      setName('');
      setKnowBirthYear(true);
      setBsBirthYear(seedYear);
      setBsMonth(initialBsDate.month);
      setBsDay(String(initialBsDate.day));
      setPhone('');
      setRelationship('');
      setNote('');
      setCustomPhotoDataUrl(undefined);
      setRemindDaysBefore(1);
      initialSnapshotRef.current = JSON.stringify({
        name: '',
        knowBirthYear: true,
        bsBirthYear: seedYear,
        bsMonth: initialBsDate.month,
        bsDay: String(initialBsDate.day),
        phone: '',
        relationship: '',
        note: '',
        customPhotoDataUrl: '',
        remindDaysBefore: 1,
      });
    } else {
      const seedYear = String(Math.min(todayBs.year, 2055));
      setName('');
      setKnowBirthYear(true);
      setBsBirthYear(seedYear);
      setBsMonth(todayBs.month);
      setBsDay(String(todayBs.day));
      setPhone('');
      setRelationship('');
      setNote('');
      setCustomPhotoDataUrl(undefined);
      setRemindDaysBefore(1);
      initialSnapshotRef.current = JSON.stringify({
        name: '',
        knowBirthYear: true,
        bsBirthYear: seedYear,
        bsMonth: todayBs.month,
        bsDay: String(todayBs.day),
        phone: '',
        relationship: '',
        note: '',
        customPhotoDataUrl: '',
        remindDaysBefore: 1,
      });
    }
    if (editingBirthday) {
      const hasYr =
        typeof editingBirthday.bsBirthYear === 'number' &&
        isValidBsYear(editingBirthday.bsBirthYear);
      initialSnapshotRef.current = JSON.stringify({
        name: editingBirthday.name,
        knowBirthYear: hasYr,
        bsBirthYear: hasYr ? String(editingBirthday.bsBirthYear) : String(Math.min(todayBs.year, 2055)),
        bsMonth: editingBirthday.bsMonth,
        bsDay: String(editingBirthday.bsDay),
        phone: editingBirthday.phone ?? '',
        relationship: editingBirthday.relationship ?? '',
        note: editingBirthday.note ?? '',
        customPhotoDataUrl: editingBirthday.customPhotoDataUrl ?? '',
        remindDaysBefore: editingBirthday.remindDaysBefore,
      });
    }
    setErrors({});
    setActivePicker(null);
    setConfirmingDelete(false);
    setConfirmDiscard(false);
  }, [open, editingBirthday, initialBsDate, todayBs]);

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

  const selectedBsMonthLabel = useMemo(() => {
    const found = BS_MONTHS.find((m) => m.index === bsMonth);
    return found ? `${found.en} (${found.ne})` : '';
  }, [bsMonth]);

  const selectedLeadLabel = useMemo(
    () => REMINDER_LEAD_OPTIONS.find((opt) => opt.value === remindDaysBefore)?.label ?? '',
    [remindDaysBefore],
  );

  const pickerConfig = useMemo<{
    title: string;
    subtitle?: string;
    layout: PickerSheetLayout;
    options: PickerOption<number>[];
    selectedValue: number;
    onSelect: (value: number) => void;
  } | null>(() => {
    if (activePicker === 'month') {
      return {
        title: 'Select BS Month',
        subtitle: 'Choose Bikram Sambat birth month',
        layout: 'month-grid',
        options: BS_MONTHS.map((m) => ({
          value: m.index,
          label: m.en,
          sublabel: m.ne,
        })),
        selectedValue: bsMonth,
        onSelect: (val) => {
          triggerHapticSelection();
          setBsMonth(val);
          if (errors.bsDay) setErrors((prev) => ({ ...prev, bsDay: undefined }));
        },
      };
    }
    if (activePicker === 'lead') {
      return {
        title: 'Reminder Lead Time',
        subtitle: '8:00 AM NPT local alert',
        layout: 'list',
        options: REMINDER_LEAD_OPTIONS.map((opt) => ({
          value: opt.value,
          label: opt.label,
        })),
        selectedValue: remindDaysBefore,
        onSelect: (val) => {
          triggerHapticSelection();
          setRemindDaysBefore(val as ReminderLeadDays);
        },
      };
    }
    return null;
  }, [activePicker, bsMonth, errors.bsDay, remindDaysBefore]);

  const lastPickerConfigRef = useRef<typeof pickerConfig>(null);
  if (pickerConfig) {
    lastPickerConfigRef.current = pickerConfig;
  }
  const latchedPickerConfig = pickerConfig ?? lastPickerConfigRef.current;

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
      triggerHapticError();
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
      triggerHapticError();
      setErrors(validation.errors);
      requestAnimationFrame(() => focusFirstInvalidField(dialogRef.current));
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
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="birthday-modal-title"
    >
      <div
        ref={swipe.backdropRef}
        aria-hidden="true"
        onClick={onClose}
        className={`${backdropClass} absolute inset-0 bg-[var(--bg-scrim)]`}
      />
      <div
        ref={swipe.panelRef}
        data-testid="birthday-modal-sheet"
        className={`${panelClass} relative z-10 flex max-h-[min(92dvh,calc(var(--app-vvh,100dvh)-0.75rem))] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--modal-shadow)] sm:rounded-[28px]`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle indicator */}
        <div
          {...swipe.handleProps}
          data-testid="birthday-modal-drag-handle"
          aria-hidden="true"
          className="flex shrink-0 cursor-grab touch-none justify-center pt-2.5 pb-0.5 active:cursor-grabbing sm:hidden"
        >
          <span className="h-1 w-9 rounded-full bg-[var(--border-strong)]" />
        </div>

        <div
          {...swipe.handleProps}
          className="flex shrink-0 touch-none items-start justify-between gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-5 pb-3 pt-2.5 sm:px-6 sm:pb-3.5 sm:pt-5"
        >
          <div className="min-w-0">
            <h2
              id="birthday-modal-title"
              className="font-display text-[19px] font-extrabold tracking-[-0.015em] text-[var(--text-ink)] sm:text-xl"
            >
              {editingBirthday ? 'Edit BS Birthday' : 'Add BS Birthday'}
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
              Exact Bikram Sambat month lengths (1970–2100 BS)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {confirmDiscard && (
          <div
            role="alert"
            data-testid="unsaved-changes-banner"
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
                data-testid="confirm-discard-changes"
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

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
          noValidate
        >
          <div
            {...swipe.bodyProps}
            onFocusCapture={(e) => scrollFocusedFieldIntoView(e.target)}
            className="flex-1 space-y-4 overflow-y-auto overscroll-contain bg-[var(--bg-elevated)] px-5 py-4 sm:px-6"
          >
            <div>
              <label htmlFor="bday-name" className="block text-sm font-semibold text-[var(--text-ink)]">
                Person&apos;s Name
              </label>
              <input
                id="bday-name"
                type="text"
                required
                aria-invalid={Boolean(errors.name) || undefined}
                aria-describedby={errors.name ? 'bday-name-error' : undefined}
                value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="e.g. Anisha Karki"
              className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3.5 text-sm text-[var(--text-ink)] placeholder:text-[var(--text-faint)] transition-colors focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:ring-2 focus:ring-[var(--accent)]/15 focus:outline-none"
            />
            {errors.name && (
              <p id="bday-name-error" role="alert" className="mt-1 text-xs font-semibold text-[var(--danger-ink)]">
                {errors.name}
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] px-3.5 py-2.5">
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
                triggerHapticSelection();
                setKnowBirthYear((prev) => !prev);
                setErrors((prev) => ({ ...prev, bsBirthYear: undefined, bsDay: undefined }));
              }}
              className="toggle-track relative inline-flex shrink-0 items-center rounded-full"
            >
              <span aria-hidden="true" className="toggle-thumb inline-block rounded-full" />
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
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  aria-invalid={Boolean(errors.bsBirthYear) || undefined}
                  aria-describedby={errors.bsBirthYear ? 'bday-year-error' : undefined}
                  value={bsBirthYear}
                  onChange={(e) => {
                    setBsBirthYear(e.target.value.replace(/\D/g, '').slice(0, 4));
                    if (errors.bsBirthYear || errors.bsDay) {
                      setErrors((prev) => ({ ...prev, bsBirthYear: undefined, bsDay: undefined }));
                    }
                  }}
                  className="tabular-nums mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3.5 text-sm text-[var(--text-ink)] transition-colors focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:ring-2 focus:ring-[var(--accent)]/15 focus:outline-none"
                />
                {errors.bsBirthYear && (
                  <p id="bday-year-error" role="alert" className="mt-1 text-xs font-semibold text-[var(--danger-ink)]">
                    {errors.bsBirthYear}
                  </p>
                )}
              </div>
            )}

            <div>
              <label htmlFor="bday-month" className="block text-sm font-semibold text-[var(--text-ink)]">
                BS Month
              </label>
              <PickerSelectButton
                id="bday-month"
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
              <label htmlFor="bday-day" className="block text-sm font-semibold text-[var(--text-ink)]">
                BS Day (1–{maxDaysInBirthMonth})
              </label>
              <input
                id="bday-day"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={2}
                aria-invalid={Boolean(errors.bsDay) || undefined}
                aria-describedby={errors.bsDay ? 'bday-day-error' : undefined}
                value={bsDay}
                onChange={(e) => {
                  setBsDay(e.target.value.replace(/\D/g, '').slice(0, 2));
                  if (errors.bsDay) setErrors((prev) => ({ ...prev, bsDay: undefined }));
                }}
                className="tabular-nums mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3.5 text-sm text-[var(--text-ink)] transition-colors focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:ring-2 focus:ring-[var(--accent)]/15 focus:outline-none"
              />
              {errors.bsDay && (
                <p id="bday-day-error" role="alert" className="mt-1 text-xs font-semibold text-[var(--danger-ink)]">
                  {errors.bsDay}
                </p>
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
                <div className="mt-1 flex items-center gap-1.5 font-semibold text-[var(--warning-ink)]">
                  <p>
                    Note: {getBsMonthName(bsMonth, 'en')} {previewInfo.upcoming.nextBs.year} BS
                    only has {previewInfo.upcoming.nextBs.day} days, so celebration adjusts
                    automatically to day {previewInfo.upcoming.nextBs.day}.
                  </p>
                  <BsClampingHelpButton />
                </div>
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
                className="tabular-nums mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3.5 text-sm text-[var(--text-ink)] placeholder:text-[var(--text-faint)] transition-colors focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:ring-2 focus:ring-[var(--accent)]/15 focus:outline-none"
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
                className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3.5 text-sm text-[var(--text-ink)] placeholder:text-[var(--text-faint)] transition-colors focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:ring-2 focus:ring-[var(--accent)]/15 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] px-3.5 py-2.5">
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
                  className="pressable inline-flex min-h-[40px] items-center rounded-full px-3.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--danger-ink)]"
                >
                  Remove
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="pressable inline-flex min-h-[40px] items-center gap-1 rounded-full bg-[var(--bg-elevated)] px-3.5 text-xs font-semibold text-[var(--accent-ink)] ring-1 ring-[var(--border-hairline)]"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{customPhotoDataUrl ? 'Change' : 'Choose'}</span>
              </button>
            </div>
          </div>
          {photoError && (
            <p role="alert" className="text-xs font-semibold text-[var(--danger-ink)]">{photoError}</p>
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
              className="mt-1.5 h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3.5 text-sm text-[var(--text-ink)] placeholder:text-[var(--text-faint)] transition-colors focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:ring-2 focus:ring-[var(--accent)]/15 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="bday-lead" className="block text-sm font-semibold text-[var(--text-ink)]">
              Reminder Lead Time (8:00 AM NPT)
            </label>
            <PickerSelectButton
              id="bday-lead"
              valueLabel={selectedLeadLabel}
              expanded={activePicker === 'lead'}
              onClick={() => {
                triggerHapticSelection();
                setActivePicker('lead');
              }}
              className="mt-1.5 h-11 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3.5 text-sm text-[var(--text-ink)]"
            />
          </div>

          {/* Deliberate destructive zone when editing */}
          {editingBirthday && onDelete && (
            <div className="border-t border-[var(--border-hairline)] pt-3">
              {confirmingDelete ? (
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--danger-soft)] px-3.5 py-2.5">
                  <p className="text-[12px] font-semibold text-[var(--danger-ink)]">
                    Delete {editingBirthday.name}?
                  </p>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="modal-confirm-delete-birthday"
                      onClick={() => {
                        triggerHapticConfirm();
                        onDelete(editingBirthday);
                        onClose();
                      }}
                      className="pressable inline-flex h-8 items-center rounded-full bg-[var(--danger)] px-3 text-[12px] font-bold text-[var(--danger-contrast)]"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(false)}
                      className="pressable inline-flex h-8 items-center rounded-full bg-[var(--bg-elevated)] px-3 text-[12px] font-semibold text-[var(--text-muted)]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="modal-delete-birthday"
                  onClick={() => {
                    triggerHapticLight();
                    setConfirmingDelete(true);
                  }}
                  className="pressable inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold text-[var(--danger-ink)] hover:bg-[var(--danger-soft)]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Delete birthday</span>
                </button>
              )}
            </div>
          )}
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-5 py-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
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
              {editingBirthday ? 'Save Changes' : 'Save Birthday'}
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
