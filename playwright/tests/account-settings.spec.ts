import { ApiError } from '../utils/api';
import { expect, test } from '../fixtures/test';
import { E2E_PASSWORD } from '../utils/data';
import { AccountSettingsPage } from '../pages/account-settings.page';
import { LoginPage } from '../pages/login.page';
import { NavComponent } from '../pages/nav.component';

const SCHEDULED_NOTICE = 'Your account is scheduled for deletion. Sign in within 30 days to restore it.';
const RESTORED_NOTICE = 'Your account was scheduled for deletion and has been restored.';

test.describe('Change password', () => {
  test('happy path: new password works, old one is dead (proved via API)', async ({ app }) => {
    const newPassword = 'e2e-NewPassw0rd!';
    const settings = new AccountSettingsPage(app.page);
    await settings.open();

    await settings.changePassword(app.password, newPassword);
    await expect(settings.changedNotice).toContainText('Password changed');

    // Prove the change server-side: old password rejected, new one accepted.
    const oldLogin = await app.api.login(app.email, app.password).catch((e: unknown) => e);
    expect(oldLogin).toBeInstanceOf(ApiError);
    expect((oldLogin as ApiError).status).toBe(401);

    const fresh = await app.api.login(app.email, newPassword);
    expect(fresh.user.email).toBe(app.email);

    // The fixture teardown only knows the ORIGINAL password, so a test that
    // changes it must delete its own throwaway account.
    await app.api.deleteAccount(fresh.token, newPassword);
  });

  test('wrong current password surfaces the server error', async ({ app }) => {
    const settings = new AccountSettingsPage(app.page);
    await settings.open();

    await settings.changePassword('not-the-password-1', 'e2e-NewPassw0rd!');
    await expect(settings.changeError).toHaveText('Current password is incorrect');
    await expect(settings.changedNotice).toBeHidden();
  });

  test('validation: submit disabled until new password has 8 chars', async ({ app }) => {
    const settings = new AccountSettingsPage(app.page);
    await settings.open();

    await expect(settings.changePasswordButton).toBeDisabled();
    await settings.currentPasswordInput.fill(app.password);
    await settings.newPasswordInput.fill('short12'); // 7 chars
    await expect(settings.changePasswordButton).toBeDisabled();
    await settings.newPasswordInput.fill('short123'); // 8 chars
    await expect(settings.changePasswordButton).toBeEnabled();
  });
});

test.describe('Delete account', () => {
  test('cancel and wrong password keep the account; correct password schedules deletion and lands on /login', async ({
    app,
    browser,
    baseURL,
  }) => {
    const settings = new AccountSettingsPage(app.page);
    await settings.open();

    // Step 1 reveals the confirm form; Cancel backs out.
    await settings.deleteMyAccountButton.click();
    await expect(settings.deletePasswordInput).toBeVisible();
    await settings.cancelDeleteButton.click();
    await expect(settings.deletePasswordInput).toBeHidden();
    await expect(settings.deleteMyAccountButton).toBeVisible();

    // Wrong password is rejected and the account survives.
    await settings.deleteAccount('not-the-password-1');
    await expect(settings.deleteError).toHaveText('Password is incorrect');

    // Correct password schedules deletion, signs out, and lands on /login...
    await settings.deletePasswordInput.fill(app.password);
    await settings.deleteEverythingButton.click();
    await expect(app.page).toHaveURL(/\/login$/);

    // ...where a one-time notice explains the grace period.
    const login = new LoginPage(app.page);
    await expect(login.scheduledForDeletionNotice).toHaveText(SCHEDULED_NOTICE);

    // The session is gone: deep links bounce back to /login.
    await app.page.goto('/accounts');
    await expect(app.page).toHaveURL(/\/login$/);

    // The notice is consume-once and in-memory: a fresh context visiting /login
    // (no prior deletion in its session) never shows it.
    const freshContext = await browser.newContext({ baseURL: baseURL ?? undefined });
    try {
      const freshPage = await freshContext.newPage();
      const freshLogin = new LoginPage(freshPage);
      await freshLogin.open();
      await expect(freshLogin.heading).toBeVisible();
      await expect(freshLogin.scheduledForDeletionNotice).toBeHidden();
    } finally {
      await freshContext.close();
    }
    // Account is soft-deleted; fixture teardown restores-then-redeletes it.
  });

  test('logging back in during the grace period restores the account and shows the restore notice', async ({
    app,
  }) => {
    const settings = new AccountSettingsPage(app.page);
    await settings.open();

    // Schedule the account for deletion through the UI.
    await settings.deleteAccount(app.password);
    await expect(app.page).toHaveURL(/\/login$/);

    // Signing back in within the window restores the account and lands on the shell,
    // where a dismissible notice confirms the restore.
    const login = new LoginPage(app.page);
    await login.login(app.email, app.password);

    const nav = new NavComponent(app.page);
    await expect(nav.restoredNotice).toContainText(RESTORED_NOTICE);

    // The notice persists across in-app navigation until dismissed.
    await nav.gotoAccounts();
    await expect(nav.restoredNotice).toContainText(RESTORED_NOTICE);

    // Dismissing hides it (assert within this page session — a reload would clear it anyway).
    await nav.dismissRestoredNoticeButton.click();
    await expect(nav.restoredNotice).toBeHidden();
    // Account is active again; fixture teardown removes it with the original password.
  });

  test('signup with a pending-deletion email is rejected during the grace period (API)', async ({
    app,
  }) => {
    // Soft-delete the throwaway account directly, then try to re-register the email.
    await app.api.deleteAccount(app.token, app.password);

    const error = await app.api.signup(app.email, E2E_PASSWORD, 'E2E Reuse').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(409);
    expect((error as ApiError).body).toContain(
      'An account with this email is pending deletion — sign in to restore it.',
    );
    // Account stays soft-deleted; fixture teardown restores-then-redeletes it.
  });
});
