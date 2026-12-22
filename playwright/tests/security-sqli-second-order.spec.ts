import type { ApiClient } from '../utils/api';
import type { AppFixture } from '../fixtures/test';
import { expect, test } from '../fixtures/test';
import { DashboardPage } from '../pages/dashboard.page';
import { ActivityPage } from '../pages/activity.page';
import { E2E_PASSWORD, uniqueEmail, uniqueName } from '../utils/data';

/**
 * Advanced SQL-injection regression tests. The server uses Spring Data JPA with
 * parameterised queries, so every payload here must be treated as inert *data*.
 * Three angles the flat name/note tests in security-sql-injection.spec.ts don't
 * cover:
 *
 *   1. SECOND-ORDER via GROUP BY — a payload stored as a category/label NAME later
 *      flows through the dashboard aggregation queries (`group by t.category.name`
 *      / `group by ... l.name`). It must come back as a verbatim group label, and
 *      the aggregation must not 500.
 *   2. AUDIT-TRAIL reflection — services build the audit `details` string by
 *      concatenating `'"' + name + '"'`. That concatenation is display text that
 *      is then INSERTed through a bound parameter, so a payload name must surface
 *      verbatim in /api/activity and the endpoint must stay 200.
 *   3. CROSS-TENANT isolation under injection — injection at id path segments and
 *      list/pagination params must never let one user read or mutate another's
 *      rows; the ownerId bind is always applied.
 *
 * DATA SAFETY: only throwaway @e2e.local users; every directly-created user is
 * removed in a finally.
 */

interface RawResult {
  status: number;
  text: string;
  json: unknown;
}

/** Raw call for endpoints the ApiClient doesn't wrap. Returns status + body (never throws on 4xx/5xx). */
async function raw(
  baseURL: string,
  token: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<RawResult> {
  const response = await fetch(`${baseURL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let json: unknown = undefined;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    // Non-JSON error page (e.g. a 405/500 HTML body) — leave json undefined.
  }
  return { status: response.status, text, json };
}

/** Remove a throwaway user created directly through the API (best-effort). */
async function deleteUserIfExists(api: ApiClient, email: string, password: string): Promise<void> {
  try {
    const session = await api.login(email, password);
    await api.deleteAccount(session.token, password);
  } catch {
    // User was never created or is already gone.
  }
}

test.describe('SQL injection — second-order through GROUP BY aggregation', () => {
  test('a payload category name survives the dashboard expense aggregation and renders escaped', async ({
    app,
  }) => {
    // A unique prefix so the group label is unambiguously ours, plus SQL metachars
    // that would break `group by t.category.name` if they were ever interpreted.
    const payload = `${uniqueName('Cat')}'; DROP TABLE app_transaction;--`;

    const category = await app.api.createCategory(app.token, { name: payload, type: 'EXPENSE' });
    const account = await app.api.createAccount(app.token, {
      name: uniqueName('Acct'),
      type: 'CHECKING',
      balance: 0,
      currency: 'USD',
    });
    await app.api.createTransaction(app.token, {
      accountId: account.id,
      categoryId: category.id,
      amount: 42.5,
      description: uniqueName('note'),
    });

    const result = await raw(app.api.baseURL, app.token, 'GET', '/api/dashboard');
    // No 500 — the payload flowed through the group-by as inert data.
    expect(result.status, result.text).toBe(200);

    const summary = result.json as {
      expenseByCategory: { category: string; total: number }[];
    };
    const group = summary.expenseByCategory.find((c) => c.category === payload);
    expect(group, 'payload category name must return verbatim as a group label').toBeTruthy();
    expect(group!.total).toBe(42.5);

    // UI: the donut legend renders the payload name as escaped text, never markup.
    const dashboard = new DashboardPage(app.page);
    await dashboard.open();
    await expect(dashboard.legendRow(payload)).toBeVisible();
  });

  test('a payload label name survives the dashboard label aggregation and renders escaped', async ({
    app,
  }) => {
    const payload = `${uniqueName('L')}' OR 1=1--`;

    const label = await app.api.createLabel(app.token, { name: payload, color: '#0E7259' });
    await app.api.createAccount(app.token, {
      name: uniqueName('Acct'),
      type: 'SAVINGS',
      balance: 500,
      currency: 'USD',
      labelIds: [label.id],
    });

    const result = await raw(app.api.baseURL, app.token, 'GET', '/api/dashboard');
    expect(result.status, result.text).toBe(200);

    const summary = result.json as { labelTotals: { label: string; total: number }[] };
    const group = summary.labelTotals.find((l) => l.label === payload);
    expect(group, 'payload label name must return verbatim as a group label').toBeTruthy();
    expect(group!.total).toBe(500);

    const dashboard = new DashboardPage(app.page);
    await dashboard.open();
    await expect(dashboard.legendRow(payload)).toBeVisible();
  });
});

test.describe('SQL injection — audit-trail reflection is display text, not a sink', () => {
  test('a payload label name is reflected verbatim in the audit details and /api/activity stays 200', async ({
    app,
  }) => {
    const payload = `${uniqueName('L')}';DROP--`;
    await app.api.createLabel(app.token, { name: payload, color: '#0E7259' });

    const result = await raw(app.api.baseURL, app.token, 'GET', '/api/activity?page=0&size=25');
    // The concatenated details string is INSERTed through a bound param — no sink.
    expect(result.status, result.text).toBe(200);

    const activity = result.json as {
      items: { entityType: string; action: string; details: string }[];
    };
    const entry = activity.items.find(
      (i) => i.entityType === 'LABEL' && i.action === 'CREATED' && i.details.includes(payload),
    );
    expect(entry, 'audit details must reflect the payload label name verbatim').toBeTruthy();
    // AccountService/LabelService format: `'<name>' — <color>`.
    expect(entry!.details).toBe(`'${payload}' — #0e7259`);

    // UI: the activity row renders the payload as escaped text.
    const activityPage = new ActivityPage(app.page);
    await activityPage.open();
    await expect(activityPage.row(payload)).toBeVisible();
  });

  test('a payload account name is reflected verbatim in the audit details and /api/activity stays 200', async ({
    app,
  }) => {
    const payload = `${uniqueName('Acct')}' OR '1'='1`;
    await app.api.createAccount(app.token, {
      name: payload,
      type: 'CHECKING',
      balance: 10,
      currency: 'USD',
    });

    const result = await raw(app.api.baseURL, app.token, 'GET', '/api/activity?page=0&size=25');
    expect(result.status, result.text).toBe(200);

    const activity = result.json as {
      items: { entityType: string; action: string; details: string }[];
    };
    const entry = activity.items.find(
      (i) => i.entityType === 'ACCOUNT' && i.action === 'CREATED' && i.details.includes(payload),
    );
    expect(entry, 'audit details must reflect the payload account name verbatim').toBeTruthy();
    expect(entry!.details).toContain(`'${payload}'`);
  });
});

test.describe('SQL injection — cross-tenant isolation cannot be escaped', () => {
  test("injection at list/pagination params never leaks another tenant's rows", async ({
    app,
    api,
  }) => {
    // userA is a throwaway user created directly through the API; app is userB.
    const emailA = uniqueEmail();
    const distinctive = uniqueName('SecretAcctA');
    try {
      const a = await api.signup(emailA, E2E_PASSWORD, 'Tenant A');
      await api.createAccount(a.token, {
        name: distinctive,
        type: 'CHECKING',
        balance: 999,
        currency: 'USD',
      });

      // As userB: the normal lists are owner-scoped — userA's row is invisible.
      const bAccounts = await app.api.listAccounts(app.token);
      expect(bAccounts.some((acc) => acc.name === distinctive)).toBe(false);
      const bTransactions = await app.api.listTransactions(app.token);
      expect(bTransactions.length).toBe(0);

      // Injection at the pagination params must be rejected (4xx), never 500, and
      // must never widen the result set to another tenant.
      for (const q of [
        "?page=0'OR'1'='1&size=10",
        '?page=0&size=999999 OR 1=1',
        "?page=0&size=10;DROP TABLE audit_log;--",
      ]) {
        const res = await raw(app.api.baseURL, app.token, 'GET', `/api/activity${q}`);
        expect(res.status, `activity${q} -> ${res.status}`).toBeGreaterThanOrEqual(400);
        expect(res.status).toBeLessThan(500);
      }

      // A trailing injection query string on a bare list endpoint is ignored, and
      // the response still holds only userB's (empty) accounts — no leak.
      const bLeak = await raw(
        app.api.baseURL,
        app.token,
        'GET',
        "/api/accounts?x=1'OR'1'='1",
      );
      expect(bLeak.status).toBe(200);
      expect(bLeak.text.includes(distinctive)).toBe(false);
    } finally {
      await deleteUserIfExists(api, emailA, E2E_PASSWORD);
    }
  });

  test("owner-scoped id lookups hide another tenant's row and injection ids are 4xx not 500", async ({
    app,
    api,
  }) => {
    const emailA = uniqueEmail();
    const distinctive = uniqueName('OwnedByA');
    try {
      const a = await api.signup(emailA, E2E_PASSWORD, 'Tenant A');
      const accountA = await api.createAccount(a.token, {
        name: distinctive,
        type: 'CHECKING',
        balance: 250,
        currency: 'USD',
      });

      // userB mutating userA's real account id: the ownerId bind hides it -> 404,
      // never 200 (which would be a cross-tenant write) and never 500.
      const put = await raw(app.api.baseURL, app.token, 'PUT', `/api/accounts/${accountA.id}`, {
        name: 'hijacked',
        type: 'CHECKING',
        balance: 0,
        currency: 'USD',
      });
      expect(put.status, put.text).toBe(404);

      // The account is unchanged for its real owner — no write escaped the bind.
      const stillA = (await api.listAccounts(a.token)).find((acc) => acc.id === accountA.id);
      expect(stillA?.name).toBe(distinctive);

      // No GET-by-id endpoint exists; a GET at the id path must not expose the row.
      const getById = await raw(app.api.baseURL, app.token, 'GET', `/api/accounts/${accountA.id}`);
      expect([404, 405], `GET by id -> ${getById.status}`).toContain(getById.status);
      expect(getById.text.includes(distinctive)).toBe(false);

      // Injection strings in the id path segment fail to bind to Long -> 4xx, not 500.
      for (const injId of ["1 OR 1=1", "1;DROP TABLE account;--", "1' UNION SELECT 1--"]) {
        const encoded = encodeURIComponent(injId);
        const putInj = await raw(app.api.baseURL, app.token, 'PUT', `/api/accounts/${encoded}`, {
          name: 'x',
          type: 'CHECKING',
          balance: 0,
          currency: 'USD',
        });
        expect(putInj.status, `PUT /api/accounts/${injId} -> ${putInj.status}`).toBeGreaterThanOrEqual(400);
        expect(putInj.status).toBeLessThan(500);

        const txInj = await raw(app.api.baseURL, app.token, 'GET', `/api/transactions/${encoded}`);
        expect(txInj.status, `GET /api/transactions/${injId} -> ${txInj.status}`).toBeGreaterThanOrEqual(400);
        expect(txInj.status).toBeLessThan(500);
      }
    } finally {
      await deleteUserIfExists(api, emailA, E2E_PASSWORD);
    }
  });
});
