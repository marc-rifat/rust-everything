import type { AppFixture } from '../fixtures/test';
import { expect, test } from '../fixtures/test';
import { TargetPage } from '../pages/target.page';
import { uniqueName } from '../utils/data';

const MONTH_YEAR = '(January|February|March|April|May|June|July|August|September|October|November|December) \\d{4}';

/** Seed savings (account balances) — dashboard totalSavings drives target progress. */
async function seedSavedBalance(app: AppFixture, balance: number): Promise<void> {
  await app.api.createAccount(app.token, {
    name: uniqueName('Savings'),
    type: 'SAVINGS',
    balance,
    currency: 'USD',
  });
}

/** Seed a fixed monthly income (income − expenses = the projection's monthly pace). */
async function seedMonthlyIncome(app: AppFixture, amount: number): Promise<void> {
  const account = await app.api.createAccount(app.token, {
    name: uniqueName('Checking'),
    type: 'CHECKING',
    balance: 0,
    currency: 'USD',
  });
  const category = await app.api.createCategory(app.token, {
    name: uniqueName('Salary'),
    type: 'INCOME',
  });
  await app.api.createTransaction(app.token, {
    accountId: account.id,
    categoryId: category.id,
    amount,
  });
}

test.describe('savings targets', () => {
  test('create with name and amount only — card shows progress and projected date', async ({ app }) => {
    // $2,500 saved, $500/mo pace -> a $10,000 goal is 25% done, ~15 months out.
    await seedSavedBalance(app, 2500);
    await seedMonthlyIncome(app, 500);
    const name = uniqueName('Emergency fund');
    const targets = new TargetPage(app.page);

    await targets.open();
    await expect(targets.emptyState).toBeVisible();
    await expect(targets.monthlyPace).toHaveText('$500.00');

    await targets.openCreateForm();
    // Savings goal is the default type; APY stays blank (optional).
    await targets.fillForm({ name, amount: 10000 });
    await expect(targets.submitButton).toBeEnabled();
    await targets.submitForm();

    await expect(targets.card(name)).toBeVisible();
    await expect(targets.badge(name)).toHaveText('Savings');
    await expect(targets.stat(name, 'Target')).toHaveText('$10,000.00');
    await expect(targets.stat(name, 'Projected')).toHaveText(
      new RegExp(`^${MONTH_YEAR} \\(~15 months\\)$`),
    );
    await expect(targets.progressNote(name)).toHaveText('$2,500 saved · 25%');
  });

  test('a goal already covered by savings shows Reached', async ({ app }) => {
    await seedSavedBalance(app, 5000);
    const name = uniqueName('Reached goal');
    await app.api.createTarget(app.token, { name, type: 'SAVINGS', amount: 3000 });
    const targets = new TargetPage(app.page);

    await targets.open();
    await expect(targets.stat(name, 'Status')).toHaveText('Reached');
    await expect(targets.progressNote(name)).toHaveText('$5,000 saved · 100%');
  });
});

test.describe('loan payoff targets', () => {
  test('form requires interest rate and monthly payment', async ({ app }) => {
    const name = uniqueName('Car loan');
    const targets = new TargetPage(app.page);

    await targets.open();
    await targets.openCreateForm();
    await targets.fillForm({ name, type: 'LOAN_PAYOFF', amount: 5000 });
    await expect(targets.rateInput).toBeVisible();
    await expect(targets.paymentInput).toBeVisible();
    await expect(targets.submitButton).toBeDisabled();

    await targets.fillForm({ interestRate: 5 });
    await expect(targets.submitButton).toBeDisabled();

    await targets.fillForm({ monthlyPayment: 250 });
    await expect(targets.submitButton).toBeEnabled();
    await targets.submitForm();

    await expect(targets.card(name)).toBeVisible();
    await expect(targets.badge(name)).toHaveText('Loan payoff');
    await expect(targets.stat(name, 'Loan balance')).toHaveText('$5,000.00');
    await expect(targets.stat(name, 'Rate / payment')).toHaveText('5% · $250');
  });

  test('healthy loan shows projected date and balance at payoff, no warning', async ({ app }) => {
    // $3,000/mo against $100k @ 5% comfortably covers the ~$416 monthly interest.
    const name = uniqueName('Mortgage');
    await app.api.createTarget(app.token, {
      name,
      type: 'LOAN_PAYOFF',
      amount: 100000,
      interestRate: 5,
      monthlyPayment: 3000,
    });
    const targets = new TargetPage(app.page);

    await targets.open();
    await expect(targets.card(name)).toBeVisible();
    await expect(targets.warning(name)).toBeHidden();
    await expect(targets.stat(name, 'Projected')).toHaveText(
      new RegExp(`^${MONTH_YEAR} \\(~\\d+ months?\\)$`),
    );
    await expect(targets.stat(name, 'Balance at payoff')).toHaveText(/^\$[\d,]+\.\d{2}$/);
  });

  test('underpaying loan warns, projects a dash and hides balance at payoff', async ({ app }) => {
    // $100/mo against $100k @ 20% doesn't even cover the ~$1,666.67 monthly interest.
    const name = uniqueName('Underwater loan');
    await app.api.createTarget(app.token, {
      name,
      type: 'LOAN_PAYOFF',
      amount: 100000,
      interestRate: 20,
      monthlyPayment: 100,
    });
    const targets = new TargetPage(app.page);

    await targets.open();
    await expect(targets.card(name)).toBeVisible();
    await expect(targets.warning(name)).toContainText("$100.00 payment doesn't cover the");
    await expect(targets.warning(name)).toContainText('~$1,666.67 monthly interest');
    await expect(targets.stat(name, 'Projected')).toHaveText('—');
    await expect(targets.statBlock(name, 'Projected')).toContainText(
      'not reachable at the current pace',
    );
    await expect(targets.statBlock(name, 'Balance at payoff')).toHaveCount(0);
  });

  test('savings covering the whole loan show Savings cover payoff', async ({ app }) => {
    await seedSavedBalance(app, 50000);
    const name = uniqueName('Covered loan');
    await app.api.createTarget(app.token, {
      name,
      type: 'LOAN_PAYOFF',
      amount: 20000,
      interestRate: 5,
      monthlyPayment: 500,
    });
    const targets = new TargetPage(app.page);

    await targets.open();
    await expect(targets.stat(name, 'Status')).toHaveText('Savings cover payoff');
    await expect(targets.progressNote(name)).toContainText('100%');
  });
});

test.describe('edit and delete', () => {
  test('edit a target updates its card', async ({ app }) => {
    const oldName = uniqueName('Old goal');
    const newName = uniqueName('New goal');
    await app.api.createTarget(app.token, { name: oldName, type: 'SAVINGS', amount: 1000 });
    const targets = new TargetPage(app.page);

    await targets.open();
    await targets.openEditForm(oldName);
    await expect(targets.formHeading).toHaveText('Edit target');
    await expect(targets.nameInput).toHaveValue(oldName);
    await targets.fillForm({ name: newName, amount: 2500 });
    await targets.submitForm();

    await expect(targets.card(newName)).toBeVisible();
    await expect(targets.stat(newName, 'Target')).toHaveText('$2,500.00');
    await expect(targets.card(oldName)).toHaveCount(0);
  });

  test('delete needs an inline confirm; cancel keeps the target', async ({ app }) => {
    const keep = uniqueName('Keep me');
    const doomed = uniqueName('Delete me');
    await app.api.createTarget(app.token, { name: keep, type: 'SAVINGS', amount: 1000 });
    await app.api.createTarget(app.token, { name: doomed, type: 'SAVINGS', amount: 2000 });
    const targets = new TargetPage(app.page);

    await targets.open();

    // Cancel path: the card survives.
    await targets.requestDelete(keep);
    await expect(targets.confirmDeleteButton(keep)).toBeVisible();
    await targets.cancelDeleteButton(keep).click();
    await expect(targets.confirmDeleteButton(keep)).toBeHidden();
    await expect(targets.card(keep)).toBeVisible();

    // Confirm path: only the doomed card goes away.
    await targets.deleteTarget(doomed);
    await expect(targets.card(doomed)).toHaveCount(0);
    await expect(targets.card(keep)).toBeVisible();
  });
});
