import { ChevronDown, ImagePlus, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { focusFirstInvalidField } from '../utils/accessibility';
import { triggerHapticError, triggerHapticSelection } from '../utils/haptics';
import { scrollFocusedFieldIntoView, useOverlayPresence } from '../utils/motion';
import type { BsDate, CustomReminder, EventCategory, ReminderRepeat } from '../types/calendar';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  BS_MONTHS,
  adToBs,
  bsToAd,
  daysInBsMonth,
  formatAdDateFull,
  formatAdIso,
  formatBsDateFull,
  isValidBsYear,
} from '../utils/bsCalendar';
import { compressLocalEventPhoto } from '../utils/eventMedia';
import {
  EVENT_CATEGORIES,
  REMINDER_ADVANCE_PRESETS,
  REMINDER_REPEAT_OPTIONS,
  hasDuplicateReminder,
} from '../utils/reminders';
import { PickerSelectButton, PickerSheet, type PickerOption, type PickerSheetLayout } from './PickerSheet';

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
  const [dateSystem, setDateSystem] = useState<'bs' | 'ad'>('bs');
  const [bsYear, setBsYear] = useState(String(defaultBsDate.year));
  const [bsMonth, setBsMonth] = useState(defaultBsDate.month);
  const [bsDay, setBsDay] = useState(String(defaultBsDate.day));
  const [adIsoInput, setAdIsoInput] = useState('');

  const [time, setTime] = useState('08:00');
  const [advanceMode, setAdvanceMode] = useState<'0' | '1' | '7' | 'custom'>('0');
  const [customAdvanceDays, setCustomAdvanceDays] = useState('2');
  const [repeat, setRepeat] = useState<ReminderRepeat>('none');

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [note, setNote] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState<EventCategory>('general');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<'title' | 'year' | 'day' | 'ad' | null>(null);
  const [activePicker, setActivePicker] = useState<'month' | 'repeat' | 'category' | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { present, backdropClass, panelClass, dialogRef } = useOverlayPresence(open, onClose, 'sheet');

  useEffect(() => {
    if (!open) return;
    if (editingReminder) {
      setTitle(editingReminder.title);
      setDateSystem('bs');
      setBsYear(String(editingReminder.bsYear));
      setBsMonth(editingReminder.bsMonth);
      setBsDay(String(editingReminder.bsDay));
      try {
        const ad = bsToAd({
          year: editingReminder.bsYear,
          month: editingReminder.bsMonth,
          day: Math.min(editingReminder.bsDay, daysInBsMonth(editingReminder.bsYear, editingReminder.bsMonth)),
        });
        setAdIsoInput(formatAdIso(ad));
      } catch {
        setAdIsoInput('');
      }
      setTime(editingReminder.time ?? '08:00');
      const adv = editingReminder.advanceDays ?? 0;
      if (adv === 0 || adv === 1 || adv === 7) {
        setAdvanceMode(String(adv) as '0' | '1' | '7');
      } else {
        setAdvanceMode('custom');
        setCustomAdvanceDays(String(adv));
      }
      setRepeat(editingReminder.repeat ?? 'none');

      const hasExtraDetails = Boolean(
        editingReminder.note ||
          editingReminder.location ||
          editingReminder.contactName ||
          editingReminder.contactPhone ||
          editingReminder.photoDataUrl ||
          (editingReminder.category && editingReminder.category !== 'general'),
      );
      setDetailsOpen(hasExtraDetails);
      setNote(editingReminder.note ?? '');
      setLocation(editingReminder.location ?? '');
      setCategory(editingReminder.category ?? 'general');
      setContactName(editingReminder.contactName ?? '');
      setContactPhone(editingReminder.contactPhone ?? '');
      setPhotoDataUrl(editingReminder.photoDataUrl);
    } else {
      const seed = initialBsDate ?? defaultBsDate;
      setTitle('');
      setDateSystem('bs');
      setBsYear(String(seed.year));
      setBsMonth(seed.month);
      setBsDay(String(seed.day));
      try {
        setAdIsoInput(formatAdIso(bsToAd(seed)));
      } catch {
        setAdIsoInput('');
      }
      setTime('08:00');
      setAdvanceMode('0');
      setCustomAdvanceDays('2');
      setRepeat('none');
      setDetailsOpen(false);
      setNote('');
      setLocation('');
      setCategory('general');
      setContactName('');
      setContactPhone('');
      setPhotoDataUrl(undefined);
    }
    setError(null);
    setErrorField(null);
    setActivePicker(null);
  }, [open, editingReminder, initialBsDate, defaultBsDate]);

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

  const syncAdPreviewFromBs = (yStr: string, m: number, dStr: string) => {
    const y = /^\d{4}$/.test(yStr.trim()) ? Number(yStr.trim()) : NaN;
    const d = /^\d{1,2}$/.test(dStr.trim()) ? Number(dStr.trim()) : NaN;
    if (isValidBsYear(y) && m >= 1 && m <= 12 && Number.isInteger(d) && d >= 1) {
      const clamped = Math.min(d, daysInBsMonth(y, m));
      try {
        setAdIsoInput(formatAdIso(bsToAd({ year: y, month: m, day: clamped })));
      } catch {
        // Ignore out of bounds
      }
    }
  };

  const handleAdInputChange = (iso: string) => {
    setAdIsoInput(iso);
    setError(null);
    setErrorField(null);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!match) return;
    try {
      const converted = adToBs({
        year: Number(match[1]),
        month: Number(match[2]),
        day: Number(match[3]),
      });
      setBsYear(String(converted.year));
      setBsMonth(converted.month);
      setBsDay(String(converted.day));
    } catch {
      triggerHapticError();
      setErrorField('ad');
      setError('Selected Gregorian date is outside the supported 1970–2100 BS range.');
    }
  };

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    setError(null);
    try {
      const compressed = await compressLocalEventPhoto(file);
      setPhotoDataUrl(compressed);
    } catch (err) {
      triggerHapticError();
      setError(err instanceof Error ? err.message : 'Unable to process selected photo.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const selectedBsMonthLabel = useMemo(
    () => BS_MONTHS.find((m) => m.index === bsMonth)?.en ?? '',
    [bsMonth],
  );
  const selectedRepeatLabel = useMemo(
    () => REMINDER_REPEAT_OPTIONS.find((opt) => opt.value === repeat)?.label ?? '',
    [repeat],
  );
  const selectedCategoryLabel = useMemo(
    () => EVENT_CATEGORIES.find((c) => c.id === category)?.label ?? '',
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
          const nextM = Number(val);
          triggerHapticSelection();
          setBsMonth(nextM);
          syncAdPreviewFromBs(bsYear, nextM, bsDay);
          setError(null);
          setErrorField(null);
        },
      };
    }
    if (activePicker === 'repeat') {
      return {
        title: 'Repeat Schedule',
        layout: 'list',
        options: REMINDER_REPEAT_OPTIONS.map((opt) => ({
          value: opt.value,
          label: opt.label,
        })),
        selectedValue: repeat,
        onSelect: (val) => {
          triggerHapticSelection();
          setRepeat(String(val) as ReminderRepeat);
        },
      };
    }
    if (activePicker === 'category') {
      return {
        title: 'Event Category',
        layout: 'list',
        options: EVENT_CATEGORIES.map((c) => ({
          value: c.id,
          label: c.label,
        })),
        selectedValue: category,
        onSelect: (val) => {
          triggerHapticSelection();
          setCategory(String(val) as EventCategory);
        },
      };
    }
    return null;
  }, [activePicker, bsMonth, bsYear, bsDay, repeat, category]);

  const lastPickerConfigRef = useRef<typeof pickerConfig>(null);
  if (pickerConfig) {
    lastPickerConfigRef.current = pickerConfig;
  }
  const latchedPickerConfig = pickerConfig ?? lastPickerConfigRef.current;

  if (!present) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      triggerHapticError();
      setErrorField('title');
      setError('Please enter a reminder or event title.');
      requestAnimationFrame(() => focusFirstInvalidField(dialogRef.current));
      return;
    }
    if (!isValidBsYear(parsedYear)) {
      triggerHapticError();
      setErrorField(dateSystem === 'ad' ? 'ad' : 'year');
      setError(`Year must be between ${BS_MIN_YEAR} and ${BS_MAX_YEAR} BS.`);
      requestAnimationFrame(() => focusFirstInvalidField(dialogRef.current));
      return;
    }
    if (!Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > maxDays) {
      triggerHapticError();
      setErrorField(dateSystem === 'ad' ? 'ad' : 'day');
      setError(`Enter a valid day between 1 and ${maxDays} for this month.`);
      requestAnimationFrame(() => focusFirstInvalidField(dialogRef.current));
      return;
    }

    const advanceDays =
      advanceMode === 'custom'
        ? Math.max(0, Math.min(60, Math.trunc(Number(customAdvanceDays) || 0)))
        : Number(advanceMode);

    if (
      hasDuplicateReminder(
        existingReminders,
        trimmedTitle,
        { year: parsedYear, month: bsMonth, day: parsedDay },
        editingReminder?.id,
      )
    ) {
      triggerHapticError();
      setErrorField('title');
      setError('A reminder with this title already exists on this date.');
      requestAnimationFrame(() => focusFirstInvalidField(dialogRef.current));
      return;
    }

    onSave(
      {
        title: trimmedTitle,
        bsYear: parsedYear,
        bsMonth,
        bsDay: parsedDay,
        time: time && /^\d{2}:\d{2}$/.test(time) ? time : undefined,
        advanceDays,
        repeat,
        completedAt: editingReminder?.completedAt ?? null,
        snoozedUntil: editingReminder?.snoozedUntil ?? null,
        note: note.trim() || undefined,
        location: location.trim() || undefined,
        category,
        contactName: contactName.trim() || undefined,
        contactPhone: contactPhone.trim() || undefined,
        photoDataUrl,
      },
      editingReminder?.id,
    );
    onClose();
  };

  return (
    <div
      ref={dialogRef}
      className={`${backdropClass} fixed inset-0 z-50 flex items-end justify-center bg-[var(--bg-scrim)] p-0 sm:items-center sm:p-4`}
      role="dialog"
      aria-modal="true"
      aria-label={editingReminder ? 'Edit reminder' : 'Add reminder or event'}
      onClick={onClose}
    >
      <div
        className={`${panelClass} flex max-h-[min(92dvh,calc(var(--app-vvh,100dvh)-0.75rem))] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--modal-shadow)] sm:rounded-[28px]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[var(--border-strong)] sm:hidden" aria-hidden="true" />

        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--border-hairline)] px-5 pb-3.5 pt-2.5 sm:px-6 sm:pt-5">
          <div>
            <h2 className="font-display text-lg font-extrabold tracking-tight text-[var(--text-ink)]">
              {editingReminder ? 'Edit Reminder / Event' : 'Add Smart Reminder'}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Works offline in BS or AD with Kathmandu notifications &amp; personal event notes.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reminder form"
            className="pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
          <div
            onFocusCapture={(e) => scrollFocusedFieldIntoView(e.target)}
            className="flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6"
          >
            <div>
              <label
                htmlFor="reminder-title"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-ink)]"
              >
                Title *
              </label>
              <input
                id="reminder-title"
                type="text"
                required
                aria-invalid={errorField === 'title' || undefined}
                aria-describedby={errorField === 'title' && error ? 'reminder-form-error' : undefined}
                value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setError(null);
                setErrorField(null);
              }}
              placeholder="e.g., Pay electricity bill or Doctor visit"
              maxLength={90}
              className="h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3.5 text-sm text-[var(--text-ink)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:outline-none"
            />
          </div>

          {/* BS / AD Date Mode Toggle */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-ink)]">Date *</span>
              <div
                role="group"
                aria-label="Date entry calendar system"
                className="inline-flex rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={dateSystem === 'bs'}
                  onClick={() => {
                    if (dateSystem !== 'bs') triggerHapticSelection();
                    setDateSystem('bs');
                  }}
                  className={`pressable min-h-[40px] rounded-full px-3 text-[11px] font-bold leading-none ${
                    dateSystem === 'bs'
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  BS Date
                </button>
                <button
                  type="button"
                  aria-pressed={dateSystem === 'ad'}
                  onClick={() => {
                    if (dateSystem !== 'ad') triggerHapticSelection();
                    setDateSystem('ad');
                  }}
                  className={`pressable min-h-[40px] rounded-full px-3 text-[11px] font-bold leading-none ${
                    dateSystem === 'ad'
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  AD Date
                </button>
              </div>
            </div>

            {dateSystem === 'bs' ? (
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label
                    htmlFor="reminder-year"
                    className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
                  >
                    BS Year
                  </label>
                    <input
                      id="reminder-year"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={4}
                      aria-invalid={errorField === 'year' || undefined}
                      aria-describedby={errorField === 'year' && error ? 'reminder-form-error' : undefined}
                      value={bsYear}
                      onChange={(e) => {
                        const nextY = e.target.value.replace(/\D/g, '').slice(0, 4);
                        setBsYear(nextY);
                        syncAdPreviewFromBs(nextY, bsMonth, bsDay);
                        setError(null);
                        setErrorField(null);
                      }}
                      className="tabular-nums h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reminder-month"
                      className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
                    >
                      BS Month
                    </label>
                    <PickerSelectButton
                      id="reminder-month"
                      valueLabel={selectedBsMonthLabel}
                      expanded={activePicker === 'month'}
                      onClick={() => {
                        triggerHapticSelection();
                        setActivePicker('month');
                      }}
                      className="h-11 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-2.5 text-sm text-[var(--text-ink)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reminder-day"
                      className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
                    >
                      Day (1–{maxDays})
                    </label>
                    <input
                      id="reminder-day"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={2}
                      aria-invalid={errorField === 'day' || undefined}
                      aria-describedby={errorField === 'day' && error ? 'reminder-form-error' : undefined}
                      value={bsDay}
                      onChange={(e) => {
                        const nextD = e.target.value.replace(/\D/g, '').slice(0, 2);
                        setBsDay(nextD);
                        syncAdPreviewFromBs(bsYear, bsMonth, nextD);
                        setError(null);
                        setErrorField(null);
                      }}
                      className="tabular-nums h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:outline-none"
                    />
                  </div>
                </div>
            ) : (
              <div>
                <label
                  htmlFor="reminder-ad-date"
                  className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
                >
                  Gregorian Date (1913–2044 AD)
                </label>
                <input
                  id="reminder-ad-date"
                  type="date"
                  value={adIsoInput}
                  min="1913-04-13"
                  max="2044-04-13"
                  aria-invalid={errorField === 'ad' || undefined}
                  aria-describedby={errorField === 'ad' && error ? 'reminder-form-error' : undefined}
                  onChange={(e) => handleAdInputChange(e.target.value)}
                  className="tabular-nums h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:outline-none"
                />
              </div>
            )}

            {previewAd && isValidBsYear(parsedYear) && (
              <p className="tabular-nums mt-2 rounded-2xl bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-ink)]">
                {dateSystem === 'bs'
                  ? `Gregorian: ${formatAdDateFull(previewAd)}`
                  : `Nepali BS: ${formatBsDateFull({ year: parsedYear, month: bsMonth, day: parsedDay }, 'en')} BS`}
              </p>
            )}
          </div>

          {/* Time & Repeat row */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="reminder-time"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-ink)]"
              >
                Time (NPT)
              </label>
              <input
                id="reminder-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="tabular-nums h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="reminder-repeat"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-ink)]"
              >
                Repeat
              </label>
              <PickerSelectButton
                id="reminder-repeat"
                valueLabel={selectedRepeatLabel}
                expanded={activePicker === 'repeat'}
                onClick={() => {
                  triggerHapticSelection();
                  setActivePicker('repeat');
                }}
                className="h-11 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-3 text-sm text-[var(--text-ink)]"
              />
            </div>
          </div>

          {/* Advance alert selector */}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-[var(--text-ink)]">Alert Timing</p>
            <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-[var(--bg-subtle)] p-1">
              {REMINDER_ADVANCE_PRESETS.map((preset) => {
                const active = advanceMode === String(preset.value);
                return (
                  <button
                    key={preset.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      triggerHapticSelection();
                      setAdvanceMode(String(preset.value) as '0' | '1' | '7');
                    }}
                    className={`pressable min-h-[40px] rounded-xl px-1.5 py-2 text-[11px] font-semibold leading-tight ${
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {preset.value === 0 ? 'On date' : preset.value === 1 ? '1d before' : '1w before'}
                  </button>
                );
              })}
              <button
                type="button"
                aria-pressed={advanceMode === 'custom'}
                onClick={() => {
                  triggerHapticSelection();
                  setAdvanceMode('custom');
                }}
                className={`pressable min-h-[40px] rounded-xl px-1.5 py-2 text-[11px] font-semibold leading-tight ${
                  advanceMode === 'custom'
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Custom
              </button>
            </div>

            {advanceMode === 'custom' && (
              <div className="mt-2 flex items-center gap-2">
                <label htmlFor="reminder-custom-days" className="text-xs text-[var(--text-muted)]">
                  Notify days before:
                </label>
                <input
                  id="reminder-custom-days"
                  type="number"
                  min={1}
                  max={60}
                  value={customAdvanceDays}
                  onChange={(e) => setCustomAdvanceDays(e.target.value)}
                  className="tabular-nums h-9 w-20 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-2.5 text-sm text-[var(--text-ink)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Expandable Personal Event Notes (Location, Category, Contact, Photo) */}
          <div className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)]">
            <button
              type="button"
              aria-expanded={detailsOpen}
              onClick={() => {
                triggerHapticSelection();
                setDetailsOpen((prev) => !prev);
              }}
              className="pressable flex w-full items-center justify-between px-3.5 py-3 text-left text-xs font-bold text-[var(--accent-ink)]"
            >
              <span>Event Details, Contact &amp; Photo (optional)</span>
              <ChevronDown
                aria-hidden="true"
                className={`h-4 w-4 transition-transform duration-200 ${detailsOpen ? 'rotate-180' : ''}`}
              />
            </button>

            <div
              className="accordion-grid"
              data-open={detailsOpen ? 'true' : 'false'}
              aria-hidden={!detailsOpen || undefined}
              inert={!detailsOpen || undefined}
            >
              <div className="accordion-inner">
                <div className="space-y-3 border-t border-[var(--border-hairline)] px-3.5 pb-3.5 pt-3">
                <div>
                  <label
                    htmlFor="reminder-category"
                    className="mb-1 block text-xs font-semibold text-[var(--text-ink)]"
                  >
                    Category
                  </label>
                  <PickerSelectButton
                    id="reminder-category"
                    valueLabel={selectedCategoryLabel}
                    expanded={activePicker === 'category'}
                    onClick={() => {
                      triggerHapticSelection();
                      setActivePicker('category');
                    }}
                    className="h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-ink)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reminder-note"
                    className="mb-1 block text-xs font-semibold text-[var(--text-ink)]"
                  >
                    Notes / Description
                  </label>
                  <textarea
                    id="reminder-note"
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Agenda, gift ideas, or checklist..."
                    maxLength={400}
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-2.5 text-xs text-[var(--text-ink)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reminder-location"
                    className="mb-1 block text-xs font-semibold text-[var(--text-ink)]"
                  >
                    Location
                  </label>
                  <input
                    id="reminder-location"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g., Patan Durbar Square or Home"
                    maxLength={100}
                    className="h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-ink)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="reminder-contact-name"
                      className="mb-1 block text-xs font-semibold text-[var(--text-ink)]"
                    >
                      Contact Name
                    </label>
                    <input
                      id="reminder-contact-name"
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Optional"
                      maxLength={60}
                      className="h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-ink)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reminder-contact-phone"
                      className="mb-1 block text-xs font-semibold text-[var(--text-ink)]"
                    >
                      Phone Number
                    </label>
                    <input
                      id="reminder-contact-phone"
                      type="tel"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="98XXXXXXXX"
                      maxLength={24}
                      className="tabular-nums h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-ink)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <span className="mb-1 block text-xs font-semibold text-[var(--text-ink)]">
                    Local Event Photo
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handlePhotoChange(e)}
                    className="hidden"
                  />
                  {photoDataUrl ? (
                    <div className="flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2">
                      <img
                        src={photoDataUrl}
                        alt="Attached event thumbnail"
                        className="h-14 w-14 shrink-0 rounded-lg object-cover"
                      />
                      <div className="flex flex-1 items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[var(--text-muted)]">
                          Compressed offline copy
                        </span>
                        <button
                          type="button"
                          onClick={() => setPhotoDataUrl(undefined)}
                          className="pressable inline-flex min-h-[40px] items-center gap-1 rounded-full bg-[var(--danger-soft)] px-3.5 text-xs font-semibold text-[var(--danger-ink)]"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={photoBusy}
                      onClick={() => fileInputRef.current?.click()}
                      className="pressable disabled-control inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--accent-ink)]"
                    >
                      <ImagePlus className="h-4 w-4" aria-hidden="true" />
                      <span>{photoBusy ? 'Compressing...' : 'Attach photo from device'}</span>
                    </button>
                  )}
                </div>
              </div>
              </div>
            </div>
          </div>

          {error && (
            <p
              id="reminder-form-error"
              role="alert"
              className="rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--danger-ink)]"
            >
              {error}
            </p>
          )}
          </div>

          <div className="flex shrink-0 items-center gap-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
            <button
              type="button"
              onClick={onClose}
              className="pressable h-11 flex-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] text-sm font-semibold text-[var(--text-ink)]"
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
