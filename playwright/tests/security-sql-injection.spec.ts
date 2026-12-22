import { ApiError } from '../utils/api';
import { uniqueName } from '../utils/data';
import { expect, test } from '../fixtures/test';
import { AccountsPage } from '../pages/accounts.page';
import { CategoriesPage } from '../pages/categories.page';
import { LoginPage } from '../pages/login.page';
import { TransactionsPage } from '../pages/transactions.page';

/**
 * SQL-injection security tests.
 *
 * The server uses Spring Data JPA with parameterised queries, so these are
 * negative tests: injection payloads must be treated as inert *data*, never
 * executed. We prove two things:
 *   1. Auth cannot be bypassed — no payload ever yields a token, and the server
 *      answers with a 4xx (rejected), never a 500 (which would mean the payload
 *      reached and broke a query).
 *   2. Payloads submitted as entity names/notes are stored and rendered
 *      verbatim, and the surrounding table still works afterwards (nothing was
 *      dropped or truncated).
 */

/** Classic injection strings — sent raw at the API (no browser to sanitise them). */
const INJECTION_PAYLOADS = [
  "' OR '1'='1",
  "' OR '1'='1' --",
  "'; DROP TABLE accounts; --",
  "1' UNION SELECT id, email, password FROM app_user --",
  '" OR ""="',
  "admin'/*",
  "') OR ('1'='1",
];

/**
 * A payload shaped like a real email so it clears the login form's native
 * `type="email"` constraint, yet still carries a SQL comment terminator.
 */
const EMAIL_SHAPED_PAYLOAD = "admin'--@e2e.local";

test.describe('SQL injection — authentication cannot be bypassed', () => {
  test('the login form rejects an injection payload and stays locked out', async ({ page }) => {
    const login = new LoginPage(page);
    await login.open();
    await login.login(EMAIL_SHAPED_PAYLOAD, "' OR '1'='1' --");

    await expect(login.errorAlert).toHaveText('Invalid email or password');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('the login API rejects every classic payload without issuing a token', async ({ api }) => {
    for (const payload of INJECTION_PAYLOADS) {
      let status = 0;
      let token: string | undefined;
      try {
        token = (await api.login(payload, payload)).token;
      } catch (error) {
        status = error instanceof ApiError ? error.status : -1;
      }

      expect(token, `payload ${JSON.stringify(payload)} must not authenticate`).toBeUndefined();
      // 400 (bean validation) or 401 (bad credentials) are both fine; a 500 would
      // mean the payload reached the query layer and broke it.
      expect([400, 401], `payload ${JSON.stringify(payload)} returned ${status}`).toContain(status);
    }
  });

  test('an injection string as the password never unlocks a real account', async ({ app }) => {
    let status = 0;
    let token: string | undefined;
    try {
      token = (await app.api.login(app.email, "' OR '1'='1' --")).token;
    } catch (error) {
      status = error instanceof ApiError ? error.status : -1;
    }
    expect(token, 'injection password must not authenticate').toBeUndefined();
    expect(status).toBe(401);

    // Sanity check: the real password still works, proving the account and its
    // lookup query are intact and it was genuinely the injection that failed.
    const ok = await app.api.login(app.email, app.password);
    expect(ok.token).toBeTruthy();
  });
});

test.describe('SQL injection — payloads are stored as inert literal data', () => {
  test('an account name with a SQL payload is stored verbatim and the table survives', async ({
    app,
  }) => {
    const payload = "Robert'); DROP TABLE accounts;--";
    await app.api.createAccount(app.token, {
      name: payload,
      type: 'CHECKING',
      balance: 100,
      currency: 'USD',
    });

    const accounts = new AccountsPage(app.page);
    await accounts.open();
    // The row's name cell renders the payload character-for-character (Angular
    // escapes it as text; it is never interpreted).
    await expect(accounts.row(payload)).toBeVisible();

    // The accounts table still accepts inserts and lists both rows — no DROP ran.
    const second = uniqueName('Acct');
    await app.api.createAccount(app.token, {
      name: second,
      type: 'SAVINGS',
      balance: 50,
      currency: 'USD',
    });
    const names = (await app.api.listAccounts(app.token)).map((a) => a.name);
    expect(names).toEqual(expect.arrayContaining([payload, second]));
  });

  test('a category name with a SQL payload is stored verbatim and categories keep working', async ({
    app,
  }) => {
    const payload = "'; DROP TABLE category; --";
    const before = await app.api.listCategories(app.token);

    const categories = new CategoriesPage(app.page);
    await categories.open();
    await categories.addCategory(payload, 'Expense');

    await expect(categories.row('Expense', payload)).toBeVisible();

    const after = await app.api.listCategories(app.token);
    expect(after.length).toBe(before.length + 1);
    expect(after.some((c) => c.name === payload)).toBe(true);
  });

  test('a transaction note with a SQL payload is stored verbatim and the ledger survives', async ({
    app,
  }) => {
    const account = await app.api.createAccount(app.token, {
      name: uniqueName('Acct'),
      type: 'CHECKING',
      balance: 0,
      currency: 'USD',
    });
    const expenseCategory = (await app.api.listCategories(app.token)).find(
      (c) => c.type === 'EXPENSE',
    );
    expect(expenseCategory, 'signup seeds expense categories').toBeTruthy();

    const payload = "note'); DROP TABLE app_transaction;--";
    await app.api.createTransaction(app.token, {
      accountId: account.id,
      categoryId: expenseCategory!.id,
      amount: 12.34,
      description: payload,
    });

    const expenses = new TransactionsPage(app.page, 'EXPENSE');
    await expenses.open();
    await expect(expenses.row(payload)).toBeVisible();

    // The transaction table still lists the row and its note is stored verbatim.
    const stored = await app.api.listTransactions(app.token);
    expect(stored.some((t) => t.description === payload)).toBe(true);
  });
});
