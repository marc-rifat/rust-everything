import type { AppFixture } from '../fixtures/test';
import type { ApiClient } from '../utils/api';
import { expect, test } from '../fixtures/test';
import { E2E_PASSWORD, uniqueEmail, uniqueName } from '../utils/data';

/**
 * SQL-injection regression tests for WRITE surfaces the base
 * security-sql-injection.spec.ts does NOT cover.
 *
 * The server uses Spring Data JPA with parameterised queries, so payloads must
 * be treated as inert literal *data*, never executed. Each test proves the same
 * two things the base spec proves — but for labels, targets, currencies, the
 * signup displayName, array-element injection, and the UPDATE (PUT) paths:
 *   1. A SQL payload submitted to a write endpoint is stored/echoed verbatim
 *      (never interpreted), and the table still accepts subsequent inserts.
 *   2. Where a payload can't be a valid value (currency format, a non-numeric
 *      array element), the server rejects it with a 4xx — never a 500, which
 *      would mean the payload reached and broke a query.
 *
 * DATA SAFETY: everything happens inside the per-test throwaway `app` user, or a
 * throwaway user this file creates and deletes in a `finally`.
 */

/** Classic injection strings — sent raw at the API (no browser to sanitise them). */
const INJECTION_PAYLOADS = [
  "' OR '1'='1",
  "'; DROP TABLE label; --",
  "1' UNION SELECT id, email, password FROM app_user --",
  "Robert'); DROP TABLE app_target;--",
] as const;

/** A single representative payload for the one-payload-per-surface tests. */
const NAME_PAYLOAD = "x'); DROP TABLE app_account;--";

/** Raw authenticated request for endpoints ApiClient doesn't wrap (currency POST, PUTs). */
function raw(app: AppFixture, method: string, path: string, body?: unknown): Promise<Response> {
  return fetch(`${app.api.baseURL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${app.token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** PUT that parses the JSON body and fails loudly on a non-2xx (used by update tests). */
async function put<T>(app: AppFixture, path: string, body: unknown): Promise<T> {
  const response = await raw(app, 'PUT', path, body);
  if (!response.ok) {
    throw new Error(`PUT ${path} -> ${response.status}: ${await response.text()}`);
  }
  return (await response.json()) as T;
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

test.describe('SQL injection — write surfaces store payloads as inert literal data', () => {
  test('a label name with a SQL payload is stored verbatim and labels keep working', async ({
    app,
  }) => {
    const payload = "'; DROP TABLE label; --";
    const created = await app.api.createLabel(app.token, { name: payload, color: '#0e7259' });
    expect(created.name).toBe(payload);

    // The list echoes the payload character-for-character (stored, not interpreted).
    const labels = await app.api.listLabels(app.token);
    expect(labels.some((l) => l.name === payload)).toBe(true);

    // The label table still accepts inserts — no DROP ran.
    const second = uniqueName('Label');
    await app.api.createLabel(app.token, { name: second, color: '#123456' });
    const after = (await app.api.listLabels(app.token)).map((l) => l.name);
    expect(after).toEqual(expect.arrayContaining([payload, second]));
  });

  test('a target name with a SQL payload is stored verbatim and targets keep working', async ({
    app,
  }) => {
    const payload = "Robert'); DROP TABLE app_target;--";
    const created = await app.api.createTarget(app.token, {
      name: payload,
      type: 'SAVINGS',
      amount: 1000,
    });
    expect(created.name).toBe(payload);

    const targets = await app.api.listTargets(app.token);
    expect(targets.some((t) => t.name === payload)).toBe(true);

    // The target table still accepts inserts — no DROP ran.
    const second = uniqueName('Target');
    await app.api.createTarget(app.token, { name: second, type: 'SAVINGS', amount: 500 });
    const after = (await app.api.listTargets(app.token)).map((t) => t.name);
    expect(after).toEqual(expect.arrayContaining([payload, second]));
  });

  test('a signup displayName with a SQL payload is stored verbatim and readable back', async ({
    api,
  }) => {
    const payload = "Bobby'; DROP TABLE app_user; --";
    const email = uniqueEmail();
    try {
      const session = await api.signup(email, E2E_PASSWORD, payload);
      // Echoed verbatim on signup and on a fresh /me read (stored, not interpreted).
      expect(session.user.displayName).toBe(payload);
      const me = await api.me(session.token);
      expect(me.displayName).toBe(payload);

      // The user table survived: the account still authenticates.
      const relogin = await api.login(email, E2E_PASSWORD);
      expect(relogin.token).toBeTruthy();
    } finally {
      await deleteUserIfExists(api, email, E2E_PASSWORD);
    }
  });
});

test.describe('SQL injection — malformed values are rejected, never crash a query', () => {
  test('a currency code carrying a payload is rejected with 4xx, never a 500', async ({ app }) => {
    for (const payload of INJECTION_PAYLOADS) {
      const response = await raw(app, 'POST', '/api/currencies', { code: payload });
      // A payload can't match the ^[A-Za-z]{3}$ format, so bean validation rejects
      // it (400). The hard oracle: it must NOT be a 500 (a query-layer break). If it
      // somehow stored, the code must come back verbatim.
      expect(response.status, `payload ${JSON.stringify(payload)} must not 500`).not.toBe(500);
      if (response.status === 201) {
        const stored = (await response.json()) as { code: string };
        expect(stored.code).toBe(payload);
      } else {
        expect(response.status).toBe(400);
      }
    }
  });

  test('a non-numeric labelIds array element is rejected with 4xx, never a 500', async ({ app }) => {
    // labelIds is number[]; a string like "1 OR 1=1" can't deserialise to a Long,
    // so Jackson rejects the body (400) — the payload never reaches SQL.
    const response = await raw(app, 'POST', '/api/accounts', {
      name: uniqueName('Acct'),
      type: 'CHECKING',
      balance: 100,
      currency: 'USD',
      labelIds: ['1 OR 1=1'],
    });
    expect(response.status, 'array injection must not 500').not.toBe(500);
    expect(response.status).toBe(400);

    // The accounts table is unharmed: a well-formed insert still works.
    const ok = await app.api.createAccount(app.token, {
      name: uniqueName('Acct'),
      type: 'CHECKING',
      balance: 100,
      currency: 'USD',
    });
    expect(ok.id).toBeTruthy();
  });
});

test.describe('SQL injection — UPDATE paths store payloads as inert literal data', () => {
  test('an account renamed via PUT to a SQL payload is stored verbatim, row intact', async ({
    app,
  }) => {
    const account = await app.api.createAccount(app.token, {
      name: uniqueName('Acct'),
      type: 'CHECKING',
      balance: 100,
      currency: 'USD',
    });
    const updated = await put<{ id: number; name: string }>(app, `/api/accounts/${account.id}`, {
      name: NAME_PAYLOAD,
      type: 'CHECKING',
      balance: 100,
      currency: 'USD',
    });
    expect(updated.id).toBe(account.id);
    expect(updated.name).toBe(NAME_PAYLOAD);

    const stored = (await app.api.listAccounts(app.token)).find((a) => a.id === account.id);
    expect(stored?.name).toBe(NAME_PAYLOAD);
  });

  test('a category renamed via PUT to a SQL payload is stored verbatim, row intact', async ({
    app,
  }) => {
    const category = await app.api.createCategory(app.token, {
      name: uniqueName('Cat'),
      type: 'EXPENSE',
    });
    const updated = await put<{ id: number; name: string }>(app, `/api/categories/${category.id}`, {
      name: NAME_PAYLOAD,
      type: 'EXPENSE',
    });
    expect(updated.id).toBe(category.id);
    expect(updated.name).toBe(NAME_PAYLOAD);

    const stored = (await app.api.listCategories(app.token)).find((c) => c.id === category.id);
    expect(stored?.name).toBe(NAME_PAYLOAD);
  });

  test('a label renamed via PUT to a SQL payload is stored verbatim, row intact', async ({
    app,
  }) => {
    const label = await app.api.createLabel(app.token, { name: uniqueName('Label'), color: '#0e7259' });
    const updated = await put<{ id: number; name: string }>(app, `/api/labels/${label.id}`, {
      name: NAME_PAYLOAD,
      color: '#0e7259',
    });
    expect(updated.id).toBe(label.id);
    expect(updated.name).toBe(NAME_PAYLOAD);

    const stored = (await app.api.listLabels(app.token)).find((l) => l.id === label.id);
    expect(stored?.name).toBe(NAME_PAYLOAD);
  });

  test('a target renamed via PUT to a SQL payload is stored verbatim, row intact', async ({
    app,
  }) => {
    const target = await app.api.createTarget(app.token, {
      name: uniqueName('Target'),
      type: 'SAVINGS',
      amount: 1000,
    });
    const updated = await put<{ id: number; name: string }>(app, `/api/targets/${target.id}`, {
      name: NAME_PAYLOAD,
      type: 'SAVINGS',
      amount: 1000,
    });
    expect(updated.id).toBe(target.id);
    expect(updated.name).toBe(NAME_PAYLOAD);

    const stored = (await app.api.listTargets(app.token)).find((t) => t.id === target.id);
    expect(stored?.name).toBe(NAME_PAYLOAD);
  });
});
