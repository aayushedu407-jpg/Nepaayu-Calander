import { Capacitor } from '@capacitor/core';
import type { FirebaseApp } from 'firebase/app';
import type { Auth, GoogleAuthProvider, User } from 'firebase/auth';
import {
  formatGoogleAuthError,
  GOOGLE_AUTH_REDIRECT_PENDING_CODE,
  GoogleAuthRedirectPendingError,
  hasGoogleAuthSessionHint,
  isGoogleAuthRedirectPending,
  setGoogleRedirectPendingFlag,
} from './googleAuthErrors';

export {
  formatGoogleAuthError,
  GOOGLE_AUTH_REDIRECT_PENDING_CODE,
  GoogleAuthRedirectPendingError,
  hasGoogleAuthSessionHint,
  isGoogleAuthRedirectPending,
};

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

type FirebaseAppModule = typeof import('firebase/app');
type FirebaseAuthModule = typeof import('firebase/auth');

interface LoadedFirebaseAuth {
  auth: Auth;
  authMod: FirebaseAuthModule;
}

let firebaseModulesPromise: Promise<{
  appMod: FirebaseAppModule;
  authMod: FirebaseAuthModule;
  config: Record<string, string>;
}> | null = null;
let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;
let isSigningIn = false;
let isResolvingRedirect = false;

// Strictly in-memory OAuth access token cache — NEVER persisted to localStorage or sessionStorage.
let cachedAccessToken: string | null = null;

function isNativeCapacitorPlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

async function loadFirebaseAuthModules() {
  if (!firebaseModulesPromise) {
    firebaseModulesPromise = Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
      import('../../firebase-applet-config.json'),
    ]).then(([appMod, authMod, configMod]) => ({
      appMod,
      authMod,
      config: configMod.default as Record<string, string>,
    }));
  }
  return firebaseModulesPromise;
}

async function ensureAuth(): Promise<LoadedFirebaseAuth> {
  const { appMod, authMod, config } = await loadFirebaseAuthModules();
  if (!firebaseApp) {
    firebaseApp =
      appMod.getApps().length > 0 ? appMod.getApps()[0] : appMod.initializeApp(config);
  }
  if (!firebaseAuth) {
    firebaseAuth = authMod.getAuth(firebaseApp);
  }
  return { auth: firebaseAuth, authMod };
}

function buildProvider(authMod: FirebaseAuthModule): GoogleAuthProvider {
  const provider = new authMod.GoogleAuthProvider();
  for (const scope of GOOGLE_WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'select_account',
    include_granted_scopes: 'true',
  });
  return provider;
}

export interface GoogleDriveSession {
  user: User;
  accessToken: string;
}

export type GoogleWorkspaceSession = GoogleDriveSession;

export function initGoogleAuth(
  onAuthenticated: (session: GoogleWorkspaceSession) => void,
  onSignedOut: (previousUser: User | null) => void,
  onRedirectError?: (err: unknown) => void,
): () => void {
  let disposed = false;
  let unsubscribeAuth: (() => void) | null = null;

  void ensureAuth()
    .then(({ auth, authMod }) => {
      if (disposed) return;

      // Complete any pending redirect sign-in (used on Android Capacitor WebView).
      isResolvingRedirect = true;
      void authMod
        .getRedirectResult(auth)
        .then((result) => {
          setGoogleRedirectPendingFlag(false);
          if (disposed) return;
          if (result) {
            const credential = authMod.GoogleAuthProvider.credentialFromResult(result);
            if (credential?.accessToken) {
              cachedAccessToken = credential.accessToken;
              onAuthenticated({ user: result.user, accessToken: cachedAccessToken });
              return;
            }
            onRedirectError?.(
              new Error(
                'Google access permission was not returned after redirect. Please try again.',
              ),
            );
          }
        })
        .catch((err) => {
          setGoogleRedirectPendingFlag(false);
          if (disposed) return;
          onRedirectError?.(err);
        })
        .finally(() => {
          isResolvingRedirect = false;
        });

      unsubscribeAuth = authMod.onAuthStateChanged(auth, (user) => {
        if (disposed) return;
        if (user && cachedAccessToken) {
          onAuthenticated({ user, accessToken: cachedAccessToken });
        } else if (user && !isSigningIn && !isResolvingRedirect) {
          // Token is intentionally memory-only; wait for explicit re-authorization when API access is needed.
          cachedAccessToken = null;
          onSignedOut(user);
        } else if (!user && !isResolvingRedirect) {
          cachedAccessToken = null;
          onSignedOut(null);
        }
      });
    })
    .catch((err) => {
      if (disposed) return;
      onRedirectError?.(err);
    });

  return () => {
    disposed = true;
    unsubscribeAuth?.();
  };
}

/**
 * Must be triggered by an explicit user click.
 * - On web browsers: uses signInWithPopup for immediate OAuth token return.
 * - On Android Capacitor WebView: uses signInWithRedirect instead of unreliable pop-ups.
 *   Note: Google may still reject embedded WebView OAuth with `disallowed_useragent` unless
 *   real native Google Sign-In / Chrome Custom Tabs is configured with SHA-1 registration.
 */
export async function connectGoogleAccount(): Promise<GoogleWorkspaceSession> {
  const { auth, authMod } = await ensureAuth();
  const provider = buildProvider(authMod);
  isSigningIn = true;
  try {
    if (isNativeCapacitorPlatform()) {
      setGoogleRedirectPendingFlag(true);
      try {
        await authMod.signInWithRedirect(auth, provider);
      } catch (err) {
        setGoogleRedirectPendingFlag(false);
        throw err;
      }
      throw new GoogleAuthRedirectPendingError();
    }
    const result = await authMod.signInWithPopup(auth, provider);
    const credential = authMod.GoogleAuthProvider.credentialFromResult(result);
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
  setGoogleRedirectPendingFlag(false);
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
  const { auth } = await ensureAuth();
  await auth.signOut();
}

export const disconnectGoogleDrive = disconnectGoogleAccount;

