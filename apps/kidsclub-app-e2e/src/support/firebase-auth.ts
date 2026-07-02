// Mint an emulator user and inject a signed-in Firebase session into the
// browser so the journey e2e can drive authenticated pages without an OAuth
// redirect (there is no password/email sign-in form to drive here — auth-ui's
// login page offers Telegram + email-link only). Ported from
// assetus/frontend/apps/assetus-app-e2e/src/support/firebase-auth.ts, which
// validated this exact recipe against the same @sneat/app + AngularFire stack
// (see assetus/docs/e2e-crud-harness.md).
//
// The web app builds Firebase auth with the default (IndexedDB) persistence,
// so a signed-in user lives in IndexedDB db `firebaseLocalStorageDb` / store
// `firebaseLocalStorage` (keyPath `fbase_key`), keyed
// `firebase:authUser:{apiKey}:{appName}`. On localhost the app derives its
// Firebase config from `appEnvironmentConfig` (@sneat/app), which forces the
// emulator apiKey `emulator-does-not-need-api-key` and appName `[DEFAULT]`.
// We write the record before app scripts run (via `page.addInitScript`); on
// boot Firebase reads it, refreshes the token against the auth emulator
// (using the seeded refreshToken), and the user is signed in.

import type { Page } from '@playwright/test';

// Must match the emulator apiKey the app uses on localhost (see @sneat/app
// init-helpers.firebaseApiKey) and the default Firebase app name.
export const EMULATOR_API_KEY = 'emulator-does-not-need-api-key';
export const APP_NAME = '[DEFAULT]';
export const AUTH_IDB_KEY = `firebase:authUser:${EMULATOR_API_KEY}:${APP_NAME}`;

export interface SeededUser {
  uid: string;
  email: string;
  idToken: string;
  refreshToken: string;
}

/** Mint a fresh user directly against the Auth emulator's REST API (no SDK dependency). */
export async function mintEmulatorUser(
  email: string,
  authEmulatorHost = '127.0.0.1:9099',
): Promise<SeededUser> {
  const res = await fetch(
    `http://${authEmulatorHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=any`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: 'test1234',
        returnSecureToken: true,
      }),
    },
  );
  if (!res.ok) {
    throw new Error(
      `mintEmulatorUser(${email}) failed: ${res.status} ${await res.text()}`,
    );
  }
  const body = (await res.json()) as {
    localId: string;
    idToken: string;
    refreshToken: string;
  };
  return {
    uid: body.localId,
    email,
    idToken: body.idToken,
    refreshToken: body.refreshToken,
  };
}

// The persisted shape Firebase-js-sdk writes for a signed-in user (UserImpl
// serialization). The rest of the profile is re-hydrated from the emulator on
// boot; we only need enough for Firebase to accept the record and refresh it.
function persistedUser(user: SeededUser): unknown {
  const nowMs = Date.now();
  return {
    uid: user.uid,
    email: user.email,
    emailVerified: true,
    isAnonymous: false,
    displayName: null,
    photoURL: null,
    phoneNumber: null,
    tenantId: null,
    providerData: [
      {
        providerId: 'password',
        uid: user.email,
        displayName: null,
        email: user.email,
        phoneNumber: null,
        photoURL: null,
      },
    ],
    stsTokenManager: {
      refreshToken: user.refreshToken,
      accessToken: user.idToken,
      // Force an immediate refresh against the emulator on boot; the emulator
      // mints a fresh long-lived token from the (non-expiring) refreshToken.
      expirationTime: nowMs + 60 * 60 * 1000,
    },
    createdAt: String(nowMs),
    lastLoginAt: String(nowMs),
    apiKey: EMULATOR_API_KEY,
    appName: APP_NAME,
  };
}

// Register an init script that writes the auth record into IndexedDB before any
// page/app script runs. Idempotent (put), and re-applied on every navigation —
// so it also survives the page.reload() used to pick up an auth injection that
// happens after the first (unauthenticated) navigation.
export async function injectFirebaseAuth(
  page: Page,
  user: SeededUser,
): Promise<void> {
  await page.addInitScript(
    ([key, value]) => {
      const write = () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('firebaseLocalStorageDb', 1);
          open.onupgradeneeded = () => {
            const db = open.result;
            if (!db.objectStoreNames.contains('firebaseLocalStorage')) {
              db.createObjectStore('firebaseLocalStorage', {
                keyPath: 'fbase_key',
              });
            }
          };
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction('firebaseLocalStorage', 'readwrite');
            tx.objectStore('firebaseLocalStorage').put({
              fbase_key: key,
              value,
            });
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error);
          };
        });
      // addInitScript runs before the app; block until the record exists.
      return write();
    },
    [AUTH_IDB_KEY, persistedUser(user)] as const,
  );
}
