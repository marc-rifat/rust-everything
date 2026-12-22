import { expect, test } from '../fixtures/test';

/**
 * SQL-injection regression tests for the two request surfaces that carry
 * caller-controlled scalars straight into the persistence layer: numeric {id}
 * path segments and the /api/activity pagination params.
 *
 * The server uses Spring Data JPA with fully parameterised queries, so these
 * are negative tests. Every {id} path variable binds to a Java `Long`; a
 * payload that isn't a plain number fails conversion with
 * MethodArgumentTypeMismatchException, which ApiExceptionHandler maps to 400 —
 * BEFORE any repository method runs.
 *
 * ORACLE: a 500 means the raw payload reached and broke a query (the failure we
 * are hunting). A 2xx on a malformed id would mean it parsed and then
 * mutated/leaked data. Both are failures; only a 4xx (400, occasionally 404) is
 * acceptable. We deliberately use a VALID bearer token so the request clears the
 * auth interceptor and actually exercises the query layer, not the 401 gate.
 *
 * All calls use RAW fetch: the typed ApiClient refuses malformed ids by
 * construction, so it can't reach the code path under test. Injection DELETEs
 * fail as 4xx and therefore delete nothing, and only the throwaway `app` user's
 * token is ever used — no real account is touched and no data is left behind.
 */

/** Classic injection strings dropped in place of a numeric id. */
const ID_PAYLOADS = [
  '1 OR 1=1',
  '1; DROP TABLE app_transaction',
  "1' UNION SELECT id,email,password_hash FROM app_user--",
  '1 OR 1=1--',
  'abc',
  '1); DROP TABLE x;--',
];

/**
 * Every endpoint that takes a numeric {id} path segment, with the HTTP verbs it
 * exposes. PUT routes carry a syntactically valid body so the request would be
 * well-formed if the id ever parsed (it must not). Mirrors the controllers under
 * server/src/main/java/com/marc/finance/web/*Controller.java.
 */
const ID_ROUTES: ReadonlyArray<{
  name: string;
  base: string;
  methods: ReadonlyArray<{ method: 'PUT' | 'DELETE'; body?: unknown }>;
}> = [
  {
    name: 'transactions',
    base: '/api/transactions',
    methods: [
      { method: 'PUT', body: { accountId: 1, categoryId: 1, amount: 1, description: 'x' } },
      { method: 'DELETE' },
    ],
  },
  {
    name: 'accounts',
    base: '/api/accounts',
    methods: [
      { method: 'PUT', body: { name: 'x', type: 'CHECKING', balance: 0, currency: 'USD' } },
      { method: 'DELETE' },
    ],
  },
  {
    name: 'categories',
    base: '/api/categories',
    methods: [
      { method: 'PUT', body: { name: 'x', type: 'EXPENSE' } },
      { method: 'DELETE' },
    ],
  },
  {
    name: 'targets',
    base: '/api/targets',
    methods: [
      { method: 'PUT', body: { name: 'x', type: 'SAVINGS', amount: 1 } },
      { method: 'DELETE' },
    ],
  },
  {
    name: 'labels',
    base: '/api/labels',
    methods: [
      { method: 'PUT', body: { name: 'x', color: '#0e7259' } },
      { method: 'DELETE' },
    ],
  },
  // Currencies expose only DELETE /{id} (no update route).
  {
    name: 'currencies',
    base: '/api/currencies',
    methods: [{ method: 'DELETE' }],
  },
];

test.describe('SQL injection — numeric {id} path segments reject payloads at parse time', () => {
  for (const route of ID_ROUTES) {
    for (const { method, body } of route.methods) {
      test(`${method} ${route.base}/{id} rejects every injection payload with a 4xx (never 5xx)`, async ({
        app,
      }) => {
        for (const payload of ID_PAYLOADS) {
          const res = await fetch(`${app.api.baseURL}${route.base}/${encodeURIComponent(payload)}`, {
            method,
            headers: {
              Authorization: `Bearer ${app.token}`,
              ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
            },
            body: body === undefined ? undefined : JSON.stringify(body),
          });

          const where = `${method} ${route.base}/${JSON.stringify(payload)} -> ${res.status}`;
          // A 500 = the payload reached a query and broke it.
          expect(res.status, `${where}: payload broke a query (500)`).not.toBe(500);
          // A malformed id must never parse into a real row it could mutate/leak.
          expect([400, 404], `${where}: expected 400/404`).toContain(res.status);
        }
      });
    }
  }
});

/**
 * Pagination payloads for GET /api/activity. ActivityController clamps sane ints
 * (page -> max(0,page), size -> min(100,max(1,size))), so a well-formed integer
 * returns 200 with clamped results while a non-integer fails binding with 400.
 * Neither may ever surface as a 500.
 */
const PAGINATION_PAYLOADS = ['0 OR 1=1', '10;DROP TABLE audit_log', '-1', '99999999999999999999', 'abc'];

test.describe('SQL injection — /api/activity pagination params are clamped or rejected, never fatal', () => {
  test('page/size injection payloads yield 200 (clamped) or 400, never a 5xx', async ({ app }) => {
    for (const payload of PAGINATION_PAYLOADS) {
      const encoded = encodeURIComponent(payload);
      // Exercise each param independently (the other kept valid) so a failure
      // pins the blame on a specific binding.
      const urls = [
        `${app.api.baseURL}/api/activity?page=${encoded}&size=10`,
        `${app.api.baseURL}/api/activity?page=0&size=${encoded}`,
        `${app.api.baseURL}/api/activity?page=${encoded}&size=${encoded}`,
      ];

      for (const url of urls) {
        const res = await fetch(url, { headers: { Authorization: `Bearer ${app.token}` } });
        const where = `GET ${url} -> ${res.status}`;
        // A 500 = the payload reached the query and broke it.
        expect(res.status, `${where}: payload broke a query (500)`).not.toBe(500);
        expect([200, 400], `${where}: expected 200 (clamped) or 400`).toContain(res.status);
      }
    }
  });
});
