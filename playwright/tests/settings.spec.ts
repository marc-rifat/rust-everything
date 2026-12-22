import { uniqueName } from '../utils/data';
import { expect, test } from '../fixtures/test';
import { CategoriesPage } from '../pages/categories.page';
import { CurrenciesPage } from '../pages/currencies.page';
import { LabelsPage } from '../pages/labels.page';
import { NavComponent } from '../pages/nav.component';

test.describe('Settings navigation', () => {
  test('/settings redirects to the categories tab', async ({ app }) => {
    await app.page.goto('/settings');
    await expect(app.page).toHaveURL(/\/settings\/categories$/);
    await expect(app.page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  });

  test('tab bar routes between the settings pages', async ({ app }) => {
    await app.page.goto('/settings/categories');
    const nav = new NavComponent(app.page);

    await nav.gotoSettingsLabels();
    await expect(app.page).toHaveURL(/\/settings\/labels$/);
    await expect(new LabelsPage(app.page).nameInput).toBeVisible();

    await nav.gotoSettingsCurrencies();
    await expect(app.page).toHaveURL(/\/settings\/currencies$/);
    await expect(new CurrenciesPage(app.page).codeInput).toBeVisible();

    await nav.gotoSettingsCategories();
    await expect(app.page).toHaveURL(/\/settings\/categories$/);
    await expect(new CategoriesPage(app.page).nameInput).toBeVisible();
  });
});

test.describe('Categories', () => {
  test('starter categories are seeded for a new user', async ({ app }) => {
    const categories = new CategoriesPage(app.page);
    await categories.open();

    // Signup seeds 3 income + 8 expense categories (AuthService).
    await expect(categories.columnCount('Income')).toHaveText('3');
    await expect(categories.columnCount('Expense')).toHaveText('8');
    await expect(categories.row('Income', 'Salary')).toBeVisible();
    await expect(categories.row('Expense', 'Groceries')).toBeVisible();
  });

  test('create categories in both columns', async ({ app }) => {
    const categories = new CategoriesPage(app.page);
    await categories.open();

    const expense = uniqueName('Travel');
    await categories.addCategory(expense, 'Expense');
    await expect(categories.row('Expense', expense)).toBeVisible();
    await expect(categories.columnCount('Expense')).toHaveText('9');

    const income = uniqueName('Side');
    await categories.addCategory(income, 'Income');
    await expect(categories.row('Income', income)).toBeVisible();
    await expect(categories.columnCount('Income')).toHaveText('4');
  });

  test('rename a category inline', async ({ app }) => {
    const before = uniqueName('Old');
    const after = uniqueName('New');
    await app.api.createCategory(app.token, { name: before, type: 'EXPENSE' });

    const categories = new CategoriesPage(app.page);
    await categories.open();
    await categories.renameCategory('Expense', before, after);

    await expect(categories.row('Expense', after)).toBeVisible();
    await expect(categories.row('Expense', before)).toBeHidden();
  });

  test('duplicate name shows the conflict error', async ({ app }) => {
    const categories = new CategoriesPage(app.page);
    await categories.open();

    await categories.addCategory('Groceries', 'Expense'); // seeded default
    await expect(categories.errorAlert).toHaveText('A category with this name already exists');
  });

  test('delete a category with the confirm step', async ({ app }) => {
    const name = uniqueName('Doomed');
    await app.api.createCategory(app.token, { name, type: 'EXPENSE' });

    const categories = new CategoriesPage(app.page);
    await categories.open();
    await categories.deleteCategory('Expense', name);

    await expect(categories.row('Expense', name)).toBeHidden();
  });

  test('category with transactions cannot be deleted', async ({ app }) => {
    const { api, token } = app;
    const account = await api.createAccount(token, {
      name: uniqueName('Checking'),
      type: 'CHECKING',
      balance: 100,
      currency: 'USD',
    });
    const groceries = (await api.listCategories(token)).find((c) => c.name === 'Groceries')!;
    await api.createTransaction(token, {
      accountId: account.id,
      categoryId: groceries.id,
      amount: 12.5,
    });

    const categories = new CategoriesPage(app.page);
    await categories.open();
    await categories.deleteCategory('Expense', 'Groceries');

    await expect(categories.errorAlert).toHaveText('Category has transactions; delete them first');
    await expect(categories.row('Expense', 'Groceries')).toBeVisible();
  });
});

test.describe('Labels', () => {
  test('create a label with a picked color', async ({ app }) => {
    const name = uniqueName('Retire');
    const labels = new LabelsPage(app.page);
    await labels.open();

    await labels.addLabel(name, '#c78f3d');
    await expect(labels.row(name)).toBeVisible();
    await expect(labels.row(name).locator('.label-dot')).toHaveCSS(
      'background-color',
      'rgb(199, 143, 61)',
    );
  });

  test('rename and recolor a label inline', async ({ app }) => {
    const before = uniqueName('Old');
    const after = uniqueName('New');
    await app.api.createLabel(app.token, { name: before, color: '#0e7259' });

    const labels = new LabelsPage(app.page);
    await labels.open();
    await labels.editLabel(before, after, '#b0432d');

    await expect(labels.row(after)).toBeVisible();
    await expect(labels.row(before)).toBeHidden();
    await expect(labels.row(after).locator('.label-dot')).toHaveCSS(
      'background-color',
      'rgb(176, 67, 45)',
    );
  });

  test('delete a label with the confirm step', async ({ app }) => {
    const name = uniqueName('Doomed');
    await app.api.createLabel(app.token, { name, color: '#3d7ba3' });

    const labels = new LabelsPage(app.page);
    await labels.open();
    await labels.deleteLabel(name);

    await expect(labels.row(name)).toBeHidden();
    // It was the only label, so the empty state returns.
    await expect(labels.emptyCard).toContainText('No labels yet');
  });
});

test.describe('Currencies', () => {
  test('invalid code shows the inline error and disables Add', async ({ app }) => {
    const currencies = new CurrenciesPage(app.page);
    await currencies.open();

    await currencies.codeInput.fill('E1');
    await expect(currencies.fieldError).toHaveText('Use a 3-letter code like USD.');
    await expect(currencies.addButton).toBeDisabled();
  });

  test('add a currency (code is upper-cased by the server)', async ({ app }) => {
    const currencies = new CurrenciesPage(app.page);
    await currencies.open();

    await expect(currencies.row('USD')).toBeVisible(); // seeded at signup
    await currencies.addCurrency('eur');
    await expect(currencies.row('EUR')).toBeVisible();
  });

  test('duplicate code shows the conflict error', async ({ app }) => {
    const currencies = new CurrenciesPage(app.page);
    await currencies.open();

    await currencies.addCurrency('USD');
    await expect(currencies.errorAlert).toHaveText('This currency is already in the list');
  });

  test('delete an unused currency with the confirm step', async ({ app }) => {
    const currencies = new CurrenciesPage(app.page);
    await currencies.open();

    await currencies.addCurrency('CAD');
    await expect(currencies.row('CAD')).toBeVisible();
    await currencies.deleteCurrency('CAD');
    await expect(currencies.row('CAD')).toBeHidden();
  });

  test('currency used by an account cannot be deleted', async ({ app }) => {
    await app.api.createAccount(app.token, {
      name: uniqueName('UsesUSD'),
      type: 'CHECKING',
      balance: 1,
      currency: 'USD',
    });

    const currencies = new CurrenciesPage(app.page);
    await currencies.open();
    await currencies.deleteCurrency('USD');

    await expect(currencies.errorAlert).toHaveText('An account still uses this currency');
    await expect(currencies.row('USD')).toBeVisible();
  });
});
