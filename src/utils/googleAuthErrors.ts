/**
 * Pure error-formatting and redirect-state helpers for Google OAuth.
 * Kept free of Firebase/Capacitor runtime imports so they are cleanly unit-testable in Node.
 */

export const GOOGLE_AUTH_REDIRECT_PENDING_CODE = 'nepaayu/redirect-pending';

export class GoogleAuthRedirectPendingError extends Error {
  readonly code = GOOGLE_AUTH_REDIRECT_PENDING_CODE;

  constructor(message = 'Opening Google sign-in. Complete sign-in to return to Nepaayu Calendar.') {
    super(message);
    this.name = 'GoogleAuthRedirectPendingError';
  }
}

export function isGoogleAuthRedirectPending(err: unknown): boolean {
  if (err instanceof GoogleAuthRedirectPendingError) return true;
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return (err as { code?: unknown }).code === GOOGLE_AUTH_REDIRECT_PENDING_CODE;
  }
  return false;
}

export function formatGoogleAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const combined = `${code} ${rawMessage}`.toLowerCase();

  if (
    combined.includes('disallowed_useragent') ||
    combined.includes('use secure browsers') ||
    combined.includes('disallowed useragent')
  ) {
    return 'Google blocks OAuth inside Android embedded WebViews (disallowed_useragent). Native Android Google Sign-In / Chrome Custom Tabs with SHA-1 OAuth client registration is required for sign-in inside the APK.';
  }
  if (
    combined.includes('operation-not-supported-in-this-environment') ||
    combined.includes('web-storage-unsupported')
  ) {
    return 'This Android WebView environment does not support popup/web-storage OAuth. Use the web app or add a native Android Google Sign-In plugin (with SHA-1 OAuth client registration).';
  }
  if (combined.includes('network-request-failed')) {
    return 'Network error while connecting to Google. Check your internet connection and try again.';
  }
  if (
    combined.includes('access_denied') ||
    combined.includes('403') ||
    combined.includes('verification') ||
    combined.includes('developer-approved testers')
  ) {
    return 'Google blocked sign-in (403 access_denied) while the OAuth app is in Testing mode. Add this email under Audience → Test users in Google Cloud Console (project gen-lang-client-0497929621), or publish/verify the OAuth consent screen.';
  }
  if (combined.includes('unauthorized-domain')) {
    return 'This domain is not authorized in Firebase Authentication → Settings → Authorized domains.';
  }
  if (combined.includes('popup-blocked')) {
    return 'Google sign-in pop-up was blocked by the browser or WebView. Allow pop-ups and try again.';
  }
  if (
    combined.includes('popup-closed-by-user') ||
    combined.includes('cancelled-popup-request') ||
    combined.includes('popup') ||
    combined.includes('closed') ||
    combined.includes('cancel')
  ) {
    return 'Google sign-in was cancelled or blocked. Allow pop-ups, or if Google showed "Access blocked (403)", add that email under Test users in Google Cloud Console.';
  }
  return rawMessage || 'Could not connect to Google Account.';
}

export const GOOGLE_AUTH_REDIRECT_FLAG_KEY = 'np_patro_google_redirect_pending';

export interface GoogleAuthAutoInitHints {
  hasLinkedContactsEmail: boolean;
  hasBackupEmail: boolean;
  hasPendingRedirect: boolean;
}

export function shouldAutoInitGoogleAuth(hints: GoogleAuthAutoInitHints): boolean {
  return Boolean(hints.hasLinkedContactsEmail || hints.hasBackupEmail || hints.hasPendingRedirect);
}

export function readGoogleRedirectPendingFlag(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      window.sessionStorage.getItem(GOOGLE_AUTH_REDIRECT_FLAG_KEY) === '1'
    );
  } catch {
    return false;
  }
}

export function setGoogleRedirectPendingFlag(pending: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    if (pending) {
      window.sessionStorage.setItem(GOOGLE_AUTH_REDIRECT_FLAG_KEY, '1');
    } else {
      window.sessionStorage.removeItem(GOOGLE_AUTH_REDIRECT_FLAG_KEY);
    }
  } catch {
    // Ignore storage restriction errors.
  }
}

function readStoredAccountEmailHint(storageKey: string): boolean {
  try {
    if (typeof window === 'undefined') return false;
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { lastAccountEmail?: unknown } | null;
    return typeof parsed?.lastAccountEmail === 'string' && parsed.lastAccountEmail.trim().length > 0;
  } catch {
    return false;
  }
}

export function hasGoogleAuthSessionHint(): boolean {
  return shouldAutoInitGoogleAuth({
    hasLinkedContactsEmail: readStoredAccountEmailHint('np_patro_contacts_sync_meta_v1'),
    hasBackupEmail: readStoredAccountEmailHint('np_patro_drive_meta_v1'),
    hasPendingRedirect: readGoogleRedirectPendingFlag(),
  });
}

