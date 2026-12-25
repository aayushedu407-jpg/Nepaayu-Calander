import React, { useState } from 'react';
import { ChevronDown, ChevronUp, RefreshCw, ShieldAlert } from 'lucide-react';
import { getGoogleAuthSetupHelp } from '../utils/googleAuthErrors';

interface GoogleSetupHelpCardProps {
  message?: string | null;
  onRetry?: () => void;
  retryLabel?: string;
  retrying?: boolean;
  compact?: boolean;
  defaultExpanded?: boolean;
  className?: string;
}

export const GoogleSetupHelpCard: React.FC<GoogleSetupHelpCardProps> = ({
  message,
  onRetry,
  retryLabel = 'Retry Google Sign-In',
  retrying = false,
  compact = false,
  defaultExpanded = false,
  className = '',
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const help = getGoogleAuthSetupHelp();

  return (
    <div
      data-testid="google-setup-help-card"
      className={`rounded-2xl border border-[var(--holiday-border)] bg-[var(--holiday-soft)]/70 ${
        compact ? 'p-3' : 'p-3.5'
      } ${className}`}
    >
      {message && (
        <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[var(--holiday)]">
          <ShieldAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="font-medium">{message}</p>
        </div>
      )}

      <div className={`${message ? 'mt-2.5' : ''} flex flex-wrap items-center gap-2`}>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            disabled={retrying}
            className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-ink)] ring-1 ring-[var(--border-hairline)] transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-50"
          >
            <RefreshCw aria-hidden="true" className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
            <span>{retrying ? 'Retrying…' : retryLabel}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--bg-surface)]/80 px-3 text-xs font-semibold text-[var(--text-secondary)] ring-1 ring-[var(--border-hairline)] transition-colors hover:text-[var(--text-ink)]"
        >
          <span>{expanded ? 'Hide Google Setup Guide' : 'Setup & Domain Help'}</span>
          {expanded ? (
            <ChevronUp aria-hidden="true" className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {expanded && (
        <div className="mt-3 space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs text-[var(--text-secondary)]">
          <p className="font-semibold text-[var(--text-ink)]">
            Required Google & Firebase setup ({help.projectId})
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            Current host: <span className="font-mono font-semibold text-[var(--text-ink)]">{help.hostname}</span>. Local
            birthdays, reminders, and JSON backups continue working offline even if Google Sign-In is blocked.
          </p>
          <ol className="space-y-2 pt-0.5">
            {help.steps.map((step, index) => (
              <li key={step.id} className="rounded-lg bg-[var(--bg-subtle)]/70 px-2.5 py-2">
                <p className="font-semibold text-[var(--text-ink)]">
                  {index + 1}. {step.title}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-muted)]">{step.detail}</p>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
};
