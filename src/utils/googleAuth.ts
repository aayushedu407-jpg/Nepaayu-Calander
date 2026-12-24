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
 * Strict least-privilege Google Drive scope: only accesses Nepaayu Calendar's
 * private hidden App Data folder (appDataFolder). Never reads user Drive files.
 */
export const GOOGLE_DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.appdata'] as const;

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
  for (const scope of GOOGLE_DRIVE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'select_account',
  });
  return provider;
}

export interface GoogleDriveSession {
  user: User;
  accessToken: string;
}

export function initGoogleAuth(
  onAuthenticated: (session: GoogleDriveSession) => void,
  onSignedOut: (previousUser: User | null) => void,
): () => void {
  const auth = ensureAuth();
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      onAuthenticated({ user, accessToken: cachedAccessToken });
    } else if (user && !isSigningIn) {
      // Token is intentionally memory-only; wait for user to re-authorize when needed for Drive calls.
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
export async function connectGoogleDrive(): Promise<GoogleDriveSession> {
  const auth = ensureAuth();
  const provider = buildProvider();
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google Drive access permission was not returned. Please try again.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getDriveAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearDriveAccessToken(): void {
  cachedAccessToken = null;
}

export async function disconnectGoogleDrive(): Promise<void> {
  cachedAccessToken = null;
  const auth = ensureAuth();
  await auth.signOut();
}
