import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import {
  clearDriveAccessToken,
  connectGoogleDrive,
  disconnectGoogleAccount,
  formatGoogleAuthError,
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
  driveAccessTokenRef.current = driveAccessToken;

  // Initialize Firebase Google Auth listener (token remains strictly in memory).
  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      ({ user, accessToken }) => {
        setDriveAccessToken(accessToken);
        setDriveUserEmail(user.email);
        setDriveUserName(user.displayName);
        setDriveAuthError(null);
      },
      () => {
        setDriveAccessToken(null);
        setDriveUserEmail(null);
        setDriveUserName(null);
      },
      (err) => {
        setDriveAuthError(formatGoogleAuthError(err));
      },
    );
    return unsubscribe;
  }, []);

  const handleDriveSessionExpired = useCallback(() => {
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
      setDriveAccessToken(session.accessToken);
      setDriveUserEmail(session.user.email);
      setDriveUserName(session.user.displayName);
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
  }, [onConnectedRef, showToast]);

  const handleDisconnectDrive = useCallback(async () => {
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
