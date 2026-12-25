import { Check, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { MOTION_PRESETS, useOverlayPresence } from '../utils/motion';

export interface PickerOption<T extends string | number> {
  value: T;
  label: string;
  sublabel?: string;
}

interface PickerSheetProps<T extends string | number> {
  open: boolean;
  title: string;
  subtitle?: string;
  options: PickerOption<T>[];
  selectedValue: T;
  onSelect: (value: T) => void;
  onClose: () => void;
}

/**
 * Custom OxygenOS / iOS-style bottom selection sheet replacing native Android
 * AlertDialog popups for BS year and BS month selection.
 */
export function PickerSheet<T extends string | number>({
  open,
  title,
  subtitle,
  options,
  selectedValue,
  onSelect,
  onClose,
}: PickerSheetProps<T>) {
  const selectedRef = useRef<HTMLButtonElement | null>(null);
  const { present, backdropClass, panelClass, dialogRef } = useOverlayPresence(open, onClose, 'sheet');

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      selectedRef.current?.scrollIntoView({ block: 'center', behavior: 'auto' });
    });
    return () => {
      window.cancelAnimationFrame(raf);
    };
  }, [open]);

  if (!present) return null;

  return (
    <div
      ref={dialogRef}
      className={`${backdropClass} fixed inset-0 z-50 flex items-end justify-center bg-[var(--bg-scrim)] p-0 sm:items-center sm:p-4`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`${panelClass} flex max-h-[72vh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--modal-shadow)] sm:rounded-[28px]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[var(--border-strong)] sm:hidden" />

        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] px-5 pb-3.5 pt-3 sm:pt-5">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-[var(--text-ink)]">
              {title}
            </h2>
            {subtitle && (
              <p className="tabular-nums mt-0.5 text-xs font-medium text-[var(--text-muted)]">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <X aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        <ul
          role="listbox"
          aria-label={title}
          className="safe-sheet-pad flex-1 space-y-1 overflow-y-auto px-3 py-3"
        >
          {options.map((opt) => {
            const isSelected = opt.value === selectedValue;
            return (
              <li key={String(opt.value)}>
                <button
                  ref={isSelected ? selectedRef : null}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onSelect(opt.value);
                    onClose();
                  }}
                  className={`pressable flex min-h-[44px] w-full items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-left transition-colors ${
                    isSelected
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                      : 'text-[var(--text-ink)] hover:bg-[var(--bg-elevated-alt)]'
                  }`}
                >
                  <div className="flex min-w-0 items-baseline gap-2">
                    <span
                      className={`tabular-nums text-[15px] ${
                        isSelected ? 'font-bold' : 'font-medium'
                      }`}
                    >
                      {opt.label}
                    </span>
                    {opt.sublabel && (
                      <span className="truncate text-xs text-[var(--text-muted)]">
                        {opt.sublabel}
                      </span>
                    )}
                  </div>
                  {isSelected ? (
                    <span
                      className={`${MOTION_PRESETS.dateSelection.checkInClass} flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-contrast)]`}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={2.6} />
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
