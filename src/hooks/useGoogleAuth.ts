import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import {
  clearDriveAccessToken,
  connectGoogleDrive,
  disconnectGoogleAccount,
  formatGoogleAuthError,
  hasGoogleAuthSessionHint,
  initGoogleAuth,
  isGoogleAuthRedirectPending,
} from '../utils/googleAuth';

export interface GoogleAuthUserSummary {
  email: string | null;
  displayName: string | null;
}

export interface UseGoogleAuthParams {
  showToast: (text: string, tone?: 'success' | 'info') => void;
  onConnectedRef?: MutableRefObject<((user: GoogleAuthUserSummary) => void) | null>;
  onDisconnectRef?: MutableRefObject<(() => void) | null>;
}

export interface GoogleAuthController {
  driveAccessToken: string | null;
  driveAccessTokenRef: MutableRefObject<string | null>;
  driveUserEmail: string | null;
  driveUserName: string | null;
  isConnectingDrive: boolean;
  driveAuthError: string | null;
  setDriveAuthError: (error: string | null) => void;
  handleDriveSessionExpired: () => void;
  handleConnectDrive: () => Promise<string | null>;
  handleDisconnectDrive: () => Promise<void>;
}

export function useGoogleAuth({
  showToast,
  onConnectedRef,
  onDisconnectRef,
}: UseGoogleAuthParams): GoogleAuthController {
  const [driveAccessToken, setDriveAccessToken] = useState<string | null>(null);
  const [driveUserEmail, setDriveUserEmail] = useState<string | null>(null);
  const [driveUserName, setDriveUserName] = useState<string | null>(null);
  const [isConnectingDrive, setIsConnectingDrive] = useState(false);
  const [driveAuthError, setDriveAuthError] = useState<string | null>(null);

  const driveAccessTokenRef = useRef<string | null>(driveAccessToken);
  const lastConnectedSessionKeyRef = useRef<string | null>(null);
  const authUnsubscribeRef = useRef<(() => void) | null>(null);
  driveAccessTokenRef.current = driveAccessToken;

  const ensureAuthListener = useCallback(() => {
    if (authUnsubscribeRef.current) return;
    authUnsubscribeRef.current = initGoogleAuth(
      ({ user, accessToken }) => {
        setDriveAccessToken(accessToken);
        setDriveUserEmail(user.email);
        setDriveUserName(user.displayName);
        setDriveAuthError(null);
        const sessionKey = `${user.email ?? ''}|${accessToken}`;
        if (lastConnectedSessionKeyRef.current !== sessionKey) {
          lastConnectedSessionKeyRef.current = sessionKey;
          onConnectedRef?.current?.({
            email: user.email,
            displayName: user.displayName,
          });
        }
      },
      () => {
        lastConnectedSessionKeyRef.current = null;
        setDriveAccessToken(null);
        setDriveUserEmail(null);
        setDriveUserName(null);
      },
      (err) => {
        const message = formatGoogleAuthError(err);
        setDriveAuthError(message);
        showToast(message, 'info');
      },
    );
  }, [onConnectedRef, showToast]);

  // Only initialize Firebase Auth on startup when a returning session or pending redirect exists.
  useEffect(() => {
    if (hasGoogleAuthSessionHint()) {
      ensureAuthListener();
    }
    return () => {
      authUnsubscribeRef.current?.();
      authUnsubscribeRef.current = null;
    };
  }, [ensureAuthListener]);

  const handleDriveSessionExpired = useCallback(() => {
    lastConnectedSessionKeyRef.current = null;
    clearDriveAccessToken();
    setDriveAccessToken(null);
    setDriveUserEmail(null);
    setDriveUserName(null);
  }, []);

  const handleConnectDrive = useCallback(async (): Promise<string | null> => {
    setIsConnectingDrive(true);
    setDriveAuthError(null);
    try {
      const session = await connectGoogleDrive();
      const sessionKey = `${session.user.email ?? ''}|${session.accessToken}`;
      lastConnectedSessionKeyRef.current = sessionKey;
      setDriveAccessToken(session.accessToken);
      setDriveUserEmail(session.user.email);
      setDriveUserName(session.user.displayName);
      ensureAuthListener();
      onConnectedRef?.current?.({
        email: session.user.email,
        displayName: session.user.displayName,
      });
      showToast('Connected Google Account.');
      return session.accessToken;
    } catch (err) {
      if (isGoogleAuthRedirectPending(err)) {
        showToast('Opening Google sign-in…', 'info');
        return null;
      }
      setDriveAuthError(formatGoogleAuthError(err));
      return null;
    } finally {
      setIsConnectingDrive(false);
    }
  }, [ensureAuthListener, onConnectedRef, showToast]);

  const handleDisconnectDrive = useCallback(async () => {
    lastConnectedSessionKeyRef.current = null;
    try {
      await disconnectGoogleAccount({ revokeToken: true });
    } catch {
      clearDriveAccessToken();
    }
    setDriveAccessToken(null);
    setDriveUserEmail(null);
    setDriveUserName(null);
    setDriveAuthError(null);
    onDisconnectRef?.current?.();
    showToast('Disconnected Google Account. Local birthdays and backups stay saved.', 'info');
  }, [onDisconnectRef, showToast]);

  return useMemo(
    () => ({
      driveAccessToken,
      driveAccessTokenRef,
      driveUserEmail,
      driveUserName,
      isConnectingDrive,
      driveAuthError,
      setDriveAuthError,
      handleDriveSessionExpired,
      handleConnectDrive,
      handleDisconnectDrive,
    }),
    [
      driveAccessToken,
      driveAuthError,
      driveUserEmail,
      driveUserName,
      handleConnectDrive,
      handleDisconnectDrive,
      handleDriveSessionExpired,
      isConnectingDrive,
    ],
  );
}
