import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GOOGLE_AUTH_REDIRECT_FLAG_KEY,
  hasGoogleAuthSessionHint,
  readGoogleRedirectPendingFlag,
  setGoogleRedirectPendingFlag,
  shouldAutoInitGoogleAuth,
} from './googleAuthErrors';
import { resolveNavScrollStage } from './scrollStage';

test('Priority 3: Google auth auto-init stays deferred unless an account or redirect hint exists', () => {
  assert.equal(
    shouldAutoInitGoogleAuth({
      hasLinkedContactsEmail: false,
      hasBackupEmail: false,
      hasPendingRedirect: false,
    }),
    false,
  );
  assert.equal(
    shouldAutoInitGoogleAuth({
      hasLinkedContactsEmail: true,
      hasBackupEmail: false,
      hasPendingRedirect: false,
    }),
    true,
  );
  assert.equal(
    shouldAutoInitGoogleAuth({
      hasLinkedContactsEmail: false,
      hasBackupEmail: true,
      hasPendingRedirect: false,
    }),
    true,
  );
  assert.equal(
    shouldAutoInitGoogleAuth({
      hasLinkedContactsEmail: false,
      hasBackupEmail: false,
      hasPendingRedirect: true,
    }),
    true,
  );
});

test('Priority 3: Google auth session hints fail safely in Node and read localStorage/sessionStorage cleanly', () => {
  // Without window (SSR / Node) these helpers must return false and never throw.
  assert.equal(hasGoogleAuthSessionHint(), false);
  assert.equal(readGoogleRedirectPendingFlag(), false);
  setGoogleRedirectPendingFlag(true);

  const localStore = new Map<string, string>();
  const sessionStore = new Map<string, string>();
  const prevWindow = (globalThis as { window?: unknown }).window;

  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (key: string) => localStore.get(key) ?? null,
      setItem: (key: string, val: string) => {
        localStore.set(key, val);
      },
      removeItem: (key: string) => {
        localStore.delete(key);
      },
    },
    sessionStorage: {
      getItem: (key: string) => sessionStore.get(key) ?? null,
      setItem: (key: string, val: string) => {
        sessionStore.set(key, val);
      },
      removeItem: (key: string) => {
        sessionStore.delete(key);
      },
    },
  };

  try {
    assert.equal(hasGoogleAuthSessionHint(), false);

    // Whitespace-only email or malformed JSON should not trigger eager Firebase boot.
    localStore.set('np_patro_contacts_sync_meta_v1', '{bad-json');
    localStore.set('np_patro_drive_meta_v1', JSON.stringify({ lastAccountEmail: '   ' }));
    assert.equal(hasGoogleAuthSessionHint(), false);

    // Redirect pending flag alone triggers auth listener recovery.
    setGoogleRedirectPendingFlag(true);
    assert.equal(sessionStore.get(GOOGLE_AUTH_REDIRECT_FLAG_KEY), '1');
    assert.equal(readGoogleRedirectPendingFlag(), true);
    assert.equal(hasGoogleAuthSessionHint(), true);

    setGoogleRedirectPendingFlag(false);
    assert.equal(readGoogleRedirectPendingFlag(), false);
    assert.equal(hasGoogleAuthSessionHint(), false);

    // Saved contacts sync email triggers silent session rehydration on launch.
    localStore.set(
      'np_patro_contacts_sync_meta_v1',
      JSON.stringify({ lastAccountEmail: 'user@example.com' }),
    );
    assert.equal(hasGoogleAuthSessionHint(), true);
    localStore.delete('np_patro_contacts_sync_meta_v1');

    // Saved Drive backup email also triggers silent session rehydration.
    localStore.set(
      'np_patro_drive_meta_v1',
      JSON.stringify({ lastAccountEmail: 'backup@example.com' }),
    );
    assert.equal(hasGoogleAuthSessionHint(), true);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('Priority 3: scroll stage returns expanded when cached maxScrollY drops to zero', () => {
  const next = resolveNavScrollStage({
    scrollY: 420,
    lastScrollY: 420,
    currentStage: 'hidden',
    maxScrollY: 0,
    nowMs: 500,
    lastTransitionAtMs: 100,
  });
  assert.equal(next.stage, 'expanded');
  assert.equal(next.nextAnchorY, 0);
});
