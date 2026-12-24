import { AlertTriangle, CheckCircle2, ChevronDown, Download, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  AppPreferences,
  BackupScope,
  BackupSummary,
  Birthday,
  CustomReminder,
  Holiday,
} from '../types/calendar';
import { BACKUP_VERSION, parseBackupJson } from '../utils/storage';

interface BackupModalProps {
  open: boolean;
  initialScope?: BackupScope;
  birthdaysCount: number;
  customHolidaysCount: number;
  customRemindersCount?: number;
  onClose: () => void;
  onExport: (scope: BackupScope) => void;
  onImport: (payload: {
    scope: BackupScope;
    birthdays: Birthday[];
    customHolidays: Holiday[];
    customReminders?: CustomReminder[];
    preferences?: Partial<AppPreferences>;
    mode: 'merge' | 'replace';
  }) => void;
}

const SCOPE_OPTIONS: Array<{ id: BackupScope; label: string }> = [
  { id: 'birthdays', label: 'Birthdays' },
  { id: 'holidays', label: 'Holidays' },
  { id: 'full', label: 'Complete App' },
];

const SCOPE_TITLES: Record<BackupScope, string> = {
  birthdays: 'Birthdays',
  holidays: 'Custom Holidays',
  full: 'Complete App Data',
};

export function BackupModal({
  open,
  initialScope = 'full',
  birthdaysCount,
  customHolidaysCount,
  customRemindersCount = 0,
  onClose,
  onExport,
  onImport,
}: BackupModalProps) {
  const [scope, setScope] = useState<BackupScope>(initialScope);
  const [action, setAction] = useState<'backup' | 'restore'>('backup');
  const [showPaste, setShowPaste] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [jsonText, setJsonText] = useState('');
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    birthdays: Birthday[];
    customHolidays: Holiday[];
    customReminders?: CustomReminder[];
    preferences?: Partial<AppPreferences>;
    summary: BackupSummary;
  } | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setScope(initialScope);
    setAction('backup');
    setShowPaste(false);
    setSelectedFileName(null);
    setError(null);
    setJsonText('');
    setMode('merge');
    setPreview(null);
    setConfirmReplace(false);
  }, [open, initialScope]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const validateText = (text: string, targetScope: BackupScope) => {
    setError(null);
    setConfirmReplace(false);
    if (!text.trim()) {
      setPreview(null);
      setError('Choose a JSON backup file or paste JSON data first.');
      return;
    }
    const result = parseBackupJson(text, targetScope === 'full' ? undefined : targetScope);
    if (!result.ok || !result.summary) {
      setPreview(null);
      setError(result.error ?? 'Could not validate this backup file.');
      return;
    }
    setPreview({
      birthdays: result.birthdays,
      customHolidays: result.customHolidays,
      customReminders: result.customReminders,
      preferences: result.preferences,
      summary: result.summary,
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      setJsonText(content);
      validateText(content, scope);
    };
    reader.onerror = () => {
      setError('Unable to read the selected file. Existing data is safe.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleApplyImport = () => {
    if (!preview) {
      validateText(jsonText, scope);
      return;
    }
    if (mode === 'replace' && !confirmReplace) {
      setConfirmReplace(true);
      return;
    }
    onImport({
      scope: preview.summary.scope,
      birthdays: preview.birthdays,
      customHolidays: preview.customHolidays,
      customReminders: preview.customReminders,
      preferences: preview.preferences,
      mode,
    });
    onClose();
  };

  const scopeCountCopy =
    scope === 'birthdays'
      ? `${birthdaysCount} saved birthday${birthdaysCount === 1 ? '' : 's'}`
      : scope === 'holidays'
        ? `${customHolidaysCount} custom holiday${customHolidaysCount === 1 ? '' : 's'}`
        : `${birthdaysCount} birthdays · ${customHolidaysCount} holidays · ${customRemindersCount} reminders`;

  return (
    <div
      className="animate-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-black/42 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-enter max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[28px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2.5 shadow-2xl sm:rounded-[28px] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile sheet drag handle */}
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-strong)] sm:hidden" />

        <div className="flex items-start justify-between gap-4 pb-3">
          <div>
            <h2
              id="backup-modal-title"
              className="font-display text-lg font-extrabold text-[var(--text-ink)]"
            >
              Backup &amp; Restore
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Offline JSON (v{BACKUP_VERSION}) · stored locally on device
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close backup sheet"
            className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Step 1: Select data scope */}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[var(--text-muted)]">Data to include</p>
          <div
            role="group"
            aria-label="Backup data scope"
            className="grid grid-cols-3 gap-1 rounded-2xl bg-[var(--bg-subtle)] p-1"
          >
            {SCOPE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={scope === opt.id}
                onClick={() => {
                  setScope(opt.id);
                  setPreview(null);
                  setError(null);
                  setConfirmReplace(false);
                  if (jsonText.trim()) validateText(jsonText, opt.id);
                }}
                className={`pressable whitespace-nowrap rounded-xl px-2 py-2 text-xs font-semibold ${
                  scope === opt.id
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Step 2: Choose Backup or Restore */}
        <div
          role="group"
          aria-label="Backup or restore action"
          className="mt-4 grid grid-cols-2 gap-1 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] p-1"
        >
          <button
            type="button"
            aria-pressed={action === 'backup'}
            onClick={() => {
              setAction('backup');
              setError(null);
            }}
            className={`pressable inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold ${
              action === 'backup'
                ? 'bg-[var(--bg-surface)] text-[var(--accent-ink)] shadow-xs'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            <span>Backup</span>
          </button>
          <button
            type="button"
            aria-pressed={action === 'restore'}
            onClick={() => setAction('restore')}
            className={`pressable inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold ${
              action === 'restore'
                ? 'bg-[var(--bg-surface)] text-[var(--accent-ink)] shadow-xs'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Restore</span>
          </button>
        </div>

        {/* Focused action body */}
        {action === 'backup' ? (
          <div className="mt-4 space-y-3 rounded-2xl bg-[var(--bg-subtle)] p-4">
            <div>
              <p className="text-sm font-bold text-[var(--text-ink)]">{SCOPE_TITLES[scope]}</p>
              <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                {scopeCountCopy}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onExport(scope)}
              className="pressable inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              <Download className="h-4 w-4" />
              <span>Save JSON Backup</span>
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="pressable flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 text-sm font-semibold text-[var(--text-ink)] hover:border-[var(--accent)]"
            >
              <Upload className="h-4 w-4 text-[var(--accent-ink)]" />
              <span className="truncate">
                {selectedFileName ?? 'Choose backup file (.json)'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowPaste((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
            >
              <span>Paste JSON instead</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  showPaste ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showPaste && (
              <div className="space-y-2">
                <textarea
                  id="backup-json-textarea"
                  rows={4}
                  value={jsonText}
                  onChange={(e) => {
                    setJsonText(e.target.value);
                    setPreview(null);
                    setError(null);
                    setConfirmReplace(false);
                  }}
                  placeholder="Paste backup JSON contents..."
                  className="font-mono w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] p-3 text-xs text-[var(--text-ink)] focus:border-[var(--accent)] focus:outline-none"
                />
                {!preview && (
                  <button
                    type="button"
                    onClick={() => validateText(jsonText, scope)}
                    className="pressable h-9 rounded-full bg-[var(--accent-soft)] px-4 text-xs font-semibold text-[var(--accent-ink)]"
                  >
                    Validate &amp; Preview
                  </button>
                )}
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-2xl bg-[var(--holiday-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--holiday-ink)]"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </p>
            )}

            {preview && (
              <div className="space-y-3 rounded-2xl border border-[var(--accent)]/35 bg-[var(--accent-soft)] p-3.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--accent-ink)]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Verified · Ready to restore</span>
                </div>
                <ul className="tabular-nums space-y-0.5 text-xs text-[var(--text-ink)]">
                  <li>
                    Format: <strong>{preview.summary.schema}</strong> (v{preview.summary.version})
                  </li>
                  <li>
                    Birthdays: <strong>{preview.summary.birthdaysCount}</strong>
                  </li>
                  <li>
                    Custom holidays: <strong>{preview.summary.customHolidaysCount}</strong>
                  </li>
                  {preview.summary.scope === 'full' && (
                    <li>
                      Custom reminders: <strong>{preview.summary.customRemindersCount ?? 0}</strong>
                    </li>
                  )}
                  {preview.summary.includesPreferences && (
                    <li>
                      Settings: <strong>Included</strong>
                    </li>
                  )}
                  {preview.summary.skippedCount > 0 && (
                    <li className="text-[var(--holiday-ink)]">
                      Skipped invalid: <strong>{preview.summary.skippedCount}</strong>
                    </li>
                  )}
                </ul>
                {preview.summary.warnings.map((w) => (
                  <p key={w} className="text-[11px] font-medium text-[var(--weekly-sun-ink)]">
                    {w}
                  </p>
                ))}

                <div className="flex flex-wrap items-center gap-4 border-t border-[var(--border-hairline)] pt-2.5 text-xs text-[var(--text-ink)]">
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="radio"
                      name="import-mode"
                      checked={mode === 'merge'}
                      onChange={() => {
                        setMode('merge');
                        setConfirmReplace(false);
                      }}
                      className="accent-[var(--accent)]"
                    />
                    <span>Merge (keep existing)</span>
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="radio"
                      name="import-mode"
                      checked={mode === 'replace'}
                      onChange={() => setMode('replace')}
                      className="accent-[var(--holiday)]"
                    />
                    <span>Replace existing</span>
                  </label>
                </div>

                {confirmReplace && mode === 'replace' && (
                  <p
                    role="alert"
                    className="rounded-xl bg-[var(--holiday-soft)] px-3 py-2 text-xs font-semibold text-[var(--holiday-ink)]"
                  >
                    Existing{' '}
                    {preview.summary.scope === 'birthdays'
                      ? 'birthdays'
                      : preview.summary.scope === 'holidays'
                        ? 'custom holidays'
                        : 'birthdays, custom holidays, and settings'}{' '}
                    will be replaced. Tap Confirm Replace to proceed.
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="pressable h-10 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 text-xs font-semibold text-[var(--text-ink)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!preview && !jsonText.trim()}
                onClick={handleApplyImport}
                className={`pressable h-10 rounded-full px-5 text-xs font-semibold disabled:opacity-45 ${
                  confirmReplace && mode === 'replace'
                    ? 'bg-[var(--holiday)] text-white'
                    : 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                }`}
              >
                {preview
                  ? confirmReplace && mode === 'replace'
                    ? 'Confirm Replace'
                    : mode === 'replace'
                      ? 'Review Replace'
                      : 'Merge Now'
                  : 'Validate'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

