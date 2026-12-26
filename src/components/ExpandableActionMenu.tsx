import { useEffect, useRef, type ComponentType, type RefObject } from 'react';
import { createPortal } from 'react-dom';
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
 * Anchored quick-create menu that grows smoothly upward from the `+` FAB
 * instead of jumping to a detached modal sheet. Supports Arrow/Escape keys
 * and returns focus cleanly to the anchor button on dismiss.
 */
export function ExpandableActionMenu({
  open,
  anchorRef,
  actions,
  onClose,
  title = 'Quick create',
  hapticsEnabled = true,
  hapticIntensity = 'medium',
}: ExpandableActionMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      const focusTimer = window.setTimeout(() => {
        const firstItem = menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
        firstItem?.focus();
      }, 40);
      return () => window.clearTimeout(focusTimer);
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      anchorRef.current?.focus();
    }
  }, [open, anchorRef]);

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
        const activeIdx = items.indexOf(document.activeElement as HTMLButtonElement);
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx =
          activeIdx < 0 ? 0 : (activeIdx + delta + items.length) % items.length;
        items[nextIdx]?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  const anchorRect = anchorRef.current?.getBoundingClientRect();
  const bottomOffsetPx = anchorRect
    ? Math.max(76, window.innerHeight - anchorRect.top + 12)
    : 84;
  const rightOffsetPx = anchorRect
    ? Math.max(12, window.innerWidth - anchorRect.right)
    : 14;

  return createPortal(
    <div
      data-testid="expandable-action-menu-root"
      aria-hidden={!open || undefined}
      className={`fixed inset-0 z-[55] md:hidden ${open ? 'pointer-events-auto' : 'pointer-events-none'}`}
    >
      {/* Scrim */}
      <div
        onClick={onClose}
        style={{
          opacity: open ? 1 : 0,
          transition: 'opacity 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="absolute inset-0 bg-[var(--bg-scrim)] backdrop-blur-[2px] motion-reduce:!transition-none"
      />

      {/* Expanding vertical stack anchored to the `+` FAB */}
      <div
        ref={menuRef}
        role="menu"
        aria-label={title}
        data-testid="expandable-action-menu"
        style={{
          bottom: `${bottomOffsetPx}px`,
          right: `${rightOffsetPx}px`,
          transformOrigin: 'bottom right',
          opacity: open ? 1 : 0,
          transform: open ? 'translate3d(0, 0, 0) scale(1)' : 'translate3d(0, 12px, 0) scale(0.86)',
          transition:
            'opacity 200ms cubic-bezier(0.22, 1, 0.36, 1), transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="absolute flex w-[min(284px,calc(100vw-28px))] flex-col gap-2 will-change-[transform,opacity] motion-reduce:!transform-none motion-reduce:!transition-none"
      >
        {actions.map((item, idx) => {
          const Icon = item.icon;
          const reverseIdx = actions.length - 1 - idx;
          const enterDelayMs = open ? reverseIdx * 32 : 0;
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
                transform: open ? 'translate3d(0, 0, 0)' : 'translate3d(0, 10px, 0)',
                transition: `opacity 180ms cubic-bezier(0.22, 1, 0.36, 1) ${enterDelayMs}ms, transform 240ms cubic-bezier(0.22, 1, 0.36, 1) ${enterDelayMs}ms`,
              }}
              className="pressable flex min-h-[54px] w-full items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-left shadow-[0_10px_28px_rgba(17,36,10,0.16)] hover:bg-[var(--bg-elevated-alt)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/55 focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-elevated)] motion-reduce:!transform-none motion-reduce:!transition-none"
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.iconContainerClass}`}
              >
                <Icon aria-hidden={true} className="h-[18px] w-[18px]" strokeWidth={2.1} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-bold leading-tight text-[var(--text-ink)]">
                  {item.label}
                </span>
                <span className="mt-0.5 block truncate text-[11.5px] leading-tight text-[var(--text-muted)]">
                  {item.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>,
    document.body,
  );
}
