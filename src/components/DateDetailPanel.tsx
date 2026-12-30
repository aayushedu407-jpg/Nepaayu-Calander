import {
  Bell,
  Cake,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  Clock,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Share2,
  Sparkles,
  Sunrise,
  Sunset,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { memo, useEffect, useId, useState } from 'react';
import type {
  BsDate,
  CalendarCellData,
  CustomReminder,
  DateDisplayMode,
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
import {
  computeTurningAge,
  formatCountdownLabel,
  formatTurningAgeLabel,
} from '../utils/birthdays';
import {
  getHolidayCategoryLabel,
  isPersonalHoliday,
  isRegionalLikeHoliday,
} from '../utils/holidayRules';
import {
  formatReminderTime,
  getEventCategoryLabel,
  getRepeatLabel,
} from '../utils/reminders';
import { resolveCachedPhotoValue } from '../utils/photoStore';
import { formatSheetDateHeader, shouldHideRepeatedTodaySummary } from '../utils/dateSheet';
import { openDialerForContact } from '../utils/contactsBridge';
import { triggerHapticConfirm, triggerHapticLight } from '../utils/haptics';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';
import { useLatchedValue, useOverlayPresence } from '../utils/motion';
import {
  formatNepalSambat,
  formatTithiSummary,
  getPanchangaForDate,
} from '../utils/panchanga';
import { BsClampingHelpButton } from './BsClampingInfoModal';
import { ContactAvatar } from './ContactAvatar';
import { MoonPhaseIcon } from './MoonPhaseIcon';
import { AayushikBrandLockup } from './NepaayuLogo';

interface DateDetailPanelProps {
  cell: CalendarCellData;
  status: DayOffClassification;
  remindersForDate: UpcomingReminder[];
  digitScript: DigitScript;
  dateDisplayMode?: DateDisplayMode;
  onAddBirthday: (bs: BsDate) => void;
  onEditBirthday: (birthday: UpcomingBirthday) => void;
  onDeleteBirthday: (birthday: UpcomingBirthday) => void;
  onOpenBirthdayProfile?: (birthday: UpcomingBirthday) => void;
  onAddReminder: (bs: BsDate) => void;
  onEditReminder: (reminder: CustomReminder) => void;
  onDeleteReminder: (reminder: CustomReminder) => void;
  onToggleReminderComplete?: (reminder: CustomReminder) => void;
  onSnoozeReminder?: (reminder: CustomReminder, minutes: number) => void;
  onAddHoliday: (bs: BsDate) => void;
  onEditHoliday: (holiday: Holiday) => void;
  onDeleteHoliday: (holiday: Holiday) => void;
  onClose?: () => void;
  onViewDailyAgenda?: () => void;
  onShareDate?: (cell: CalendarCellData, status: DayOffClassification, reminders: UpcomingReminder[]) => void;
  headingId?: string;
  highlighted?: boolean;
  showQuickActions?: boolean;
  embedded?: boolean;
  alwaysShowSummary?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'B';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const DateDetailPanel = memo(function DateDetailPanel({
  cell,
  status,
  remindersForDate,
  digitScript,
  dateDisplayMode = 'bs-ad',
  onAddBirthday,
  onEditBirthday,
  onDeleteBirthday,
  onOpenBirthdayProfile,
  onAddReminder,
  onEditReminder,
  onDeleteReminder,
  onToggleReminderComplete,
  onSnoozeReminder,
  onAddHoliday,
  onEditHoliday,
  onDeleteHoliday,
  onClose,
  onViewDailyAgenda,
  onShareDate,
  headingId,
  highlighted = false,
  showQuickActions = false,
  embedded = false,
  alwaysShowSummary = false,
}: DateDetailPanelProps) {
  const panelId = useId();
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [expandedHolidayIds, setExpandedHolidayIds] = useState<Set<string>>(() => new Set());
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  const dateKey = `${cell.bs.year}-${cell.bs.month}-${cell.bs.day}`;

  useEffect(() => {
    setExpandedHolidayIds(new Set());
    setConfirmDeleteKey(null);
    setPreviewPhotoUrl(null);
  }, [dateKey]);

  const lightboxOverlay = useOverlayPresence(
    Boolean(previewPhotoUrl),
    () => setPreviewPhotoUrl(null),
    'modal',
  );
  const lightboxSwipe = useSwipeToDismiss({
    open: Boolean(previewPhotoUrl),
    onDismiss: () => setPreviewPhotoUrl(null),
    overlayId: lightboxOverlay.overlayId,
  });
  const latchedPhotoUrl = useLatchedValue(Boolean(previewPhotoUrl), previewPhotoUrl);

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

  const sheetHeader = embedded
    ? formatSheetDateHeader({
        bs: cell.bs,
        ad: cell.ad,
        weekdayIndex: cell.weekdayIndex,
        digitScript,
        preferAdPrimary: dateDisplayMode === 'ad-only',
      })
    : null;

  const weekdayLabel = sheetHeader
    ? sheetHeader.weekdayLabel
    : digitScript === 'ne'
      ? `${weekday.ne} · ${weekday.en}`
      : weekday.en;

  const primaryTitle = sheetHeader
    ? sheetHeader.primaryTitle
    : dateDisplayMode === 'ad-only'
      ? formatAdDateFull(cell.ad)
      : formatBsDateFull(cell.bs, digitScript);

  const secondarySubtitle = sheetHeader
    ? sheetHeader.secondarySubtitle
    : dateDisplayMode === 'ad-only'
      ? `${formatBsDateFull(cell.bs, digitScript)} BS`
      : dateDisplayMode === 'bs-only'
        ? digitScript === 'ne'
          ? `${formatBsDateFull(cell.bs, 'en')} BS`
          : formatBsDateFull(cell.bs, 'ne')
        : `${formatAdDateFull(cell.ad)} · ${
            digitScript === 'ne'
              ? `${formatBsDateFull(cell.bs, 'en')} BS`
              : formatBsDateFull(cell.bs, 'ne')
          }`;

  const hideRepeatedToday = alwaysShowSummary
    ? false
    : shouldHideRepeatedTodaySummary({
        isToday: cell.isToday,
        embedded,
      });

  return (
    <aside
      id={embedded ? undefined : 'daily-agenda-panel'}
      data-testid={embedded ? 'date-sheet-content' : 'daily-agenda-panel'}
      tabIndex={embedded ? undefined : -1}
      aria-label={`Details for ${formatBsDateFull(cell.bs, 'en')}`}
      className={
        embedded
          ? 'px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2 sm:px-5 sm:pb-6 sm:pt-3'
          : `home-section-surface rounded-[12px] p-4 transition-shadow duration-300 focus:outline-none sm:p-5 ${
              highlighted ? 'ring-2 ring-[var(--accent)]/45' : ''
            }`
      }
    >
      <div>
      {/* Date header (hidden when Today is already summarized at top of CalendarView) */}
      {!hideRepeatedToday && (
      <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-3.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-[var(--text-muted)]">
            <span className={status.isDayOff ? `font-semibold ${headingColor}` : ''}>
              {weekdayLabel}
            </span>
            {cell.isToday && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-bold text-[var(--accent-ink)]">
                  {digitScript === 'ne' ? 'आज' : 'Today'}
                </span>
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
            id={headingId}
            className={`tabular-nums font-display mt-1 text-[22px] font-extrabold tracking-tight ${headingColor}`}
          >
            {primaryTitle}
          </h2>
          <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
            {secondarySubtitle}
          </p>
          {status.reasonText && (
            <p className="mt-1 text-xs text-[var(--text-muted)]">{status.reasonText}</p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {onShareDate && (
            <button
              type="button"
              data-testid={embedded ? 'date-sheet-share-btn' : 'date-panel-share-btn'}
              onClick={() => onShareDate(cell, status, remindersForDate)}
              aria-label={`Share date card for ${formatBsDateFull(cell.bs, 'en')}`}
              className="pressable inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--text-ink)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
            >
              <Share2 aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.1} />
              <span className="hidden sm:inline">Share</span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close date details"
              className="pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
            >
              <X aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
            </button>
          )}
        </div>
      </div>
      )}

      {/* Offline Nepali Panchanga (Patan Parchment Sunrise/Sunset strip + hairline dl table) */}
      {!hideRepeatedToday && (() => {
        const p = getPanchangaForDate(cell.ad, cell.bs);
        const tithiLine = formatTithiSummary(p, digitScript);
        const nakText = digitScript === 'ne' ? `${p.nakshatraNe}` : p.nakshatraEn;
        const yogaText = digitScript === 'ne' ? `${p.yogaNe}` : p.yogaEn;
        const karanaText = digitScript === 'ne' ? `${p.karanaNe}` : p.karanaEn;
        const nsText = formatNepalSambat(p.nepalSambatYear, digitScript);

        return (
          <div
            data-testid={embedded ? 'date-sheet-panchanga' : 'date-panel-panchanga'}
            className="mt-3.5 space-y-2.5"
          >
            {/* Patan Heritage Panchanga masthead */}
            <div className="flex items-center justify-between gap-2 px-0.5">
              <AayushikBrandLockup logoSize={20} wordmarkClassName="text-[15.5px] pt-[1px]" />
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                {digitScript === 'ne' ? 'पञ्चाङ्ग विवरण' : 'Panchanga · पञ्चाङ्ग'}
              </span>
            </div>

            {/* 2-col Sunrise / Sunset split box */}
            <div className="grid grid-cols-2 divide-x divide-[var(--border-hairline)] overflow-hidden rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)]">
              <div className="flex items-center gap-2.5 px-3 py-2">
                <Sunrise aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--saffron)]" strokeWidth={1.9} />
                <div className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    {digitScript === 'ne' ? 'सूर्योदय' : 'Sunrise'}
                  </span>
                  <span className="tabular-nums block text-[13px] font-semibold text-[var(--text-ink)]">
                    {digitScript === 'ne' ? p.sunriseNe : p.sunriseEn}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2.5 px-3 py-2">
                <Sunset aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--sindoor)]" strokeWidth={1.9} />
                <div className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    {digitScript === 'ne' ? 'सूर्यास्त' : 'Sunset'}
                  </span>
                  <span className="tabular-nums block text-[13px] font-semibold text-[var(--text-ink)]">
                    {digitScript === 'ne' ? p.sunsetNe : p.sunsetEn}
                  </span>
                </div>
              </div>
            </div>

            {/* Clean hairline-divided Panchanga details */}
            <dl className="divide-y divide-[var(--border-hairline)] rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-[12.5px]">
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="flex items-center gap-1.5 text-[var(--text-muted)]">
                  <span className="text-[var(--accent)]">
                    <MoonPhaseIcon phaseAngle={p.moonPhaseAngle} size={15} />
                  </span>
                  <span>{digitScript === 'ne' ? 'तिथि' : 'Tithi'}</span>
                </dt>
                <dd className="text-right font-semibold text-[var(--text-ink)]">{tithiLine}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-[var(--text-muted)]">{digitScript === 'ne' ? 'नक्षत्र' : 'Nakshatra'}</dt>
                <dd className="text-right font-medium text-[var(--text-ink)]">{nakText}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-[var(--text-muted)]">{digitScript === 'ne' ? 'योग · करण' : 'Yoga · Karana'}</dt>
                <dd className="text-right font-medium text-[var(--text-ink)]">
                  {yogaText} · {karanaText}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-[var(--text-muted)]">{digitScript === 'ne' ? 'नेपाल संवत' : 'Nepal Sambat'}</dt>
                <dd className="tabular-nums text-right font-semibold text-[var(--accent-ink)]">{nsText}</dd>
              </div>
            </dl>
          </div>
        );
      })()}

      {/* Quick actions pre-filled with the selected BS date */}
      {showQuickActions && (
        <div
          role="group"
          aria-label="Quick actions for selected date"
          className="mt-3.5 grid grid-cols-2 gap-2"
        >
          <button
            type="button"
            data-testid="date-sheet-add-birthday"
            onClick={() => onAddBirthday(cell.bs)}
            className="pressable flex min-h-[42px] items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-3 text-[12px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
          >
            <Cake className="h-3.5 w-3.5 shrink-0 text-[var(--birthday)]" strokeWidth={2.1} />
            <span>Add birthday</span>
          </button>
          <button
            type="button"
            data-testid="date-sheet-add-reminder"
            onClick={() => onAddReminder(cell.bs)}
            className="pressable flex min-h-[42px] items-center justify-center gap-1.5 rounded-[8px] border border-[var(--sindoor)]/25 bg-[var(--accent-soft)] px-3 text-[12px] font-semibold text-[var(--sindoor-ink)] hover:opacity-90"
          >
            <Bell className="h-3.5 w-3.5 shrink-0" strokeWidth={2.1} />
            <span>Add reminder</span>
          </button>
          <button
            type="button"
            data-testid="date-sheet-add-personal-event"
            onClick={() => onAddHoliday(cell.bs)}
            className="pressable flex min-h-[42px] items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-3 text-[12px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
          >
            <CalendarPlus className="h-3.5 w-3.5 shrink-0 text-[var(--personal-ink)]" strokeWidth={2.1} />
            <span>Add personal event</span>
          </button>
          <button
            type="button"
            data-testid="date-sheet-view-agenda"
            onClick={() => (onViewDailyAgenda ? onViewDailyAgenda() : onClose?.())}
            className="pressable flex min-h-[42px] items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-3 text-[12px] font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
          >
            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[var(--accent-ink)]" strokeWidth={2.1} />
            <span>View daily agenda</span>
          </button>
        </div>
      )}

      {/* Holidays & Observances */}
      {!hideRepeatedToday && (
      <div className="mt-4">
        <h3 className="text-xs font-bold tracking-wide text-[var(--text-muted)]">
          Holidays &amp; Observances
        </h3>

        {cell.holidays.length === 0 ? (
          <p className="mt-1.5 text-[12px] text-[var(--text-muted)]">
            No listed holidays on this date.
          </p>
        ) : (
          <ul className="mt-1.5 divide-y divide-[var(--border-hairline)]">
            {cell.holidays.map((holiday) => {
              const key = `hol-${holiday.id}`;
              const confirming = confirmDeleteKey === key;
              const isNational =
                holiday.category === 'Public' && (!holiday.scope || holiday.scope === 'national');
              const isPersonal = isPersonalHoliday(holiday);
              const isCultural = holiday.category === 'Cultural';
              const titleInk = isNational
                ? 'text-[var(--holiday-ink)]'
                : isPersonal
                  ? 'text-[var(--personal-ink)]'
                  : isCultural
                    ? 'text-[var(--cultural-ink)]'
                    : 'text-[var(--regional-ink)]';

              const hasDescription = Boolean(holiday.description?.trim());
              const isExpanded = expandedHolidayIds.has(holiday.id);

              return (
                <li key={holiday.id} className="py-2.5 first:pt-1 last:pb-0">
                  {hasDescription ? (
                    <>
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={`${panelId}-holiday-desc-${holiday.id}`}
                        onClick={() => toggleHolidayExpanded(holiday.id)}
                        className="pressable flex min-h-[44px] w-full items-center gap-3 rounded-xl py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] ${titleInk}`}
                        >
                          <Sparkles className="h-4 w-4" strokeWidth={2} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block text-sm font-bold leading-snug ${titleInk}`}>
                            {digitScript === 'ne' && holiday.titleNe ? holiday.titleNe : holiday.titleEn}
                          </span>
                          <span className="mt-0.5 block text-[12px] font-medium text-[var(--text-muted)]">
                            {digitScript === 'ne' && holiday.titleNe && holiday.titleEn !== holiday.titleNe
                              ? `${holiday.titleEn} · ${getHolidayCategoryLabel(holiday)}`
                              : getHolidayCategoryLabel(holiday)}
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
                          <p className="pl-11 pt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                            {holiday.description}
                          </p>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] ${titleInk}`}
                      >
                        <Sparkles className="h-4 w-4" strokeWidth={2} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm font-bold leading-snug ${titleInk}`}>
                          {digitScript === 'ne' && holiday.titleNe ? holiday.titleNe : holiday.titleEn}
                        </p>
                        <p className="mt-0.5 text-[12px] font-medium text-[var(--text-muted)]">
                          {digitScript === 'ne' && holiday.titleNe && holiday.titleEn !== holiday.titleNe
                            ? `${holiday.titleEn} · ${getHolidayCategoryLabel(holiday)}`
                            : getHolidayCategoryLabel(holiday)}
                        </p>
                      </div>
                    </div>
                  )}

                  {holiday.isCustom && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 pl-11">
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteKey(null);
                              triggerHapticConfirm();
                              onDeleteHoliday(holiday);
                            }}
                            className="pressable inline-flex min-h-[40px] items-center rounded-full bg-[var(--danger)] px-3.5 py-1.5 text-[12px] font-bold text-[var(--danger-contrast)]"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="pressable inline-flex min-h-[40px] items-center rounded-full bg-[var(--bg-subtle)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--text-muted)]"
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
                            className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
                          >
                            <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              triggerHapticLight();
                              setConfirmDeleteKey(key);
                            }}
                            aria-label={`Delete holiday ${holiday.titleEn}`}
                            className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--text-muted)] hover:text-[var(--danger-ink)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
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
      )}

      {/* Birthdays on this date */}
      <div className={hideRepeatedToday ? '' : 'mt-4 border-t border-[var(--border-hairline)] pt-4'}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold tracking-wide text-[var(--text-muted)]">Birthdays</h3>
          {hideRepeatedToday && onShareDate && (
            <button
              type="button"
              data-testid="date-panel-share-btn"
              onClick={() => onShareDate(cell, status, remindersForDate)}
              aria-label={`Share date card for ${formatBsDateFull(cell.bs, 'en')}`}
              className="pressable inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--text-ink)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
            >
              <Share2 aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.1} />
              <span>Share</span>
            </button>
          )}
        </div>

        {cell.birthdays.length === 0 ? (
          <div className="mt-2 flex items-center justify-between gap-3 py-1">
            <p className="text-[12.5px] text-[var(--text-muted)]">
              {digitScript === 'ne' ? 'यस दिन कुनै जन्मदिन छैन।' : 'No birthdays on this date.'}
            </p>
            <button
              type="button"
              onClick={() => onAddBirthday(cell.bs)}
              className="pressable inline-flex min-h-[34px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--bg-subtle)] px-3 text-[12px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
            >
              <Plus aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.2} />
              <span>{digitScript === 'ne' ? 'थप्नुहोस्' : 'Add'}</span>
            </button>
          </div>
        ) : (
          <ul className="mt-1.5 divide-y divide-[var(--border-hairline)]">
            {cell.birthdays.map((b) => {
              const key = `bday-${b.id}`;
              const confirming = confirmDeleteKey === key;
              const ageInViewedYear = computeTurningAge(b.bsBirthYear, cell.bs.year);
              const isClampedInCell = b.bsDay !== cell.bs.day;
              const birthDateLabel = b.bsBirthYear
                ? `${b.bsDay} ${getBsMonthName(b.bsMonth, 'en')} ${b.bsBirthYear} BS`
                : `${b.bsDay} ${getBsMonthName(b.bsMonth, 'en')}`;

              return (
                <li key={b.id} className="py-2.5 first:pt-1 last:pb-0">
                  <div className="flex items-start gap-3">
                    <ContactAvatar birthday={b} size="sm" showSyncDot />
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => (onOpenBirthdayProfile ? onOpenBirthdayProfile(b) : onEditBirthday(b))}
                        className="pressable truncate text-left text-sm font-bold text-[var(--text-ink)] underline-offset-2 hover:underline"
                      >
                        {b.name}
                      </button>
                      <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                        {birthDateLabel}
                        {ageInViewedYear !== null && ageInViewedYear > 0
                          ? ` · ${formatTurningAgeLabel(ageInViewedYear, digitScript)}`
                          : ''}
                        {` · ${formatCountdownLabel(b.daysUntil, digitScript)}`}
                      </p>
                      {isClampedInCell && (
                        <div className="mt-1 flex items-center gap-1.5 text-[12px] font-semibold text-[var(--warning-ink)]">
                          <span>
                            Adjusted from day {b.bsDay} ({cell.bs.day} days in {cell.bs.year} BS)
                          </span>
                          <BsClampingHelpButton />
                        </div>
                      )}
                      {b.note && (
                        <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">{b.note}</p>
                      )}
                    </div>
                    <Cake
                      aria-hidden="true"
                      className="mt-1 h-4 w-4 shrink-0 text-[var(--birthday)]"
                      strokeWidth={1.9}
                    />
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-2 pl-12">
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteKey(null);
                            triggerHapticConfirm();
                            onDeleteBirthday(b);
                          }}
                          className="pressable inline-flex min-h-[40px] items-center rounded-full bg-[var(--danger)] px-3.5 py-1.5 text-[12px] font-bold text-[var(--danger-contrast)]"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          className="pressable inline-flex min-h-[40px] items-center rounded-full bg-[var(--bg-subtle)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--text-muted)]"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        {b.phone && b.phone.replace(/\D/g, '').length >= 3 && (
                          <button
                            type="button"
                            onClick={() => void openDialerForContact(b.phone)}
                            aria-label={`Call ${b.name}`}
                            className="pressable inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--bg-subtle)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--accent-ink)]"
                          >
                            <Phone aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
                            <span>Call</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditBirthday(b)}
                          aria-label={`Edit birthday for ${b.name}`}
                          className="pressable inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--bg-subtle)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
                        >
                          <Pencil aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            triggerHapticLight();
                            setConfirmDeleteKey(key);
                          }}
                          aria-label={`Delete birthday for ${b.name}`}
                          className="pressable inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--bg-subtle)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--text-muted)] hover:text-[var(--danger-ink)]"
                        >
                          <Trash2 aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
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

      {/* Smart Reminders & Personal Event Notes */}
      <div className="mt-4 border-t border-[var(--border-hairline)] pt-4">
        <h3 className="text-xs font-bold tracking-wide text-[var(--text-muted)]">
          Reminders &amp; Event Notes
        </h3>

        {remindersForDate.length === 0 ? (
          <div className="mt-2 flex items-center justify-between gap-3 py-1">
            <p className="text-[12.5px] text-[var(--text-muted)]">
              {digitScript === 'ne' ? 'कुनै रिमाइन्डर वा टिप्पणी छैन।' : 'No reminders or notes yet.'}
            </p>
            <button
              type="button"
              onClick={() => onAddReminder(cell.bs)}
              className="pressable inline-flex min-h-[34px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--bg-subtle)] px-3 text-[12px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
            >
              <Plus aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.2} />
              <span>{digitScript === 'ne' ? 'थप्नुहोस्' : 'Add'}</span>
            </button>
          </div>
        ) : (
          <ul className="mt-1.5 divide-y divide-[var(--border-hairline)]">
            {remindersForDate.map((rem) => {
              const key = `rem-${rem.id}`;
              const confirming = confirmDeleteKey === key;
              const timeLabel = formatReminderTime(rem.time, digitScript);
              const hasCategory = rem.category && rem.category !== 'general';
              const hasRepeat = rem.repeat && rem.repeat !== 'none';

              return (
                <li key={rem.id} className="py-2.5 first:pt-1 last:pb-0">
                  <div className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--personal)]">
                      <Bell className="h-4 w-4" strokeWidth={2} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-sm font-semibold ${
                          rem.isCompleted
                            ? 'text-[var(--text-muted)] line-through'
                            : 'text-[var(--text-ink)]'
                        }`}
                      >
                        {rem.title}
                      </p>

                      <p className="tabular-nums mt-0.5 text-[12px] text-[var(--text-muted)]">
                        {timeLabel ? `${timeLabel} · ` : ''}
                        {rem.isCompleted
                          ? 'Completed'
                          : rem.daysUntil === 0
                            ? 'Today'
                            : rem.daysUntil === 1
                              ? 'Tomorrow'
                              : rem.daysUntil > 1
                                ? `In ${rem.daysUntil} days`
                                : `${Math.abs(rem.daysUntil)}d ago`}
                        {hasCategory ? (
                          <span className="font-medium text-[var(--personal-ink)]">
                            {` · ${getEventCategoryLabel(rem.category)}`}
                          </span>
                        ) : null}
                        {hasRepeat ? ` · ${getRepeatLabel(rem.repeat)}` : ''}
                        {rem.isSnoozed ? (
                          <span className="font-medium text-[var(--weekly-sun-ink)]">
                            {' · Snoozed'}
                          </span>
                        ) : null}
                        {rem.advanceDays && rem.advanceDays > 0
                          ? ` · Alert ${rem.advanceDays}d early`
                          : ''}
                      </p>

                      {rem.note && (
                        <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-[var(--text-ink)]">
                          {rem.note}
                        </p>
                      )}

                      {(rem.location || rem.contactName || rem.contactPhone) && (
                        <div className="mt-2 space-y-1 text-xs text-[var(--text-muted)]">
                          {rem.location && (
                            <p className="flex items-center gap-1.5">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--accent-ink)]" />
                              <span className="truncate">{rem.location}</span>
                            </p>
                          )}
                          {(rem.contactName || rem.contactPhone) && (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              {rem.contactName && (
                                <span className="inline-flex items-center gap-1">
                                  <User className="h-3.5 w-3.5 shrink-0 text-[var(--accent-ink)]" />
                                  <span>{rem.contactName}</span>
                                </span>
                              )}
                              {rem.contactPhone && (
                                <a
                                  href={`tel:${rem.contactPhone.replace(/[^+\d]/g, '')}`}
                                  aria-label={`Call ${rem.contactName ? `${rem.contactName} at ` : ''}${rem.contactPhone}`}
                                  className="tabular-nums -my-2 inline-flex min-h-[40px] items-center gap-1 font-semibold text-[var(--accent-ink)] underline-offset-2 hover:underline"
                                >
                                  <Phone aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                                  <span>{rem.contactPhone}</span>
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {(() => {
                        const resolvedReminderPhoto = resolveCachedPhotoValue(rem.photoDataUrl);
                        if (!resolvedReminderPhoto) return null;
                        return (
                          <div className="mt-2">
                            <button
                              type="button"
                              onClick={() => setPreviewPhotoUrl(resolvedReminderPhoto)}
                              className="pressable overflow-hidden rounded-xl border border-[var(--border-hairline)]"
                              aria-label={`View photo for ${rem.title}`}
                            >
                              <img
                                src={resolvedReminderPhoto}
                                alt={`Attachment for ${rem.title}`}
                                loading="lazy"
                                decoding="async"
                                className="h-20 w-28 object-cover"
                              />
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-2 pl-11">
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteKey(null);
                              triggerHapticConfirm();
                              onDeleteReminder(rem);
                            }}
                            className="pressable inline-flex min-h-[40px] items-center rounded-full bg-[var(--danger)] px-3.5 py-1.5 text-[12px] font-bold text-[var(--danger-contrast)]"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="pressable inline-flex min-h-[40px] items-center rounded-full bg-[var(--bg-subtle)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--text-muted)]"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          {onToggleReminderComplete && (
                            <button
                              type="button"
                              onClick={() => onToggleReminderComplete(rem)}
                              aria-label={rem.isCompleted ? `Reopen ${rem.title}` : `Mark ${rem.title} complete`}
                              className={`pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-semibold ${
                                rem.isCompleted
                                  ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                                  : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--accent-ink)]'
                              }`}
                            >
                              {rem.isCompleted ? (
                                <>
                                  <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
                                  <span>Reopen</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
                                  <span>Done</span>
                                </>
                              )}
                            </button>
                          )}
                          {onSnoozeReminder && !rem.isCompleted && (
                            <button
                              type="button"
                              onClick={() => onSnoozeReminder(rem, 60)}
                              aria-label={`Snooze ${rem.title} by 1 hour`}
                              className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
                            >
                              <Clock aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
                              <span>+1h</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditReminder(rem)}
                            aria-label={`Edit reminder ${rem.title}`}
                            className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
                          >
                            <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              triggerHapticLight();
                              setConfirmDeleteKey(key);
                            }}
                            aria-label={`Delete reminder ${rem.title}`}
                            className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--text-muted)] hover:text-[var(--danger-ink)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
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
      </div>

      {/* Inline lightweight lightbox for attached local photo */}
      {lightboxOverlay.present && latchedPhotoUrl && (
        <div
          ref={lightboxOverlay.dialogRef}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Event photo preview"
        >
          <div
            ref={lightboxSwipe.backdropRef}
            aria-hidden="true"
            onClick={() => setPreviewPhotoUrl(null)}
            className={`${lightboxOverlay.backdropClass} absolute inset-0 bg-[var(--bg-scrim-strong)]`}
          />
          <div
            ref={lightboxSwipe.panelRef}
            {...lightboxSwipe.handleProps}
            className={`${lightboxOverlay.panelClass} relative z-10 max-h-[88vh] max-w-lg touch-none`}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewPhotoUrl(null)}
              aria-label="Close photo preview"
              className="pressable absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-ink)] shadow-lg"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
            <img
              src={latchedPhotoUrl}
              alt="Full event attachment"
              className="max-h-[84vh] w-auto rounded-2xl object-contain"
            />
          </div>
        </div>
      )}
    </aside>
  );
});
