/**
 * Income page (/income) — CRUD, validation, category filter, totals, sorting.
 *
 * Every test runs inside its own throwaway user (see fixtures/test.ts); data is
 * seeded via the API for speed and determinism. New users are born with default
 * income categories (Salary, Freelance, Investments) but no accounts.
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

async function incomeCategoryId(app: AppFixture, name: string): Promise<number> {
  const categories = await app.api.listCategories(app.token);
  const match = categories.find((c) => c.name === name && c.type === 'INCOME');
  if (!match) {
    throw new Error(`Default income category "${name}" not found`);
  }
  return match.id;
}

async function seedIncome(
  app: AppFixture,
  accountId: number,
  category: string,
  amount: number,
  description: string,
) {
  return app.api.createTransaction(app.token, {
    accountId,
    categoryId: await incomeCategoryId(app, category),
    amount,
    description,
  });
}

test.describe('income CRUD', () => {
  test('shows the empty state for a brand-new user', async ({ app }) => {
    const income = new TransactionsPage(app.page, 'INCOME');
    await income.open();
    await expect(income.heading).toBeVisible();
    await expect(income.emptyState).toBeVisible();
    await expect(income.rows).toHaveCount(0);
  });

  test('adds income through the form and renders the formatted row', async ({ app }) => {
    await seedAccount(app);
    const income = new TransactionsPage(app.page, 'INCOME');
    await income.open();

    await income.addEntry({
      category: 'Salary',
      account: ACCOUNT_NAME,
      amount: 1234.5,
      note: 'July paycheck',
    });

    await expect(income.formPanel).toBeHidden();
    const row = income.row('July paycheck');
    await expect(row).toBeVisible();
    await expect(income.rowAmount('July paycheck')).toHaveText('$1,234.50');
    await expect(row).toContainText('Salary');
    await expect(row).toContainText(ACCOUNT_NAME);
    await expect(income.totalValue).toHaveText('$1,234.50');
  });

  test('edits an entry and shows the updated values', async ({ app }) => {
    const account = await seedAccount(app);
    await seedIncome(app, account.id, 'Salary', 100, 'Before edit');
    const income = new TransactionsPage(app.page, 'INCOME');
    await income.open();

    await income.startEdit('Before edit');
    await expect(income.formHeading).toHaveText('Edit income');
    await expect(income.amountInput).toHaveValue('100');
    await income.fillForm({ amount: 250.75, note: 'After edit' });
    await expect(income.submitButton).toHaveText('Save changes');
    await income.submitForm();

    await expect(income.row('After edit')).toBeVisible();
    await expect(income.rowAmount('After edit')).toHaveText('$250.75');
    await expect(income.row('Before edit')).toHaveCount(0);
  });

  test('two-step delete: cancel keeps the row, confirm removes it', async ({ app }) => {
    const account = await seedAccount(app);
    await seedIncome(app, account.id, 'Salary', 42, 'Delete me');
    const income = new TransactionsPage(app.page, 'INCOME');
    await income.open();

    const row = income.row('Delete me');
    await income.startDelete('Delete me');
    await income.cancelDelete('Delete me');
    await expect(row.getByRole('button', { name: 'Confirm' })).toBeHidden();
    await expect(row).toBeVisible();

    await income.deleteEntry('Delete me');
    await expect(income.rows).toHaveCount(0);
    await expect(income.emptyState).toBeVisible();
  });
});

test.describe('income form validation', () => {
  test('submit stays disabled until required fields are valid; negative amount errors', async ({
    app,
  }) => {
    await seedAccount(app);
    const income = new TransactionsPage(app.page, 'INCOME');
    await income.open();
    await income.openCreateForm();

    await expect(income.submitButton).toBeDisabled();
    await income.fillForm({ amount: 50 });
    await expect(income.submitButton).toBeDisabled();
    await income.fillForm({ category: 'Salary' });
    await expect(income.submitButton).toBeDisabled();
    await income.fillForm({ account: ACCOUNT_NAME });
    await expect(income.submitButton).toBeEnabled();

    await income.fillForm({ amount: '-5' });
    await expect(income.amountError).toHaveText('Amount must be greater than 0.');
    await expect(income.submitButton).toBeDisabled();
  });

  test('rejects amounts with more than 2 decimals or more than 17 digits', async ({ app }) => {
    await seedAccount(app);
    const income = new TransactionsPage(app.page, 'INCOME');
    await income.open();
    await income.openCreateForm();
    await income.fillForm({ category: 'Salary', account: ACCOUNT_NAME });

    // Recent bug fix: out-of-bounds amounts must show this exact message and
    // keep the form invalid.
    await income.fillForm({ amount: '100.999' });
    await expect(income.amountError).toHaveText('Use at most 2 decimal places (17 digits max).');
    await expect(income.submitButton).toBeDisabled();

    await income.fillForm({ amount: '123456789012345678' }); // 18 digits
    await expect(income.amountError).toHaveText('Use at most 2 decimal places (17 digits max).');
    await expect(income.submitButton).toBeDisabled();

    await income.fillForm({ amount: '100.99' });
    await expect(income.amountError).toHaveCount(0);
    await expect(income.submitButton).toBeEnabled();
  });
});

test.describe('income filtering and totals', () => {
  test('category chips narrow the rows and the total; All restores everything', async ({
    app,
  }) => {
    const account = await seedAccount(app);
    await seedIncome(app, account.id, 'Salary', 100.25, 'Salary entry');
    await seedIncome(app, account.id, 'Freelance', 49.75, 'Freelance entry');
    const income = new TransactionsPage(app.page, 'INCOME');
    await income.open();

    await expect(income.rows).toHaveCount(2);
    await expect(income.totalValue).toHaveText('$150.00');

    await income.chip('Salary').click();
    await expect(income.rows).toHaveCount(1);
    await expect(income.row('Salary entry')).toBeVisible();
    await expect(income.row('Freelance entry')).toHaveCount(0);
    await expect(income.totalValue).toHaveText('$100.25');

    await income.chip('All').click();
    await expect(income.rows).toHaveCount(2);
    await expect(income.totalValue).toHaveText('$150.00');
  });

  test('a filter left with zero matches shows the no-matches message', async ({ app }) => {
    const account = await seedAccount(app);
    await seedIncome(app, account.id, 'Salary', 100, 'Salary entry');
    await seedIncome(app, account.id, 'Freelance', 50, 'Freelance entry');
    const income = new TransactionsPage(app.page, 'INCOME');
    await income.open();

    await income.chip('Salary').click();
    await income.deleteEntry('Salary entry');

    await expect(income.noMatchesMessage).toBeVisible();
    await expect(income.rows).toHaveCount(0);
  });
});

test.describe('income sorting', () => {
  test('sorts by amount desc by default and toggles direction and column', async ({ app }) => {
    const account = await seedAccount(app);
    await seedIncome(app, account.id, 'Salary', 200, 'Apple');
    await seedIncome(app, account.id, 'Salary', 300, 'Mango');
    await seedIncome(app, account.id, 'Salary', 100, 'Zebra');
    const income = new TransactionsPage(app.page, 'INCOME');
    await income.open();

    // Default: amount, biggest first.
    await expect(income.rowDescriptions).toHaveText(['Mango', 'Apple', 'Zebra']);

    await income.sortButton('Amount').click();
    await expect(income.rowDescriptions).toHaveText(['Zebra', 'Apple', 'Mango']);

    await income.sortButton('Description').click();
    await expect(income.rowDescriptions).toHaveText(['Apple', 'Mango', 'Zebra']);
  });
});
