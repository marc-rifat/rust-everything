import type { ApiClient } from '../utils/api';
import { E2E_PASSWORD, uniqueEmail, uniqueName } from '../utils/data';
import { expect, test } from '../fixtures/test';
import { DashboardPage } from '../pages/dashboard.page';
import { LoginPage } from '../pages/login.page';
import { NavComponent } from '../pages/nav.component';
import { SignupPage } from '../pages/signup.page';

/**
 * Auth specs. Tests that sign up through the UI create their own throwaway
 * user and MUST delete it before finishing (the `app` fixture is only used
 * where an already-authenticated session is the precondition).
 */

/** Best-effort teardown for users created inside a test (no-op if never created). */
async function deleteUserIfExists(api: ApiClient, email: string, password: string): Promise<void> {
  try {
    const session = await api.login(email, password);
    await api.deleteAccount(session.token, password);
  } catch {
    // User was never created or is already gone.
  }
}

test.describe('Sign up', () => {
  test('happy path lands on the dashboard, signed in', async ({ page, api }) => {
    const email = uniqueEmail();
    const displayName = uniqueName('Signup');
    try {
      const signup = new SignupPage(page);
      await signup.open();
      await signup.signup(displayName, email, E2E_PASSWORD);

      await expect(page).toHaveURL('/');
      await expect(new DashboardPage(page).heading).toBeVisible();
      await expect(new NavComponent(page).userName).toHaveText(displayName);
    } finally {
      await deleteUserIfExists(api, email, E2E_PASSWORD);
    }
  });

  test('submit stays disabled until the form is valid (password >= 8 chars)', async ({ page }) => {
    const signup = new SignupPage(page);
    await signup.open();

    // Nothing filled in yet.
    await expect(signup.createAccountButton).toBeDisabled();

    // Note: the form has no confirm-password field; the client-side rule is
    // name + email + password of at least 8 characters.
    await signup.nameInput.fill('E2E Validation');
    await signup.emailInput.fill(uniqueEmail());
    await signup.passwordInput.fill('short12'); // 7 chars
    await expect(signup.createAccountButton).toBeDisabled();

    await signup.passwordInput.fill('short123'); // 8 chars
    await expect(signup.createAccountButton).toBeEnabled();
  });

  test('duplicate email surfaces the server conflict error', async ({ page, api }) => {
    const email = uniqueEmail();
    const session = await api.signup(email, E2E_PASSWORD, 'E2E Original');
    try {
      const signup = new SignupPage(page);
      await signup.open();
      await signup.signup('E2E Duplicate', email, E2E_PASSWORD);

      await expect(signup.errorAlert).toHaveText('An account with this email already exists');
      await expect(page).toHaveURL(/\/signup$/);
    } finally {
      await api.deleteAccount(session.token, E2E_PASSWORD);
    }
  });
});

test.describe('Log in', () => {
  test('happy path lands on the dashboard, signed in', async ({ page, api }) => {
    const email = uniqueEmail();
    const displayName = uniqueName('Login');
    await api.signup(email, E2E_PASSWORD, displayName);
    try {
      const login = new LoginPage(page);
      await login.open();
      await login.login(email, E2E_PASSWORD);

      await expect(page).toHaveURL('/');
      await expect(new DashboardPage(page).heading).toBeVisible();
      await expect(new NavComponent(page).userName).toHaveText(displayName);
    } finally {
      await deleteUserIfExists(api, email, E2E_PASSWORD);
    }
  });

  test('wrong password shows an error and stays on /login', async ({ page, api }) => {
    const email = uniqueEmail();
    await api.signup(email, E2E_PASSWORD, 'E2E Wrong Password');
    try {
      const login = new LoginPage(page);
      await login.open();
      await login.login(email, 'definitely-not-it-1');

      await expect(login.errorAlert).toHaveText('Invalid email or password');
      await expect(page).toHaveURL(/\/login$/);
    } finally {
      await deleteUserIfExists(api, email, E2E_PASSWORD);
    }
  });
});

test.describe('Route guards', () => {
  test('anonymous visitor is bounced from authed routes to /login', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);

    await page.goto('/accounts');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('authenticated user is bounced from guest pages to the dashboard', async ({ app }) => {
    await app.page.goto('/login');
    await expect(app.page).toHaveURL('/');

    await app.page.goto('/signup');
    await expect(app.page).toHaveURL('/');
  });
});

test.describe('Sign out', () => {
  test('two-step sign-out returns to /login and locks the app out', async ({ app }) => {
    const page = app.page;
    await page.goto('/');
    const nav = new NavComponent(page);
    // The sign-out control is present on every layout (the username label is
    // hidden on the narrow mobile nav), so use it to confirm the authed shell.
    await expect(nav.signOutButton).toBeVisible();

    await nav.signOut();
    await expect(page).toHaveURL(/\/login$/);

    // Back button cannot re-enter the authed shell.
    await page.goBack();
    await expect(page).toHaveURL(/\/login$/);

    // Deep links stay locked out too.
    await page.goto('/accounts');
    await expect(page).toHaveURL(/\/login$/);
  });
});
