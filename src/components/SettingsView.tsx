import {
  Bell,
  CalendarCog,
  ChevronDown,
  ChevronRight,
  Database,
  Info,
  Palette,
  Sparkles,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import type {
  AppPreferences,
  BackupScope,
  FestivalThemeId,
  HolidayAccentStyle,
  ResolvedFestivalId,
  ThemeMode,
} from '../types/calendar';
import { WEEKLY_HOLIDAY_PROFILES } from '../utils/holidayRules';
import type { UnifiedNotificationPermission } from '../utils/nativeNotifications';
import { BACKUP_VERSION } from '../utils/storage';
import { FESTIVAL_THEMES, getFestivalMeta } from '../utils/themes';
import { NepaayuLogo } from './NepaayuLogo';
import { triggerHapticTest } from '../utils/haptics';

interface SettingsViewProps {
  preferences: AppPreferences;
  detectedFestival: ResolvedFestivalId;
  activeFestival: ResolvedFestivalId;
  dynamicColorSupported: boolean;
  birthdaysCount: number;
  customHolidaysCount: number;
  customRemindersCount?: number;
  driveBackupSummary?: string;
  isNativePlatform: boolean;
  notifPermission: UnifiedNotificationPermission;
  onUpdatePreferences: (patch: Partial<AppPreferences>) => void;
  onToggleNotifications: (enabled: boolean) => void;
  onRequestNotificationPermission: () => void;
  onTestNotification: () => void;
  onOpenBackup: (scope?: BackupScope) => void;
  focusSection?: 'prefs' | null;
  onFocusHandled?: () => void;
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
  disabled = false,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-[var(--text-ink)]">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`pressable relative inline-flex h-7 w-12 shrink-0 items-center rounded-full disabled:opacity-45 ${
          checked ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.2,0.9,0.25,1)] motion-reduce:transition-none ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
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
  return (
    <section
      aria-labelledby={`settings-heading-${id}`}
      className="botanical-card overflow-hidden rounded-[24px]"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`settings-panel-${id}`}
        onClick={onToggle}
        className="pressable flex w-full items-center justify-between gap-3 px-4 py-4 text-left sm:px-5"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]">
            {icon}
          </span>
          <div className="min-w-0">
            <h3
              id={`settings-heading-${id}`}
              className="font-display text-sm font-bold text-[var(--text-ink)] sm:text-[15px]"
            >
              {title}
            </h3>
            <p className="truncate text-xs text-[var(--text-muted)]">{subtitle}</p>
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-200 motion-reduce:transition-none ${
            open ? 'rotate-180' : 'rotate-0'
          }`}
        />
      </button>

      <div id={`settings-panel-${id}`} className="accordion-grid" data-open={open}>
        <div className="accordion-inner">
          <div className="border-t border-[var(--border-hairline)] px-4 pb-5 pt-4 sm:px-5">
            {children}
          </div>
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
  customHolidaysCount,
  customRemindersCount = 0,
  driveBackupSummary = 'Local & Google Drive',
  isNativePlatform,
  notifPermission,
  onUpdatePreferences,
  onToggleNotifications,
  onRequestNotificationPermission,
  onTestNotification,
  onOpenBackup,
  focusSection = null,
  onFocusHandled,
}: SettingsViewProps) {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    rules: true,
    appearance: false,
    holidayLook: false,
    festivals: false,
    prefs: false,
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
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const detectedMeta = getFestivalMeta(detectedFestival);
  const activeMeta = getFestivalMeta(activeFestival);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-3.5 px-4 py-4 sm:px-6 sm:py-6">
      <div className="px-0.5">
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-[var(--text-ink)] sm:text-[28px]">
          Settings
        </h2>
        <p className="mt-0.5 text-xs text-[var(--text-muted)] sm:text-sm">
          Calendar rules, themes, alerts, and local backups.
        </p>
      </div>

      {/* Compact single Backup & Restore entry row (replaces 3 large separate cards) */}
      <button
        type="button"
        onClick={() => onOpenBackup('full')}
        className="botanical-card pressable flex w-full items-center justify-between gap-3 rounded-[24px] px-4 py-4 text-left hover:bg-[var(--bg-surface-alt)] sm:px-5"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]">
            <Database className="h-[18px] w-[18px]" strokeWidth={1.9} />
          </span>
          <div className="min-w-0">
            <span className="font-display block text-sm font-bold text-[var(--text-ink)] sm:text-[15px]">
              Backup &amp; Restore
            </span>
            <span className="tabular-nums block truncate text-xs text-[var(--text-muted)]">
              {birthdaysCount} birthdays · {customHolidaysCount} holidays · {customRemindersCount} reminders
              {driveBackupSummary && driveBackupSummary !== 'Local & Drive' ? ` · ${driveBackupSummary}` : ''}
            </span>
          </div>
        </div>
        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
      </button>

      {/* 1. Holiday Calendar Rules */}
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
                onClick={() => onUpdatePreferences({ weeklyProfile: profile.id })}
                className={`pressable flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left ${
                  selected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] hover:bg-[var(--bg-subtle)]'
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
                  {selected && <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-contrast)]" />}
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
          <div className="mt-3 divide-y divide-[var(--border-hairline)] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-4">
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

      {/* 2. Appearance */}
      <SettingsSection
        id="appearance"
        icon={<Palette className="h-[18px] w-[18px]" strokeWidth={1.9} />}
        title="Appearance"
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
            className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[var(--bg-subtle)] p-1"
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
                  onClick={() => onUpdatePreferences({ themeMode: mode.id })}
                  className={`pressable rounded-xl py-2 text-xs font-semibold ${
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
        title="Holiday Appearance"
        subtitle={
          preferences.enableHolidayStyling
            ? `${preferences.holidayAccentStyle.replace('-', ' ')} · ${preferences.showDayOffLabel ? 'Labels shown' : 'Labels hidden'}`
            : 'Holiday red styling disabled'
        }
        open={openSections.holidayLook}
        onToggle={() => toggleSection('holidayLook')}
      >
        <div className="divide-y divide-[var(--border-hairline)]">
          <ToggleRow
            title="Red & category holiday styling"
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

        <div className="mt-3">
          <p className="mb-2 text-xs font-semibold text-[var(--text-muted)]">Holiday accent style</p>
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[var(--bg-subtle)] p-1">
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
                  onClick={() => onUpdatePreferences({ holidayAccentStyle: opt.id })}
                  className={`pressable rounded-xl py-2 text-xs font-semibold disabled:opacity-45 ${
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

          {/* Live compact preview */}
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
                <p className={`mt-2 text-[9px] font-extrabold ${sample.text}`}>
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
          preferences.festivalTheme === 'auto'
            ? detectedFestival !== 'none'
              ? `Auto · Active now: ${detectedMeta.label}`
              : 'Auto · Returns to Sage & Forest between festivals'
            : preferences.festivalTheme === 'none'
              ? 'Automatic festival themes disabled'
              : `Manual: ${activeMeta.label}`
        }
        open={openSections.festivals}
        onToggle={() => toggleSection('festivals')}
      >
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={preferences.festivalTheme === 'auto'}
            onClick={() => onUpdatePreferences({ festivalTheme: 'auto' })}
            className={`pressable rounded-2xl border p-3 text-left ${
              preferences.festivalTheme === 'auto'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-surface-alt)]'
            }`}
          >
            <p className="text-xs font-bold text-[var(--text-ink)]">Automatic Occasion</p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              {detectedFestival !== 'none'
                ? `Detected: ${detectedMeta.label}`
                : 'No festival today'}
            </p>
          </button>

          <button
            type="button"
            aria-pressed={preferences.festivalTheme === 'none'}
            onClick={() => onUpdatePreferences({ festivalTheme: 'none' })}
            className={`pressable rounded-2xl border p-3 text-left ${
              preferences.festivalTheme === 'none'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-surface-alt)]'
            }`}
          >
            <p className="text-xs font-bold text-[var(--text-ink)]">Disable Auto Themes</p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">Always Sage &amp; Forest</p>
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

        <p className="mb-2 mt-3 text-xs font-semibold text-[var(--text-muted)]">
          Or preview / choose an occasion theme
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {FESTIVAL_THEMES.filter((t) => t.id !== 'none').map((theme) => {
            const selected = preferences.festivalTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                aria-pressed={selected}
                onClick={() =>
                  onUpdatePreferences({ festivalTheme: theme.id as FestivalThemeId })
                }
                className={`pressable flex items-center gap-3 rounded-2xl border p-3 text-left ${
                  selected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] hover:bg-[var(--bg-subtle)]'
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
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[var(--text-ink)]">
                    {theme.label}{' '}
                    <span className="font-normal text-[var(--text-muted)]">
                      {theme.nepaliLabel}
                    </span>
                  </p>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">
                    {theme.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </SettingsSection>

      {/* 5. Calendar & Notification Preferences */}
      <SettingsSection
        id="prefs"
        icon={<Bell className="h-[18px] w-[18px]" strokeWidth={1.9} />}
        title="Calendar &amp; Notifications"
        subtitle={
          preferences.notificationsEnabled
            ? `Alerts on · Haptics ${preferences.hapticsEnabled ? 'on' : 'off'}`
            : `Alerts paused · Haptics ${preferences.hapticsEnabled ? 'on' : 'off'}`
        }
        open={openSections.prefs}
        onToggle={() => toggleSection('prefs')}
      >
        <div className="mb-3">
          <p className="mb-2 text-xs font-semibold text-[var(--text-muted)]">Number script</p>
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[var(--bg-subtle)] p-1">
            <button
              type="button"
              aria-pressed={preferences.digitScript === 'ne'}
              onClick={() => onUpdatePreferences({ digitScript: 'ne' })}
              className={`pressable rounded-xl py-2 text-xs font-semibold ${
                preferences.digitScript === 'ne'
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              नेपाली ०-९
            </button>
            <button
              type="button"
              aria-pressed={preferences.digitScript === 'en'}
              onClick={() => onUpdatePreferences({ digitScript: 'en' })}
              className={`pressable rounded-xl py-2 text-xs font-semibold ${
                preferences.digitScript === 'en'
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              English 0-9
            </button>
          </div>
        </div>

        <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] pt-2">
          <ToggleRow
            title="Automatic birthday reminders"
            description={
              isNativePlatform
                ? 'Schedules local Android notifications at 8:00 AM NPT.'
                : 'Triggers in-app and browser alerts once per Kathmandu day.'
            }
            checked={preferences.notificationsEnabled}
            onChange={onToggleNotifications}
          />
          <ToggleRow
            title="Haptic feedback"
            description="Short, subtle tactile feedback for date taps, navigation, sheets and saves. Also depends on your phone's vibration setting."
            checked={preferences.hapticsEnabled}
            onChange={(val) => {
              onUpdatePreferences({ hapticsEnabled: val });
              if (val) triggerHapticTest(true);
            }}
          />
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2">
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
              className="pressable rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-contrast)]"
            >
              Allow notifications
            </button>
          )}
          <button
            type="button"
            onClick={onTestNotification}
            className="pressable rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-ink)]"
          >
            Send test alert
          </button>
        </div>
      </SettingsSection>

      {/* 7. App Info */}
      <SettingsSection
        id="about"
        icon={<Info className="h-[18px] w-[18px]" strokeWidth={1.9} />}
        title="About Nepaayu Calendar"
        subtitle="1970–2100 BS · UTC+05:45 · Offline"
        open={openSections.about}
        onToggle={() => toggleSection('about')}
      >
        <div className="mb-3.5 flex items-center gap-3.5 rounded-2xl bg-[var(--bg-subtle)] p-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FAF6EE] ring-1 ring-[#DCE5D4]">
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
            <strong className="text-[var(--text-ink)]">Date Engine:</strong> Accurate Bikram Sambat ↔ Gregorian AD conversion covering 1970 BS to 2100 BS, anchored strictly to Asia/Kathmandu (UTC+05:45).
          </p>
          <p>
            <strong className="text-[var(--text-ink)]">Weekly Holiday Rule:</strong> Nepal&apos;s government, public body, and educational institution Sunday holiday policy takes effect from Chaitra 23, 2082 BS (April 6, 2026 AD). Switch to Saturday Only if your workplace operates Sunday–Friday.
          </p>
          <p>
            <strong className="text-[var(--text-ink)]">Privacy:</strong> Zero servers, zero accounts, zero cloud uploads. All birthdays, custom holidays, and preferences stay strictly in local device storage.
          </p>
          <p>
            <strong className="text-[var(--text-ink)]">Backup Format:</strong> Versioned JSON schema (nepali-patro-backup v{BACKUP_VERSION}). Compatible with v1 backups and raw holiday/birthday arrays.
          </p>
        </div>
      </SettingsSection>
    </div>
  );
}
