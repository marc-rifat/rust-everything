import { uniqueName } from '../utils/data';
import { expect, test } from '../fixtures/test';
import { DashboardPage } from '../pages/dashboard.page';

/**
 * Dashboard specs. Data is seeded through the API (fast) into the per-test
 * throwaway user, then asserted through the UI.
 *
 * Server semantics (DashboardService): Income/Expenses are the sums of
 * INCOME/EXPENSE transactions, Net savings is the difference, Total savings
 * is the sum of account balances.
 */

/** Finds a seeded default category id by name (signup seeds Salary, Groceries, ...). */
async function categoryId(
  api: { listCategories: (token: string) => Promise<{ id: number; name: string }[]> },
  token: string,
  name: string,
): Promise<number> {
  const categories = await api.listCategories(token);
  const match = categories.find((c) => c.name === name);
  if (!match) {
    throw new Error(`Default category "${name}" not found`);
  }
  return match.id;
}

test.describe('Dashboard', () => {
  test('brand-new user sees an empty dashboard without errors', async ({ app }) => {
    const dashboard = new DashboardPage(app.page);
    await dashboard.open();

    await expect(dashboard.statValue('Income')).toHaveText('$0.00');
    await expect(dashboard.statValue('Expenses')).toHaveText('$0.00');
    await expect(dashboard.statValue('Net savings')).toHaveText('$0.00');
    await expect(dashboard.statValue('Total savings')).toHaveText('$0.00');

    // Every section renders at once, each with its own empty state.
    await expect(dashboard.emptyTitle('Spending by category')).toHaveText('No expenses yet');
    await expect(dashboard.emptyTitle('Income sources')).toHaveText('No income yet');

    // The balances section only exists once a label has accounts.
    await expect(dashboard.chartSection('Balances by label')).toBeHidden();

    await expect(dashboard.errorAlert).toBeHidden();
  });

  test('stat cards show API-seeded totals', async ({ app }) => {
    const { api, token } = app;
    await api.createAccount(token, {
      name: uniqueName('Checking'),
      type: 'CHECKING',
      balance: 1500,
      currency: 'USD',
    });
    await api.createAccount(token, {
      name: uniqueName('Savings'),
      type: 'SAVINGS',
      balance: 2500,
      currency: 'USD',
    });
    const accounts = await api.listAccounts(token);
    const accountId = accounts[0]!.id;
    await api.createTransaction(token, {
      accountId,
      categoryId: await categoryId(api, token, 'Salary'),
      amount: 3000,
      description: 'e2e income',
    });
    await api.createTransaction(token, {
      accountId,
      categoryId: await categoryId(api, token, 'Groceries'),
      amount: 1200.5,
      description: 'e2e expense',
    });

    const dashboard = new DashboardPage(app.page);
    await dashboard.open();

    await expect(dashboard.statValue('Income')).toHaveText('$3,000.00');
    await expect(dashboard.statValue('Expenses')).toHaveText('$1,200.50');
    await expect(dashboard.statValue('Net savings')).toHaveText('$1,799.50');
    await expect(dashboard.statValue('Total savings')).toHaveText('$4,000.00');
  });

  test('chart card stacks spending, income, balances, and history together', async ({
    app,
  }) => {
    const { api, token } = app;
    const labelName = uniqueName('Label');
    const label = await api.createLabel(token, { name: labelName, color: '#3d7ba3' });
    const account = await api.createAccount(token, {
      name: uniqueName('Checking'),
      type: 'CHECKING',
      balance: 800,
      currency: 'USD',
      labelIds: [label.id],
    });
    await api.createTransaction(token, {
      accountId: account.id,
      categoryId: (await api.listCategories(token)).find((c) => c.name === 'Salary')!.id,
      amount: 2000,
    });
    await api.createTransaction(token, {
      accountId: account.id,
      categoryId: (await api.listCategories(token)).find((c) => c.name === 'Groceries')!.id,
      amount: 350,
    });

    const dashboard = new DashboardPage(app.page);
    await dashboard.open();

    // All four sections are on the page at once — nothing to click.
    await expect(dashboard.chartCard.getByText('total spent')).toBeVisible();
    await expect(dashboard.legendRow('Groceries')).toContainText('$350.00');

    await expect(dashboard.chartCard.getByText('total income')).toBeVisible();
    await expect(dashboard.legendRow('Salary')).toContainText('$2,000.00');

    await expect(dashboard.legendRow(labelName)).toContainText('1 account');
    await expect(dashboard.legendRow(labelName)).toContainText('$800.00');

    await expect(dashboard.lineChart).toBeVisible();
  });
});
