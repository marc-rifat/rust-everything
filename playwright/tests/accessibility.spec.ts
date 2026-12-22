import type { ApiClient } from '../utils/api';
import { scan, summarize } from '../utils/a11y';
import { expect, test } from '../fixtures/test';
import { AccountsPage } from '../pages/accounts.page';
import { TransactionsPage } from '../pages/transactions.page';
import { TargetPage } from '../pages/target.page';

/**
 * Section 508 / WCAG 2.1 AA accessibility tests.
 *
 * Every route (and a few key interactive states) is scanned with axe-core using
 * the 508/WCAG AA ruleset; each must report zero violations. A failure prints
 * the offending rule and the elements that tripped it (see utils/a11y.summarize).
 */

/** Seed a small, realistic dataset so pages render populated, not empty-state. */
async function seedContent(api: ApiClient, token: string): Promise<void> {
  const account = await api.createAccount(token, {
    name: 'A11y Checking',
    type: 'CHECKING',
    balance: 1000,
    currency: 'USD',
  });
  const categories = await api.listCategories(token);
  const income = categories.find((c) => c.type === 'INCOME');
  const expense = categories.find((c) => c.type === 'EXPENSE');
  await api.createTransaction(token, {
    accountId: account.id,
    categoryId: income!.id,
    amount: 2500,
    description: 'Paycheck',
  });
  await api.createTransaction(token, {
    accountId: account.id,
    categoryId: expense!.id,
    amount: 42.5,
    description: 'Groceries',
  });
  await api.createTarget(token, { name: 'Emergency fund', type: 'SAVINGS', amount: 10000 });
  await api.createLabel(token, { name: 'Personal', color: '#0e7259' });
}

test.describe('Section 508 / WCAG AA — unauthenticated pages', () => {
  for (const { name, path } of [
    { name: 'login', path: '/login' },
    { name: 'signup', path: '/signup' },
  ]) {
    test(`${name} page has no accessibility violations`, async ({ page }) => {
      await page.goto(path);
      expect(summarize(await scan(page))).toEqual([]);
    });
  }
});

test.describe('Section 508 / WCAG AA — authenticated pages', () => {
  const ROUTES = [
    { name: 'dashboard', path: '/' },
    { name: 'accounts', path: '/accounts' },
    { name: 'income', path: '/income' },
    { name: 'expenses', path: '/expenses' },
    { name: 'target', path: '/target' },
    { name: 'settings: categories', path: '/settings/categories' },
    { name: 'settings: labels', path: '/settings/labels' },
    { name: 'settings: currencies', path: '/settings/currencies' },
    { name: 'settings: activity', path: '/settings/activity' },
    { name: 'settings: account', path: '/settings/account' },
  ];

  for (const { name, path } of ROUTES) {
    test(`${name} page has no accessibility violations`, async ({ app }) => {
      await seedContent(app.api, app.token);
      await app.page.goto(path);
      await expect(app.page.getByRole('heading').first()).toBeVisible();
      expect(summarize(await scan(app.page))).toEqual([]);
    });
  }
});

test.describe('Section 508 / WCAG AA — interactive form states', () => {
  test('the new-account form is accessible', async ({ app }) => {
    const accounts = new AccountsPage(app.page);
    await accounts.open();
    await accounts.newAccountButton.click();
    await expect(accounts.formPanel).toBeVisible();
    expect(summarize(await scan(app.page))).toEqual([]);
  });

  test('the new-expense form is accessible', async ({ app }) => {
    const expenses = new TransactionsPage(app.page, 'EXPENSE');
    await expenses.open();
    await expenses.openCreateForm();
    await expect(expenses.formPanel).toBeVisible();
    expect(summarize(await scan(app.page))).toEqual([]);
  });

  test('the new-target form is accessible', async ({ app }) => {
    const target = new TargetPage(app.page);
    await target.open();
    await target.openCreateForm();
    await expect(target.form).toBeVisible();
    expect(summarize(await scan(app.page))).toEqual([]);
  });
});
