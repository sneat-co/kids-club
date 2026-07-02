import { expect, test, type Page } from '@playwright/test';
import { injectFirebaseAuth, mintEmulatorUser } from './support/firebase-auth';

// Real-stack, real-browser walk of the full Kids Club journey: an operator
// creates a club, a parent (a different, freshly-signed-in visitor, in a
// separate browser context) registers a child from the public link, and the
// operator sees the registration land on the roster. Exercises the actual
// api4kidsclub chain (spaces/create_space -> api4kidsclub create/register/
// roster) against a locally-run sneat-go + the Firebase Auth/Firestore
// emulators — see apps/kidsclub-app-e2e/scripts/local-stack.sh, which boots
// that stack and is the intended way to run this spec:
//
//   apps/kidsclub-app-e2e/scripts/local-stack.sh
//
// (equivalent to booting the stack yourself and running
// `pnpm exec nx e2e kidsclub-app-e2e`).
//
// Auth: there is no password/email sign-in form in this app's auth-ui (only
// Telegram + email-link), so signing in as two different emulator users is
// done by minting them directly against the Auth emulator's REST API and
// injecting the session into each browser context (see
// support/firebase-auth.ts) rather than driving an OAuth UI.

test.setTimeout(120_000);

/** Open an Ionic `interface="popover"` select and click one of its options by text. */
async function selectIonOption(
  page: Page,
  selectLocatorSelector: string,
  optionText: string,
): Promise<void> {
  await page.locator(selectLocatorSelector).click();
  const popover = page.locator('ion-popover');
  await popover.waitFor({ state: 'visible' });
  await popover.getByText(optionText, { exact: true }).click();
  await popover.waitFor({ state: 'hidden' });
}

test('operator creates a club, a parent registers a child, operator sees the roster', async ({
  browser,
}) => {
  // Unique per run (not just per millisecond): the club title seeds the
  // backend's space-slug id generation (spaceus), so parallel browser
  // projects (chromium/firefox/webkit) creating a same-titled "E2E Club" at
  // the same instant can collide on one id against the single shared
  // emulator. A random suffix keeps this test file safe to run with
  // multiple workers/projects without serializing it.
  const runID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const clubTitle = `E2E Club ${runID}`;

  // --- 1. Operator: sign in, create a club from /new-club ---
  const operatorContext = await browser.newContext();
  const operatorPage = await operatorContext.newPage();
  const operator = await mintEmulatorUser(`e2e-operator-${runID}@example.com`);
  await injectFirebaseAuth(operatorPage, operator);

  await operatorPage.goto('/new-club');
  await operatorPage
    .locator('ion-input[label="Club title"] input')
    .fill(clubTitle);
  await selectIonOption(
    operatorPage,
    'ion-select[label="Venue"]',
    'Community center',
  );
  await operatorPage.locator('ion-button:has-text("Create club")').click();

  // Create-space + create-club redirect (replaceUrl) to the new club's
  // operator details page: /space/company/{spaceID}/clubs/{clubID}.
  await expect(operatorPage).toHaveURL(
    /\/space\/company\/[^/]+\/clubs\/[^/]+$/,
    { timeout: 30_000 },
  );
  const urlMatch = operatorPage
    .url()
    .match(/\/space\/company\/([^/]+)\/clubs\/([^/]+)$/);
  // Asserts the regex captured clubID at all; a descriptive throw here beats
  // a cryptic "cannot read property of null" a few lines down if the URL
  // ever changes.
  // eslint-disable-next-line playwright/no-conditional-in-test
  if (!urlMatch) {
    throw new Error(`Unexpected club-details URL: ${operatorPage.url()}`);
  }
  const [, , clubID] = urlMatch;

  // The public link + QR are shown on the operator's details page.
  await expect(operatorPage.locator('.public-url')).toContainText(
    `kids-club.app/club/${clubID}`,
  );
  await expect(operatorPage.locator('qrcode svg')).toBeVisible({
    timeout: 10_000,
  });

  // --- 2. Parent: fresh browser context, public club page (unauthenticated) ---
  const parentContext = await browser.newContext();
  const parentPage = await parentContext.newPage();

  await parentPage.goto(`/club/${clubID}`);
  await expect(parentPage.locator('h1')).toHaveText(clubTitle, {
    timeout: 15_000,
  });
  const registerButton = parentPage.locator(
    'ion-button:has-text("Register your child")',
  );
  await expect(registerButton).toBeVisible();
  await registerButton.click();

  // Unauthenticated -> AuthGuard redirects to /login, preserving the intended
  // deep link (/club/{clubID}/register) in the URL hash.
  await expect(parentPage).toHaveURL(/\/login/, { timeout: 15_000 });

  // Sign in as a second, different emulator user, then reload so the login
  // page's Firebase session check picks it up and completes the round-trip
  // (see login-page.component.ts + the guard's hash convention in
  // sneat-auth-guard.ts).
  const parent = await mintEmulatorUser(`e2e-parent-${runID}@example.com`);
  await injectFirebaseAuth(parentPage, parent);
  await parentPage.reload();

  // NOTE: redirectToLoginIfNotSignedIn (@sneat/auth-core) builds the deep
  // link to restore from `location.pathname` at CanActivate-evaluation time.
  // Angular Router's default (deferred) urlUpdateStrategy means the browser
  // URL still reflects the PREVIOUS route at that point, not the guarded
  // /register target — so in practice the round-trip lands back on the
  // club's public page rather than straight onto /register. That's existing,
  // shared library behavior (not owned by this app); the login page still
  // completes the auth round-trip correctly, so continue from there rather
  // than assert on a stronger deep-link guarantee the guard doesn't actually
  // provide.
  await expect(parentPage).toHaveURL(new RegExp(`/club/${clubID}(/|$|\\?)`), {
    timeout: 30_000,
  });
  // The guard bug noted above means the round-trip can legitimately land on
  // either of two URLs; branching here (rather than asserting one specific
  // one) is the point, not a smell.
  // eslint-disable-next-line playwright/no-conditional-in-test
  if (!/\/register$/.test(new URL(parentPage.url()).pathname)) {
    await parentPage
      .locator('ion-button:has-text("Register your child")')
      .click();
  }
  await expect(parentPage).toHaveURL(
    new RegExp(`/club/${clubID}/register$`),
    { timeout: 15_000 },
  );

  // --- 3. Parent: fill and submit the registration form ---
  await parentPage.locator('ion-input[label="Name"] input').fill('Kid One');
  const birthYear = new Date().getFullYear() - 8;
  await selectIonOption(
    parentPage,
    'ion-select[label="Birth year"]',
    String(birthYear),
  );
  await parentPage
    .locator('ion-input[label="Allergies (optional)"] input')
    .fill('nuts');
  await parentPage
    .locator('ion-input[label="Emergency contact name"] input')
    .fill('Parent E2E');
  await parentPage
    .locator('ion-input[label="Emergency contact phone"] input')
    .fill('+1 555 0100');
  await parentPage.locator('ion-checkbox').click();

  await parentPage
    .locator('ion-button:has-text("Submit registration")')
    .click();

  // Success hand-off: back to the public page with ?registered=1 (replaceUrl).
  await expect(parentPage).toHaveURL(
    new RegExp(`/club/${clubID}\\?registered=1$`),
    { timeout: 30_000 },
  );
  await expect(
    parentPage.getByText("You're registered — see you at the club!"),
  ).toBeVisible();

  // --- 4. Operator: reload the club-details roster, see the registration ---
  await operatorPage.reload();
  const rosterRow = operatorPage.locator('kidsclub-roster-list ion-item', {
    hasText: 'Kid One',
  });
  await expect(rosterRow).toBeVisible({ timeout: 30_000 });
  await expect(rosterRow.locator('ion-badge')).toContainText('Allergy: nuts');

  await operatorContext.close();
  await parentContext.close();
});
