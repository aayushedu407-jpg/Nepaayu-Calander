import { X } from 'lucide-react';
import { memo, useId } from 'react';
import { createPortal } from 'react-dom';
import type { AppPreferences, DigitScript } from '../types/calendar';
import { formatDigit } from '../utils/bsCalendar';
import { useOverlayPresence } from '../utils/motion';

interface CalendarLegendSheetProps {
  open: boolean;
  onClose: () => void;
  digitScript: DigitScript;
  preferences: Pick<
    AppPreferences,
    'weeklyProfile' | 'customSaturdayOff' | 'customSundayOff' | 'showRegionalHolidays'
  >;
  hasReminders: boolean;
}

interface LegendRow {
  id: string;
  label: string;
  detail: string;
  marker: React.ReactNode;
}

export const CalendarLegendSheet = memo(function CalendarLegendSheet({
  open,
  onClose,
  digitScript,
  preferences,
  hasReminders,
}: CalendarLegendSheetProps) {
  const titleId = useId();
  const overlay = useOverlayPresence(open, onClose, 'sheet');

  if (!overlay.present || typeof document === 'undefined') return null;

  const saturdayOff =
    preferences.weeklyProfile !== 'custom' || preferences.customSaturdayOff;
  const sundayOff =
    preferences.weeklyProfile === 'government' ||
    (preferences.weeklyProfile === 'custom' && preferences.customSundayOff);

  const items: LegendRow[] = [
    {
      id: 'today',
      label: digitScript === 'ne' ? 'आजको मिति' : 'Today',
      detail: digitScript === 'ne' ? 'गाढा कलेजी भरिएको बाकस' : 'Filled maroon rounded tile',
      marker: (
        <span
          aria-hidden="true"
          className="tabular-nums inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--accent)] text-[11px] font-bold text-[var(--accent-contrast)]"
        >
          {formatDigit(14, digitScript)}
        </span>
      ),
    },
    {
      id: 'selected',
      label: digitScript === 'ne' ? 'छानिएको दिन' : 'Selected day',
      detail: digitScript === 'ne' ? 'हल्का आरु रंग र रेखांकित मिति' : 'Blush tint tile with maroon underline',
      marker: (
        <span
          aria-hidden="true"
          className="tabular-nums inline-flex h-6 w-6 flex-col items-center justify-center rounded-lg border border-[#e2a898] bg-[#fcdfd3] text-[10.5px] font-bold leading-none text-[#7f0e14]"
        >
          <span>{formatDigit(20, digitScript)}</span>
          <span className="mt-[1px] h-[1.5px] w-3 rounded-full bg-[#7f0e14]" />
        </span>
      ),
    },
    {
      id: 'national',
      label: digitScript === 'ne' ? 'सार्वजनिक बिदा' : 'Public holiday',
      detail: digitScript === 'ne' ? 'राष्ट्रिय बिदा' : 'National day off',
      marker: <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[var(--holiday)]" />,
    },
    ...(saturdayOff
      ? [
          {
            id: 'sat',
            label: digitScript === 'ne' ? 'शनिबार' : 'Saturday',
            detail: digitScript === 'ne' ? 'साप्ताहिक बिदा' : 'Weekly day off',
            marker: (
              <span
                aria-hidden="true"
                className="tabular-nums font-display text-[13px] font-extrabold leading-none text-[var(--holiday)]"
              >
                {formatDigit(7, digitScript)}
              </span>
            ),
          },
        ]
      : []),
    ...(sundayOff
      ? [
          {
            id: 'sun',
            label:
              preferences.weeklyProfile === 'government'
                ? digitScript === 'ne'
                  ? 'आइतबार (सरकारी/विद्यालय)'
                  : 'Sunday (Govt / Schools)'
                : digitScript === 'ne'
                  ? 'आइतबार (ऐच्छिक बिदा)'
                  : 'Sunday (Custom off)',
            detail: digitScript === 'ne' ? 'अतिरिक्त साप्ताहिक बिदा' : 'Institutional weekend off',
            marker: (
              <span aria-hidden="true" className="h-[5px] w-3 rounded-full bg-[var(--weekly-sun)]" />
            ),
          },
        ]
      : []),
    ...(preferences.showRegionalHolidays
      ? [
          {
            id: 'regional',
            label: digitScript === 'ne' ? 'क्षेत्रीय / सामुदायिक' : 'Regional',
            detail: digitScript === 'ne' ? 'प्रदेश वा समुदाय विशेष' : 'Province or community holiday',
            marker: (
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full border-[1.75px] border-[var(--regional)]"
              />
            ),
          },
        ]
      : []),
    {
      id: 'cultural',
      label: digitScript === 'ne' ? 'सांस्कृतिक पर्व' : 'Cultural',
      detail: digitScript === 'ne' ? 'परम्परा र उत्सव' : 'Festival & observance',
      marker: (
        <svg
          aria-hidden="true"
          viewBox="0 0 10 10"
          className="h-3 w-3 shrink-0 text-[var(--cultural)]"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        >
          <path d="M5 1.2v7.6M1.2 5h7.6" />
        </svg>
      ),
    },
    {
      id: 'personal',
      label: digitScript === 'ne' ? 'व्यक्तिगत / रिमाइन्डर' : hasReminders ? 'Reminder & Personal' : 'Personal event',
      detail: digitScript === 'ne' ? 'तपाईंका निजी टिप्पणी वा सम्झना' : 'Saved notes, reminders, or custom off days',
      marker: (
        <span
          aria-hidden="true"
          className="h-2 w-2 rotate-45 rounded-[1.5px] bg-[var(--personal)]"
        />
      ),
    },
    {
      id: 'birthday',
      label: digitScript === 'ne' ? 'जन्मदिन' : 'Birthday',
      detail: digitScript === 'ne' ? 'बिक्रम संवत् जन्मदिन' : 'Saved BS birthday',
      marker: (
        <svg aria-hidden="true" viewBox="0 0 10 10" className="h-2.5 w-2.5 fill-[var(--birthday)]">
          <path d="M5 1.2 9.2 8.8H.8Z" />
        </svg>
      ),
    },
    {
      id: 'purnima',
      label: digitScript === 'ne' ? 'पूर्णिमा' : 'Purnima',
      detail: digitScript === 'ne' ? 'पूर्ण चन्द्रमा' : 'Full moon',
      marker: (
        <svg aria-hidden="true" viewBox="0 0 10 10" className="h-2.5 w-2.5">
          <circle cx="5" cy="5" r="3.9" className="fill-[var(--weekly-sun)]" />
        </svg>
      ),
    },
    {
      id: 'ekadashi',
      label: digitScript === 'ne' ? 'एकादशी' : 'Ekadashi',
      detail: digitScript === 'ne' ? 'एघारौं तिथि' : '11th lunar day',
      marker: (
        <svg
          aria-hidden="true"
          viewBox="0 0 10 10"
          className="h-3 w-3 shrink-0 text-[var(--cultural)]"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        >
          <path d="M5 1.2v7.6M1.2 5h7.6" />
        </svg>
      ),
    },
    {
      id: 'amavasya',
      label: digitScript === 'ne' ? 'औंसी' : 'Amavasya',
      detail: digitScript === 'ne' ? 'नयाँ चन्द्रमा' : 'New moon',
      marker: (
        <svg aria-hidden="true" viewBox="0 0 10 10" className="h-2.5 w-2.5">
          <circle
            cx="5"
            cy="5"
            r="3.4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            className="text-[var(--regional)]"
          />
        </svg>
      ),
    },
  ];

  return createPortal(
    <div
      ref={overlay.dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-testid="calendar-legend-sheet"
      className={`${overlay.backdropClass} fixed inset-0 z-[65] flex items-end justify-center bg-[var(--bg-scrim)] p-0 sm:items-center sm:p-4`}
      onClick={onClose}
    >
      <div
        className={`${overlay.panelClass} home-canvas max-h-[86dvh] w-full max-w-sm overflow-y-auto overscroll-contain rounded-t-[26px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-[var(--modal-shadow)] sm:rounded-[24px] sm:pb-5 sm:pt-4`}
        onClick={(e) => e.stopPropagation()}
      >
        <div aria-hidden="true" className="mx-auto mb-2.5 h-1 w-9 rounded-full bg-[var(--border-strong)] sm:hidden" />

        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-2.5">
          <div>
            <h2 id={titleId} className="font-display text-base font-extrabold text-[var(--text-ink)]">
              {digitScript === 'ne' ? 'क्यालेन्डर संकेत' : 'Calendar Legend'}
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
              {digitScript === 'ne'
                ? 'प्रत्येक दिनमा बढीमा ३ संकेत देखाइन्छन्'
                : 'Cells show up to 3 indicators with +N for overflow'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calendar legend"
            className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <X aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />
          </button>
        </div>

        <ul className="mt-1.5 grid grid-cols-1 divide-y divide-[var(--border-hairline)]/75">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 py-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center">
                {item.marker}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold leading-tight text-[var(--text-ink)]">
                  {item.label}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-tight text-[var(--text-muted)]">
                  {item.detail}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
});
