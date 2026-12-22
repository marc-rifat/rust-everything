import { uniqueName } from '../utils/data';
import { expect, test } from '../fixtures/test';
import { AccountsPage } from '../pages/accounts.page';

test.describe('Accounts', () => {
  test('brand-new user sees the empty state', async ({ app }) => {
    const accounts = new AccountsPage(app.page);
    await accounts.open();

    await expect(accounts.emptyCard).toContainText('No accounts yet');
    await expect(accounts.emptyCard.getByRole('button', { name: 'Add an account' })).toBeVisible();
  });

  test('create an account through the form', async ({ app }) => {
    const name = uniqueName('Everyday');
    const accounts = new AccountsPage(app.page);
    await accounts.open();

    await accounts.createAccount({
      name,
      type: 'Savings',
      balance: '2500.75',
      currency: 'USD',
    });

    await expect(accounts.formPanel).toBeHidden(); // form closes on success
    await expect(accounts.row(name)).toContainText('Savings');
    await expect(accounts.rowBalance(name)).toHaveText('$2,500.75');
    await expect(accounts.headerTotal).toHaveText('$2,500.75');
  });

  test('form validation: submit is disabled without a name, cancel closes the panel', async ({
    app,
  }) => {
    const accounts = new AccountsPage(app.page);
    await accounts.open();
    await accounts.newAccountButton.click();

    await expect(accounts.addAccountButton).toBeDisabled();
    await accounts.nameInput.fill('Named now');
    await expect(accounts.addAccountButton).toBeEnabled();

    await accounts.cancelButton.click();
    await expect(accounts.formPanel).toBeHidden();
  });

  test('edit an account (rename and change balance)', async ({ app }) => {
    const before = uniqueName('Before');
    const after = uniqueName('After');
    await app.api.createAccount(app.token, {
      name: before,
      type: 'CHECKING',
      balance: 100,
      currency: 'USD',
    });

    const accounts = new AccountsPage(app.page);
    await accounts.open();
    await accounts.editAccount(before, { name: after, balance: '250' });

    await expect(accounts.row(after)).toBeVisible();
    await expect(accounts.row(before)).toBeHidden();
    await expect(accounts.rowBalance(after)).toHaveText('$250.00');
  });

  test('delete an account: cancel keeps it, confirm removes it', async ({ app }) => {
    const name = uniqueName('Doomed');
    await app.api.createAccount(app.token, {
      name,
      type: 'CASH',
      balance: 42,
      currency: 'USD',
    });

    const accounts = new AccountsPage(app.page);
    await accounts.open();

    // First click only arms the confirm step; cancelling keeps the account.
    await accounts.requestDelete(name);
    await expect(accounts.confirmDeleteButton(name)).toBeVisible();
    await accounts.cancelDeleteButton(name).click();
    await expect(accounts.confirmDeleteButton(name)).toBeHidden();
    await expect(accounts.row(name)).toBeVisible();

    // Full two-step delete removes the row (back to the empty state).
    await accounts.deleteAccount(name);
    await expect(accounts.row(name)).toBeHidden();
    await expect(accounts.emptyCard).toContainText('No accounts yet');
  });

  test('delete blocked by entries: guidance banner names the blockers and links to their pages', async ({
    app,
  }) => {
    const name = uniqueName('Blocked');
    const account = await app.api.createAccount(app.token, {
      name,
      type: 'CHECKING',
      balance: 500,
      currency: 'USD',
    });
    const categories = await app.api.listCategories(app.token);
    const expense = categories.find((category) => category.type === 'EXPENSE')!;
    await app.api.createTransaction(app.token, {
      accountId: account.id,
      categoryId: expense.id,
      amount: 75,
    });

    const accounts = new AccountsPage(app.page);
    await accounts.open();
    await accounts.deleteAccount(name);

    // The 409 keeps the account and explains what blocks it, with links to resolve.
    await expect(accounts.blockedDeleteAlert).toContainText(
      `Can't delete ${name} yet — it still has 1 expense entry.`,
    );
    await expect(accounts.blockedDeleteAlert.getByRole('link', { name: 'Income' })).toBeVisible();
    await expect(accounts.blockedDeleteAlert.getByRole('link', { name: 'Expenses' })).toBeVisible();
    await expect(accounts.row(name)).toBeVisible();
  });

  test('balances and header total render for seeded accounts', async ({ app }) => {
    const checking = uniqueName('Checking');
    const credit = uniqueName('Credit');
    await app.api.createAccount(app.token, {
      name: checking,
      type: 'CHECKING',
      balance: 1000,
      currency: 'USD',
    });
    await app.api.createAccount(app.token, {
      name: credit,
      type: 'CREDIT',
      balance: -250.25,
      currency: 'USD',
    });

    const accounts = new AccountsPage(app.page);
    await accounts.open();

    await expect(accounts.rowBalance(checking)).toHaveText('$1,000.00');
    await expect(accounts.rowBalance(credit)).toHaveText('-$250.25');
    await expect(accounts.headerTotal).toHaveText('$749.75');
  });

  test('labels can be attached in the form and show as chips', async ({ app }) => {
    const labelName = uniqueName('Liquid');
    await app.api.createLabel(app.token, { name: labelName, color: '#0e7259' });
    const name = uniqueName('Labelled');

    const accounts = new AccountsPage(app.page);
    await accounts.open();
    await accounts.createAccount({ name, balance: '10', labels: [labelName] });

    await expect(accounts.labelChip(name, labelName)).toBeVisible();
  });
});
