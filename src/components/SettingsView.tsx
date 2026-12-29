import {
  AlertTriangle,
  Bell,
  CalendarCog,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  Globe,
  Info,
  LayoutDashboard,
  Loader2,
  LogOut,
  Palette,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type {
  AppPreferences,
  BackupScope,
  ContactConflictStrategy,
  DateDisplayMode,
  FestivalThemeId,
  GoogleContactsSyncMeta,
  HapticIntensity,
  HolidayAccentStyle,
  NotificationSoundMode,
  PhotoSyncOverwritePreference,
  ResolvedFestivalId,
  ThemeMode,
  WeekStartDay,
} from '../types/calendar';
import {
  triggerHapticConfirm,
  triggerHapticLight,
  triggerHapticSelection,
  triggerHapticTest,
} from '../utils/haptics';
import { WEEKLY_HOLIDAY_PROFILES } from '../utils/holidayRules';
import { MOTION_PRESETS } from '../utils/motion';
import type { UnifiedNotificationPermission } from '../utils/nativeNotifications';
import { BACKUP_VERSION } from '../utils/storage';
import { FESTIVAL_THEMES, HOLIDAY_COLOR_PRESETS, getFestivalMeta } from '../utils/themes';
import { CollapsingPageHeader } from './CollapsingPageHeader';
import { GoogleSetupHelpCard } from './GoogleSetupHelpCard';
import { NepaayuLogo } from './NepaayuLogo';

interface SettingsViewProps {
  preferences: AppPreferences;
  detectedFestival: ResolvedFestivalId;
  activeFestival: ResolvedFestivalId;
  dynamicColorSupported: boolean;
  birthdaysCount: number;
  linkedContactsCount: number;
  customHolidaysCount: number;
  customRemindersCount?: number;
  driveBackupSummary?: string;
  isNativePlatform: boolean;
  notifPermission: UnifiedNotificationPermission;
  googleConnected: boolean;
  googleUserEmail: string | null;
  googleUserName: string | null;
  googleAuthError: string | null;
  isConnectingGoogle: boolean;
  contactsSyncMeta: GoogleContactsSyncMeta;
  isSyncingContacts: boolean;
  contactsConflictsCount: number;
  onConnectGoogle: () => Promise<string | null>;
  onDisconnectGoogle: () => Promise<void>;
  onSyncContactsNow: () => Promise<void>;
  onOpenImportGoogleContacts: () => void;
  onOpenContactsConflicts: () => void;
  onUpdateContactsSyncMeta: (patch: Partial<GoogleContactsSyncMeta>) => void;
  onUpdatePreferences: (patch: Partial<AppPreferences>) => void;
  onToggleNotifications: (enabled: boolean) => void;
  onRequestNotificationPermission: () => void;
  onTestNotification: () => void;
  onOpenBackup: (scope?: BackupScope) => void;
  previewFestivalTheme?: FestivalThemeId | null;
  onPreviewFestivalTheme?: (theme: FestivalThemeId | null) => void;
  focusSection?: 'prefs' | 'dashboard' | 'contacts' | null;
  onFocusHandled?: () => void;
  onHeaderCollapseChange?: (title: string | null) => void;
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
  disabled = false,
  skipDefaultHaptic = false,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  skipDefaultHaptic?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p
          className={`text-sm font-semibold ${
            disabled ? 'text-[var(--text-disabled)]' : 'text-[var(--text-ink)]'
          }`}
        >
          {title}
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        disabled={disabled}
        onClick={() => {
          if (!skipDefaultHaptic) {
            triggerHapticSelection();
          }
          onChange(!checked);
        }}
        className="pressable toggle-track"
      >
        <span aria-hidden="true" className="toggle-thumb" />
      </button>
    </div>
  );
}

function SettingsGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <h3 className="px-1.5 text-[12px] font-semibold tracking-wide text-[var(--text-muted)]">
        {title}
      </h3>
      <div className="botanical-card divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[22px]">
        {children}
      </div>
    </div>
  );
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function SettingsSection({
  id,
  icon,
  title,
  subtitle,
  open,
  onToggle,
  children,
}: {
  id: string;
  icon: ReactNode;
  title: string;
  subtitle: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const isFirstRenderRef = useRef(true);
  const rafRef = useRef<number | null>(null);
  const [rendered, setRendered] = useState(open);

  useLayoutEffect(() => {
    const outer = outerRef.current;
    if (!outer) return;

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      outer.style.height = open ? 'auto' : '0px';
      outer.style.opacity = open ? '1' : '0';
      outer.style.overflow = open ? 'visible' : 'hidden';
      setRendered(open);
      return;
    }

    if (prefersReducedMotion()) {
      outer.style.transition = 'none';
      outer.style.height = open ? 'auto' : '0px';
      outer.style.opacity = open ? '1' : '0';
      outer.style.overflow = open ? 'visible' : 'hidden';
      setRendered(open);
      return;
    }

    if (open) {
      setRendered(true);
      outer.style.overflow = 'hidden';
      const currentHeight = outer.getBoundingClientRect().height;
      outer.style.transition = 'none';
      outer.style.height = `${currentHeight}px`;
      outer.style.opacity = currentHeight > 0 ? outer.style.opacity || '1' : '0';
      void outer.offsetHeight;

      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const inner = innerRef.current;
        if (!outerRef.current || !inner) return;
        const targetHeight = inner.scrollHeight;
        outerRef.current.style.transition =
          'height 280ms var(--motion-ease-standard), opacity 220ms var(--motion-ease-gentle)';
        outerRef.current.style.height = `${targetHeight}px`;
        outerRef.current.style.opacity = '1';
      });
    } else {
      const currentHeight = outer.getBoundingClientRect().height;
      const currentOpacity = window.getComputedStyle(outer).opacity || '1';
      outer.style.overflow = 'hidden';
      outer.style.transition = 'none';
      outer.style.height = `${currentHeight}px`;
      outer.style.opacity = currentOpacity;
      void outer.offsetHeight;

      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        if (!outerRef.current) return;
        outerRef.current.style.transition =
          'height 240ms var(--motion-ease-standard), opacity 180ms var(--motion-ease-gentle)';
        outerRef.current.style.height = '0px';
        outerRef.current.style.opacity = '0';
      });
    }

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [open]);

  const handleTransitionEnd = (e: React.TransitionEvent<HTMLDivElement>) => {
    if (e.target !== outerRef.current || e.propertyName !== 'height') return;
    const outer = outerRef.current;
    if (!outer) return;
    if (outer.dataset.open === 'true') {
      outer.style.transition = '';
      outer.style.height = 'auto';
      outer.style.opacity = '1';
      outer.style.overflow = 'visible';
    } else {
      outer.style.transition = '';
      outer.style.height = '0px';
      outer.style.opacity = '0';
      outer.style.overflow = 'hidden';
      setRendered(false);
    }
  };

  return (
    <section aria-labelledby={`settings-heading-${id}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`settings-panel-${id}`}
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-[var(--bg-surface-alt)] active:bg-[var(--bg-subtle)]/70 sm:px-5"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]"
          >
            {icon}
          </span>
          <div className="min-w-0">
            <h4
              id={`settings-heading-${id}`}
              className="font-display text-[14px] font-semibold text-[var(--text-ink)] sm:text-[15px]"
            >
              {title}
            </h4>
            <p className="truncate text-[12px] text-[var(--text-muted)]">{subtitle}</p>
          </div>
        </div>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            open ? 'rotate-180' : 'rotate-0'
          }`}
        />
      </button>

      <div
        id={`settings-panel-${id}`}
        ref={outerRef}
        data-open={open}
        inert={!open || undefined}
        onTransitionEnd={handleTransitionEnd}
      >
        <div ref={innerRef}>
          {(rendered || open) && (
            <div className="border-t border-[var(--border-hairline)] px-4 pb-4 pt-3.5 sm:px-5">
              {children}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function SettingsView({
  preferences,
  detectedFestival,
  activeFestival,
  dynamicColorSupported,
  birthdaysCount,
  linkedContactsCount,
  customHolidaysCount,
  customRemindersCount = 0,
  driveBackupSummary = 'Local & Google Drive',
  isNativePlatform,
  notifPermission,
  googleConnected,
  googleUserEmail,
  googleUserName,
  googleAuthError,
  isConnectingGoogle,
  contactsSyncMeta,
  isSyncingContacts,
  contactsConflictsCount,
  onConnectGoogle,
  onDisconnectGoogle,
  onSyncContactsNow,
  onOpenImportGoogleContacts,
  onOpenContactsConflicts,
  onUpdateContactsSyncMeta,
  onUpdatePreferences,
  onToggleNotifications,
  onRequestNotificationPermission,
  onTestNotification,
  onOpenBackup,
  previewFestivalTheme = null,
  onPreviewFestivalTheme,
  focusSection = null,
  onFocusHandled,
  onHeaderCollapseChange,
}: SettingsViewProps) {
  const [confirmDisconnectContacts, setConfirmDisconnectContacts] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    contacts: false,
    rules: false,
    appearance: false,
    holidayLook: false,
    festivals: false,
    prefs: false,
    dashboard: false,
    about: false,
  });

  useEffect(() => {
    if (!focusSection) return;
    setOpenSections((prev) => ({ ...prev, [focusSection]: true }));
    const timer = window.setTimeout(() => {
      document
        .getElementById(`settings-heading-${focusSection}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      onFocusHandled?.();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [focusSection, onFocusHandled]);

  const toggleSection = (key: string) => {
    triggerHapticSelection();
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const detectedMeta = getFestivalMeta(detectedFestival);
  const activeMeta = getFestivalMeta(activeFestival);

  const formattedLastSync = (() => {
    if (!contactsSyncMeta.lastSyncAt) return 'Never synced yet';
    const d = new Date(contactsSyncMeta.lastSyncAt);
    if (Number.isNaN(d.getTime())) return 'Unknown';
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(d);
  })();

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 px-3.5 py-3.5 sm:space-y-6 sm:px-6 sm:py-6">
      <CollapsingPageHeader compactTitle="Settings" onCollapseChange={onHeaderCollapseChange}>
        <div className="px-0.5">
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-[var(--text-ink)] sm:text-[28px]">
            Settings
          </h2>
          <p className="mt-0.5 text-[12px] font-medium text-[var(--text-muted)] sm:text-[13px]">
            Google sync, JSON &amp; Drive backups, holiday rules, and themes.
          </p>
        </div>
      </CollapsingPageHeader>

      {/* Group 0: Language & Numeral Script (single authoritative switcher) */}
      <SettingsGroup title="Language &amp; Numerals">
        <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]"
            >
              <Globe className="h-[18px] w-[18px]" strokeWidth={1.9} />
            </span>
            <div className="min-w-0">
              <p className="font-display text-[14px] font-semibold text-[var(--text-ink)] sm:text-[15px]">
                Script &amp; language
              </p>
              <p className="text-[12px] text-[var(--text-muted)]">
                Switch dates, months, and numerals across all tabs.
              </p>
            </div>
          </div>

          <div
            role="group"
            aria-label="Language and numeral script"
            className="grid w-full shrink-0 grid-cols-2 gap-1 rounded-[14px] bg-[var(--bg-subtle)] p-1 sm:w-[220px]"
          >
            <button
              type="button"
              data-testid="settings-script-ne"
              aria-pressed={preferences.digitScript === 'ne'}
              onClick={() => {
                triggerHapticSelection();
                onUpdatePreferences({ digitScript: 'ne' });
              }}
              className={`pressable h-9 whitespace-nowrap rounded-[10px] px-2.5 text-[12px] font-semibold ${
                preferences.digitScript === 'ne'
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
              }`}
            >
              नेपाली ०–९
            </button>
            <button
              type="button"
              data-testid="settings-script-en"
              aria-pressed={preferences.digitScript === 'en'}
              onClick={() => {
                triggerHapticSelection();
                onUpdatePreferences({ digitScript: 'en' });
              }}
              className={`pressable h-9 whitespace-nowrap rounded-[10px] px-2.5 text-[12px] font-semibold ${
                preferences.digitScript === 'en'
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
              }`}
            >
              English 0–9
            </button>
          </div>
        </div>
      </SettingsGroup>

      {/* Group 1: Data & Sync */}
      <SettingsGroup title="Data & Sync">
        <button
          type="button"
          onClick={() => onOpenBackup('full')}
          className="pressable flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--bg-surface-alt)] sm:px-5"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]"
            >
              <Database className="h-[18px] w-[18px]" strokeWidth={1.9} />
            </span>
            <div className="min-w-0">
              <span className="font-display block text-[14px] font-semibold text-[var(--text-ink)] sm:text-[15px]">
                Backup &amp; Restore
              </span>
              <span className="tabular-nums block truncate text-[12px] text-[var(--text-muted)]">
                {birthdaysCount} birthdays · {customHolidaysCount} holidays · {customRemindersCount}{' '}
                reminders
                {driveBackupSummary && driveBackupSummary !== 'Local & Drive'
                  ? ` · ${driveBackupSummary}`
                  : ''}
              </span>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
        </button>

        <SettingsSection
          id="contacts"
          icon={<Users className="h-[18px] w-[18px]" strokeWidth={1.9} />}
          title="Google Contacts Sync"
          subtitle={
            googleConnected
              ? `${googleUserEmail ?? googleUserName ?? 'Connected'} · ${linkedContactsCount} linked`
              : contactsSyncMeta.lastAccountEmail
                ? `Reconnect ${contactsSyncMeta.lastAccountEmail} · ${linkedContactsCount} linked`
                : 'Two-way BS birthday & photo sync'
          }
          open={openSections.contacts}
          onToggle={() => toggleSection('contacts')}
        >
          {!googleConnected ? (
            <div className="space-y-3">
              <div className="rounded-[16px] bg-[var(--bg-surface-alt)] p-3.5 text-[12px] leading-relaxed text-[var(--text-muted)]">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-ink)]" />
                <div>
                  <p className="font-bold text-[var(--text-ink)]">Minimum Permissions &amp; Privacy</p>
                  <p className="mt-1">
                    Nepaayu uses Google OAuth 2.0 and requests Google Contacts access solely to read
                    names, birthdays, phone numbers, and photos for two-way birthday sync. OAuth
                    tokens remain strictly in memory and are never written to disk or shared with
                    external servers.
                  </p>
                </div>
              </div>
            </div>

            {contactsSyncMeta.lastAccountEmail && (
              <div className="rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs text-[var(--text-muted)]">
                <p className="font-semibold text-[var(--text-ink)]">
                  Signed out after restart · {contactsSyncMeta.lastAccountEmail}
                </p>
                <p className="mt-0.5 leading-relaxed">
                  For security, OAuth tokens stay strictly in memory. Reconnect your Google account
                  to resume automatic Drive backups and Contacts sync.
                </p>
              </div>
            )}

            {googleAuthError && (
              <GoogleSetupHelpCard
                compact
                message={googleAuthError}
                onRetry={() => void onConnectGoogle()}
                retrying={isConnectingGoogle}
              />
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isConnectingGoogle}
                onClick={() => void onConnectGoogle()}
                className="pressable disabled-control inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-contrast)]"
              >
                {isConnectingGoogle && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {contactsSyncMeta.lastAccountEmail
                    ? 'Reconnect Google Account'
                    : 'Connect Google Account'}
                </span>
              </button>
              <button
                type="button"
                onClick={onOpenImportGoogleContacts}
                className="pressable inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-ink)]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Import Birthdays</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] bg-[var(--bg-surface-alt)] px-3.5 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[var(--text-ink)]">
                  {googleUserName || 'Google Account Connected'}
                </p>
                <p className="truncate text-xs text-[var(--text-muted)]">
                  {googleUserEmail ?? 'Active session'} · {linkedContactsCount} linked birthdays
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isSyncingContacts}
                  onClick={() => void onSyncContactsNow()}
                  className="pressable disabled-control inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-contrast)]"
                >
                  {isSyncingContacts ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span>Sync Now</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenImportGoogleContacts}
                  className="pressable inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-ink)] ring-1 ring-[var(--border-hairline)]"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--accent-ink)]" />
                  <span>Import</span>
                </button>
              </div>
            </div>

            {contactsConflictsCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--warning-border)] bg-[var(--warning-soft)] px-3.5 py-2.5">
                <span className="text-xs font-semibold text-[var(--warning-ink)]">
                  {contactsConflictsCount} sync conflict{contactsConflictsCount === 1 ? '' : 's'} waiting for review
                </span>
                <button
                  type="button"
                  onClick={onOpenContactsConflicts}
                  className="pressable inline-flex min-h-[40px] items-center rounded-full bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent-contrast)]"
                >
                  Resolve Conflicts
                </button>
              </div>
            )}

            <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
              <ToggleRow
                title="Automatic two-way sync"
                description={
                  isNativePlatform
                    ? 'Syncs linked birthdays when you open or resume Nepaayu and checks periodically via Android JobScheduler while signed in.'
                    : 'Syncs linked birthdays automatically when you open Nepaayu with an active Google session.'
                }
                checked={contactsSyncMeta.autoSyncEnabled}
                onChange={(val) => onUpdateContactsSyncMeta({ autoSyncEnabled: val })}
              />
            </div>

            {/* Conflict & Photo rules */}
            <div className="grid grid-cols-1 gap-3 border-t border-[var(--border-hairline)] pt-3 sm:grid-cols-2">
              <div>
                <p className="mb-1.5 text-xs font-semibold text-[var(--text-muted)]">
                  Birthday conflict rule
                </p>
                <div className="grid grid-cols-3 gap-1 rounded-2xl bg-[var(--bg-subtle)] p-1">
                  {(
                    [
                      { id: 'ask', label: 'Ask me' },
                      { id: 'prefer-nepaayu', label: 'Nepaayu BS' },
                      { id: 'prefer-google', label: 'Google' },
                    ] as Array<{ id: ContactConflictStrategy; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={contactsSyncMeta.conflictStrategy === opt.id}
                      onClick={() => {
                        triggerHapticSelection();
                        onUpdateContactsSyncMeta({ conflictStrategy: opt.id });
                      }}
                      className={`pressable min-h-[40px] rounded-xl text-[12px] font-semibold ${
                        contactsSyncMeta.conflictStrategy === opt.id
                          ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-[var(--text-muted)]">
                  Photo overwrite rule
                </p>
                <div className="grid grid-cols-3 gap-1 rounded-2xl bg-[var(--bg-subtle)] p-1">
                  {(
                    [
                      { id: 'ask', label: 'Ask me' },
                      { id: 'prefer-google', label: 'Google' },
                      { id: 'prefer-custom', label: 'Custom' },
                    ] as Array<{ id: PhotoSyncOverwritePreference; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={contactsSyncMeta.photoOverwritePreference === opt.id}
                      onClick={() => {
                        triggerHapticSelection();
                        onUpdateContactsSyncMeta({ photoOverwritePreference: opt.id });
                      }}
                      className={`pressable min-h-[40px] rounded-xl text-[12px] font-semibold ${
                        contactsSyncMeta.photoOverwritePreference === opt.id
                          ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Sync Telemetry */}
            <div className="space-y-1.5 rounded-2xl bg-[var(--bg-surface-alt)] p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">Last successful sync</span>
                <span className="tabular-nums font-semibold text-[var(--text-ink)]">
                  {formattedLastSync}
                </span>
              </div>
              {contactsSyncMeta.lastSyncSummary && (
                <p className="text-[12px] text-[var(--text-muted)]">
                  {contactsSyncMeta.lastSyncSummary}
                </p>
              )}
              {contactsSyncMeta.lastSyncError && (
                <GoogleSetupHelpCard
                  compact
                  message={`Sync error: ${contactsSyncMeta.lastSyncError}`}
                  onRetry={() => void onSyncContactsNow()}
                  retryLabel="Retry Sync Now"
                  retrying={isSyncingContacts}
                />
              )}
            </div>

            {/* Disconnect with explicit local preservation assurance */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
              {confirmDisconnectContacts ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHapticConfirm();
                      setConfirmDisconnectContacts(false);
                      void onDisconnectGoogle();
                    }}
                    className="pressable inline-flex items-center gap-1 rounded-full bg-[var(--danger)] px-3.5 py-1.5 text-xs font-bold text-[var(--danger-contrast)]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Confirm Disconnect (Keep Local Data)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDisconnectContacts(false)}
                    className="pressable rounded-full bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    triggerHapticLight();
                    setConfirmDisconnectContacts(true);
                  }}
                  className="pressable inline-flex items-center gap-1.5 rounded-full border border-[var(--danger-border)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--danger-ink)] hover:bg-[var(--danger-soft)]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Disconnect Account</span>
                </button>
              )}
              <span className="text-[12px] text-[var(--text-muted)]">
                Local birthdays remain saved.
              </span>
            </div>
          </div>
        )}
      </SettingsSection>
      </SettingsGroup>

      {/* Group 2: Calendar */}
      <SettingsGroup title="Calendar">
      <SettingsSection
        id="rules"
        icon={<CalendarCog className="h-[18px] w-[18px]" strokeWidth={1.9} />}
        title="Holiday Calendar Rules"
        subtitle={
          preferences.weeklyProfile === 'government'
            ? 'Govt & Schools · Sat + Sun (from Chaitra 23, 2082 BS)'
            : preferences.weeklyProfile === 'standard'
              ? 'Saturday only · Private / Standard'
              : 'Custom weekly schedule'
        }
        open={openSections.rules}
        onToggle={() => toggleSection('rules')}
      >
        <div className="space-y-2.5" role="radiogroup" aria-label="Weekly holiday schedule">
          {WEEKLY_HOLIDAY_PROFILES.map((profile) => {
            const selected = preferences.weeklyProfile === profile.id;
            return (
              <button
                key={profile.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  triggerHapticSelection();
                  onUpdatePreferences({ weeklyProfile: profile.id });
                }}
                className={`pressable flex w-full items-start gap-3 rounded-[16px] p-3.5 text-left ${
                  selected
                    ? 'bg-[var(--accent-soft)] ring-[1.5px] ring-inset ring-[var(--accent)]'
                    : 'bg-[var(--bg-surface-alt)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent)]'
                      : 'border-[var(--border-strong)]'
                  }`}
                >
                  {selected && (
                    <span
                      className={`${MOTION_PRESETS.dateSelection.checkInClass} h-1.5 w-1.5 rounded-full bg-[var(--accent-contrast)]`}
                    />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--text-ink)]">{profile.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                    {profile.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {preferences.weeklyProfile === 'custom' && (
          <div className="mt-3 divide-y divide-[var(--border-hairline)] rounded-[16px] bg-[var(--bg-surface-alt)] px-4">
            <ToggleRow
              title="Saturday weekly holiday"
              description="General weekly holiday across Nepal."
              checked={preferences.customSaturdayOff}
              onChange={(val) => onUpdatePreferences({ customSaturdayOff: val })}
            />
            <ToggleRow
              title="Sunday weekly holiday"
              description="Enable if your workplace or school observes Sunday off."
              checked={preferences.customSundayOff}
              onChange={(val) => onUpdatePreferences({ customSundayOff: val })}
            />
          </div>
        )}

        <div className="mt-3 border-t border-[var(--border-hairline)] pt-2">
          <ToggleRow
            title="Show regional & community holidays"
            description="Highlights Kathmandu Valley, Hills/Terai, and community observances with a distinct Regional label."
            checked={preferences.showRegionalHolidays}
            onChange={(val) => onUpdatePreferences({ showRegionalHolidays: val })}
          />
        </div>
      </SettingsSection>
      </SettingsGroup>

      {/* Group 3: Appearance */}
      <SettingsGroup title="Appearance">
      <SettingsSection
        id="appearance"
        icon={<Palette className="h-[18px] w-[18px]" strokeWidth={1.9} />}
        title="Appearance &amp; Theme"
        subtitle={`Mode: ${
          preferences.themeMode === 'dark' && preferences.pitchBlack
            ? 'Pitch Black'
            : preferences.themeMode === 'system' && preferences.pitchBlack
              ? 'System · Pitch Black'
              : preferences.themeMode
        } · Active accent: ${activeMeta.label}`}
        open={openSections.appearance}
        onToggle={() => toggleSection('appearance')}
      >
        <div>
          <p className="mb-2 text-xs font-semibold text-[var(--text-muted)]">Color mode</p>
          <div
            role="group"
            aria-label="Theme mode"
            className="grid grid-cols-3 gap-1 rounded-[16px] bg-[var(--bg-subtle)] p-1"
          >
            {(
              [
                { id: 'light', label: 'Light' },
                { id: 'dark', label: 'Dark' },
                { id: 'system', label: 'System' },
              ] as Array<{ id: ThemeMode; label: string }>
            ).map((mode) => {
              const active = preferences.themeMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    triggerHapticSelection();
                    onUpdatePreferences({ themeMode: mode.id });
                  }}
                  className={`pressable min-h-[40px] rounded-[12px] text-[12px] font-semibold ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] pt-2">
          <ToggleRow
            title="Pitch Black (AMOLED)"
            description="Turns the app background true #000000 in Dark mode with crisp low-glare cards — ideal for AMOLED screens."
            checked={preferences.pitchBlack}
            onChange={(val) =>
              onUpdatePreferences(
                val && preferences.themeMode === 'light'
                  ? { pitchBlack: true, themeMode: 'dark' }
                  : { pitchBlack: val },
              )
            }
          />
          <ToggleRow
            title="Wallpaper / system dynamic color"
            description={
              dynamicColorSupported
                ? 'System dynamic accent detected and applied with readable contrast.'
                : 'Uses your device wallpaper accent when exposed by Android/WebView; safely falls back to Sage & Forest here.'
            }
            checked={preferences.useDynamicColors}
            onChange={(val) => onUpdatePreferences({ useDynamicColors: val })}
          />
        </div>
      </SettingsSection>

      {/* 3. Holiday Appearance */}
      <SettingsSection
        id="holidayLook"
        icon={<CalendarCog className="h-[18px] w-[18px]" strokeWidth={1.9} />}
        title="Holiday Colors &amp; Styling"
        subtitle={
          preferences.enableHolidayStyling
            ? `${preferences.holidayColorPreset} · ${preferences.holidayAccentStyle.replace('-', ' ')}`
            : 'Holiday styling disabled'
        }
        open={openSections.holidayLook}
        onToggle={() => toggleSection('holidayLook')}
      >
        <div className="divide-y divide-[var(--border-hairline)]">
          <ToggleRow
            title="Category & day-off holiday styling"
            description="Differentiate national, weekly Saturday/Sunday, regional, and personal holidays visually."
            checked={preferences.enableHolidayStyling}
            onChange={(val) => onUpdatePreferences({ enableHolidayStyling: val })}
          />
          <ToggleRow
            title="Show DAY OFF / GOV OFF labels"
            description="Displays concise labels directly on calendar cells so days off stand out immediately."
            checked={preferences.showDayOffLabel}
            onChange={(val) => onUpdatePreferences({ showDayOffLabel: val })}
            disabled={!preferences.enableHolidayStyling}
          />
        </div>

        {/* Holiday Color Preset Swatches */}
        <div className="mt-3 border-t border-[var(--border-hairline)] pt-3">
          <p className="mb-2 text-xs font-semibold text-[var(--text-muted)]">Holiday color</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Holiday color preset">
            {HOLIDAY_COLOR_PRESETS.map((preset) => {
              const active = preferences.holidayColorPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={!preferences.enableHolidayStyling}
                  onClick={() => {
                    triggerHapticSelection();
                    onUpdatePreferences({ holidayColorPreset: preset.id });
                  }}
                  className={`pressable disabled-control inline-flex min-h-[40px] items-center gap-2 rounded-full border px-3.5 text-xs font-semibold ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] text-[var(--text-ink)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 rounded-full ring-1 ring-[var(--border-strong)]"
                    style={{ backgroundColor: preset.swatchHex }}
                  />
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold text-[var(--text-muted)]">Holiday accent style</p>
          <div className="grid grid-cols-3 gap-1 rounded-[16px] bg-[var(--bg-subtle)] p-1">
            {(
              [
                { id: 'soft-fill', label: 'Soft Fill' },
                { id: 'bordered', label: 'Bordered' },
                { id: 'minimal-dot', label: 'Minimal Dot' },
              ] as Array<{ id: HolidayAccentStyle; label: string }>
            ).map((opt) => {
              const active = preferences.holidayAccentStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  disabled={!preferences.enableHolidayStyling}
                  onClick={() => {
                    triggerHapticSelection();
                    onUpdatePreferences({ holidayAccentStyle: opt.id });
                  }}
                  className={`pressable disabled-control min-h-[40px] rounded-[12px] text-[12px] font-semibold ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {[
              {
                day: '4',
                label: 'DAY OFF',
                bg:
                  preferences.holidayAccentStyle === 'soft-fill'
                    ? 'bg-[var(--holiday-soft)] border border-[var(--holiday-border)]'
                    : preferences.holidayAccentStyle === 'bordered'
                      ? 'bg-[var(--bg-surface)] border border-[var(--holiday-border)]'
                      : 'bg-[var(--bg-surface-alt)]',
                text: 'text-[var(--holiday-ink)]',
                dot: 'bg-[var(--holiday)]',
                kind: 'National',
              },
              {
                day: '12',
                label: 'GOV OFF',
                bg:
                  preferences.holidayAccentStyle === 'soft-fill'
                    ? 'bg-[var(--weekly-sun-soft)]'
                    : preferences.holidayAccentStyle === 'bordered'
                      ? 'bg-[var(--bg-surface)] border border-[var(--weekly-sun-border)]'
                      : 'bg-[var(--bg-surface-alt)]',
                text: 'text-[var(--weekly-sun-ink)]',
                dot: 'bg-[var(--weekly-sun)]',
                kind: 'Sun Govt',
              },
              {
                day: '13',
                label: 'REGIONAL',
                bg:
                  preferences.holidayAccentStyle === 'soft-fill'
                    ? 'bg-[var(--regional-soft)]'
                    : preferences.holidayAccentStyle === 'bordered'
                      ? 'bg-[var(--bg-surface)] border border-[var(--regional-border)]'
                      : 'bg-[var(--bg-surface-alt)]',
                text: 'text-[var(--regional-ink)]',
                dot: 'bg-[var(--regional)]',
                kind: 'Regional',
              },
            ].map((sample) => (
              <div key={sample.kind} className={`rounded-xl p-2 ${sample.bg}`}>
                <div className="flex items-center justify-between">
                  <span className={`tabular-nums text-xs font-bold ${sample.text}`}>
                    {sample.day}
                  </span>
                  <span className={`h-1.5 w-1.5 rounded-full ${sample.dot}`} />
                </div>
                <p className={`mt-2 text-[12px] font-extrabold ${sample.text}`}>
                  {preferences.showDayOffLabel && preferences.enableHolidayStyling
                    ? sample.label
                    : sample.kind}
                </p>
              </div>
            ))}
          </div>
        </div>
      </SettingsSection>

      {/* 4. Festival Themes */}
      <SettingsSection
        id="festivals"
        icon={<Sparkles className="h-[18px] w-[18px]" strokeWidth={1.9} />}
        title="Festival Themes"
        subtitle={
          previewFestivalTheme
            ? `Previewing: ${getFestivalMeta(previewFestivalTheme === 'auto' ? detectedFestival : previewFestivalTheme).label} (not saved yet)`
            : preferences.festivalTheme === 'auto'
              ? detectedFestival !== 'none'
                ? `Auto · Active today: ${detectedMeta.label}`
                : 'Auto · Sage & Forest between festivals'
              : preferences.festivalTheme === 'none'
                ? 'Always Sage & Forest (Auto disabled)'
                : `Active: ${activeMeta.label}`
        }
        open={openSections.festivals}
        onToggle={() => toggleSection('festivals')}
      >
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={preferences.festivalTheme === 'auto' && !previewFestivalTheme}
            onClick={() => {
              triggerHapticSelection();
              onPreviewFestivalTheme?.(null);
              onUpdatePreferences({ festivalTheme: 'auto' });
            }}
            className={`pressable rounded-[16px] p-3 text-left ${
              preferences.festivalTheme === 'auto' && !previewFestivalTheme
                ? 'bg-[var(--accent-soft)] ring-[1.5px] ring-inset ring-[var(--accent)]'
                : 'bg-[var(--bg-surface-alt)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <p className="text-xs font-bold text-[var(--text-ink)]">Automatic Occasion</p>
            <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
              {detectedFestival !== 'none' ? `Detected: ${detectedMeta.label}` : 'No festival today'}
            </p>
          </button>

          <button
            type="button"
            aria-pressed={preferences.festivalTheme === 'none' && !previewFestivalTheme}
            onClick={() => {
              triggerHapticSelection();
              onPreviewFestivalTheme?.(null);
              onUpdatePreferences({ festivalTheme: 'none' });
            }}
            className={`pressable rounded-[16px] p-3 text-left ${
              preferences.festivalTheme === 'none' && !previewFestivalTheme
                ? 'bg-[var(--accent-soft)] ring-[1.5px] ring-inset ring-[var(--accent)]'
                : 'bg-[var(--bg-surface-alt)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <p className="text-xs font-bold text-[var(--text-ink)]">Disable Auto Themes</p>
            <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">Always Sage &amp; Forest</p>
          </button>
        </div>

        <div className="mt-3 border-t border-[var(--border-hairline)] pt-1.5">
          <ToggleRow
            title="Festival decorations"
            description="Subtle motif near the calendar header on active festivals."
            checked={preferences.festivalDecorationsEnabled}
            onChange={(val) => onUpdatePreferences({ festivalDecorationsEnabled: val })}
          />
        </div>

        {previewFestivalTheme && onPreviewFestivalTheme && (
          <div
            data-testid="festival-preview-bar"
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-3"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--accent-ink)]">
                Live Preview: {FESTIVAL_THEMES.find((t) => t.id === previewFestivalTheme)?.label ?? previewFestivalTheme}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Inspect colors across the app, then apply or cancel.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="apply-festival-preview-btn"
                onClick={() => {
                  triggerHapticConfirm();
                  onUpdatePreferences({ festivalTheme: previewFestivalTheme });
                  onPreviewFestivalTheme(null);
                }}
                className="pressable min-h-[40px] rounded-full bg-[var(--accent)] px-4 text-xs font-bold text-[var(--accent-contrast)]"
              >
                Apply Theme
              </button>
              <button
                type="button"
                data-testid="cancel-festival-preview-btn"
                onClick={() => {
                  triggerHapticLight();
                  onPreviewFestivalTheme(null);
                }}
                className="pressable min-h-[40px] rounded-full bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-ink)] ring-1 ring-[var(--border-hairline)]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="mb-2 mt-3 flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[var(--text-muted)]">
            {onPreviewFestivalTheme
              ? 'Tap an occasion to preview live'
              : 'Choose an occasion theme'}
          </p>
          {preferences.festivalTheme !== 'auto' && (
            <button
              type="button"
              data-testid="reset-festival-auto-btn"
              onClick={() => {
                triggerHapticSelection();
                onPreviewFestivalTheme?.(null);
                onUpdatePreferences({ festivalTheme: 'auto' });
              }}
              className="pressable text-xs font-semibold text-[var(--accent-ink)] hover:underline"
            >
              Reset to Auto
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {FESTIVAL_THEMES.filter((t) => t.id !== 'none').map((theme) => {
            const isSaved = preferences.festivalTheme === theme.id;
            const isPreviewed = previewFestivalTheme === theme.id;
            const selected = isPreviewed || (!previewFestivalTheme && isSaved);
            return (
              <button
                key={theme.id}
                type="button"
                data-testid={`festival-swatch-${theme.id}`}
                aria-pressed={selected}
                onClick={() => {
                  triggerHapticSelection();
                  if (onPreviewFestivalTheme) {
                    onPreviewFestivalTheme(theme.id as FestivalThemeId);
                  } else {
                    onUpdatePreferences({ festivalTheme: theme.id as FestivalThemeId });
                  }
                }}
                className={`pressable flex items-center gap-3 rounded-[16px] p-3 text-left ${
                  selected
                    ? 'bg-[var(--accent-soft)] ring-[1.5px] ring-inset ring-[var(--accent)]'
                    : 'bg-[var(--bg-surface-alt)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <span className="flex shrink-0 -space-x-1">
                  {theme.swatches.map((hex) => (
                    <span
                      key={hex}
                      aria-hidden="true"
                      className="h-5 w-5 rounded-full ring-2 ring-[var(--bg-surface)]"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <p className="truncate text-xs font-bold text-[var(--text-ink)]">
                      {theme.label}{' '}
                      <span className="font-normal text-[var(--text-muted)]">
                        {theme.nepaliLabel}
                      </span>
                    </p>
                    {isPreviewed && !isSaved && (
                      <span className="shrink-0 rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-contrast)]">
                        Preview
                      </span>
                    )}
                    {isSaved && (
                      <span className="shrink-0 rounded-full bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-ink)] ring-1 ring-[var(--border-hairline)]">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[12px] text-[var(--text-muted)]">{theme.description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </SettingsSection>
      </SettingsGroup>

      {/* Group 4: Preferences & Widgets */}
      <SettingsGroup title="Preferences & Widgets">
      <SettingsSection
        id="prefs"
        icon={<Bell className="h-[18px] w-[18px]" strokeWidth={1.9} />}
        title="Calendar, Alerts &amp; Haptics"
        subtitle={`${preferences.dateDisplayMode.toUpperCase()} · Week: ${
          preferences.weekStartsOn === 1 ? 'Mon' : 'Sun'
        } · Alerts ${preferences.notificationsEnabled ? 'on' : 'paused'}`}
        open={openSections.prefs}
        onToggle={() => toggleSection('prefs')}
      >
        {/* Date Display Mode */}
        <div className="mb-3.5">
          <p className="mb-2 text-xs font-semibold text-[var(--text-muted)]">Date display mode</p>
          <div className="grid grid-cols-3 gap-1 rounded-[16px] bg-[var(--bg-subtle)] p-1">
            {(
              [
                { id: 'bs-ad', label: 'BS + AD' },
                { id: 'bs-only', label: 'BS Only' },
                { id: 'ad-only', label: 'AD Only' },
              ] as Array<{ id: DateDisplayMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={preferences.dateDisplayMode === opt.id}
                onClick={() => {
                  triggerHapticSelection();
                  onUpdatePreferences({ dateDisplayMode: opt.id });
                }}
                className={`pressable min-h-[40px] rounded-[12px] text-[12px] font-semibold ${
                  preferences.dateDisplayMode === opt.id
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Week Start Day */}
        <div className="mb-3.5">
          <p className="mb-2 text-xs font-semibold text-[var(--text-muted)]">Week starts on</p>
          <div className="grid grid-cols-2 gap-1 rounded-[16px] bg-[var(--bg-subtle)] p-1">
            {(
              [
                { id: 0, label: 'Sunday' },
                { id: 1, label: 'Monday' },
              ] as Array<{ id: WeekStartDay; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={preferences.weekStartsOn === opt.id}
                onClick={() => {
                  triggerHapticSelection();
                  onUpdatePreferences({ weekStartsOn: opt.id });
                }}
                className={`pressable min-h-[40px] rounded-[12px] text-[12px] font-semibold ${
                  preferences.weekStartsOn === opt.id
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] pt-2">
          <ToggleRow
            title="Enable alerts &amp; reminders"
            description={
              isNativePlatform
                ? 'Queues offline Android notifications in Kathmandu time. Exact delivery timing depends on battery settings.'
                : 'Triggers in-app and browser alerts once per Kathmandu day.'
            }
            checked={preferences.notificationsEnabled}
            onChange={onToggleNotifications}
          />
          <ToggleRow
            title="Birthday reminders"
            description="Alerts around 8:00 AM NPT based on each birthday's lead days."
            checked={preferences.birthdayNotificationsEnabled && preferences.notificationsEnabled}
            disabled={!preferences.notificationsEnabled}
            onChange={(val) => onUpdatePreferences({ birthdayNotificationsEnabled: val })}
          />
          <ToggleRow
            title="Holiday notifications"
            description="Upcoming public, regional, and personal holidays (next 90 days)."
            checked={preferences.holidayNotificationsEnabled && preferences.notificationsEnabled}
            disabled={!preferences.notificationsEnabled}
            onChange={(val) => onUpdatePreferences({ holidayNotificationsEnabled: val })}
          />
          <ToggleRow
            title="Custom event reminders"
            description="Personal events, lead days, snoozes, and recurring BS reminders."
            checked={preferences.reminderNotificationsEnabled && preferences.notificationsEnabled}
            disabled={!preferences.notificationsEnabled}
            onChange={(val) => onUpdatePreferences({ reminderNotificationsEnabled: val })}
          />
          <ToggleRow
            title="Haptic feedback"
            description="Subtle tactile feedback for date taps, navigation, sheets, and saves."
            checked={preferences.hapticsEnabled}
            skipDefaultHaptic
            onChange={(val) => {
              onUpdatePreferences({ hapticsEnabled: val });
              if (val) triggerHapticTest(true, preferences.hapticIntensity);
            }}
          />
        </div>

        {/* Notification Sound & Haptic Intensity */}
        <div className="mt-3 grid grid-cols-1 gap-3 border-t border-[var(--border-hairline)] pt-3 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-semibold text-[var(--text-muted)]">
              Notification sound
            </p>
            <div className="grid grid-cols-2 gap-1 rounded-[16px] bg-[var(--bg-subtle)] p-1">
              {(
                [
                  { id: 'default', label: 'Default Sound' },
                  { id: 'silent', label: 'Silent' },
                ] as Array<{ id: NotificationSoundMode; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={preferences.notificationSound === opt.id}
                  onClick={() => {
                    triggerHapticSelection();
                    onUpdatePreferences({ notificationSound: opt.id });
                  }}
                  className={`pressable min-h-[40px] rounded-[12px] text-[12px] font-semibold ${
                    preferences.notificationSound === opt.id
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-[var(--text-muted)]">
              Haptic strength
            </p>
            <div className="grid grid-cols-3 gap-1 rounded-[16px] bg-[var(--bg-subtle)] p-1">
              {(
                [
                  { id: 'light', label: 'Light' },
                  { id: 'medium', label: 'Medium' },
                  { id: 'strong', label: 'Strong' },
                ] as Array<{ id: HapticIntensity; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={!preferences.hapticsEnabled}
                  aria-pressed={preferences.hapticIntensity === opt.id}
                  onClick={() => {
                    onUpdatePreferences({ hapticIntensity: opt.id });
                    triggerHapticTest(true, opt.id);
                  }}
                  className={`pressable disabled-control min-h-[40px] rounded-[12px] text-[12px] font-semibold ${
                    preferences.hapticIntensity === opt.id
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] pt-3">
          <span className="text-xs text-[var(--text-muted)]">
            Permission:{' '}
            <strong className="text-[var(--text-ink)]">
              {notifPermission === 'granted'
                ? 'Granted'
                : notifPermission === 'denied'
                  ? 'Denied'
                  : notifPermission === 'unsupported'
                    ? 'In-app only'
                    : 'Not asked'}
            </strong>
          </span>
          {notifPermission === 'default' && (
            <button
              type="button"
              onClick={onRequestNotificationPermission}
              className="pressable inline-flex min-h-[40px] items-center rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-contrast)]"
            >
              Allow notifications
            </button>
          )}
          <button
            type="button"
            onClick={onTestNotification}
            className="pressable inline-flex min-h-[40px] items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-ink)]"
          >
            Send test alert
          </button>
          {notifPermission === 'denied' && (
            <p className="w-full text-[11.5px] leading-relaxed text-[var(--danger-ink)]">
              {isNativePlatform
                ? 'Notifications are blocked in Android settings. Open App Info → Nepaayu Calendar → Notifications to re-enable them.'
                : 'Notifications are blocked in your browser site settings. In-app banners remain active.'}
            </p>
          )}
          {isNativePlatform && (
            <p className="w-full text-[11.5px] leading-relaxed text-[var(--text-muted)]">
              Delivery timing is best-effort and may be delayed by Android Doze, battery saver, or
              HyperOS/MIUI background limits.
            </p>
          )}
        </div>
      </SettingsSection>

      {/* 6. Home Dashboard & Android Home Screen Widgets */}
      <SettingsSection
        id="dashboard"
        icon={<LayoutDashboard className="h-[18px] w-[18px]" strokeWidth={1.9} />}
        title="Home Dashboard &amp; Widgets"
        subtitle="Customize Upcoming Events &amp; Android home screen widgets"
        open={openSections.dashboard}
        onToggle={() => toggleSection('dashboard')}
      >
        <div className="divide-y divide-[var(--border-hairline)]">
          <ToggleRow
            title="Show birthdays in Upcoming Events"
            description="Include upcoming BS birthdays and turning ages on the Calendar dashboard."
            checked={preferences.dashboardShowBirthdays}
            onChange={(val) => onUpdatePreferences({ dashboardShowBirthdays: val })}
          />
          <ToggleRow
            title="Show festivals & holidays"
            description="Include upcoming public, regional, and personal holidays on the Calendar dashboard."
            checked={preferences.dashboardShowHolidays}
            onChange={(val) => onUpdatePreferences({ dashboardShowHolidays: val })}
          />
          <ToggleRow
            title="Show reminders & personal notes"
            description="Include upcoming smart reminders on the Calendar dashboard."
            checked={preferences.dashboardShowReminders}
            onChange={(val) => onUpdatePreferences({ dashboardShowReminders: val })}
          />
        </div>

        <div className="mt-3 rounded-[16px] bg-[var(--bg-surface-alt)] p-3.5">
          <div className="flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]">
              <Smartphone className="h-4 w-4" strokeWidth={2} />
            </span>
            <div className="min-w-0 text-xs leading-relaxed text-[var(--text-muted)]">
              <p className="font-bold text-[var(--text-ink)]">
                Android Home Screen Widgets (Small &amp; Large)
              </p>
              <p className="mt-1">
                Long-press your Android home screen and choose <strong>Widgets → Nepaayu Calendar</strong>:
              </p>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
                <li>
                  <strong>Small Date Widget:</strong> Live Bikram Sambat date, Nepali weekday, and
                  Gregorian date in Kathmandu time.
                </li>
                <li>
                  <strong>Large Upcoming Widget:</strong> Today&apos;s BS/AD date, next upcoming
                  birthday, next event, and upcoming countdown items with deep-link tap actions.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </SettingsSection>
      </SettingsGroup>

      {/* Group 5: About */}
      <SettingsGroup title="About">
      <SettingsSection
        id="about"
        icon={<Info className="h-[18px] w-[18px]" strokeWidth={1.9} />}
        title="About Nepaayu Calendar"
        subtitle="1970–2100 BS · UTC+05:45 · Offline"
        open={openSections.about}
        onToggle={() => toggleSection('about')}
      >
        <div className="mb-3.5 flex items-center gap-3.5 rounded-2xl bg-[var(--bg-subtle)] p-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg-elevated)] ring-1 ring-[var(--border-subtle)]">
            <NepaayuLogo size={36} />
          </div>
          <div className="min-w-0">
            <p className="font-display text-base font-extrabold tracking-tight text-[var(--text-ink)]">
              Nepaayu Calendar
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Bikram Sambat &amp; BS Birthday Reminder
            </p>
          </div>
        </div>
        <div className="space-y-2 text-xs leading-relaxed text-[var(--text-muted)]">
          <p>
            <strong className="text-[var(--text-ink)]">Date Engine:</strong> Accurate Bikram
            Sambat ↔ Gregorian AD conversion covering 1970 BS to 2100 BS, anchored strictly to
            Asia/Kathmandu (UTC+05:45).
          </p>
          <p>
            <strong className="text-[var(--text-ink)]">Weekly Holiday Rule:</strong> Nepal&apos;s
            government, public body, and educational institution Sunday holiday policy takes effect
            from Chaitra 23, 2082 BS (April 6, 2026 AD). Switch to Saturday Only if your workplace
            operates Sunday–Friday.
          </p>
          <p>
            <strong className="text-[var(--text-ink)]">Privacy:</strong> All birthdays, smart
            reminders, personal event notes, photos, and settings stay stored locally on your device,
            with optional private Google Drive App Data backup when connected.
          </p>
          <p>
            <strong className="text-[var(--text-ink)]">Backup Format:</strong> Versioned JSON
            schema (nepali-patro-backup v{BACKUP_VERSION}). Backward-compatible with v1/v2 backups.
          </p>
        </div>
      </SettingsSection>
      </SettingsGroup>
    </div>
  );
}
