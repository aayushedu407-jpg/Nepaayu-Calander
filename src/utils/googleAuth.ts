import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

/**
 * Least-privilege Google Workspace scopes:
 * - drive.appdata: private hidden app folder for Nepaayu Calendar backups.
 * - contacts: two-way synchronization of contacts' birthdays & photos via Google People API.
 */
export const GOOGLE_DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.appdata'] as const;
export const GOOGLE_CONTACTS_SCOPES = ['https://www.googleapis.com/auth/contacts'] as const;
export const GOOGLE_WORKSPACE_SCOPES = [
  ...GOOGLE_DRIVE_SCOPES,
  ...GOOGLE_CONTACTS_SCOPES,
] as const;

let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;
let isSigningIn = false;

// Strictly in-memory OAuth access token cache — NEVER persisted to localStorage or sessionStorage.
let cachedAccessToken: string | null = null;

function ensureAuth(): Auth {
  if (!firebaseApp) {
    firebaseApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  if (!firebaseAuth) {
    firebaseAuth = getAuth(firebaseApp);
  }
  return firebaseAuth;
}

function buildProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'select_account',
    include_granted_scopes: 'true',
  });
  return provider;
}

export function formatGoogleAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const combined = `${code} ${rawMessage}`.toLowerCase();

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

export interface GoogleDriveSession {
  user: User;
  accessToken: string;
}

export type GoogleWorkspaceSession = GoogleDriveSession;

export function initGoogleAuth(
  onAuthenticated: (session: GoogleWorkspaceSession) => void,
  onSignedOut: (previousUser: User | null) => void,
): () => void {
  const auth = ensureAuth();
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      onAuthenticated({ user, accessToken: cachedAccessToken });
    } else if (user && !isSigningIn) {
      // Token is intentionally memory-only; wait for explicit re-authorization when API access is needed.
      cachedAccessToken = null;
      onSignedOut(user);
    } else if (!user) {
      cachedAccessToken = null;
      onSignedOut(null);
    }
  });
}

/**
 * Must be triggered by an explicit user click so browsers/WebViews permit the sign-in popup.
 */
export async function connectGoogleAccount(): Promise<GoogleWorkspaceSession> {
  const auth = ensureAuth();
  const provider = buildProvider();
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google access permission was not returned. Please try again.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export const connectGoogleDrive = connectGoogleAccount;

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export const getDriveAccessToken = getGoogleAccessToken;

export function clearGoogleAccessToken(): void {
  cachedAccessToken = null;
}

export const clearDriveAccessToken = clearGoogleAccessToken;

export async function disconnectGoogleAccount(options?: { revokeToken?: boolean }): Promise<void> {
  const tokenToRevoke = cachedAccessToken;
  cachedAccessToken = null;
  if (options?.revokeToken && tokenToRevoke) {
    try {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokenToRevoke)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
    } catch {
      // Best-effort revocation; local session still closes cleanly.
    }
  }
  const auth = ensureAuth();
  await auth.signOut();
}

export const disconnectGoogleDrive = disconnectGoogleAccount;
