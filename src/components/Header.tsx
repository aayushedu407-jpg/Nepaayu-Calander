import {
  ArrowLeftRight,
  Bell,
  HardDriveDownload,
  MoreVertical,
  Plus,
  Search,
  Settings,
} from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import type { TabId } from '../types/calendar';
import { MOTION_PRESETS } from '../utils/motion';
import { NepaayuLogo } from './NepaayuLogo';

interface HeaderProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  dueReminderCount: number;
  onOpenSearch: () => void;
  onOpenConverter: () => void;
  onOpenReminders: () => void;
  onAddBirthday: () => void;
  onOpenCreate?: () => void;
  onOpenBackup?: () => void;
}

const NAV_ITEMS: Array<{ id: TabId; label: string }> = [
  { id: 'calendar', label: 'Calendar' },
  { id: 'yearly', label: 'Year' },
  { id: 'birthdays', label: 'Birthdays' },
  { id: 'holidays', label: 'Holidays' },
  { id: 'alerts', label: 'Alerts' },
  { id: 'settings', label: 'Settings' },
];

export const Header = memo(function Header({
  activeTab,
  onSelectTab,
  dueReminderCount,
  onOpenSearch,
  onOpenConverter,
  onOpenReminders,
  onAddBirthday,
  onOpenCreate,
  onOpenBackup,
}: HeaderProps) {
  const headerRef = useRef<HTMLElement | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const handlePrimaryCreate = onOpenCreate ?? onAddBirthday;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId: number | null = null;

    const syncScrollAttr = () => {
      rafId = null;
      const el = headerRef.current;
      if (!el) return;
      const isScrolled = window.scrollY > 4;
      if (isScrolled) {
        if (el.getAttribute('data-scrolled') !== 'true') {
          el.setAttribute('data-scrolled', 'true');
        }
      } else if (el.hasAttribute('data-scrolled')) {
        el.removeAttribute('data-scrolled');
      }
    };

    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(syncScrollAttr);
    };

    syncScrollAttr();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!menuContainerRef.current?.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <header ref={headerRef} className="safe-top header-surface sticky top-0 z-30">
      <div className="mx-auto flex h-[54px] max-w-6xl items-center justify-between gap-2 px-4 sm:h-16 sm:gap-6 sm:px-6">
        {/* Brand mark + wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('calendar')}
          className="pressable font-display inline-flex min-h-[40px] min-w-0 shrink items-center gap-2 whitespace-nowrap rounded-xl px-1 text-[17px] font-extrabold tracking-tight text-[var(--text-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 sm:shrink-0 sm:text-lg"
        >
          <NepaayuLogo size={24} />
          <span className="truncate sm:hidden">Nepaayu</span>
          <span className="hidden truncate sm:inline">Nepaayu Calendar</span>
        </button>

        {/* Desktop navigation — clean typography with subtle active underline */}
        <nav aria-label="Primary" className="hidden items-center gap-5 md:flex">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`pressable relative shrink-0 whitespace-nowrap py-1.5 text-sm transition-colors ${
                  active
                    ? 'font-bold text-[var(--text-ink)]'
                    : 'font-medium text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  style={{
                    transform: active ? 'scaleX(1)' : 'scaleX(0.35)',
                    opacity: active ? 1 : 0,
                    transition: MOTION_PRESETS.tabSwitch.indicatorTransition,
                  }}
                  className="pointer-events-none absolute inset-x-0 -bottom-[2px] h-[2px] origin-center rounded-full bg-[var(--accent)] motion-reduce:!transition-none"
                />
              </button>
            );
          })}
        </nav>

        {/* Utility actions: mobile shows Brand + Search + Overflow menu; desktop shows Search, Converter, and + Create */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            data-testid="header-search-btn"
            onClick={onOpenSearch}
            aria-label="Search calendar"
            className="pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <Search aria-hidden="true" className="h-[19px] w-[19px]" strokeWidth={1.85} />
          </button>

          <button
            type="button"
            onClick={onOpenConverter}
            aria-label="Open BS to AD date converter"
            title="BS ↔ AD Converter"
            className="pressable hidden h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 md:flex"
          >
            <ArrowLeftRight aria-hidden="true" className="h-[19px] w-[19px]" strokeWidth={1.85} />
          </button>

          {/* Mobile Overflow Menu (Date Converter, Alerts & Sync, Backup & Restore, Settings) */}
          <div ref={menuContainerRef} className="relative md:hidden">
            <button
              type="button"
              data-testid="mobile-overflow-menu-btn"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label={
                dueReminderCount > 0
                  ? `More tools and settings (${dueReminderCount} alerts due)`
                  : 'More tools and settings'
              }
              className={`pressable relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 ${
                menuOpen || activeTab === 'settings'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                  : 'text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <MoreVertical aria-hidden="true" className="h-[19px] w-[19px]" strokeWidth={1.95} />
              {dueReminderCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--danger)] ring-2 ring-[var(--bg-canvas)]"
                />
              )}
            </button>

            {menuOpen && (
              <div
                role="menu"
                data-testid="mobile-overflow-menu"
                className="absolute right-0 top-[calc(100%+0.45rem)] z-50 w-60 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 shadow-xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenConverter();
                  }}
                  className="pressable flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
                >
                  <ArrowLeftRight aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--accent-ink)]" />
                  <span>BS ↔ AD Date Converter</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenReminders();
                  }}
                  className="pressable flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
                >
                  <span className="flex items-center gap-2.5">
                    <Bell aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--personal-ink)]" />
                    <span>Alerts & Sync Status</span>
                  </span>
                  {dueReminderCount > 0 && (
                    <span className="tabular-nums rounded-full bg-[var(--danger)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--danger-contrast)]">
                      {dueReminderCount > 99 ? '99+' : dueReminderCount}
                    </span>
                  )}
                </button>

                {onOpenBackup && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenBackup();
                    }}
                    className="pressable flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
                  >
                    <HardDriveDownload aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--birthday-ink)]" />
                    <span>Backup & Restore</span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onSelectTab('settings');
                  }}
                  className={`pressable flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold hover:bg-[var(--bg-subtle)] ${
                    activeTab === 'settings' ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]' : 'text-[var(--text-ink)]'
                  }`}
                >
                  <Settings aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  <span>Settings</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            data-testid="desktop-create-btn"
            onClick={handlePrimaryCreate}
            className="pressable ml-2 hidden h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 md:inline-flex"
          >
            <Plus aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2.4} />
            <span>Create</span>
          </button>
        </div>
      </div>
    </header>
  );
});
