/**
 * Expenses page (/expenses) — CRUD, validation, category filter, totals,
 * sorting, and income/expense isolation (one component serves both routes).
 *
 * Every test runs inside its own throwaway user (see fixtures/test.ts); data is
 * seeded via the API. New users get default expense categories (Rent,
 * Groceries, Dining Out, Transport, Utilities, ...) but no accounts.
 */

import { expect, test, type AppFixture } from '../fixtures/test';
import { TransactionsPage } from '../pages/transactions.page';

const ACCOUNT_NAME = 'E2E Checking';

async function seedAccount(app: AppFixture) {
  return app.api.createAccount(app.token, {
    name: ACCOUNT_NAME,
    type: 'CHECKING',
    balance: 1000,
    currency: 'USD',
  });
}

async function categoryId(
  app: AppFixture,
  name: string,
  type: 'INCOME' | 'EXPENSE',
): Promise<number> {
  const categories = await app.api.listCategories(app.token);
  const match = categories.find((c) => c.name === name && c.type === type);
  if (!match) {
    throw new Error(`Default ${type} category "${name}" not found`);
  }
  return match.id;
}

async function seedTransaction(
  app: AppFixture,
  accountId: number,
  category: string,
  type: 'INCOME' | 'EXPENSE',
  amount: number,
  description: string,
) {
  return app.api.createTransaction(app.token, {
    accountId,
    categoryId: await categoryId(app, category, type),
    amount,
    description,
  });
}

test.describe('expenses routing', () => {
  test('legacy /transactions route redirects to /expenses', async ({ app }) => {
    const expenses = new TransactionsPage(app.page, 'EXPENSE');
    await app.page.goto('/transactions');
    await expect(app.page).toHaveURL(/\/expenses$/);
    await expect(expenses.heading).toBeVisible();
  });
});

test.describe('expenses CRUD', () => {
  test('shows the empty state for a brand-new user', async ({ app }) => {
    const expenses = new TransactionsPage(app.page, 'EXPENSE');
    await expenses.open();
    await expect(expenses.heading).toBeVisible();
    await expect(expenses.emptyState).toBeVisible();
    await expect(expenses.rows).toHaveCount(0);
  });

  test('adds an expense through the form and renders the formatted row', async ({ app }) => {
    await seedAccount(app);
    const expenses = new TransactionsPage(app.page, 'EXPENSE');
    await expenses.open();

    await expenses.addEntry({
      category: 'Groceries',
      account: ACCOUNT_NAME,
      amount: 2049.5,
      note: 'Monthly stock-up',
    });

    await expect(expenses.formPanel).toBeHidden();
    const row = expenses.row('Monthly stock-up');
    await expect(row).toBeVisible();
    await expect(expenses.rowAmount('Monthly stock-up')).toHaveText('$2,049.50');
    await expect(row).toContainText('Groceries');
    await expect(row).toContainText(ACCOUNT_NAME);
    await expect(expenses.totalValue).toHaveText('$2,049.50');
  });

  test('edits an entry and shows the updated values', async ({ app }) => {
    const account = await seedAccount(app);
    await seedTransaction(app, account.id, 'Rent', 'EXPENSE', 900, 'Before edit');
    const expenses = new TransactionsPage(app.page, 'EXPENSE');
    await expenses.open();

    await expenses.startEdit('Before edit');
    await expect(expenses.formHeading).toHaveText('Edit expense');
    await expect(expenses.amountInput).toHaveValue('900');
    await expenses.fillForm({ category: 'Utilities', amount: 950.25, note: 'After edit' });
    await expect(expenses.submitButton).toHaveText('Save changes');
    await expenses.submitForm();

    const row = expenses.row('After edit');
    await expect(row).toBeVisible();
    await expect(expenses.rowAmount('After edit')).toHaveText('$950.25');
    await expect(row).toContainText('Utilities');
    await expect(expenses.row('Before edit')).toHaveCount(0);
  });

  test('two-step delete: cancel keeps the row, confirm removes it', async ({ app }) => {
    const account = await seedAccount(app);
    await seedTransaction(app, account.id, 'Transport', 'EXPENSE', 15.5, 'Delete me');
    const expenses = new TransactionsPage(app.page, 'EXPENSE');
    await expenses.open();

    const row = expenses.row('Delete me');
    await expenses.startDelete('Delete me');
    await expenses.cancelDelete('Delete me');
    await expect(row.getByRole('button', { name: 'Confirm' })).toBeHidden();
    await expect(row).toBeVisible();

    await expenses.deleteEntry('Delete me');
    await expect(expenses.rows).toHaveCount(0);
    await expect(expenses.emptyState).toBeVisible();
  });

  test('shows only expense entries — income stays on the income page', async ({ app }) => {
    const account = await seedAccount(app);
    await seedTransaction(app, account.id, 'Salary', 'INCOME', 500, 'Paycheck');
    await seedTransaction(app, account.id, 'Groceries', 'EXPENSE', 20.5, 'Milk run');
    const expenses = new TransactionsPage(app.page, 'EXPENSE');
    await expenses.open();

    await expect(expenses.rows).toHaveCount(1);
    await expect(expenses.row('Milk run')).toBeVisible();
    await expect(expenses.row('Paycheck')).toHaveCount(0);
    // Total covers only the expense side of the ledger.
    await expect(expenses.totalValue).toHaveText('$20.50');
  });
});

test.describe('expense form validation', () => {
  test('submit stays disabled until required fields are valid; negative amount errors', async ({
    app,
  }) => {
    await seedAccount(app);
    const expenses = new TransactionsPage(app.page, 'EXPENSE');
    await expenses.open();
    await expenses.openCreateForm();

    await expect(expenses.submitButton).toBeDisabled();
    await expenses.fillForm({ amount: 50 });
    await expect(expenses.submitButton).toBeDisabled();
    await expenses.fillForm({ category: 'Groceries' });
    await expect(expenses.submitButton).toBeDisabled();
    await expenses.fillForm({ account: ACCOUNT_NAME });
    await expect(expenses.submitButton).toBeEnabled();

    await expenses.fillForm({ amount: '-5' });
    await expect(expenses.amountError).toHaveText('Amount must be greater than 0.');
    await expect(expenses.submitButton).toBeDisabled();
  });

  test('rejects amounts with more than 2 decimals or more than 17 digits', async ({ app }) => {
    await seedAccount(app);
    const expenses = new TransactionsPage(app.page, 'EXPENSE');
    await expenses.open();
    await expenses.openCreateForm();
    await expenses.fillForm({ category: 'Groceries', account: ACCOUNT_NAME });

    // Recent bug fix: out-of-bounds amounts must show this exact message and
    // keep the form invalid.
    await expenses.fillForm({ amount: '100.999' });
    await expect(expenses.amountError).toHaveText('Use at most 2 decimal places (17 digits max).');
    await expect(expenses.submitButton).toBeDisabled();

    await expenses.fillForm({ amount: '123456789012345678' }); // 18 digits
    await expect(expenses.amountError).toHaveText('Use at most 2 decimal places (17 digits max).');
    await expect(expenses.submitButton).toBeDisabled();

    await expenses.fillForm({ amount: '100.99' });
    await expect(expenses.amountError).toHaveCount(0);
    await expect(expenses.submitButton).toBeEnabled();
  });
});

test.describe('expense filtering and totals', () => {
  test('category chips narrow the rows and the total; All restores everything', async ({
    app,
  }) => {
    const account = await seedAccount(app);
    await seedTransaction(app, account.id, 'Groceries', 'EXPENSE', 100.25, 'Groceries entry');
    await seedTransaction(app, account.id, 'Rent', 'EXPENSE', 899.75, 'Rent entry');
    const expenses = new TransactionsPage(app.page, 'EXPENSE');
    await expenses.open();

    await expect(expenses.rows).toHaveCount(2);
    await expect(expenses.totalValue).toHaveText('$1,000.00');

    await expenses.chip('Groceries').click();
    await expect(expenses.rows).toHaveCount(1);
    await expect(expenses.row('Groceries entry')).toBeVisible();
    await expect(expenses.row('Rent entry')).toHaveCount(0);
    await expect(expenses.totalValue).toHaveText('$100.25');

    await expenses.chip('All').click();
    await expect(expenses.rows).toHaveCount(2);
    await expect(expenses.totalValue).toHaveText('$1,000.00');
  });

  test('a filter left with zero matches shows the no-matches message', async ({ app }) => {
    const account = await seedAccount(app);
    await seedTransaction(app, account.id, 'Groceries', 'EXPENSE', 100, 'Groceries entry');
    await seedTransaction(app, account.id, 'Rent', 'EXPENSE', 900, 'Rent entry');
    const expenses = new TransactionsPage(app.page, 'EXPENSE');
    await expenses.open();

    await expenses.chip('Groceries').click();
    await expenses.deleteEntry('Groceries entry');

    await expect(expenses.noMatchesMessage).toBeVisible();
    await expect(expenses.rows).toHaveCount(0);
  });
});

test.describe('expense sorting', () => {
  test('sorts by amount desc by default and toggles direction and column', async ({ app }) => {
    const account = await seedAccount(app);
    await seedTransaction(app, account.id, 'Groceries', 'EXPENSE', 200, 'Apple');
    await seedTransaction(app, account.id, 'Groceries', 'EXPENSE', 300, 'Mango');
    await seedTransaction(app, account.id, 'Groceries', 'EXPENSE', 100, 'Zebra');
    const expenses = new TransactionsPage(app.page, 'EXPENSE');
    await expenses.open();

    // Default: amount, biggest first.
    await expect(expenses.rowDescriptions).toHaveText(['Mango', 'Apple', 'Zebra']);

    await expenses.sortButton('Amount').click();
    await expect(expenses.rowDescriptions).toHaveText(['Zebra', 'Apple', 'Mango']);

    await expenses.sortButton('Description').click();
    await expect(expenses.rowDescriptions).toHaveText(['Apple', 'Mango', 'Zebra']);
  });
});
