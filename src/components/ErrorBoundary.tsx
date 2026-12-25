import { AlertTriangle, ChevronDown, Download, RotateCw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { downloadJsonFile, readEmergencyBackupPayload } from '../utils/storage';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
  showDetails: boolean;
  exportStatus: string | null;
  isExporting: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
    showDetails: false,
    exportStatus: null,
    isExporting: false,
  };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Nepaayu Calendar caught UI error:', error, info.componentStack);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleDownloadEmergencyBackup = async (): Promise<void> => {
    this.setState({ isExporting: true, exportStatus: null });
    try {
      const payload = await readEmergencyBackupPayload();
      const dateStamp = new Date().toISOString().slice(0, 10);
      downloadJsonFile(`nepaayu-emergency-backup-${dateStamp}.json`, payload);
      const count =
        (payload.birthdays?.length ?? 0) +
        (payload.customHolidays?.length ?? 0) +
        (payload.customReminders?.length ?? 0);
      this.setState({
        exportStatus: `Saved emergency JSON backup (${count} record${count === 1 ? '' : 's'}).`,
      });
    } catch {
      this.setState({
        exportStatus: 'Could not export emergency backup. Your local data remains stored on this device.',
      });
    } finally {
      this.setState({ isExporting: false });
    }
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="flex min-h-screen items-center justify-center bg-[var(--bg-primary)] px-4 py-8 text-[var(--text-ink)]"
      >
        <div className="w-full max-w-md rounded-[28px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-6 shadow-[var(--modal-shadow)]">
          <div className="flex items-start gap-3.5">
            <span
              aria-hidden="true"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--danger-soft)] text-[var(--danger-ink)]"
            >
              <AlertTriangle className="h-5 w-5" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-extrabold tracking-tight text-[var(--text-ink)]">
                Something went wrong
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                Nepaayu Calendar ran into an unexpected display error. Your birthdays, reminders,
                and custom holidays stay safely stored on your device.
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={this.handleReload}
              className="pressable inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              <RotateCw className="h-4 w-4" aria-hidden="true" />
              <span>Reload App</span>
            </button>

            <button
              type="button"
              disabled={this.state.isExporting}
              onClick={() => void this.handleDownloadEmergencyBackup()}
              className="pressable disabled-control inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated-alt)] px-5 text-sm font-semibold text-[var(--text-ink)] hover:bg-[var(--bg-subtle)]"
            >
              <Download className="h-4 w-4 text-[var(--accent-ink)]" aria-hidden="true" />
              <span>
                {this.state.isExporting ? 'Preparing Backup…' : 'Download Local JSON Backup'}
              </span>
            </button>
          </div>

          {this.state.exportStatus && (
            <p className="mt-3 rounded-2xl bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-ink)]">
              {this.state.exportStatus}
            </p>
          )}

          {this.state.errorMessage && (
            <div className="mt-4 border-t border-[var(--border-hairline)] pt-3">
              <button
                type="button"
                aria-expanded={this.state.showDetails}
                onClick={() => this.setState((prev) => ({ showDetails: !prev.showDetails }))}
                className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-ink)]"
              >
                <span>Technical details</span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 transition-transform ${
                    this.state.showDetails ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {this.state.showDetails && (
                <pre className="mt-2 max-h-32 overflow-auto rounded-xl bg-[var(--bg-subtle)] p-2.5 text-[11px] text-[var(--text-muted)]">
                  {this.state.errorMessage}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }
}
