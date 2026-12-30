import { Check, ChevronDown, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';
import { MOTION_PRESETS, useOverlayPresence } from '../utils/motion';

export interface PickerOption<T extends string | number> {
  value: T;
  label: string;
  sublabel?: string;
}

export type PickerSheetLayout = 'list' | 'month-grid' | 'year-grid';

interface PickerSelectButtonProps {
  id: string;
  valueLabel: string;
  onClick: () => void;
  expanded?: boolean;
  className?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
}

export function PickerSelectButton({
  id,
  valueLabel,
  onClick,
  expanded = false,
  className = '',
  ariaInvalid,
  ariaDescribedBy,
}: PickerSelectButtonProps) {
  return (
    <button
      id={id}
      type="button"
      aria-haspopup="listbox"
      aria-expanded={expanded}
      aria-invalid={ariaInvalid || undefined}
      aria-describedby={ariaDescribedBy}
      onClick={onClick}
      className={`pressable flex w-full items-center justify-between gap-2 text-left transition-colors focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:outline-none ${className}`}
    >
      <span className="min-w-0 truncate">{valueLabel}</span>
      <ChevronDown
        aria-hidden="true"
        className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
        strokeWidth={2}
      />
    </button>
  );
}

interface PickerSheetProps<T extends string | number> {
  open: boolean;
  title: string;
  subtitle?: string;
  options: PickerOption<T>[];
  selectedValue: T;
  layout?: PickerSheetLayout;
  testId?: string;
  onSelect: (value: T) => void;
  onClose: () => void;
}

/**
 * Custom bottom selection sheet with compact 3×4 grid for BS months,
 * 4-column grid for BS years, and list fallback.
 */
export function PickerSheet<T extends string | number>({
  open,
  title,
  subtitle,
  options,
  selectedValue,
  layout = 'list',
  testId,
  onSelect,
  onClose,
}: PickerSheetProps<T>) {
  const selectedRef = useRef<HTMLButtonElement | null>(null);
  const { present, backdropClass, panelClass, dialogRef, overlayId } = useOverlayPresence(open, onClose, 'sheet');
  const swipe = useSwipeToDismiss({
    open,
    onDismiss: onClose,
    overlayId,
  });

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      selectedRef.current?.scrollIntoView({ block: 'center', behavior: 'auto' });
    });
    return () => {
      window.cancelAnimationFrame(raf);
    };
  }, [open, layout]);

  if (!present || typeof document === 'undefined') return null;

  const panelMaxHeightClass =
    layout === 'month-grid'
      ? 'max-h-[min(78dvh,calc(var(--app-vvh,100dvh)-1rem))]'
      : layout === 'year-grid'
        ? 'max-h-[min(64dvh,calc(var(--app-vvh,100dvh)-1rem))]'
        : 'max-h-[min(72dvh,calc(var(--app-vvh,100dvh)-1rem))]';

  return createPortal(
    <div
      ref={dialogRef}
      data-testid={testId ?? 'picker-sheet'}
      className="fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        ref={swipe.backdropRef}
        aria-hidden="true"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className={`${backdropClass} absolute inset-0 bg-[var(--bg-scrim)]`}
      />
      <div
        ref={swipe.panelRef}
        className={`${panelClass} ${panelMaxHeightClass} relative z-10 flex w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--modal-shadow)] sm:rounded-[28px]`}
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
          className="flex shrink-0 touch-none items-start justify-between gap-3 border-b border-[var(--border-hairline)] px-5 pb-3 pt-2.5 sm:pt-4"
        >
          <div className="min-w-0">
            <h2 className="font-display text-base font-extrabold tracking-tight text-[var(--text-ink)] sm:text-lg">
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
            className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
          >
            <X aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        {layout === 'month-grid' ? (
          <div
            {...swipe.bodyProps}
            role="listbox"
            aria-label={title}
            className="safe-sheet-pad grid flex-1 grid-cols-3 gap-2 overflow-y-auto overscroll-contain px-4 py-3.5"
          >
            {options.map((opt) => {
              const isSelected = opt.value === selectedValue;
              const spanFull = opt.value === 0;
              return (
                <button
                  key={String(opt.value)}
                  ref={isSelected ? selectedRef : null}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onSelect(opt.value);
                    onClose();
                  }}
                  className={`pressable relative flex min-h-[54px] flex-col items-center justify-center rounded-2xl border px-2 py-2 text-center transition-colors ${
                    spanFull ? 'col-span-3 min-h-[44px] flex-row gap-2' : ''
                  } ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] text-[var(--text-ink)] hover:border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <span
                    className={`truncate text-[13.5px] leading-tight ${
                      isSelected ? 'font-bold' : 'font-semibold'
                    }`}
                  >
                    {opt.label}
                  </span>
                  {opt.sublabel && (
                    <span className="mt-0.5 truncate text-[11px] leading-tight text-[var(--text-muted)]">
                      {opt.sublabel}
                    </span>
                  )}
                  {isSelected && !spanFull && (
                    <span
                      aria-hidden="true"
                      className={`${MOTION_PRESETS.dateSelection.checkInClass} absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-contrast)]`}
                    >
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : layout === 'year-grid' ? (
          <div
            {...swipe.bodyProps}
            role="listbox"
            aria-label={title}
            className="safe-sheet-pad grid flex-1 grid-cols-4 gap-1.5 overflow-y-auto overscroll-contain px-4 py-3.5"
          >
            {options.map((opt) => {
              const isSelected = opt.value === selectedValue;
              const compactLabel = opt.label.replace(/\s+BS$/, '');
              return (
                <button
                  key={String(opt.value)}
                  ref={isSelected ? selectedRef : null}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onSelect(opt.value);
                    onClose();
                  }}
                  className={`pressable flex min-h-[44px] flex-col items-center justify-center rounded-xl border px-1.5 py-1.5 text-center transition-colors ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <span className="tabular-nums text-[13.5px] font-bold leading-tight">
                    {compactLabel}
                  </span>
                  {opt.sublabel && (
                    <span
                      className={`tabular-nums text-[10px] leading-tight ${
                        isSelected ? 'text-[var(--accent-contrast)]/85' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {opt.sublabel}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <ul
            {...swipe.bodyProps}
            role="listbox"
            aria-label={title}
            className="safe-sheet-pad flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 py-3"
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
        )}
      </div>
    </div>,
    document.body,
  );
}
