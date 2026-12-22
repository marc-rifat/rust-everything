import { expect, test } from '../fixtures/test';
import { AccountSettingsPage } from '../pages/account-settings.page';
import { FeatureFlagsPage } from '../pages/feature-flags.page';

/**
 * Feature flags. The seeded default is ON, so these cover the enabled path
 * end-to-end: the public /api/config contract and the resulting UI. (The disabled
 * path — 403 + hidden controls — is exercised against H2 in the server's
 * FeatureFlagApiTest, never against this shared deployment.)
 */
test.describe('Feature flags — account deletion', () => {
  test('GET /api/config is public and reports account deletion enabled', async ({ api }) => {
    const config = await api.config();
    expect(config.accountDeletion).toBe(true);
  });

  test('the Delete account card is shown when the flag is on', async ({ app }) => {
    const settings = new AccountSettingsPage(app.page);
    await settings.open();

    await expect(settings.dangerCard).toBeVisible();
    await expect(settings.deleteMyAccountButton).toBeVisible();
  });
});

test.describe('Feature flags — savings history reset', () => {
  test('GET /api/config is public and reports savings history reset enabled', async ({ api }) => {
    const config = await api.config();
    expect(config.savingsHistoryReset).toBe(true);
  });

  test('the Reset savings history card is shown when the flag is on', async ({ app }) => {
    const settings = new AccountSettingsPage(app.page);
    await settings.open();

    await expect(settings.resetCard).toBeVisible();
    await expect(settings.resetCard.getByRole('button', { name: 'Reset savings history' })).toBeVisible();
  });
});

/**
 * Runtime flags surface: the public GET /api/config/flags list and the open
 * /feature-flags admin page. READ-ONLY — the flags are global server state
 * shared across every parallel project, so these assert the seeded steady state
 * (both enabled) and never toggle anything.
 */
test.describe('Feature flags — password change', () => {
  test('GET /api/config is public and reports password change enabled', async ({ api }) => {
    const config = await api.config();
    expect(config.passwordChange).toBe(true);
  });

  test('the Change password card is shown when the flag is on', async ({ app }) => {
    const settings = new AccountSettingsPage(app.page);
    await settings.open();

    await expect(settings.changeCard).toBeVisible();
  });
});

test.describe('Feature flags — runtime flags surface', () => {
  test('GET /api/config/flags is public and lists every flag enabled', async ({ api }) => {
    const flags = await api.flags();

    // The endpoint doesn't guarantee an order, so compare as a set.
    expect(flags).toHaveLength(5);
    expect(flags).toEqual(
      expect.arrayContaining([
        { name: 'account-deletion', enabled: true },
        { name: 'savings-history-reset', enabled: true },
        { name: 'account-signup', enabled: true },
        { name: 'activity-log', enabled: true },
        { name: 'password-change', enabled: true },
      ]),
    );
  });

  test('the /feature-flags page renders every flag enabled when logged out', async ({ page }) => {
    const flagsPage = new FeatureFlagsPage(page);
    await flagsPage.open();

    await expect(flagsPage.heading).toBeVisible();

    for (const title of ['Account deletion', 'Savings history reset', 'Account signup', 'Activity log', 'Password change']) {
      await expect(flagsPage.row(title)).toBeVisible();
      await expect(flagsPage.toggle(title)).toHaveAttribute('aria-checked', 'true');
    }
  });

  test('the /feature-flags page renders every flag enabled when logged in', async ({ app }) => {
    const flagsPage = new FeatureFlagsPage(app.page);
    await flagsPage.open();

    await expect(flagsPage.heading).toBeVisible();

    for (const title of ['Account deletion', 'Savings history reset', 'Account signup', 'Activity log', 'Password change']) {
      await expect(flagsPage.row(title)).toBeVisible();
      await expect(flagsPage.toggle(title)).toHaveAttribute('aria-checked', 'true');
    }
  });
});
