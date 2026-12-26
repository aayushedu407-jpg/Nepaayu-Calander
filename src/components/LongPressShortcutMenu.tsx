import { useEffect, useRef, type ComponentType } from 'react';
import { createPortal } from 'react-dom';
import { triggerHapticLight } from '../utils/haptics';

export interface TabShortcutItem {
  id: string;
  label: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean }>;
  onSelect: () => void;
}

interface LongPressShortcutMenuProps {
  open: boolean;
  anchorRect: { left: number; width: number; top: number } | null;
  title: string;
  shortcuts: TabShortcutItem[];
  onClose: () => void;
  hapticsEnabled?: boolean;
  hapticIntensity?: 'light' | 'medium' | 'strong';
}

/**
 * Compact contextual shortcut popover anchored directly above a long-pressed bottom tab.
 */
export function LongPressShortcutMenu({
  open,
  anchorRect,
  title,
  shortcuts,
  onClose,
  hapticsEnabled = true,
  hapticIntensity = 'medium',
}: LongPressShortcutMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => {
      menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    }, 30);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || !anchorRect || typeof document === 'undefined') return null;

  const menuWidth = 216;
  const idealLeft = anchorRect.left + anchorRect.width / 2 - menuWidth / 2;
  const clampedLeft = Math.max(12, Math.min(window.innerWidth - menuWidth - 12, idealLeft));
  const bottomPx = Math.max(76, window.innerHeight - anchorRect.top + 10);

  return createPortal(
    <div
      data-testid="tab-shortcut-menu-backdrop"
      className="fixed inset-0 z-[58] bg-[var(--bg-scrim)]/45 backdrop-blur-[1px] md:hidden"
      onClick={onClose}
    >
      <div
        ref={menuRef}
        role="menu"
        aria-label={`${title} shortcuts`}
        data-testid="tab-shortcut-menu"
        onClick={(e) => e.stopPropagation()}
        style={{
          left: `${clampedLeft}px`,
          bottom: `${bottomPx}px`,
          width: `${menuWidth}px`,
          transformOrigin: 'bottom center',
        }}
        className="animate-fade-slide fixed rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 shadow-[0_12px_32px_rgba(17,36,10,0.2)] motion-reduce:!animate-none"
      >
        <p className="px-2.5 pb-1 pt-1 text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
          {title} shortcuts
        </p>
        {shortcuts.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              onClick={() => {
                triggerHapticLight(hapticsEnabled, hapticIntensity);
                onClose();
                item.onSelect();
              }}
              className="pressable flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-semibold text-[var(--text-ink)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)] focus-visible:outline-2 focus-visible:outline-offset-1"
            >
              <Icon aria-hidden={true} className="h-4 w-4 shrink-0 text-[var(--accent-ink)]" strokeWidth={2} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>,
    document.body,
  );
}
