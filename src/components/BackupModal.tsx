import { AlertTriangle, CheckCircle2, Download, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  AppPreferences,
  BackupScope,
  BackupSummary,
  Birthday,
  Holiday,
} from '../types/calendar';
import { parseBackupJson } from '../utils/storage';

interface BackupModalProps {
  open: boolean;
  initialScope?: BackupScope;
  birthdaysCount: number;
  customHolidaysCount: number;
  onClose: () => void;
  onExport: (scope: BackupScope) => void;
  onImport: (payload: {
    scope: BackupScope;
    birthdays: Birthday[];
    customHolidays: Holiday[];
    preferences?: Partial<AppPreferences>;
    mode: 'merge' | 'replace';
  }) => void;
}

const SCOPE_LABELS: Record<BackupScope, string> = {
  full: 'Full App Backup',
  birthdays: 'Birthdays Only',
  holidays: 'Custom Holidays Only',
};

export function BackupModal({
  open,
  initialScope = 'full',
  birthdaysCount,
  customHolidaysCount,
  onClose,
  onExport,
  onImport,
}: BackupModalProps) {
  const [scope, setScope] = useState<BackupScope>(initialScope);
  const [jsonText, setJsonText] = useState('');
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    birthdays: Birthday[];
    customHolidays: Holiday[];
    preferences?: Partial<AppPreferences>;
    summary: BackupSummary;
  } | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setScope(initialScope);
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
      setError('Select a JSON backup file or paste JSON contents below.');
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
      preferences: result.preferences,
      summary: result.summary,
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      setJsonText(content);
      validateText(content, scope);
    };
    reader.onerror = () => {
      setError('Unable to read the selected file. Your existing data is safe.');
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
      preferences: preview.preferences,
      mode,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-modal-enter max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-2xl sm:rounded-[28px] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <h2
              id="backup-modal-title"
              className="font-display text-lg font-extrabold text-[var(--text-ink)] sm:text-xl"
            >
              Backup &amp; Restore
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Local JSON only — never uploaded to any server.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close backup modal"
            className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scope selector */}
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-2xl bg-[var(--bg-subtle)] p-1">
          {(['full', 'birthdays', 'holidays'] as BackupScope[]).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={scope === s}
              onClick={() => {
                setScope(s);
                setPreview(null);
                setError(null);
                setConfirmReplace(false);
                if (jsonText.trim()) validateText(jsonText, s);
              }}
              className={`pressable rounded-xl px-2 py-2 text-[11px] font-semibold ${
                scope === s
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
              }`}
            >
              {s === 'full' ? 'Full App' : s === 'birthdays' ? 'Birthdays' : 'Holidays'}
            </button>
          ))}
        </div>

        <div className="mt-4 space-y-4 pb-[env(safe-area-inset-bottom)]">
          {/* Export */}
          <div className="rounded-2xl bg-[var(--bg-subtle)] p-4">
            <p className="text-sm font-bold text-[var(--text-ink)]">
              Export {SCOPE_LABELS[scope]}
            </p>
            <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
              {scope === 'birthdays'
                ? `${birthdaysCount} saved BS birthday${birthdaysCount === 1 ? '' : 's'}.`
                : scope === 'holidays'
                  ? `${customHolidaysCount} custom holiday${customHolidaysCount === 1 ? '' : 's'}.`
                  : `${birthdaysCount} birthdays, ${customHolidaysCount} custom holidays, and all settings.`}
            </p>
            <button
              type="button"
              onClick={() => onExport(scope)}
              className="pressable mt-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download JSON</span>
            </button>
          </div>

          {/* Restore */}
          <div className="space-y-3 border-t border-[var(--border-hairline)] pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-[var(--text-ink)]">
                Restore {SCOPE_LABELS[scope]}
              </p>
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
                className="pressable inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-ink)]"
              >
                <Upload className="h-3.5 w-3.5 text-[var(--accent-ink)]" />
                <span>Choose file</span>
              </button>
            </div>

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
              placeholder="Paste exported JSON here or choose a backup file..."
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
                  <span>Backup verified · Ready to import</span>
                </div>
                <ul className="tabular-nums space-y-0.5 text-xs text-[var(--text-ink)]">
                  <li>
                    Format: <strong>{preview.summary.schema}</strong> (v{preview.summary.version})
                  </li>
                  <li>
                    Birthdays to import: <strong>{preview.summary.birthdaysCount}</strong>
                  </li>
                  <li>
                    Custom holidays to import: <strong>{preview.summary.customHolidaysCount}</strong>
                  </li>
                  {preview.summary.includesPreferences && (
                    <li>Preferences: <strong>Included</strong></li>
                  )}
                  {preview.summary.skippedCount > 0 && (
                    <li className="text-[var(--holiday-ink)]">
                      Skipped invalid entries: <strong>{preview.summary.skippedCount}</strong>
                    </li>
                  )}
                </ul>
                {preview.summary.warnings.map((w) => (
                  <p key={w} className="text-[11px] font-medium text-[var(--weekly-sun-ink)]">
                    Note: {w}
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
                    This will overwrite your existing{' '}
                    {preview.summary.scope === 'birthdays'
                      ? 'birthdays'
                      : preview.summary.scope === 'holidays'
                        ? 'custom holidays'
                        : 'birthdays, custom holidays, and settings'}
                    . Click Confirm Replace to proceed.
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="pressable h-10 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 text-xs font-semibold text-[var(--text-ink)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyImport}
                className={`pressable h-10 rounded-full px-5 text-xs font-semibold text-white ${
                  confirmReplace && mode === 'replace'
                    ? 'bg-[var(--holiday)]'
                    : 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                }`}
              >
                {preview
                  ? confirmReplace && mode === 'replace'
                    ? 'Confirm Replace'
                    : mode === 'replace'
                      ? 'Review Replace'
                      : 'Merge Now'
                  : 'Validate File'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
