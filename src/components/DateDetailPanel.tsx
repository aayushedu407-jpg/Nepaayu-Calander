import { Bell, Cake, ChevronDown, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import type {
  BsDate,
  CalendarCellData,
  CustomReminder,
  DayOffClassification,
  DigitScript,
  Holiday,
  UpcomingBirthday,
  UpcomingReminder,
} from '../types/calendar';
import {
  WEEKDAYS,
  formatAdDateFull,
  formatBsDateFull,
  getBsMonthName,
} from '../utils/bsCalendar';
import { formatCountdownLabel } from '../utils/birthdays';
import {
  getHolidayCategoryLabel,
  isPersonalHoliday,
  isRegionalLikeHoliday,
} from '../utils/holidayRules';
import { formatReminderTime } from '../utils/reminders';

interface DateDetailPanelProps {
  cell: CalendarCellData;
  status: DayOffClassification;
  remindersForDate: UpcomingReminder[];
  digitScript: DigitScript;
  onAddBirthday: (bs: BsDate) => void;
  onEditBirthday: (birthday: UpcomingBirthday) => void;
  onDeleteBirthday: (birthday: UpcomingBirthday) => void;
  onAddReminder: (bs: BsDate) => void;
  onEditReminder: (reminder: CustomReminder) => void;
  onDeleteReminder: (reminder: CustomReminder) => void;
  onAddHoliday: (bs: BsDate) => void;
  onEditHoliday: (holiday: Holiday) => void;
  onDeleteHoliday: (holiday: Holiday) => void;
  onClose?: () => void;
  showQuickActions?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'B';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function DateDetailPanel({
  cell,
  status,
  remindersForDate,
  digitScript,
  onAddBirthday,
  onEditBirthday,
  onDeleteBirthday,
  onAddReminder,
  onEditReminder,
  onDeleteReminder,
  onAddHoliday,
  onEditHoliday,
  onDeleteHoliday,
  onClose,
  showQuickActions = false,
}: DateDetailPanelProps) {
  const panelId = useId();
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [expandedHolidayIds, setExpandedHolidayIds] = useState<Set<string>>(() => new Set());
  const dateKey = `${cell.bs.year}-${cell.bs.month}-${cell.bs.day}`;

  useEffect(() => {
    setExpandedHolidayIds(new Set());
    setConfirmDeleteKey(null);
  }, [dateKey]);

  const toggleHolidayExpanded = (id: string) => {
    setExpandedHolidayIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const weekday = WEEKDAYS[cell.weekdayIndex];
  const headingColor =
    status.isNationalHoliday || status.isSaturdayOff
      ? 'text-[var(--holiday)]'
      : status.isSundayGovOff
        ? 'text-[var(--weekly-sun-ink)]'
        : 'text-[var(--text-ink)]';

  return (
    <aside
      aria-label={`Details for ${formatBsDateFull(cell.bs, 'en')}`}
      className="botanical-card animate-fade-slide rounded-[24px] p-4 sm:p-5"
    >
      {/* Date header */}
      <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-3.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-[var(--text-muted)]">
            <span className={status.isDayOff ? `font-semibold ${headingColor}` : ''}>
              {digitScript === 'ne' ? `${weekday.ne} · ${weekday.en}` : weekday.en}
            </span>
            {cell.isToday && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-bold text-[var(--accent-ink)]">Today</span>
              </>
            )}
            {status.shortLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-bold ${
                    status.accentKind === 'weekly-sun'
                      ? 'text-[var(--weekly-sun-ink)]'
                      : status.accentKind === 'regional'
                        ? 'text-[var(--regional-ink)]'
                        : status.accentKind === 'personal'
                          ? 'text-[var(--personal-ink)]'
                          : 'text-[var(--holiday)]'
                  }`}
                >
                  {status.shortLabel}
                </span>
              </>
            )}
          </div>
          <h2
            className={`tabular-nums font-display mt-1 text-[22px] font-extrabold tracking-tight ${headingColor}`}
          >
            {formatBsDateFull(cell.bs, digitScript)}
          </h2>
          <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
            {formatAdDateFull(cell.ad)}
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>
              {digitScript === 'ne'
                ? `${formatBsDateFull(cell.bs, 'en')} BS`
                : formatBsDateFull(cell.bs, 'ne')}
            </span>
          </p>
          {status.reasonText && (
            <p className="mt-1 text-xs text-[var(--text-muted)]">{status.reasonText}</p>
          )}
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close date details"
            className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        )}
      </div>

      {/* Quick actions pre-filled with the selected BS date (shown inside the date-click popup) */}
      {showQuickActions && (
        <div
          role="group"
          aria-label="Add item for selected date"
          className="mt-3.5 grid grid-cols-3 gap-2"
        >
          <button
            type="button"
            onClick={() => onAddBirthday(cell.bs)}
            className="pressable flex min-h-[40px] items-center justify-center gap-1 whitespace-nowrap rounded-2xl bg-[var(--birthday-soft)] px-2 text-[11px] font-bold text-[var(--birthday-ink)] hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
            <span>Birthday</span>
          </button>
          <button
            type="button"
            onClick={() => onAddReminder(cell.bs)}
            className="pressable flex min-h-[40px] items-center justify-center gap-1 whitespace-nowrap rounded-2xl bg-[var(--accent-soft)] px-2 text-[11px] font-bold text-[var(--accent-ink)] hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
            <span>Reminder</span>
          </button>
          <button
            type="button"
            onClick={() => onAddHoliday(cell.bs)}
            className="pressable flex min-h-[40px] items-center justify-center gap-1 whitespace-nowrap rounded-2xl bg-[var(--bg-subtle)] px-2 text-[11px] font-bold text-[var(--text-ink)] hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
            <span>Holiday</span>
          </button>
        </div>
      )}

      {/* Holidays & Observances */}
      <div className="mt-4">
        <h3 className="text-xs font-bold tracking-wide text-[var(--text-muted)]">
          Holidays &amp; Observances
        </h3>

        {cell.holidays.length === 0 ? (
          <p className="mt-2 rounded-2xl bg-[var(--bg-surface-alt)] px-3.5 py-2.5 text-xs text-[var(--text-muted)]">
            No listed holidays on this date.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {cell.holidays.map((holiday) => {
              const key = `hol-${holiday.id}`;
              const confirming = confirmDeleteKey === key;
              const isNational =
                holiday.category === 'Public' && (!holiday.scope || holiday.scope === 'national');
              const isPersonal = isPersonalHoliday(holiday);
              const isRegional = isRegionalLikeHoliday(holiday);
              const cardBg = isNational
                ? 'bg-[var(--holiday-soft)]'
                : isPersonal
                  ? 'bg-[var(--personal-soft)]'
                  : isRegional
                    ? 'bg-[var(--regional-soft)]'
                    : 'bg-[var(--regional-soft)]';
              const titleInk = isNational
                ? 'text-[var(--holiday-ink)]'
                : isPersonal
                  ? 'text-[var(--personal-ink)]'
                  : 'text-[var(--regional-ink)]';

              const hasDescription = Boolean(holiday.description?.trim());
              const isExpanded = expandedHolidayIds.has(holiday.id);

              return (
                <li key={holiday.id} className={`rounded-2xl p-3.5 ${cardBg}`}>
                  {hasDescription ? (
                    <>
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={`${panelId}-holiday-desc-${holiday.id}`}
                        onClick={() => toggleHolidayExpanded(holiday.id)}
                        className="pressable flex w-full items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 rounded-xl"
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] ${titleInk}`}
                        >
                          <Sparkles className="h-4 w-4" strokeWidth={2} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block text-sm font-bold leading-snug ${titleInk}`}>
                            {holiday.titleEn}
                          </span>
                          <span className="mt-0.5 block text-[11px] font-medium text-[var(--text-muted)]">
                            {getHolidayCategoryLabel(holiday)}
                          </span>
                        </span>
                        <ChevronDown
                          aria-hidden="true"
                          className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                            isExpanded ? 'rotate-180' : 'rotate-0'
                          }`}
                          strokeWidth={2}
                        />
                      </button>

                      <div
                        id={`${panelId}-holiday-desc-${holiday.id}`}
                        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                          isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                        }`}
                      >
                        <div className="overflow-hidden">
                          <p className="pl-11 pt-2 text-xs leading-relaxed text-[var(--text-ink)]">
                            {holiday.description}
                          </p>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] ${titleInk}`}
                      >
                        <Sparkles className="h-4 w-4" strokeWidth={2} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm font-bold leading-snug ${titleInk}`}>
                          {holiday.titleEn}
                        </p>
                        <p className="mt-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                          {getHolidayCategoryLabel(holiday)}
                        </p>
                      </div>
                    </div>
                  )}

                  {holiday.isCustom && (
                    <div className="mt-2.5 flex items-center gap-1.5 pl-11">
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteKey(null);
                              onDeleteHoliday(holiday);
                            }}
                            className="pressable rounded-full bg-[var(--holiday)] px-3 py-1 text-[11px] font-bold text-white"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="pressable rounded-full bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-semibold text-[var(--text-muted)]"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditHoliday(holiday)}
                            aria-label={`Edit holiday ${holiday.titleEn}`}
                            className="pressable inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
                          >
                            <Pencil className="h-3 w-3" strokeWidth={2} />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(key)}
                            aria-label={`Delete holiday ${holiday.titleEn}`}
                            className="pressable inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--holiday)]"
                          >
                            <Trash2 className="h-3 w-3" strokeWidth={2} />
                            <span>Delete</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Birthdays on this date */}
      <div className="mt-4 border-t border-[var(--border-hairline)] pt-4">
        <h3 className="text-xs font-bold tracking-wide text-[var(--text-muted)]">
          Birthdays
        </h3>

        {cell.birthdays.length === 0 ? (
          <p className="mt-2 rounded-2xl bg-[var(--bg-surface-alt)] px-3.5 py-2.5 text-xs text-[var(--text-muted)]">
            No saved birthdays on this BS date.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {cell.birthdays.map((b) => {
              const key = `bday-${b.id}`;
              const confirming = confirmDeleteKey === key;
              const ageInViewedYear = Math.max(0, cell.bs.year - b.bsBirthYear);
              const isClampedInCell = b.bsDay !== cell.bs.day;
              return (
                <li key={b.id} className="rounded-2xl bg-[var(--birthday-soft)] p-3.5">
                  <div className="flex items-start gap-3">
                    <span className="font-display flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] text-xs font-extrabold text-[var(--birthday-ink)]">
                      {getInitials(b.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[var(--text-ink)]">
                        {b.name}
                      </p>
                      <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                        {b.bsDay} {getBsMonthName(b.bsMonth, 'en')} {b.bsBirthYear} BS
                        {ageInViewedYear > 0 && ` · Turns ${ageInViewedYear}`}
                        {` · ${formatCountdownLabel(b.daysUntil)}`}
                      </p>
                      {isClampedInCell && (
                        <p className="mt-1 text-[11px] font-semibold text-[var(--holiday)]">
                          Adjusted from day {b.bsDay} ({cell.bs.day} days in {cell.bs.year} BS)
                        </p>
                      )}
                      {b.note && (
                        <p className="mt-1 line-clamp-2 text-xs text-[var(--text-ink)]">
                          {b.note}
                        </p>
                      )}
                    </div>
                    <Cake
                      aria-hidden="true"
                      className="mt-1 h-4 w-4 shrink-0 text-[var(--birthday)]"
                      strokeWidth={1.9}
                    />
                  </div>

                  <div className="mt-2.5 flex items-center gap-1.5 pl-12">
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteKey(null);
                            onDeleteBirthday(b);
                          }}
                          className="pressable rounded-full bg-[var(--holiday)] px-3 py-1 text-[11px] font-bold text-white"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          className="pressable rounded-full bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-semibold text-[var(--text-muted)]"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onEditBirthday(b)}
                          className="pressable inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
                        >
                          <Pencil className="h-3 w-3" strokeWidth={2} />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(key)}
                          className="pressable inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--holiday)]"
                        >
                          <Trash2 className="h-3 w-3" strokeWidth={2} />
                          <span>Delete</span>
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Custom reminders on this date */}
      <div className="mt-4 border-t border-[var(--border-hairline)] pt-4">
        <h3 className="text-xs font-bold tracking-wide text-[var(--text-muted)]">
          Reminders
        </h3>

        {remindersForDate.length === 0 ? (
          <p className="mt-2 rounded-2xl bg-[var(--bg-surface-alt)] px-3.5 py-2.5 text-xs text-[var(--text-muted)]">
            No custom reminders on this date.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {remindersForDate.map((rem) => {
              const key = `rem-${rem.id}`;
              const confirming = confirmDeleteKey === key;
              const timeLabel = formatReminderTime(rem.time);
              return (
                <li key={rem.id} className="rounded-2xl bg-[var(--bg-surface-alt)] p-3.5">
                  <div className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]">
                      <Bell className="h-4 w-4" strokeWidth={2} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[var(--text-ink)]">
                        {rem.title}
                      </p>
                      <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                        {timeLabel ? `${timeLabel} · ` : ''}
                        {rem.daysUntil === 0
                          ? 'Today'
                          : rem.daysUntil === 1
                            ? 'Tomorrow'
                            : rem.daysUntil > 1
                              ? `In ${rem.daysUntil} days`
                              : `${Math.abs(rem.daysUntil)}d ago`}
                      </p>
                      {rem.note && (
                        <p className="mt-1 line-clamp-2 text-xs text-[var(--text-ink)]">
                          {rem.note}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center gap-1.5 pl-11">
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteKey(null);
                            onDeleteReminder(rem);
                          }}
                          className="pressable rounded-full bg-[var(--holiday)] px-3 py-1 text-[11px] font-bold text-white"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          className="pressable rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-[11px] font-semibold text-[var(--text-muted)]"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onEditReminder(rem)}
                          aria-label={`Edit reminder ${rem.title}`}
                          className="pressable inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
                        >
                          <Pencil className="h-3 w-3" strokeWidth={2} />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(key)}
                          aria-label={`Delete reminder ${rem.title}`}
                          className="pressable inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--holiday)]"
                        >
                          <Trash2 className="h-3 w-3" strokeWidth={2} />
                          <span>Delete</span>
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
