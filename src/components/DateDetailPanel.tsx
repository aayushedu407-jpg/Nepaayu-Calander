import { Cake, CalendarPlus, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import type {
  BsDate,
  CalendarCellData,
  DayOffClassification,
  DigitScript,
  Holiday,
  UpcomingBirthday,
} from '../types/calendar';
import {
  WEEKDAYS,
  formatAdDateFull,
  formatBsDateFull,
  getBsMonthName,
} from '../utils/bsCalendar';
import { formatCountdownLabel, getReminderLeadLabel } from '../utils/birthdays';
import { getHolidayCategoryLabel, isPersonalHoliday, isRegionalLikeHoliday } from '../utils/holidayRules';

interface DateDetailPanelProps {
  cell: CalendarCellData;
  status: DayOffClassification;
  digitScript: DigitScript;
  onAddBirthday: (bs: BsDate) => void;
  onEditBirthday: (birthday: UpcomingBirthday) => void;
  onDeleteBirthday: (birthday: UpcomingBirthday) => void;
  onExportBirthdayIcs: (birthday: UpcomingBirthday) => void;
  onAddHoliday: (bs: BsDate) => void;
  onEditHoliday: (holiday: Holiday) => void;
  onDeleteHoliday: (holiday: Holiday) => void;
  onClose?: () => void;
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
  digitScript,
  onAddBirthday,
  onEditBirthday,
  onDeleteBirthday,
  onExportBirthdayIcs,
  onAddHoliday,
  onEditHoliday,
  onDeleteHoliday,
  onClose,
}: DateDetailPanelProps) {
  const weekday = WEEKDAYS[cell.weekdayIndex];
  const headingColor =
    status.isNationalHoliday || status.isSaturdayOff
      ? 'text-[var(--holiday)]'
      : status.isSundayGovOff
        ? 'text-[var(--weekly-sun)]'
        : 'text-[var(--text-ink)]';

  return (
    <aside
      aria-label={`Details for ${formatBsDateFull(cell.bs, 'en')}`}
      className="botanical-card animate-fade-slide rounded-[26px] p-5 sm:p-6"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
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
                  className={`font-extrabold ${
                    status.accentKind === 'weekly-sun'
                      ? 'text-[var(--weekly-sun)]'
                      : status.accentKind === 'regional'
                        ? 'text-[var(--regional)]'
                        : status.accentKind === 'personal'
                          ? 'text-[var(--personal)]'
                          : 'text-[var(--holiday)]'
                  }`}
                >
                  {status.shortLabel}
                </span>
              </>
            )}
          </div>
          <h2
            className={`tabular-nums font-display mt-1 text-2xl font-extrabold tracking-tight ${headingColor}`}
          >
            {formatBsDateFull(cell.bs, digitScript)}
          </h2>
          <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)] sm:text-sm">
            {formatAdDateFull(cell.ad)}
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>
              {digitScript === 'ne'
                ? `${formatBsDateFull(cell.bs, 'en')} BS`
                : formatBsDateFull(cell.bs, 'ne')}
            </span>
          </p>
          {status.reasonText && (
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {status.reasonText}
            </p>
          )}
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close date details"
            className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Holidays & Events */}
      <div className="pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold tracking-wide text-[var(--text-muted)]">
            Holidays &amp; Observances
          </h3>
          <button
            type="button"
            onClick={() => onAddHoliday(cell.bs)}
            className="pressable inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-ink)] hover:opacity-90"
          >
            <Plus className="h-3 w-3" />
            <span>Add</span>
          </button>
        </div>

        {cell.holidays.length === 0 ? (
          <p className="mt-2.5 rounded-2xl bg-[var(--bg-surface-alt)] px-3.5 py-3 text-xs text-[var(--text-muted)]">
            No listed holidays on this date.
          </p>
        ) : (
          <ul className="mt-2.5 space-y-2.5">
            {cell.holidays.map((holiday) => {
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

              return (
                <li key={holiday.id} className={`rounded-2xl p-3.5 ${cardBg}`}>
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
                      {holiday.titleNe && (
                        <p className="mt-0.5 text-xs font-medium text-[var(--text-ink)]/80">
                          {holiday.titleNe}
                        </p>
                      )}
                      <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                        {getHolidayCategoryLabel(holiday)}
                        {holiday.isCustom ? ' · User-created' : ''}
                        {holiday.isProjected ? ' · Fixed annual' : ''}
                      </p>
                      {holiday.description && (
                        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-ink)]/80">
                          {holiday.description}
                        </p>
                      )}
                    </div>

                    {holiday.isCustom && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditHoliday(holiday)}
                          aria-label={`Edit holiday ${holiday.titleEn}`}
                          className="pressable flex h-7 w-7 items-center justify-center rounded-full bg-[var(--bg-surface)]/80 text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteHoliday(holiday)}
                          aria-label={`Delete holiday ${holiday.titleEn}`}
                          className="pressable flex h-7 w-7 items-center justify-center rounded-full bg-[var(--bg-surface)]/80 text-[var(--text-muted)] hover:text-[var(--holiday)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Birthdays on this date */}
      <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold tracking-wide text-[var(--text-muted)]">
            BS Birthdays
          </h3>
          <button
            type="button"
            onClick={() => onAddBirthday(cell.bs)}
            className="pressable inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-3 w-3" />
            <span>Add</span>
          </button>
        </div>

        {cell.birthdays.length === 0 ? (
          <p className="mt-2.5 rounded-2xl bg-[var(--bg-surface-alt)] px-3.5 py-3 text-xs text-[var(--text-muted)]">
            No saved birthdays on this BS date.
          </p>
        ) : (
          <ul className="mt-2.5 space-y-2.5">
            {cell.birthdays.map((b, idx) => {
              const ageInViewedYear = Math.max(0, cell.bs.year - b.bsBirthYear);
              const isClampedInCell = b.bsDay !== cell.bs.day;
              const bgClass =
                idx % 2 === 0 ? 'bg-[var(--weekly-sun-soft)]' : 'bg-[var(--personal-soft)]';
              return (
                <li key={b.id} className={`rounded-2xl p-3.5 ${bgClass}`}>
                  <div className="flex items-start gap-3">
                    <span className="font-display flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] text-xs font-extrabold text-[var(--accent-ink)]">
                      {getInitials(b.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Cake className="h-3.5 w-3.5 shrink-0 text-[var(--accent-ink)]" strokeWidth={2} />
                        <p className="truncate text-sm font-bold text-[var(--text-ink)]">
                          {b.name}
                        </p>
                      </div>
                      <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                        Born {b.bsDay} {getBsMonthName(b.bsMonth, 'en')} {b.bsBirthYear} BS
                        {ageInViewedYear > 0 && ` · Turns ${ageInViewedYear}`}
                      </p>
                      {isClampedInCell && (
                        <p className="mt-1 text-[11px] font-semibold text-[var(--holiday)]">
                          Adjusted from day {b.bsDay} ({cell.bs.day} days in {cell.bs.year} BS)
                        </p>
                      )}
                      {b.note && (
                        <p className="mt-1 text-xs text-[var(--text-ink)]/80">{b.note}</p>
                      )}
                      <p className="mt-1 text-[11px] font-medium text-[var(--accent-ink)]">
                        {formatCountdownLabel(b.daysUntil)} · {getReminderLeadLabel(b.remindDaysBefore)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-2 pl-12">
                    <button
                      type="button"
                      onClick={() => onExportBirthdayIcs(b)}
                      className="pressable inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-ink)]"
                    >
                      <CalendarPlus className="h-3 w-3 text-[var(--accent-ink)]" />
                      <span>.ics</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditBirthday(b)}
                      className="pressable inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[var(--bg-surface)]/80 px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteBirthday(b)}
                      className="pressable inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[var(--bg-surface)]/80 px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--holiday)]"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Delete</span>
                    </button>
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
