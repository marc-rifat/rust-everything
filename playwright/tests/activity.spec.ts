import type { ApiClient } from '../utils/api';
import type { AppFixture } from '../fixtures/test';
import { expect, test } from '../fixtures/test';
import { ActivityPage } from '../pages/activity.page';
import { LoginPage } from '../pages/login.page';
import { NavComponent } from '../pages/nav.component';
import { E2E_PASSWORD, uniqueEmail, uniqueName } from '../utils/data';

/**
 * Raw call for endpoints the ApiClient doesn't wrap (PUT/DELETE on
 * /api/transactions/{id} and /api/targets/{id}) — used to generate
 * UPDATED/DELETED audit entries without touching shared files.
 */
async function send(
  app: AppFixture,
  method: 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<void> {
  const response = await fetch(`${app.api.baseURL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${app.token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`${method} ${path} -> ${response.status}: ${await response.text()}`);
  }
}

/** Seed n savings targets named `${prefix}-01` … `-NN` (one audit entry each). */
async function seedTargets(app: AppFixture, prefix: string, count: number): Promise<void> {
  for (let i = 1; i <= count; i++) {
    await app.api.createTarget(app.token, {
      name: `${prefix}-${String(i).padStart(2, '0')}`,
      type: 'SAVINGS',
      amount: 1000 + i,
    });
  }
}

test.describe('audit entry formatting', () => {
  test('transaction create/update/delete entries always print money with two decimals', async ({ app }) => {
    const accountName = uniqueName('Wallet');
    const categoryName = uniqueName('Coffee');
    const description = uniqueName('Espresso machine');
    const account = await app.api.createAccount(app.token, {
      name: accountName,
      type: 'CHECKING',
      balance: 0,
      currency: 'USD',
    });
    const category = await app.api.createCategory(app.token, {
      name: categoryName,
      type: 'EXPENSE',
    });
    const tx = await app.api.createTransaction(app.token, {
      accountId: account.id,
      categoryId: category.id,
      amount: 20000,
      description,
    });
    await send(app, 'PUT', `/api/transactions/${tx.id}`, {
      accountId: account.id,
      categoryId: category.id,
      amount: 100.5,
      description,
    });
    await send(app, 'DELETE', `/api/transactions/${tx.id}`);

    const activity = new ActivityPage(app.page);
    await activity.open();
    const rows = activity.row(description);
    await expect(rows).toHaveCount(3);

    // Newest first: deleted, updated, created — money always two decimals.
    await expect(activity.badge(rows.nth(0))).toHaveText('deleted');
    await expect(activity.entity(rows.nth(0))).toHaveText('entry');
    await expect(activity.details(rows.nth(0))).toHaveText(
      `'${description}' — expense 100.50 (${categoryName} · ${accountName})`,
    );

    await expect(activity.badge(rows.nth(1))).toHaveText('updated');
    await expect(activity.details(rows.nth(1))).toHaveText(
      `'${description}': amount 20000.00 → 100.50`,
    );

    await expect(activity.badge(rows.nth(2))).toHaveText('created');
    await expect(activity.details(rows.nth(2))).toHaveText(
      `'${description}' — expense 20000.00 (${categoryName} · ${accountName})`,
    );
  });

  test('target entries print rates without trailing zeros and payments per month', async ({ app }) => {
    const name = uniqueName('Loan');
    const target = await app.api.createTarget(app.token, {
      name,
      type: 'LOAN_PAYOFF',
      amount: 20000,
      interestRate: 20,
      monthlyPayment: 100,
    });
    await send(app, 'PUT', `/api/targets/${target.id}`, {
      name,
      type: 'LOAN_PAYOFF',
      amount: 20000,
      interestRate: 25,
      monthlyPayment: 100,
    });
    await send(app, 'DELETE', `/api/targets/${target.id}`);

    const activity = new ActivityPage(app.page);
    await activity.open();
    const rows = activity.row(name);
    await expect(rows).toHaveCount(3);

    await expect(activity.badge(rows.nth(0))).toHaveText('deleted');
    await expect(activity.entity(rows.nth(0))).toHaveText('target');
    await expect(activity.details(rows.nth(0))).toHaveText(
      `'${name}' — loan payoff 20000.00 · 25% · 100.00/mo`,
    );

    await expect(activity.badge(rows.nth(1))).toHaveText('updated');
    await expect(activity.details(rows.nth(1))).toHaveText(`'${name}': rate 20 → 25`);

    await expect(activity.badge(rows.nth(2))).toHaveText('created');
    await expect(activity.details(rows.nth(2))).toHaveText(
      `'${name}' — loan payoff 20000.00 · 20% · 100.00/mo`,
    );
  });
});

/** Remove a throwaway user created directly through the API (best-effort). */
async function deleteUserIfExists(api: ApiClient, email: string, password: string): Promise<void> {
  try {
    const session = await api.login(email, password);
    await api.deleteAccount(session.token, password);
  } catch {
    // User was never created or is already gone.
  }
}

test.describe('session activity', () => {
  test('sign-in and sign-out are recorded on the activity log', async ({ page, api }) => {
    // A plain (unauthenticated) page plus an API-seeded throwaway user, so the real
    // login form drives the LOGIN/LOGOUT audit entries. The `app` fixture can't be
    // used here: its addInitScript re-injects the original signup token on every
    // full page load, clobbering the post-login session when the activity page loads.
    const email = uniqueEmail();
    await api.signup(email, E2E_PASSWORD, 'E2E Session'); // signup itself records no session event
    try {
      const login = new LoginPage(page);
      const nav = new NavComponent(page);

      // Sign in (LOGIN), out (LOGOUT), and back in (LOGIN) so the log holds both events.
      await login.open();
      await login.login(email, E2E_PASSWORD);
      await expect(page).toHaveURL('/');

      await nav.signOut();
      await expect(page).toHaveURL(/\/login$/);

      await login.login(email, E2E_PASSWORD);
      await expect(page).toHaveURL('/');

      const activity = new ActivityPage(page);
      await activity.open();

      // Newest first: the sign-in just now, the sign-out before it, the first sign-in.
      await expect(activity.rows).toHaveCount(3);

      await expect(activity.badge(activity.rows.nth(0))).toHaveText('login');
      await expect(activity.entity(activity.rows.nth(0))).toHaveText('session');
      await expect(activity.details(activity.rows.nth(0))).toHaveText('Signed in');

      await expect(activity.badge(activity.rows.nth(1))).toHaveText('logout');
      await expect(activity.entity(activity.rows.nth(1))).toHaveText('session');
      await expect(activity.details(activity.rows.nth(1))).toHaveText('Signed out');

      await expect(activity.badge(activity.rows.nth(2))).toHaveText('login');
    } finally {
      await deleteUserIfExists(api, email, E2E_PASSWORD);
    }
  });
});

test.describe('pagination', () => {
  test('pages 10 entries at a time, newest first', async ({ app }) => {
    const prefix = uniqueName('Pg');
    await seedTargets(app, prefix, 12);

    const activity = new ActivityPage(app.page);
    await activity.open();

    await expect(activity.rows).toHaveCount(10);
    await expect(activity.pagerStatus).toHaveText('Page 1 of 2 · 12 entries');
    await expect(activity.details(activity.rows.nth(0))).toContainText(`${prefix}-12`);
    await expect(activity.details(activity.rows.nth(9))).toContainText(`${prefix}-03`);
    await expect(activity.newerButton).toBeDisabled();
    await expect(activity.olderButton).toBeEnabled();

    await activity.olderButton.click();
    await expect(activity.rows).toHaveCount(2);
    await expect(activity.pagerStatus).toHaveText('Page 2 of 2 · 12 entries');
    await expect(activity.details(activity.rows.nth(0))).toContainText(`${prefix}-02`);
    await expect(activity.details(activity.rows.nth(1))).toContainText(`${prefix}-01`);
    await expect(activity.olderButton).toBeDisabled();

    await activity.newerButton.click();
    await expect(activity.rows).toHaveCount(10);
    await expect(activity.pagerStatus).toHaveText('Page 1 of 2 · 12 entries');
  });

  test('page-size toggle changes the row count and persists across reload', async ({ app }) => {
    const prefix = uniqueName('Sz');
    await seedTargets(app, prefix, 12);

    const activity = new ActivityPage(app.page);
    await activity.open();
    await expect(activity.pageSizeSelect).toHaveValue('10');
    await expect(activity.rows).toHaveCount(10);

    await activity.setPageSize(25);
    await expect(activity.rows).toHaveCount(12);
    await expect(activity.pagerStatus).toHaveText('Page 1 of 1 · 12 entries');
    // Single page: the Newer/Older buttons disappear entirely.
    await expect(activity.olderButton).toBeHidden();

    await app.page.reload();
    await expect(activity.pageSizeSelect).toHaveValue('25');
    await expect(activity.rows).toHaveCount(12);
  });
});
