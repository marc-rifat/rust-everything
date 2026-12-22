import type { Locator, Page } from '@playwright/test';
import type { AppFixture } from '../fixtures/test';
import { expect, test } from '../fixtures/test';
import { AccountsPage } from '../pages/accounts.page';
import { TargetPage } from '../pages/target.page';
import { TransactionsPage } from '../pages/transactions.page';
import type { CategoryType } from '../utils/api';
import { uniqueName } from '../utils/data';

function pager(page: Page): { status: Locator; previous: Locator; next: Locator; size: Locator } {
  return {
    status: page.locator('.pager-status'),
    previous: page.getByRole('button', { name: 'Previous' }),
    next: page.getByRole('button', { name: 'Next' }),
    size: page.getByLabel('Per page'),
  };
}

function numbered(prefix: string, index: number): string {
  return `${prefix}-${String(index).padStart(2, '0')}`;
}

async function seedEntries(
  app: AppFixture,
  type: CategoryType,
  prefix: string,
  count: number,
): Promise<void> {
  const account = await app.api.createAccount(app.token, {
    name: uniqueName('Wallet'),
    type: 'CHECKING',
    balance: 0,
    currency: 'USD',
  });
  const category = await app.api.createCategory(app.token, { name: uniqueName('Cat'), type });
  for (let i = 1; i <= count; i++) {
    await app.api.createTransaction(app.token, {
      accountId: account.id,
      categoryId: category.id,
      amount: 100 + i,
      description: numbered(prefix, i),
    });
  }
}

test.describe('list pagination', () => {
  test('expenses: ten rows a page, the total covers every page, sorting returns to page one', async ({ app }) => {
    const prefix = uniqueName('Exp');
    await seedEntries(app, 'EXPENSE', prefix, 12);
    const expenses = new TransactionsPage(app.page, 'EXPENSE');
    const { status, previous, next } = pager(app.page);
    await expenses.open();

    await expect(expenses.rows).toHaveCount(10);
    await expect(status).toHaveText('Page 1 of 2 · 12 entries');
    await expect(expenses.rowDescriptions.first()).toHaveText(numbered(prefix, 12));
    await expect(expenses.totalValue).toHaveText('$1,278.00');
    await expect(previous).toBeDisabled();

    await next.click();
    await expect(expenses.rows).toHaveCount(2);
    await expect(status).toHaveText('Page 2 of 2 · 12 entries');
    await expect(expenses.rowDescriptions.last()).toHaveText(numbered(prefix, 1));
    await expect(next).toBeDisabled();
    await expect(expenses.totalValue).toHaveText('$1,278.00');

    await expenses.sortButton('Amount').click();
    await expect(status).toHaveText('Page 1 of 2 · 12 entries');
    await expect(expenses.rowDescriptions.first()).toHaveText(numbered(prefix, 1));
  });

  test('expenses: the page size shows more rows and survives a reload', async ({ app }) => {
    await seedEntries(app, 'EXPENSE', uniqueName('Sz'), 12);
    const expenses = new TransactionsPage(app.page, 'EXPENSE');
    const { status, next, size } = pager(app.page);
    await expenses.open();
    await expect(size).toHaveValue('10');

    await size.selectOption('25');
    await expect(expenses.rows).toHaveCount(12);
    await expect(status).toHaveText('Page 1 of 1 · 12 entries');
    await expect(next).toBeHidden();

    await app.page.reload();
    await expect(size).toHaveValue('25');
    await expect(expenses.rows).toHaveCount(12);
  });

  test('expenses: deleting the only row of the last page falls back to the page before', async ({ app }) => {
    const prefix = uniqueName('Del');
    await seedEntries(app, 'EXPENSE', prefix, 11);
    const expenses = new TransactionsPage(app.page, 'EXPENSE');
    const { status, next } = pager(app.page);
    await expenses.open();
    await next.click();
    await expect(expenses.rows).toHaveCount(1);

    const last = expenses.row(numbered(prefix, 1));
    await last.hover();
    await last.getByRole('button', { name: 'Delete entry' }).click();
    await last.getByRole('button', { name: 'Confirm' }).click();

    await expect(expenses.rows).toHaveCount(10);
    await expect(status).toBeHidden();
  });

  test('income: the list is paged', async ({ app }) => {
    await seedEntries(app, 'INCOME', uniqueName('Inc'), 11);
    const income = new TransactionsPage(app.page, 'INCOME');
    const { status, next } = pager(app.page);
    await income.open();

    await expect(income.rows).toHaveCount(10);
    await expect(status).toHaveText('Page 1 of 2 · 11 entries');
    await next.click();
    await expect(income.rows).toHaveCount(1);
  });

  test('accounts: the list is paged and the total balance covers every page', async ({ app }) => {
    const prefix = uniqueName('Acc');
    for (let i = 1; i <= 12; i++) {
      await app.api.createAccount(app.token, {
        name: numbered(prefix, i),
        type: 'SAVINGS',
        balance: 1000 + i,
        currency: 'USD',
      });
    }
    const accounts = new AccountsPage(app.page);
    const rows = app.page.locator('.acc-row');
    const { status, next } = pager(app.page);
    await accounts.open();

    await expect(rows).toHaveCount(10);
    await expect(status).toHaveText('Page 1 of 2 · 12 accounts');
    await expect(rows.first()).toContainText(numbered(prefix, 12));
    await expect(accounts.headerTotal).toContainText('$12,078.00');

    await next.click();
    await expect(rows).toHaveCount(2);
    await expect(rows.last()).toContainText(numbered(prefix, 1));
    await expect(accounts.headerTotal).toContainText('$12,078.00');
  });

  test('targets: the cards are paged', async ({ app }) => {
    const prefix = uniqueName('Goal');
    for (let i = 1; i <= 11; i++) {
      await app.api.createTarget(app.token, { name: numbered(prefix, i), type: 'SAVINGS', amount: 1000 + i });
    }
    const targets = new TargetPage(app.page);
    const { status, next } = pager(app.page);
    await targets.open();

    await expect(targets.cards).toHaveCount(10);
    await expect(status).toHaveText('Page 1 of 2 · 11 targets');
    await next.click();
    await expect(targets.cards).toHaveCount(1);
    await expect(status).toHaveText('Page 2 of 2 · 11 targets');
  });

  test('ten rows or fewer show no pager', async ({ app }) => {
    await seedEntries(app, 'EXPENSE', uniqueName('Few'), 10);
    const expenses = new TransactionsPage(app.page, 'EXPENSE');
    await expenses.open();

    await expect(expenses.rows).toHaveCount(10);
    await expect(pager(app.page).status).toBeHidden();
    await expect(pager(app.page).size).toBeHidden();
  });
});
