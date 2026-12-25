import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  formatGoogleAuthError,
  GoogleAuthRedirectPendingError,
  isGoogleAuthRedirectPending,
} from './googleAuthErrors';

describe('googleAuthErrors', () => {
  it('recognizes redirect-pending sentinel errors', () => {
    const err = new GoogleAuthRedirectPendingError();
    assert.equal(isGoogleAuthRedirectPending(err), true);
    assert.equal(isGoogleAuthRedirectPending({ code: 'nepaayu/redirect-pending' }), true);
    assert.equal(isGoogleAuthRedirectPending(new Error('other')), false);
    assert.equal(isGoogleAuthRedirectPending(null), false);
  });

  it('explains Android WebView disallowed_useragent clearly', () => {
    const msg = formatGoogleAuthError(new Error('Error 403: disallowed_useragent'));
    assert.match(msg, /embedded WebViews/i);
    assert.match(msg, /SHA-1/i);
  });

  it('explains unsupported WebView storage/popup environments', () => {
    const msg = formatGoogleAuthError({ code: 'auth/operation-not-supported-in-this-environment' });
    assert.match(msg, /WebView/i);
    assert.match(msg, /native Android/i);
  });

  it('explains network, 403 testing mode, unauthorized domain, and popup errors', () => {
    assert.match(formatGoogleAuthError({ code: 'auth/network-request-failed' }), /Network error/i);
    assert.match(formatGoogleAuthError({ code: 'access_denied' }), /Test users/i);
    assert.match(formatGoogleAuthError({ code: 'auth/unauthorized-domain' }), /Authorized domains/i);
    assert.match(
      formatGoogleAuthError({ code: 'auth/unauthorized-domain' }, 'ais-dev.example.run'),
      /ais-dev\.example\.run.*gen-lang-client-0497929621.*Authorized domains/i,
    );
    assert.match(formatGoogleAuthError({ code: 'auth/popup-blocked' }), /blocked/i);
    assert.match(formatGoogleAuthError({ code: 'auth/popup-closed-by-user' }), /cancelled/i);
  });
});
