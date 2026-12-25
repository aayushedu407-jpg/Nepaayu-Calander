/**
 * Pure accessibility helpers for dialog focus trapping, keyboard calendar
 * navigation, non-colour indicator descriptions, and form error focus.
 */

export type CalendarIndicatorKind =
  | 'holiday'
  | 'saturday'
  | 'sunday'
  | 'regional'
  | 'cultural'
  | 'personal'
  | 'birthday'
  | 'reminder';

export const INDICATOR_META: Record<
  CalendarIndicatorKind,
  { shapeName: string; label: string }
> = {
  holiday: { shapeName: 'circle', label: 'Public holiday' },
  saturday: { shapeName: 'bold-numeral', label: 'Saturday weekly off' },
  sunday: { shapeName: 'bar', label: 'Sunday government/school off' },
  regional: { shapeName: 'ring', label: 'Regional or community holiday' },
  cultural: { shapeName: 'square', label: 'Cultural observance' },
  personal: { shapeName: 'outline-square', label: 'Personal event' },
  birthday: { shapeName: 'triangle', label: 'Birthday' },
  reminder: { shapeName: 'diamond', label: 'Reminder or note' },
};

/**
 * Pure Tab / Shift+Tab index resolver for circular focus trapping inside dialogs.
 */
export function getNextTrapFocusIndex(
  currentIndex: number,
  count: number,
  shiftKey: boolean,
): number {
  if (count <= 0) return -1;
  if (currentIndex < 0 || currentIndex >= count) {
    return shiftKey ? count - 1 : 0;
  }
  if (shiftKey) {
    return currentIndex === 0 ? count - 1 : currentIndex - 1;
  }
  return currentIndex === count - 1 ? 0 : currentIndex + 1;
}

export type CalendarGridKeyAction =
  | { type: 'move'; index: number }
  | { type: 'prev-month' }
  | { type: 'next-month' }
  | { type: 'none' };

/**
 * Resolves roving keyboard navigation keys (Arrows, Home, End) inside a
 * 7-column calendar grid of valid selectable date cells.
 */
export function resolveCalendarGridKeyAction(params: {
  key: string;
  currentIndex: number;
  totalCells: number;
  columns?: number;
}): CalendarGridKeyAction {
  const { key, currentIndex, totalCells, columns = 7 } = params;
  if (totalCells <= 0) return { type: 'none' };
  const safeIndex = Math.max(0, Math.min(totalCells - 1, currentIndex));

  switch (key) {
    case 'ArrowLeft':
      return safeIndex > 0
        ? { type: 'move', index: safeIndex - 1 }
        : { type: 'prev-month' };
    case 'ArrowRight':
      return safeIndex < totalCells - 1
        ? { type: 'move', index: safeIndex + 1 }
        : { type: 'next-month' };
    case 'ArrowUp':
      return safeIndex - columns >= 0
        ? { type: 'move', index: safeIndex - columns }
        : { type: 'prev-month' };
    case 'ArrowDown':
      return safeIndex + columns < totalCells
        ? { type: 'move', index: safeIndex + columns }
        : { type: 'next-month' };
    case 'Home':
      return { type: 'move', index: safeIndex - (safeIndex % columns) };
    case 'End':
      return {
        type: 'move',
        index: Math.min(totalCells - 1, safeIndex - (safeIndex % columns) + (columns - 1)),
      };
    default:
      return { type: 'none' };
  }
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Returns visible, interactive focusable elements inside a dialog container.
 */
export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const nodes = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return nodes.filter((el) => {
    if (el.getAttribute('aria-hidden') === 'true') return false;
    if (el.closest('[inert]')) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
}

/**
 * Moves focus to the first invalid form field after validation fails so screen
 * reader and keyboard users land directly on the error.
 */
export function focusFirstInvalidField(container: ParentNode | null): boolean {
  if (!container) return false;
  const target = container.querySelector<HTMLElement>('[aria-invalid="true"]');
  if (!target) return false;
  target.focus({ preventScroll: false });
  return true;
}
