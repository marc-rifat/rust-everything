import type { AppFixture } from '../fixtures/test';
import { expect, test } from '../fixtures/test';
import { uniqueName } from '../utils/data';

/**
 * SQL-injection security tests for NON-STRING (numeric / ID) request fields.
 *
 * Companion to security-sql-injection.spec.ts, which covers string fields. Here
 * we target fields the DTOs declare as BigDecimal or Long (balance, amount,
 * interestRate, monthlyPayment, savingsApy, accountId, categoryId). A well-behaved
 * API must reject an injection *string* in one of these slots long before it can
 * reach a query — either at Jackson deserialization (the string isn't a number)
 * or at bean validation (@Digits/@Positive). Either way the answer is a 400 and
 * NOTHING is inserted. A 500 would mean the payload slipped past coercion and
 * broke something downstream.
 *
 * The typed ApiClient signatures won't accept strings-in-number-fields, so every
 * malformed request is sent as a RAW fetch with a hand-built JSON body (mirroring
 * the `send()` helper in activity.spec.ts). We assert 400 (never 500) and then
 * re-list the collection to prove its length is unchanged — no ghost row.
 */

/** Raw POST with an arbitrary (deliberately malformed) JSON body. Never throws on 4xx/5xx. */
async function rawPost(
  app: AppFixture,
  path: string,
  body: Record<string, unknown>,
): Promise<Response> {
  return fetch(`${app.api.baseURL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${app.token}` },
    body: JSON.stringify(body),
  });
}

/** A payload reached the query layer iff it 500s; a rejected one is a clean 400. */
function expectRejected(status: number, label: string): void {
  expect(status, `${label} must never 500 (payload would have reached a query)`).not.toBe(500);
  expect(status, `${label} must be rejected with 400`).toBe(400);
}

test.describe('SQL injection — numeric fields reject injection strings before any query', () => {
  test('POST /api/accounts rejects an injection string in the numeric `balance`', async ({
    app,
  }) => {
    // Each of these is a string where a BigDecimal is required: two are non-numeric
    // (die at Jackson), "1e9999" parses but blows the @Digits(17,2) cap, and "NaN"
    // is not a BigDecimal. All four must 400, none may create an account.
    const payloads = ['100 OR 1=1', '0; DROP TABLE app_account', '1e9999', 'NaN'];
    const before = (await app.api.listAccounts(app.token)).length;

    for (const payload of payloads) {
      const res = await rawPost(app, '/api/accounts', {
        name: uniqueName('SqliAcct'),
        type: 'CHECKING',
        balance: payload,
        currency: 'USD',
      });
      expectRejected(res.status, `balance=${JSON.stringify(payload)}`);

      const after = (await app.api.listAccounts(app.token)).length;
      expect(after, `balance=${JSON.stringify(payload)} must not create an account`).toBe(before);
    }
  });

  test('POST /api/transactions rejects an injection string in the numeric `amount`', async ({
    app,
  }) => {
    const account = await app.api.createAccount(app.token, {
      name: uniqueName('SqliAcct'),
      type: 'CHECKING',
      balance: 0,
      currency: 'USD',
    });
    const expenseCategory = (await app.api.listCategories(app.token)).find(
      (c) => c.type === 'EXPENSE',
    );
    expect(expenseCategory, 'signup seeds expense categories').toBeTruthy();

    const payloads = ['0; DROP TABLE app_transaction', '12 OR 1=1'];
    const before = (await app.api.listTransactions(app.token)).length;

    for (const payload of payloads) {
      const res = await rawPost(app, '/api/transactions', {
        accountId: account.id,
        categoryId: expenseCategory!.id,
        amount: payload,
        description: uniqueName('note'),
      });
      expectRejected(res.status, `amount=${JSON.stringify(payload)}`);

      const after = (await app.api.listTransactions(app.token)).length;
      expect(after, `amount=${JSON.stringify(payload)} must not create a transaction`).toBe(before);
    }
  });

  test('POST /api/transactions rejects an injection string in the `accountId`/`categoryId` refs', async ({
    app,
  }) => {
    const account = await app.api.createAccount(app.token, {
      name: uniqueName('SqliAcct'),
      type: 'CHECKING',
      balance: 0,
      currency: 'USD',
    });
    const expenseCategory = (await app.api.listCategories(app.token)).find(
      (c) => c.type === 'EXPENSE',
    );
    expect(expenseCategory, 'signup seeds expense categories').toBeTruthy();

    const before = (await app.api.listTransactions(app.token)).length;

    // Base body is entirely valid except for the one poisoned Long reference.
    const cases: Array<{ field: 'accountId' | 'categoryId'; value: string }> = [
      { field: 'accountId', value: '1 OR 1=1' },
      { field: 'categoryId', value: '1; DROP TABLE app_transaction' },
    ];

    for (const { field, value } of cases) {
      const res = await rawPost(app, '/api/transactions', {
        accountId: account.id,
        categoryId: expenseCategory!.id,
        amount: 12.34,
        description: uniqueName('note'),
        [field]: value,
      });
      expectRejected(res.status, `${field}=${JSON.stringify(value)}`);

      const after = (await app.api.listTransactions(app.token)).length;
      expect(after, `${field}=${JSON.stringify(value)} must not create a transaction`).toBe(before);
    }
  });

  test('POST /api/targets rejects an injection string in each numeric field', async ({ app }) => {
    const before = (await app.api.listTargets(app.token)).length;

    // A fully valid LOAN_PAYOFF body (interestRate + monthlyPayment are required for
    // that type); we poison exactly one numeric field per iteration with a string.
    const fields: Array<'amount' | 'interestRate' | 'monthlyPayment' | 'savingsApy'> = [
      'amount',
      'interestRate',
      'monthlyPayment',
      'savingsApy',
    ];
    const payload = "1 OR 1=1; DROP TABLE app_target--";

    for (const field of fields) {
      const res = await rawPost(app, '/api/targets', {
        name: uniqueName('SqliTarget'),
        type: 'LOAN_PAYOFF',
        amount: 20000,
        interestRate: 20,
        monthlyPayment: 100,
        [field]: payload,
      });
      expectRejected(res.status, `${field}=${JSON.stringify(payload)}`);

      const after = (await app.api.listTargets(app.token)).length;
      expect(after, `${field}=${JSON.stringify(payload)} must not create a target`).toBe(before);
    }
  });
});
