import { Cake, CalendarPlus, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import type { BsDate, CalendarCellData, DigitScript, Holiday, UpcomingBirthday } from '../types/calendar';
import {
  WEEKDAYS,
  formatAdDateFull,
  formatBsDateFull,
  getBsMonthName,
} from '../utils/bsCalendar';
import { formatCountdownLabel, getReminderLeadLabel } from '../utils/birthdays';

interface DateDetailPanelProps {
  cell: CalendarCellData;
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
  const isRedDay = cell.isSaturday || cell.isPublicHoliday;

  return (
    <aside
      aria-label={`Details for ${formatBsDateFull(cell.bs, 'en')}`}
      className="botanical-card rounded-[26px] p-5 sm:p-6"
    >
      {/* Header (echoes "Wednesday / 35 Visitors" sheet header in reference screenshot) */}
      <div className="flex items-start justify-between gap-3 border-b border-[#E9EEE4] pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-[#566450]">
            <span className={isRedDay ? 'font-semibold text-[#C82348]' : ''}>
              {digitScript === 'ne' ? `${weekday.ne} · ${weekday.en}` : weekday.en}
            </span>
            {cell.isToday && (
              <>
                <span aria-hidden="true">·</span>
                <span className="rounded-full bg-[#123104] px-2 py-0.5 text-[10px] font-bold text-white">
                  Today
                </span>
              </>
            )}
          </div>
          <h2
            className={`tabular-nums font-display mt-1.5 text-2xl font-extrabold tracking-tight ${
              isRedDay ? 'text-[#C82348]' : 'text-[#11240A]'
            }`}
          >
            {formatBsDateFull(cell.bs, digitScript)}
          </h2>
          <p className="tabular-nums mt-0.5 text-xs text-[#566450] sm:text-sm">
            {formatAdDateFull(cell.ad)}{' '}
            <span className="mx-1" aria-hidden="true">
              ·
            </span>{' '}
            <span>
              {digitScript === 'ne'
                ? `${formatBsDateFull(cell.bs, 'en')} BS`
                : `${formatBsDateFull(cell.bs, 'ne')}`}
            </span>
          </p>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close date details"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F4F7F0] text-[#566450] transition-colors hover:bg-[#E6EFE0] hover:text-[#123104]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Holidays & Events (pastel rounded cards!) */}
      <div className="pt-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#566450]">
            Holidays
          </h3>
          <button
            type="button"
            onClick={() => onAddHoliday(cell.bs)}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#F1F5EC] px-2.5 py-1 text-[11px] font-semibold text-[#123104] transition-colors hover:bg-[#E3EFDA]"
          >
            <Plus className="h-3 w-3" />
            <span>Add</span>
          </button>
        </div>

        {cell.holidays.length === 0 ? (
          <p className="mt-2.5 rounded-2xl bg-[#F8FAF6] px-3.5 py-3 text-xs text-[#566450]">
            No holidays listed for this date.
          </p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {cell.holidays.map((holiday) => {
              const isPublic = holiday.category === 'Public';
              return (
                <li
                  key={holiday.id}
                  className={`rounded-2xl p-3.5 ${
                    isPublic ? 'bg-[#FDECF0]/90' : 'bg-[#F3E8FA]/80'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        isPublic
                          ? 'bg-white text-[#C82348]'
                          : 'bg-white text-[#6B348A]'
                      }`}
                    >
                      <Sparkles className="h-4 w-4" strokeWidth={2} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-bold leading-snug ${
                          isPublic ? 'text-[#8E1633]' : 'text-[#4C2266]'
                        }`}
                      >
                        {holiday.titleEn}
                      </p>
                      {holiday.titleNe && (
                        <p className="mt-0.5 text-xs font-medium text-[#11240A]/75">
                          {holiday.titleNe}
                        </p>
                      )}
                      <p className="mt-1 text-[11px] text-[#566450]">
                        {holiday.category} Holiday
                        {holiday.isCustom ? ' · Custom' : ''}
                        {holiday.isProjected ? ' · Fixed annual' : ''}
                      </p>
                      {holiday.description && (
                        <p className="mt-1.5 text-xs leading-relaxed text-[#11240A]/75">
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
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-white/80 text-[#566450] hover:bg-white hover:text-[#123104]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteHoliday(holiday)}
                          aria-label={`Delete holiday ${holiday.titleEn}`}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-white/80 text-[#566450] hover:bg-white hover:text-[#C82348]"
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

      {/* Birthdays on this date (pastel avatar cards like screenshot right phone!) */}
      <div className="mt-5 border-t border-[#E9EEE4] pt-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#566450]">
            BS Birthdays
          </h3>
          <button
            type="button"
            onClick={() => onAddBirthday(cell.bs)}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#123104] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#1D460B]"
          >
            <Plus className="h-3 w-3" />
            <span>Add</span>
          </button>
        </div>

        {cell.birthdays.length === 0 ? (
          <p className="mt-2.5 rounded-2xl bg-[#F8FAF6] px-3.5 py-3 text-xs text-[#566450]">
            No saved birthdays on this BS date.
          </p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {cell.birthdays.map((b, idx) => {
              const ageInViewedYear = Math.max(0, cell.bs.year - b.bsBirthYear);
              const isClampedInCell = b.bsDay !== cell.bs.day;
              const palette =
                idx % 2 === 0
                  ? { bg: 'bg-[#FEF5D6]/90', badge: 'bg-white text-[#8A5C00]' }
                  : { bg: 'bg-[#E0F4F7]/90', badge: 'bg-white text-[#0E6978]' };
              return (
                <li key={b.id} className={`rounded-2xl p-3.5 ${palette.bg}`}>
                  <div className="flex items-start gap-3">
                    <span
                      className={`font-display flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-extrabold shadow-xs ${palette.badge}`}
                    >
                      {getInitials(b.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Cake className="h-3.5 w-3.5 shrink-0 text-[#123104]" strokeWidth={2} />
                        <p className="truncate text-sm font-bold text-[#11240A]">
                          {b.name}
                        </p>
                      </div>
                      <p className="tabular-nums mt-0.5 text-xs text-[#566450]">
                        Born {b.bsDay} {getBsMonthName(b.bsMonth, 'en')} {b.bsBirthYear} BS
                        {ageInViewedYear > 0 && ` · Turns ${ageInViewedYear}`}
                      </p>
                      {isClampedInCell && (
                        <p className="mt-1 text-[11px] font-semibold text-[#C82348]">
                          Adjusted from day {b.bsDay} ({cell.bs.day} days in {cell.bs.year} BS)
                        </p>
                      )}
                      {b.note && (
                        <p className="mt-1 text-xs text-[#11240A]/75">{b.note}</p>
                      )}
                      <p className="mt-1 text-[11px] font-medium text-[#123104]/80">
                        {formatCountdownLabel(b.daysUntil)} · {getReminderLeadLabel(b.remindDaysBefore)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-2 pl-[52px]">
                    <button
                      type="button"
                      onClick={() => onExportBirthdayIcs(b)}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#11240A] shadow-2xs transition-colors hover:bg-[#F4F7F0]"
                    >
                      <CalendarPlus className="h-3 w-3 text-[#123104]" />
                      <span>.ics</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditBirthday(b)}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-white/70 px-2.5 py-1 text-[11px] font-semibold text-[#566450] hover:bg-white hover:text-[#123104]"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteBirthday(b)}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-white/70 px-2.5 py-1 text-[11px] font-semibold text-[#566450] hover:bg-white hover:text-[#C82348]"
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
