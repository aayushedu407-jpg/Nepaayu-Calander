import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Cloud,
  Download,
  HardDrive,
  Loader2,
  LogOut,
  RefreshCw,
  Share2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AppPreferences,
  AutoBackupFrequency,
  BackupPayload,
  BackupScope,
  BackupSections,
  BackupSummary,
  Birthday,
  CustomReminder,
  DriveBackupFileInfo,
  DriveBackupMeta,
  Holiday,
} from '../types/calendar';
import {
  DriveAuthExpiredError,
  deleteDriveBackup,
  downloadDriveBackup,
  formatByteSize,
  listDriveBackups,
} from '../utils/googleDriveBackup';
import { formatGoogleOperationError } from '../utils/googleAuthErrors';
import {
  triggerHapticConfirm,
  triggerHapticError,
  triggerHapticLight,
  triggerHapticSelection,
} from '../utils/haptics';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';
import { scrollFocusedFieldIntoView, useOverlayPresence } from '../utils/motion';
import { BACKUP_VERSION, parseBackupJson } from '../utils/storage';
import { GoogleSetupHelpCard } from './GoogleSetupHelpCard';

type BackupTab = 'local' | 'drive' | 'restore';

interface BackupModalProps {
  open: boolean;
  initialScope?: BackupScope;
  birthdaysCount: number;
  customHolidaysCount: number;
  customRemindersCount: number;
  driveConnected: boolean;
  driveAccessToken: string | null;
  driveUserEmail: string | null;
  driveUserName: string | null;
  driveMeta: DriveBackupMeta;
  isConnectingDrive: boolean;
  driveAuthError: string | null;
  onClose: () => void;
  onExportLocal: (sections: BackupSections) => void;
  onShareLocal?: (sections: BackupSections) => void;
  onConnectDrive: () => Promise<string | null>;
  onDisconnectDrive: () => Promise<void>;
  onBackupToDrive: (sections: BackupSections, existingFileId: string | null) => Promise<boolean>;
  onUpdateAutoBackupFrequency: (freq: AutoBackupFrequency) => void;
  onDriveSessionExpired: () => void;
  onImport: (payload: {
    scope: BackupScope;
    sections?: BackupSections;
    birthdays: Birthday[];
    customHolidays: Holiday[];
    customReminders?: CustomReminder[];
    preferences?: Partial<AppPreferences>;
    mode: 'merge' | 'replace';
    sourceLabel?: string;
  }) => void;
}

const ALL_SECTIONS: BackupSections = {
  birthdays: true,
  holidays: true,
  reminders: true,
  preferences: true,
};

function sectionsFromScope(scope: BackupScope): BackupSections {
  if (scope === 'birthdays') {
    return { birthdays: true, holidays: false, reminders: false, preferences: false };
  }
  if (scope === 'holidays') {
    return { birthdays: false, holidays: true, reminders: false, preferences: false };
  }
  return { ...ALL_SECTIONS };
}

function formatBackupTimestamp(iso: string | null): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

function GoogleIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 48 48"
      className="h-[18px] w-[18px] shrink-0"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

interface ParsedPreview {
  birthdays: Birthday[];
  customHolidays: Holiday[];
  customReminders?: CustomReminder[];
  preferences?: Partial<AppPreferences>;
  summary: BackupSummary;
  sourceLabel?: string;
}

function SectionChecklist({
  sections,
  birthdaysCount,
  customHolidaysCount,
  customRemindersCount,
  onChange,
}: {
  sections: BackupSections;
  birthdaysCount: number;
  customHolidaysCount: number;
  customRemindersCount: number;
  onChange: (next: BackupSections) => void;
}) {
  const allSelected =
    sections.birthdays && sections.holidays && sections.reminders && sections.preferences;

  const items: Array<{ key: keyof BackupSections; label: string; meta: string }> = [
    { key: 'birthdays', label: 'Birthdays', meta: `${birthdaysCount} saved` },
    { key: 'holidays', label: 'Custom holidays', meta: `${customHolidaysCount} saved` },
    { key: 'reminders', label: 'Reminders', meta: `${customRemindersCount} saved` },
    { key: 'preferences', label: 'Calendar preferences & settings', meta: 'Themes & rules' },
  ];

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-[var(--text-muted)]">What to include</p>
        <button
          type="button"
          onClick={() =>
            onChange(
              allSelected
                ? { birthdays: true, holidays: false, reminders: false, preferences: false }
                : { ...ALL_SECTIONS },
            )
          }
          className="pressable text-[11px] font-bold text-[var(--accent-ink)] hover:underline"
        >
          {allSelected ? 'Birthdays only' : 'Complete app data'}
        </button>
      </div>

      <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)]">
        {items.map((item) => {
          const checked = sections[item.key];
          return (
            <button
              key={item.key}
              type="button"
              role="checkbox"
              aria-checked={checked}
              onClick={() => {
                const next = { ...sections, [item.key]: !checked };
                if (!next.birthdays && !next.holidays && !next.reminders && !next.preferences) {
                  triggerHapticError();
                  return; // Keep at least one category selected
                }
                triggerHapticSelection();
                onChange(next);
              }}
              className="pressable flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                    checked
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-elevated)]'
                  }`}
                >
                  {checked && <Check className="animate-selection-in h-3.5 w-3.5" strokeWidth={2.8} />}
                </span>
                <span className="truncate text-xs font-semibold text-[var(--text-ink)]">
                  {item.label}
                </span>
              </span>
              <span className="tabular-nums shrink-0 text-[11px] text-[var(--text-muted)]">
                {item.meta}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function RestorePreviewCard({
  preview,
  mode,
  confirmReplace,
  onChangeMode,
  onCancel,
  onConfirm,
}: {
  preview: ParsedPreview;
  mode: 'merge' | 'replace';
  confirmReplace: boolean;
  onChangeMode: (next: 'merge' | 'replace') => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--accent-soft)] p-3.5">
      <div className="flex items-center gap-2 text-xs font-bold text-[var(--accent-ink)]">
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>
          Verified{preview.sourceLabel ? ` · ${preview.sourceLabel}` : ''}
        </span>
      </div>
      <ul className="tabular-nums space-y-0.5 text-xs text-[var(--text-ink)]">
        <li>
          Format: <strong>{preview.summary.schema}</strong> (v{preview.summary.version})
        </li>
        {preview.summary.exportedAtBs && (
          <li>
            BS date: <strong>{preview.summary.exportedAtBs}</strong>
          </li>
        )}
        {preview.summary.exportedAt && (
          <li>
            Saved: <strong>{formatBackupTimestamp(preview.summary.exportedAt)}</strong>
          </li>
        )}
        <li>
          Birthdays: <strong>{preview.summary.birthdaysCount}</strong> · Holidays:{' '}
          <strong>{preview.summary.customHolidaysCount}</strong>
        </li>
        {preview.summary.scope === 'full' && (
          <li>
            Reminders: <strong>{preview.summary.customRemindersCount ?? 0}</strong> · Settings:{' '}
            <strong>{preview.summary.includesPreferences ? 'Included' : 'Not included'}</strong>
          </li>
        )}
        {preview.summary.skippedCount > 0 && (
          <li className="text-[var(--warning-ink)]">
            Skipped invalid: <strong>{preview.summary.skippedCount}</strong>
          </li>
        )}
      </ul>
      {preview.summary.warnings.map((w) => (
        <p key={w} className="text-[11px] font-medium text-[var(--warning-ink)]">
          {w}
        </p>
      ))}

      <div className="flex flex-wrap items-center gap-4 border-t border-[var(--border-hairline)] pt-2.5 text-xs text-[var(--text-ink)]">
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input
            type="radio"
            name="restore-mode"
            checked={mode === 'merge'}
            onChange={() => onChangeMode('merge')}
            className="accent-[var(--accent)]"
          />
          <span>Merge (keep existing)</span>
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input
            type="radio"
            name="restore-mode"
            checked={mode === 'replace'}
            onChange={() => onChangeMode('replace')}
            className="accent-[var(--danger)]"
          />
          <span>Replace existing</span>
        </label>
      </div>

      {confirmReplace && mode === 'replace' && (
        <p
          role="alert"
          className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-xs font-semibold text-[var(--danger-ink)]"
        >
          Selected categories in this backup will replace your current data. Tap Confirm Replace to
          proceed.
        </p>
      )}

      <div className="flex items-center justify-end gap-2 pt-0.5">
        <button
          type="button"
          onClick={onCancel}
          className="pressable h-10 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 text-xs font-semibold text-[var(--text-ink)]"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`pressable h-10 rounded-full px-4 text-xs font-semibold ${
            confirmReplace && mode === 'replace'
              ? 'bg-[var(--danger)] text-[var(--danger-contrast)]'
              : 'bg-[var(--accent)] text-[var(--accent-contrast)]'
          }`}
        >
          {confirmReplace && mode === 'replace'
            ? 'Confirm Replace'
            : mode === 'replace'
              ? 'Review Replace'
              : 'Merge Now'}
        </button>
      </div>
    </div>
  );
}

const DESTINATION_TABS: Array<{ id: BackupTab; label: string; icon: typeof HardDrive }> = [
  { id: 'local', label: 'Local device', icon: HardDrive },
  { id: 'drive', label: 'Google Drive', icon: Cloud },
  { id: 'restore', label: 'Restore backup', icon: Upload },
];

export function BackupModal({
  open,
  initialScope = 'full',
  birthdaysCount,
  customHolidaysCount,
  customRemindersCount,
  driveConnected,
  driveAccessToken,
  driveUserEmail,
  driveUserName,
  driveMeta,
  isConnectingDrive,
  driveAuthError,
  onClose,
  onExportLocal,
  onShareLocal: propsShareLocal,
  onConnectDrive,
  onDisconnectDrive,
  onBackupToDrive,
  onUpdateAutoBackupFrequency,
  onDriveSessionExpired,
  onImport,
}: BackupModalProps) {
  const [activeTab, setActiveTab] = useState<BackupTab>('local');
  const [sections, setSections] = useState<BackupSections>(() => sectionsFromScope(initialScope));

  // Local restore state
  const [showPaste, setShowPaste] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [jsonText, setJsonText] = useState('');
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState<ParsedPreview | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Google Drive live state
  const [driveFiles, setDriveFiles] = useState<DriveBackupFileInfo[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [isUploadingDrive, setIsUploadingDrive] = useState(false);
  const [confirmOverwriteDrive, setConfirmOverwriteDrive] = useState(false);
  const [drivePreview, setDrivePreview] = useState<ParsedPreview | null>(null);
  const [loadingDriveFileId, setLoadingDriveFileId] = useState<string | null>(null);
  const [confirmDeleteFileId, setConfirmDeleteFileId] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const loadSeqRef = useRef(0);
  const isModalOpenRef = useRef(open);
  isModalOpenRef.current = open;

  const loadFiles = useCallback(
    async (token: string) => {
      const seq = ++loadSeqRef.current;
      setIsLoadingFiles(true);
      setDriveError(null);
      try {
        const files = await listDriveBackups(token);
        if (loadSeqRef.current !== seq || !isModalOpenRef.current) return;
        setDriveFiles(files);
      } catch (err) {
        if (loadSeqRef.current !== seq || !isModalOpenRef.current) return;
        triggerHapticError();
        if (err instanceof DriveAuthExpiredError) {
          onDriveSessionExpired();
          setDriveError(formatGoogleOperationError(err, 'Google Drive session expired.'));
        } else {
          setDriveError(formatGoogleOperationError(err, 'Unable to load Google Drive backups.'));
        }
      } finally {
        if (loadSeqRef.current === seq || !isModalOpenRef.current) {
          setIsLoadingFiles(false);
        }
      }
    },
    [onDriveSessionExpired],
  );

  useEffect(() => {
    if (!open) {
      loadSeqRef.current += 1;
      setIsLoadingFiles(false);
      setIsUploadingDrive(false);
      setLoadingDriveFileId(null);
      return;
    }
    setActiveTab('local');
    setSections(sectionsFromScope(initialScope));
    setShowPaste(false);
    setSelectedFileName(null);
    setRestoreError(null);
    setJsonText('');
    setRestoreMode('merge');
    setLocalPreview(null);
    setConfirmReplace(false);
    setDriveError(null);
    setDrivePreview(null);
    setConfirmOverwriteDrive(false);
    setConfirmDeleteFileId(null);
    setConfirmDisconnect(false);
    setIsLoadingFiles(false);
    setIsUploadingDrive(false);
    setLoadingDriveFileId(null);
  }, [open, initialScope]);

  useEffect(() => {
    if (!open || activeTab !== 'drive' || !driveConnected || !driveAccessToken) {
      loadSeqRef.current += 1;
      setIsLoadingFiles(false);
      if (!driveConnected || !driveAccessToken) {
        setDriveFiles([]);
      }
      return;
    }
    void loadFiles(driveAccessToken);
  }, [open, activeTab, driveConnected, driveAccessToken, loadFiles]);

  const { present, backdropClass, panelClass, dialogRef, overlayId } = useOverlayPresence(open, onClose, 'sheet');
  const swipe = useSwipeToDismiss({
    open,
    onDismiss: onClose,
    overlayId,
    canDismissDirectly: !isUploadingDrive && !loadingDriveFileId,
  });

  if (!present) return null;

  const validateLocalText = (text: string) => {
    setRestoreError(null);
    setConfirmReplace(false);
    if (!text.trim()) {
      triggerHapticError();
      setLocalPreview(null);
      setRestoreError('Choose a JSON backup file or paste JSON data first.');
      return;
    }
    const result = parseBackupJson(text);
    if (!result.ok || !result.summary) {
      triggerHapticError();
      setLocalPreview(null);
      setRestoreError(result.error ?? 'Could not validate this backup file.');
      return;
    }
    setLocalPreview({
      birthdays: result.birthdays,
      customHolidays: result.customHolidays,
      customReminders: result.customReminders,
      preferences: result.preferences,
      summary: result.summary,
      sourceLabel: selectedFileName ?? 'Local file',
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
      setRestoreError(null);
      setConfirmReplace(false);
      const result = parseBackupJson(content);
      if (!result.ok || !result.summary) {
        triggerHapticError();
        setLocalPreview(null);
        setRestoreError(result.error ?? 'Could not validate this backup file.');
        return;
      }
      setLocalPreview({
        birthdays: result.birthdays,
        customHolidays: result.customHolidays,
        customReminders: result.customReminders,
        preferences: result.preferences,
        summary: result.summary,
        sourceLabel: file.name,
      });
    };
    reader.onerror = () => {
      triggerHapticError();
      setRestoreError('Unable to read the selected file. Existing data is safe.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const commitImport = (preview: ParsedPreview) => {
    if (restoreMode === 'replace' && !confirmReplace) {
      triggerHapticLight();
      setConfirmReplace(true);
      return;
    }
    if (restoreMode === 'replace') {
      triggerHapticConfirm();
    }
    const parsedSections: BackupSections | undefined = preview.summary.scope === 'full'
      ? {
          birthdays: preview.birthdays.length > 0 || preview.summary.birthdaysCount > 0,
          holidays: preview.customHolidays.length > 0 || preview.summary.customHolidaysCount > 0,
          reminders: Array.isArray(preview.customReminders),
          preferences: Boolean(preview.preferences),
        }
      : undefined;
    onImport({
      scope: preview.summary.scope,
      sections: parsedSections,
      birthdays: preview.birthdays,
      customHolidays: preview.customHolidays,
      customReminders: preview.customReminders,
      preferences: preview.preferences,
      mode: restoreMode,
      sourceLabel: preview.sourceLabel,
    });
    onClose();
  };

  const handleDriveBackupClick = async () => {
    if (!driveAccessToken) {
      triggerHapticError();
      setDriveError('Please connect your Google account first.');
      return;
    }
    const latestExistingId = driveFiles[0]?.id ?? driveMeta.lastBackupFileId ?? null;
    if (latestExistingId && !confirmOverwriteDrive) {
      triggerHapticLight();
      setConfirmOverwriteDrive(true);
      return;
    }
    if (latestExistingId) {
      triggerHapticConfirm();
    }
    setConfirmOverwriteDrive(false);
    setIsUploadingDrive(true);
    setDriveError(null);
    try {
      const ok = await onBackupToDrive(sections, latestExistingId);
      if (ok && driveAccessToken) {
        await loadFiles(driveAccessToken);
      }
    } finally {
      setIsUploadingDrive(false);
    }
  };

  const handleInspectDriveFile = async (file: DriveBackupFileInfo) => {
    if (!driveAccessToken) {
      onDriveSessionExpired();
      return;
    }
    setLoadingDriveFileId(file.id);
    setDriveError(null);
    setConfirmReplace(false);
    setRestoreMode('merge');
    try {
      const rawText = await downloadDriveBackup(driveAccessToken, file.id);
      const parsed = parseBackupJson(rawText);
      if (!parsed.ok || !parsed.summary) {
        triggerHapticError();
        setDrivePreview(null);
        setDriveError(parsed.error ?? 'Drive backup file could not be validated.');
        return;
      }
      setDrivePreview({
        birthdays: parsed.birthdays,
        customHolidays: parsed.customHolidays,
        customReminders: parsed.customReminders,
        preferences: parsed.preferences,
        summary: parsed.summary,
        sourceLabel: 'Google Drive',
      });
    } catch (err) {
      triggerHapticError();
      if (err instanceof DriveAuthExpiredError) {
        onDriveSessionExpired();
        setDriveError(formatGoogleOperationError(err, 'Google Drive session expired.'));
      } else {
        setDriveError(formatGoogleOperationError(err, 'Unable to download backup from Drive.'));
      }
    } finally {
      setLoadingDriveFileId(null);
    }
  };

  const handleConfirmDeleteDriveFile = async (fileId: string) => {
    if (!driveAccessToken) {
      onDriveSessionExpired();
      return;
    }
    triggerHapticConfirm();
    setLoadingDriveFileId(fileId);
    setDriveError(null);
    setConfirmDeleteFileId(null);
    try {
      await deleteDriveBackup(driveAccessToken, fileId);
      setDriveFiles((prev) => prev.filter((f) => f.id !== fileId));
      setDrivePreview(null);
    } catch (err) {
      triggerHapticError();
      if (err instanceof DriveAuthExpiredError) {
        onDriveSessionExpired();
        setDriveError(formatGoogleOperationError(err, 'Google Drive session expired.'));
      } else {
        setDriveError(formatGoogleOperationError(err, 'Could not delete backup file.'));
      }
    } finally {
      setLoadingDriveFileId(null);
    }
  };

  const statusBadge =
    driveMeta.lastBackupStatus === 'success'
      ? { label: 'Synced', className: 'bg-[var(--success-soft)] text-[var(--success-ink)]' }
      : driveMeta.lastBackupStatus === 'error'
        ? { label: 'Failed', className: 'bg-[var(--danger-soft)] text-[var(--danger-ink)]' }
        : { label: 'Not backed up yet', className: 'bg-[var(--bg-subtle)] text-[var(--text-muted)]' };

  const activeDriveError = driveError ?? driveAuthError;
  const _unusedTypeCheck: BackupPayload | null = null;
  void _unusedTypeCheck;

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
    >
      <div
        ref={swipe.backdropRef}
        aria-hidden="true"
        onClick={onClose}
        className={`${backdropClass} absolute inset-0 bg-[var(--bg-scrim)]`}
      />
      <div
        ref={swipe.panelRef}
        className={`${panelClass} relative z-10 flex max-h-[min(90dvh,calc(var(--app-vvh,100dvh)-0.75rem))] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--modal-shadow)] sm:rounded-[28px]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          {...swipe.handleProps}
          aria-hidden="true"
          className="flex shrink-0 cursor-grab touch-none justify-center pt-2.5 pb-1 active:cursor-grabbing sm:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>
        <div className="shrink-0 px-5 pt-1.5 sm:px-6 sm:pt-6">
          <div {...swipe.handleProps} className="flex touch-none items-start justify-between gap-4 pb-3">
            <div>
              <h2
                id="backup-modal-title"
                className="font-display text-lg font-extrabold text-[var(--text-ink)]"
              >
                Backup &amp; Restore
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Versioned JSON (v{BACKUP_VERSION}) · Local &amp; Google Drive
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close backup sheet"
              className="pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* 3 Destination Tabs */}
          <div
            role="tablist"
            aria-label="Backup destinations"
            className="grid grid-cols-3 gap-1 rounded-2xl bg-[var(--bg-subtle)] p-1"
          >
            {DESTINATION_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    if (activeTab !== tab.id) triggerHapticSelection();
                    setActiveTab(tab.id);
                    setConfirmOverwriteDrive(false);
                    setConfirmReplace(false);
                    setConfirmDeleteFileId(null);
                    setConfirmDisconnect(false);
                  }}
                  className={`pressable flex flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-[11px] font-bold leading-tight transition-colors ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.1} />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div
          {...swipe.bodyProps}
          onFocusCapture={(e) => scrollFocusedFieldIntoView(e.target)}
          className="flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pb-6"
        >
        {/* Persistent Backup Health Summary */}
        <div
          data-testid="backup-health-summary"
          className="mb-3.5 grid grid-cols-3 gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] p-3 text-[11px]"
        >
          <div>
            <span className="block text-[var(--text-muted)]">Saved records</span>
            <span className="tabular-nums font-bold text-[var(--text-ink)]">
              {birthdaysCount + customHolidaysCount + customRemindersCount} items
            </span>
          </div>
          <div>
            <span className="block text-[var(--text-muted)]">Last JSON</span>
            <span className="tabular-nums block truncate font-bold text-[var(--text-ink)]">
              {formatBackupTimestamp(driveMeta.lastLocalBackupAt ?? null)}
            </span>
          </div>
          <div>
            <span className="block text-[var(--text-muted)]">Google Drive</span>
            <span className="tabular-nums block truncate font-bold text-[var(--text-ink)]">
              {driveMeta.lastBackupAt ? formatBackupTimestamp(driveMeta.lastBackupAt) : statusBadge.label}
            </span>
          </div>
        </div>

        {/* TAB 1: Local device */}
        {activeTab === 'local' && (
          <div className="space-y-4">
            <SectionChecklist
              sections={sections}
              birthdaysCount={birthdaysCount}
              customHolidaysCount={customHolidaysCount}
              customRemindersCount={customRemindersCount}
              onChange={setSections}
            />
            <div className="rounded-2xl bg-[var(--bg-elevated-alt)] px-3.5 py-2.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
              Includes BS &amp; AD timestamps and your selected आयुषिक data only — no
              caches, credentials, or device identifiers.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="save-local-json-btn"
                onClick={() => onExportLocal(sections)}
                className="pressable inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
              >
                <Download className="h-4 w-4" />
                <span>Save JSON Backup</span>
              </button>
              {propsShareLocal && (
                <button
                  type="button"
                  data-testid="share-local-json-btn"
                  onClick={() => propsShareLocal(sections)}
                  className="pressable inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
                >
                  <Share2 className="h-4 w-4" />
                  <span>Share</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: Google Drive */}
        {activeTab === 'drive' && (
          <div className="space-y-3.5">
            {!driveConnected ? (
              <div className="space-y-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-ink)]">
                    <Cloud className="h-5 w-5" strokeWidth={1.9} />
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-[var(--text-ink)]">
                      Private Google Drive Backup
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                      Saves encrypted-in-transit backups inside this app&apos;s private Drive app
                      folder. आयुषिक never reads your personal Drive files or asks for
                      your Google password.
                    </p>
                  </div>
                </div>

                {driveMeta.lastAccountEmail && (
                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-muted)]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-[var(--text-ink)]">
                        {driveMeta.lastAccountEmail}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${statusBadge.className}`}
                      >
                        {statusBadge.label}
                      </span>
                    </div>
                    <p className="tabular-nums mt-0.5 text-[11px]">
                      Last backup: {formatBackupTimestamp(driveMeta.lastBackupAt)}
                      {driveMeta.lastBackupSizeBytes !== null
                        ? ` · ${formatByteSize(driveMeta.lastBackupSizeBytes)}`
                        : ''}
                    </p>
                  </div>
                )}

                {activeDriveError && (
                  <GoogleSetupHelpCard
                    compact
                    message={activeDriveError}
                    onRetry={() => void onConnectDrive()}
                  />
                )}

                <button
                  type="button"
                  disabled={isConnectingDrive}
                  onClick={() => void onConnectDrive()}
                  className="pressable disabled-control inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-5 text-sm font-semibold text-[var(--text-ink)] shadow-xs hover:bg-[var(--bg-subtle)]"
                >
                  {isConnectingDrive ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
                  ) : (
                    <GoogleIcon />
                  )}
                  <span>
                    {driveMeta.lastAccountEmail
                      ? 'Reconnect with Google'
                      : 'Sign in with Google'}
                  </span>
                </button>
              </div>
            ) : (
              <>
                {/* Connected Account & Status Summary */}
                <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[var(--text-ink)]">
                        {driveUserName ?? 'Google Account'}
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">
                        {driveUserEmail}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ${statusBadge.className}`}
                    >
                      {statusBadge.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-hairline)] pt-2.5 text-[11px]">
                    <div>
                      <span className="block text-[var(--text-muted)]">Last backup</span>
                      <span className="tabular-nums font-semibold text-[var(--text-ink)]">
                        {formatBackupTimestamp(driveMeta.lastBackupAt)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[var(--text-muted)]">Storage space</span>
                      <span className="font-semibold text-[var(--text-ink)]">
                        Private App Data
                        {driveMeta.lastBackupSizeBytes !== null
                          ? ` · ${formatByteSize(driveMeta.lastBackupSizeBytes)}`
                          : ''}
                      </span>
                    </div>
                  </div>

                  {driveMeta.lastBackupError && driveMeta.lastBackupStatus === 'error' && (
                    <p className="text-[11px] font-medium text-[var(--danger-ink)]">
                      {driveMeta.lastBackupError}
                    </p>
                  )}

                  {/* Automatic Backup Settings */}
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5">
                    <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                      Automatic backup
                    </span>
                    <div
                      role="group"
                      aria-label="Automatic backup frequency"
                      className="inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5"
                    >
                      {(['off', 'daily', 'weekly'] as AutoBackupFrequency[]).map((freq) => (
                        <button
                          key={freq}
                          type="button"
                          aria-pressed={driveMeta.autoBackupFrequency === freq}
                          onClick={() => {
                            triggerHapticSelection();
                            onUpdateAutoBackupFrequency(freq);
                          }}
                          className={`pressable rounded-full px-2.5 py-1 text-[10.5px] font-bold capitalize leading-none ${
                            driveMeta.autoBackupFrequency === freq
                              ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                          }`}
                        >
                          {freq}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Category Selection + Backup Now */}
                <SectionChecklist
                  sections={sections}
                  birthdaysCount={birthdaysCount}
                  customHolidaysCount={customHolidaysCount}
                  customRemindersCount={customRemindersCount}
                  onChange={(next) => {
                    setSections(next);
                    setConfirmOverwriteDrive(false);
                  }}
                />

                {confirmOverwriteDrive && (
                  <p
                    role="alert"
                    className="rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] px-3 py-2 text-xs font-semibold text-[var(--warning-ink)]"
                  >
                    This will update your existing backup in Google Drive with the selected data.
                    Tap Confirm Update to proceed.
                  </p>
                )}

                {activeDriveError && (
                  <GoogleSetupHelpCard
                    compact
                    message={activeDriveError}
                    onRetry={() =>
                      driveAccessToken ? void loadFiles(driveAccessToken) : void onConnectDrive()
                    }
                    retryLabel={driveAccessToken ? 'Retry Drive Sync' : 'Reconnect Google'}
                  />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isUploadingDrive}
                    onClick={() => void handleDriveBackupClick()}
                    className="pressable disabled-control inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
                  >
                    {isUploadingDrive ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Cloud className="h-4 w-4" />
                    )}
                    <span>{confirmOverwriteDrive ? 'Confirm Update' : 'Backup Now'}</span>
                  </button>
                  {confirmOverwriteDrive && (
                    <button
                      type="button"
                      onClick={() => setConfirmOverwriteDrive(false)}
                      className="pressable h-11 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-4 text-xs font-semibold text-[var(--text-ink)]"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                {/* Restore from Google Drive */}
                <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-[var(--text-ink)]">
                      Restore from Google Drive
                    </h3>
                    <button
                      type="button"
                      disabled={isLoadingFiles || !driveAccessToken}
                      onClick={() => driveAccessToken && void loadFiles(driveAccessToken)}
                      className="pressable disabled-control inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${isLoadingFiles ? 'animate-spin' : ''}`}
                      />
                      <span>Refresh</span>
                    </button>
                  </div>

                  {isLoadingFiles ? (
                    <div className="space-y-2">
                      <div className="h-14 animate-pulse rounded-2xl bg-[var(--bg-subtle)]" />
                    </div>
                  ) : driveFiles.length === 0 ? (
                    <p className="rounded-2xl bg-[var(--bg-elevated-alt)] px-3.5 py-3 text-xs text-[var(--text-muted)]">
                      No backups found in your Google Drive app folder yet.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {driveFiles.map((file) => {
                        const busy = loadingDriveFileId === file.id;
                        const confirmingDelete = confirmDeleteFileId === file.id;
                        return (
                          <li
                            key={file.id}
                            className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-alt)] p-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-[var(--text-ink)]">
                                  {file.name}
                                </p>
                                <p className="tabular-nums mt-0.5 text-[11px] text-[var(--text-muted)]">
                                  {formatBackupTimestamp(file.modifiedTime)}
                                  {file.sizeBytes !== null ? ` · ${formatByteSize(file.sizeBytes)}` : ''}
                                </p>
                              </div>
                            </div>

                            <div className="mt-2.5 flex items-center gap-2">
                              {confirmingDelete ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleConfirmDeleteDriveFile(file.id)}
                                    className="pressable disabled-control rounded-full bg-[var(--danger)] px-3 py-1.5 text-[11px] font-bold text-[var(--danger-contrast)]"
                                  >
                                    Confirm Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteFileId(null)}
                                    className="pressable rounded-full bg-[var(--bg-elevated)] px-3 py-1.5 text-[11px] font-semibold text-[var(--text-muted)]"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleInspectDriveFile(file)}
                                    className="pressable disabled-control inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-3 py-1.5 text-[11px] font-bold text-[var(--accent-ink)]"
                                  >
                                    {busy ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <Download className="h-3 w-3" />
                                    )}
                                    <span>Preview &amp; Restore</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => setConfirmDeleteFileId(file.id)}
                                    aria-label={`Delete Drive backup ${file.name}`}
                                    className="pressable disabled-control inline-flex items-center gap-1 rounded-full bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--danger-ink)]"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    <span>Delete</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {drivePreview && (
                    <RestorePreviewCard
                      preview={drivePreview}
                      mode={restoreMode}
                      confirmReplace={confirmReplace}
                      onChangeMode={(next) => {
                        setRestoreMode(next);
                        setConfirmReplace(false);
                      }}
                      onCancel={() => {
                        setDrivePreview(null);
                        setConfirmReplace(false);
                      }}
                      onConfirm={() => commitImport(drivePreview)}
                    />
                  )}
                </div>

                {/* Disconnect Google Account */}
                <div className="border-t border-[var(--border-hairline)] pt-3">
                  {confirmDisconnect ? (
                    <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3.5 py-2.5">
                      <span className="text-xs font-semibold text-[var(--danger-ink)]">
                        Disconnect this Google account?
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDisconnect(false);
                            triggerHapticConfirm();
                            void onDisconnectDrive();
                          }}
                          className="pressable rounded-full bg-[var(--danger)] px-3 py-1 text-[11px] font-bold text-[var(--danger-contrast)]"
                        >
                          Disconnect
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDisconnect(false)}
                          className="pressable rounded-full bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHapticLight();
                        setConfirmDisconnect(true);
                      }}
                      className="pressable inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--danger-ink)]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Disconnect Google Account</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 3: Restore backup (local file or paste) */}
        {activeTab === 'restore' && (
          <div className="space-y-3">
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
              aria-expanded={showPaste}
              onClick={() => {
                triggerHapticSelection();
                setShowPaste((prev) => !prev);
              }}
              className="pressable inline-flex min-h-[40px] items-center gap-1 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
            >
              <span>Paste JSON instead</span>
              <ChevronDown
                aria-hidden="true"
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  showPaste ? 'rotate-180' : ''
                }`}
              />
            </button>

            <div
              className="accordion-grid"
              data-open={showPaste ? 'true' : 'false'}
              inert={!showPaste || undefined}
            >
              <div className="accordion-inner">
                <div className="space-y-2 pt-0.5">
                  <textarea
                    id="backup-json-textarea"
                    rows={4}
                    value={jsonText}
                    onChange={(e) => {
                      setJsonText(e.target.value);
                      setLocalPreview(null);
                      setRestoreError(null);
                      setConfirmReplace(false);
                    }}
                    placeholder="Paste backup JSON contents..."
                    className="font-mono w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] p-3 text-xs text-[var(--text-ink)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)] focus:bg-[var(--bg-elevated)] focus:outline-none"
                  />
                  {!localPreview && (
                    <button
                      type="button"
                      onClick={() => validateLocalText(jsonText)}
                      className="pressable h-10 rounded-full bg-[var(--accent-soft)] px-4 text-xs font-semibold text-[var(--accent-ink)]"
                    >
                      Validate &amp; Preview
                    </button>
                  )}
                </div>
              </div>
            </div>

            {restoreError && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--danger-ink)]"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--danger)]" />
                <span>{restoreError}</span>
              </p>
            )}

            {localPreview && (
              <RestorePreviewCard
                preview={localPreview}
                mode={restoreMode}
                confirmReplace={confirmReplace}
                onChangeMode={(next) => {
                  setRestoreMode(next);
                  setConfirmReplace(false);
                }}
                onCancel={() => {
                  setLocalPreview(null);
                  setConfirmReplace(false);
                }}
                onConfirm={() => commitImport(localPreview)}
              />
            )}
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
