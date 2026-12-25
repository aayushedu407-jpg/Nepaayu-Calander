import { Cake, CalendarDays, Plus, Sparkles } from 'lucide-react';
import { memo, useEffect, useState } from 'react';
import type { HapticIntensity, TabId } from '../types/calendar';
import { triggerHapticLight } from '../utils/haptics';
import { MOTION_DURATION_MS, MOTION_EASING } from '../utils/motion';

interface BottomNavProps {
  activeTab: TabId;
  /** Kept for compatibility; docked bar only hides for soft keyboard or active modal/sheet overlays. */
  forceVisible?: boolean;
  hiddenForOverlay?: boolean;
  hapticsEnabled?: boolean;
  hapticIntensity?: HapticIntensity;
  onSelectTab: (tab: TabId) => void;
  onAddBirthday: () => void;
  onOpenCreate?: () => void;
  isHomepage?: boolean;
}

const NAV_ITEMS: Array<{
  id: Exclude<TabId, 'settings' | 'yearly' | 'alerts'>;
  label: string;
  icon: typeof CalendarDays;
}> = [
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'birthdays', label: 'Birthdays', icon: Cake },
  { id: 'holidays', label: 'Holidays', icon: Sparkles },
];

const SETTLE_EASING = MOTION_EASING.standard;

function isEditableElementFocused(): boolean {
  if (typeof document === 'undefined') return false;
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return false;
  const tag = active.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return active.isContentEditable;
}

export const BottomNav = memo(function BottomNav({
  activeTab,
  hiddenForOverlay = false,
  hapticsEnabled = true,
  hapticIntensity = 'medium',
  onSelectTab,
  onAddBirthday,
  onOpenCreate,
  isHomepage = false,
}: BottomNavProps) {
  const activeIndex = NAV_ITEMS.findIndex((item) => item.id === activeTab);
  const pillVisible = activeIndex >= 0;
  const safeIndex = pillVisible ? activeIndex : 0;

  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // Tuck bottom navigation cleanly when the software keyboard is open so it never floats over inputs.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vv = window.visualViewport;
    let baselineHeight = window.innerHeight;

    const syncKeyboardState = () => {
      if (window.innerHeight > baselineHeight) {
        baselineHeight = window.innerHeight;
      }
      const viewportHeight = vv ? vv.height : window.innerHeight;
      const heightCompressed = baselineHeight - viewportHeight > 130;
      setKeyboardOpen(heightCompressed && isEditableElementFocused());
    };

    const onFocusChange = () => {
      window.setTimeout(syncKeyboardState, 60);
    };

    vv?.addEventListener('resize', syncKeyboardState);
    window.addEventListener('resize', syncKeyboardState, { passive: true });
    document.addEventListener('focusin', onFocusChange);
    document.addEventListener('focusout', onFocusChange);

    return () => {
      vv?.removeEventListener('resize', syncKeyboardState);
      window.removeEventListener('resize', syncKeyboardState);
      document.removeEventListener('focusin', onFocusChange);
      document.removeEventListener('focusout', onFocusChange);
    };
  }, []);

  const hidden = hiddenForOverlay || keyboardOpen;

  const handleTabClick = (tabId: TabId) => {
    triggerHapticLight(hapticsEnabled, hapticIntensity);
    if (tabId !== activeTab) {
      onSelectTab(tabId);
    }
  };

  const handleQuickAddClick = () => {
    triggerHapticLight(hapticsEnabled, hapticIntensity);
    (onOpenCreate ?? onAddBirthday)();
  };

  return (
    <div
      style={{
        transform: hidden ? 'translate3d(0, 100%, 0)' : 'translate3d(0, 0, 0)',
        opacity: hidden ? 0 : 1,
        transitionProperty: 'transform, opacity',
        transitionDuration: `${MOTION_DURATION_MS.navCompact}ms, ${MOTION_DURATION_MS.ui}ms`,
        transitionTimingFunction: `${SETTLE_EASING}, ${SETTLE_EASING}`,
      }}
      data-scroll-stage="expanded"
      data-scroll-hidden={hidden ? 'true' : 'false'}
      data-home-nav={isHomepage ? 'true' : undefined}
      aria-hidden={hidden || undefined}
      className={`fixed inset-x-0 bottom-0 z-40 will-change-[transform,opacity] motion-reduce:!transform-none motion-reduce:!transition-none md:hidden ${
        isHomepage ? 'home-bottom-nav-wrap pointer-events-none' : 'frosted-glass-bar safe-bottom-nav'
      } ${!isHomepage && hidden ? 'pointer-events-none' : !isHomepage ? 'pointer-events-auto' : ''}`}
    >
      <div
        className={`mx-auto flex w-full items-center ${
          isHomepage
            ? `max-w-[440px] gap-2.5 px-3.5 pt-2 ${hidden ? 'pointer-events-none' : 'pointer-events-auto'}`
            : 'max-w-[460px] gap-2 px-3 pt-1.5'
        }`}
      >
        <nav
          aria-label="Mobile navigation"
          className={`relative flex min-w-0 flex-1 items-center rounded-full p-1 ${
            isHomepage
              ? 'home-bottom-nav-bar h-[54px]'
              : 'h-[52px] bg-[var(--bg-secondary)]'
          }`}
        >
          {/* Gliding active selection pill */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1 left-1 top-1 rounded-full bg-[var(--accent)] will-change-[transform,opacity] motion-reduce:!transition-none"
            style={{
              width: `calc((100% - 0.5rem) / ${NAV_ITEMS.length})`,
              opacity: pillVisible ? 1 : 0,
              transform: `translate3d(${safeIndex * 100}%, 0, 0)`,
              transitionProperty: 'transform, opacity',
              transitionDuration: `${isHomepage ? 200 : MOTION_DURATION_MS.viewEnter}ms, ${MOTION_DURATION_MS.micro}ms`,
              transitionTimingFunction: `${SETTLE_EASING}, ${SETTLE_EASING}`,
            }}
          />

          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                aria-label={item.label}
                tabIndex={hidden ? -1 : undefined}
                onClick={() => handleTabClick(item.id)}
                className={`pressable relative z-10 flex h-full min-h-[44px] min-w-0 flex-1 flex-col items-center justify-center rounded-full px-0.5 focus-visible:outline-2 focus-visible:outline-offset-1 ${
                  isHomepage ? 'gap-[3px]' : 'gap-0.5'
                } ${
                  active
                    ? 'text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                }`}
              >
                <span className="relative flex h-[18px] w-[18px] items-center justify-center">
                  <Icon
                    aria-hidden="true"
                    className={isHomepage ? 'h-[19px] w-[19px]' : 'h-[18px] w-[18px]'}
                    strokeWidth={active ? 2.2 : 1.8}
                  />
                </span>
                <span
                  className={`max-w-full truncate leading-none tracking-tight ${
                    isHomepage ? 'text-[10.5px]' : 'text-[11px]'
                  } ${active ? 'font-bold' : 'font-medium'}`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Integrated quick-add action button matching docked bar height */}
        <button
          type="button"
          data-testid="bottom-nav-create-btn"
          tabIndex={hidden ? -1 : undefined}
          onClick={handleQuickAddClick}
          aria-label="Create birthday, reminder, or event"
          className={`pressable flex shrink-0 items-center justify-center rounded-full text-[var(--accent-contrast)] hover:brightness-[1.06] focus-visible:outline-2 focus-visible:outline-offset-2 ${
            isHomepage ? 'home-bottom-nav-fab h-[54px] w-[54px]' : 'frosted-glass-fab h-[50px] w-[50px]'
          }`}
        >
          <Plus aria-hidden="true" className={isHomepage ? 'h-6 w-6' : 'h-[22px] w-[22px]'} strokeWidth={2.3} />
        </button>
      </div>
    </div>
  );
});
