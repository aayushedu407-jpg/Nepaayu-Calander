import { Download, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AppPreferences, Birthday, Holiday } from '../types/calendar';
import { parseBackupJson } from '../utils/storage';

interface BackupModalProps {
  open: boolean;
  birthdaysCount: number;
  customHolidaysCount: number;
  onClose: () => void;
  onExport: () => void;
  onImport: (payload: {
    birthdays: Birthday[];
    customHolidays: Holiday[];
    preferences?: Partial<AppPreferences>;
    mode: 'merge' | 'replace';
  }) => void;
}

export function BackupModal({
  open,
  birthdaysCount,
  customHolidaysCount,
  onClose,
  onExport,
  onImport,
}: BackupModalProps) {
  const [jsonText, setJsonText] = useState('');
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setJsonText('');
    setMode('merge');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setJsonText(String(reader.result ?? ''));
      setError(null);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImportSubmit = () => {
    if (!jsonText.trim()) {
      setError('Upload a JSON backup file or paste JSON contents below.');
      return;
    }
    const result = parseBackupJson(jsonText);
    if (!result.ok) {
      setError(result.error ?? 'Could not import JSON.');
      return;
    }
    onImport({
      birthdays: result.birthdays,
      customHolidays: result.customHolidays,
      preferences: result.preferences,
      mode,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#11240A]/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-modal-enter max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] border border-[#E3E9DE] bg-white p-6 shadow-2xl sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E9EEE4] pb-4">
          <div>
            <h2
              id="backup-modal-title"
              className="font-display text-xl font-extrabold text-[#11240A]"
            >
              Backup &amp; Restore Data
            </h2>
            <p className="mt-0.5 text-xs text-[#566450] sm:text-sm">
              Export or import birthdays, custom holidays, and preferences as JSON.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close backup modal"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F4F7F0] text-[#566450] hover:bg-[#E6EFE0] hover:text-[#123104]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5 pb-[env(safe-area-inset-bottom)]">
          {/* Export */}
          <div className="rounded-[22px] bg-[#EFF4E9] p-4">
            <p className="text-sm font-bold text-[#11240A]">Export Backup</p>
            <p className="tabular-nums mt-1 text-xs text-[#566450]">
              Includes {birthdaysCount} birthday{birthdaysCount === 1 ? '' : 's'},{' '}
              {customHolidaysCount} custom holiday{customHolidaysCount === 1 ? '' : 's'}, and preferences.
            </p>
            <button
              type="button"
              onClick={onExport}
              className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-full bg-[#123104] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#1D460B]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download JSON Backup</span>
            </button>
          </div>

          {/* Import */}
          <div className="space-y-3 border-t border-[#E9EEE4] pt-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-[#11240A]">Import JSON</p>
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
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#DCE4D5] bg-white px-3.5 text-xs font-semibold text-[#11240A] hover:bg-[#F4F7F0]"
              >
                <Upload className="h-3.5 w-3.5 text-[#123104]" />
                <span>Choose file</span>
              </button>
            </div>

            <label htmlFor="backup-json-textarea" className="sr-only">
              Paste backup or holidays JSON
            </label>
            <textarea
              id="backup-json-textarea"
              rows={5}
              value={jsonText}
              onChange={(e) => {
                setJsonText(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Paste exported JSON or an array of custom holidays here..."
              className="font-mono w-full rounded-2xl border border-[#DCE4D5] bg-[#FAFDF8] p-3.5 text-xs text-[#11240A] focus:border-[#123104] focus:bg-white focus:outline-none"
            />

            <div className="flex flex-wrap items-center gap-4 text-xs text-[#566450]">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="import-mode"
                  checked={mode === 'merge'}
                  onChange={() => setMode('merge')}
                  className="accent-[#123104]"
                />
                <span>Merge with existing data</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="import-mode"
                  checked={mode === 'replace'}
                  onChange={() => setMode('replace')}
                  className="accent-[#123104]"
                />
                <span>Replace existing data</span>
              </label>
            </div>

            {error && (
              <p role="alert" className="rounded-2xl bg-[#FDECF0] px-3.5 py-2.5 text-xs font-semibold text-[#C82348]">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="h-11 rounded-full border border-[#DCE4D5] bg-white px-5 text-sm font-semibold text-[#11240A] hover:bg-[#F4F7F0]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleImportSubmit}
                className="h-11 rounded-full bg-[#123104] px-6 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(18,49,4,0.2)] hover:bg-[#1D460B]"
              >
                Import Data
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
