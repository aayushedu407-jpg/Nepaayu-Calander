import React from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import type { BsDate, DigitScript } from '../types/calendar';
import { BS_MAX_YEAR, BS_MIN_YEAR, BS_MONTHS, formatDigit } from '../utils/bsCalendar';

interface YearlyOverviewSkeletonProps {
  year: number;
  todayBs: BsDate;
  digitScript: DigitScript;
  onChangeYear: (year: number) => void;
  onOpenYearPicker?: () => void;
  onBackToCalendar: () => void;
}

export const YearlyOverviewSkeleton: React.FC<YearlyOverviewSkeletonProps> = ({
  year,
  todayBs,
  digitScript,
  onChangeYear,
  onOpenYearPicker,
  onBackToCalendar,
}) => {
  return (
    <div
      data-testid="yearly-overview-skeleton"
      className="mx-auto w-full max-w-6xl space-y-4 px-3.5 py-3.5 sm:space-y-5 sm:px-6 sm:py-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToCalendar}
            aria-label="Back to Month Calendar"
            className="pressable inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-ink)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          </button>
          <div>
            <h2 className="font-display text-lg font-extrabold tracking-tight text-[var(--text-ink)] sm:text-xl">
              BS {formatDigit(year, digitScript)} Year Overview
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Loading {formatDigit(12, digitScript)} months, public holidays, and Panchanga dates…
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChangeYear(Math.max(BS_MIN_YEAR, year - 1))}
            disabled={year <= BS_MIN_YEAR}
            aria-label="Previous BS year"
            className="pressable inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] disabled:opacity-35"
          >
            <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          </button>
          {onOpenYearPicker ? (
            <button
              type="button"
              onClick={onOpenYearPicker}
              className="pressable min-h-[40px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 text-sm font-bold text-[var(--text-ink)] hover:bg-[var(--accent-soft)]"
            >
              {formatDigit(year, digitScript)} BS
            </button>
          ) : (
            <span className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 text-sm font-bold text-[var(--text-ink)]">
              {formatDigit(year, digitScript)} BS
            </span>
          )}
          <button
            type="button"
            onClick={() => onChangeYear(todayBs.year)}
            className="pressable min-h-[40px] rounded-xl bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent-ink)] hover:opacity-90"
          >
            {digitScript === 'ne' ? 'यो वर्ष' : 'This Year'}
          </button>
          <button
            type="button"
            onClick={() => onChangeYear(Math.min(BS_MAX_YEAR, year + 1))}
            disabled={year >= BS_MAX_YEAR}
            aria-label="Next BS year"
            className="pressable inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] disabled:opacity-35"
          >
            <ChevronRight aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {BS_MONTHS.map((m) => (
          <div
            key={m.index}
            className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-xs"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="space-y-1.5">
                <p className="text-sm font-bold text-[var(--text-ink)]">
                  {digitScript === 'ne' ? m.ne : m.en}
                </p>
                <div className="h-2.5 w-24 animate-pulse rounded-full bg-[var(--bg-subtle)]" />
              </div>
              <div className="h-5 w-14 animate-pulse rounded-full bg-[var(--bg-subtle)]" />
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: 35 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-7 animate-pulse rounded-lg bg-[var(--bg-subtle)]/75"
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
