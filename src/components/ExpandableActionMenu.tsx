import { useEffect, useRef, type ComponentType, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight } from 'lucide-react';
import { triggerHapticLight } from '../utils/haptics';

export interface ExpandableActionItem {
  id: string;
  label: string;
  description: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean }>;
  iconContainerClass: string;
  onSelect: () => void;
  testId?: string;
}

interface ExpandableActionMenuProps {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  actions: ExpandableActionItem[];
  onClose: () => void;
  title?: string;
  hapticsEnabled?: boolean;
  hapticIntensity?: 'light' | 'medium' | 'strong';
}

/**
 * Cohesive warm-ivory floating action sheet anchored cleanly above the `+` FAB.
 * Uses GPU-composited transform/opacity animations with gentle row stagger,
 * zero heavy backdrop blur, safe scroll locking, and Arrow/Escape navigation.
 */
export function ExpandableActionMenu({
  open,
  anchorRef,
  actions,
  onClose,
  title = 'Quick add',
  hapticsEnabled = true,
  hapticIntensity = 'medium',
}: ExpandableActionMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);
  const openedByKeyboardRef = useRef(false);

  // Move focus to the menu container (not row 1) so no harsh outline appears
  // automatically on touch/mouse open while Arrow/Escape keys stay active.
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      openedByKeyboardRef.current = false;
      const focusTimer = window.setTimeout(() => {
        menuRef.current?.focus({ preventScroll: true });
      }, 24);
      return () => window.clearTimeout(focusTimer);
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      anchorRef.current?.focus({ preventScroll: true });
    }
  }, [open, anchorRef]);

  // Prevent background page scrolling while the quick add sheet is open.
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    const prevOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'contain';
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.overscrollBehavior = prevOverscroll;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const items = Array.from(
          menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [],
        );
        if (items.length === 0) return;
        e.preventDefault();
        openedByKeyboardRef.current = true;
        const activeIdx = items.indexOf(document.activeElement as HTMLButtonElement);
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx =
          activeIdx < 0
            ? e.key === 'ArrowDown'
              ? 0
              : items.length - 1
            : (activeIdx + delta + items.length) % items.length;
        items[nextIdx]?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  const anchorRect = anchorRef.current?.getBoundingClientRect();
  const bottomOffsetPx = anchorRect
    ? Math.max(82, window.innerHeight - anchorRect.top + 14)
    : 88;
  const rightOffsetPx = anchorRect
    ? Math.max(14, window.innerWidth - anchorRect.right)
    : 14;

  return createPortal(
    <div
      data-testid="expandable-action-menu-root"
      aria-hidden={!open || undefined}
      className={`qa-theme fixed inset-0 z-[55] md:hidden ${open ? 'pointer-events-auto' : 'pointer-events-none'}`}
    >
      {/* Gentle scrim without expensive backdrop blur */}
      <div
        onClick={onClose}
        style={{
          opacity: open ? 1 : 0,
          transition: open
            ? 'opacity 200ms cubic-bezier(0.22, 1, 0.36, 1)'
            : 'opacity 150ms cubic-bezier(0.4, 0, 1, 1)',
        }}
        className="qa-sheet-scrim absolute inset-0 bg-[var(--qa-scrim)]"
      />

      {/* Unified warm-ivory floating action sheet rising cleanly from the `+` button */}
      <div
        ref={menuRef}
        tabIndex={-1}
        role="menu"
        aria-label={title}
        data-testid="expandable-action-menu"
        style={{
          bottom: `${bottomOffsetPx}px`,
          right: `${rightOffsetPx}px`,
          transformOrigin: 'bottom right',
          opacity: open ? 1 : 0,
          transform: open
            ? 'translate3d(0, 0, 0) scale(1)'
            : 'translate3d(0, 14px, 0) scale(0.92)',
          transition: open
            ? 'opacity 180ms cubic-bezier(0.22, 1, 0.36, 1), transform 230ms cubic-bezier(0.22, 1, 0.36, 1)'
            : 'opacity 130ms cubic-bezier(0.4, 0, 1, 1), transform 150ms cubic-bezier(0.4, 0, 1, 1)',
          boxShadow: 'var(--qa-shadow)',
          borderColor: 'var(--qa-ring)',
        }}
        className="qa-sheet-panel absolute w-[min(296px,calc(100vw-28px))] overflow-hidden rounded-[22px] border bg-[var(--qa-surface)] py-1.5 outline-none will-change-[transform,opacity]"
      >
        <div className="divide-y divide-[var(--qa-border)]">
          {actions.map((item, idx) => {
            const Icon = item.icon;
            const reverseIdx = actions.length - 1 - idx;
            const enterDelayMs = open ? reverseIdx * 28 : 0;
            return (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                tabIndex={open ? 0 : -1}
                data-testid={item.testId}
                onClick={() => {
                  triggerHapticLight(hapticsEnabled, hapticIntensity);
                  onClose();
                  item.onSelect();
                }}
                style={{
                  opacity: open ? 1 : 0,
                  transform: open ? 'translate3d(0, 0, 0)' : 'translate3d(0, 6px, 0)',
                  transition: open
                    ? `opacity 180ms cubic-bezier(0.22, 1, 0.36, 1) ${enterDelayMs}ms, transform 220ms cubic-bezier(0.22, 1, 0.36, 1) ${enterDelayMs}ms`
                    : 'opacity 110ms cubic-bezier(0.4, 0, 1, 1)',
                }}
                className="qa-sheet-row group flex min-h-[60px] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors duration-100 hover:bg-[var(--qa-sage-hover)] active:bg-[var(--qa-sage-soft)] focus-visible:bg-[var(--qa-sage-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--qa-forest)]/30"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[var(--qa-sage-soft)] text-[var(--qa-forest-ink)]">
                  <Icon aria-hidden={true} className="h-[19px] w-[19px]" strokeWidth={1.85} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-semibold leading-snug tracking-[-0.01em] text-[var(--qa-ink)]">
                    {item.label}
                  </span>
                  <span className="mt-0.5 block truncate text-[12px] leading-tight text-[var(--qa-muted)]">
                    {item.description}
                  </span>
                </span>
                <ChevronRight
                  aria-hidden={true}
                  strokeWidth={1.8}
                  className="h-4 w-4 shrink-0 text-[var(--qa-faint)] transition-transform duration-150 group-active:translate-x-0.5"
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
}
