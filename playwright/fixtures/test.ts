/**
 * Shared test fixtures.
 *
 * - `api`: raw ApiClient pointed at the app under test.
 * - `app`: TEST-SCOPED authenticated context. Before each test it signs up a
 *   brand-new throwaway user via the API and injects the auth state into the
 *   default browser context (so `app.page` — the built-in `page` — loads already
 *   signed in). After the test (pass or fail) it deletes that account via
 *   POST /api/auth/delete-account so no e2e data ever persists.
 *
 * DATA SAFETY: never log into or mutate an existing account (including the demo
 * account). All CRUD happens inside the per-test throwaway user created here.
 *
 * Auth specs that don't use `app` get a plain unauthenticated `page`; if they
 * sign a user up through the UI they must delete that account themselves before
 * finishing (api.deleteAccount is available for that).
 *
 * NOTE: if a test changes the throwaway user's password through the UI, it must
 * delete the account itself (teardown only knows the original password). Teardown
 * fails the test if it cannot clean up, so a missed self-delete surfaces instead
 * of silently leaving the account behind.
 */

import { test as base, type Page } from '@playwright/test';
import { ApiClient, ApiError, injectAuthState, type AuthSession, type User } from '../utils/api';
import { E2E_PASSWORD, uniqueEmail } from '../utils/data';

export interface AppFixture {
  /** The built-in page, already authenticated as the throwaway user. */
  page: Page;
  /** API client (same instance as the `api` fixture). */
  api: ApiClient;
  /** The throwaway user's session — pass `token` to api seed helpers. */
  session: AuthSession;
  token: string;
  user: User;
  /** The throwaway user's credentials. */
  email: string;
  password: string;
}

interface Fixtures {
  api: ApiClient;
  app: AppFixture;
}

/**
 * Removes a throwaway account once its test is done.
 *
 * The account already being gone is legitimate — the delete-account spec removes
 * it through the UI — but that must not look identical to a cleanup that actually
 * failed. deleteAccount drops the user's auth tokens along with the user, so GET
 * /me with the original token separates the two: 401 means the account really is
 * gone, while a success means it outlived the test and we failed to remove it
 * (most likely the test changed the password, which leaves tokens valid).
 */
async function deleteThrowawayUser(
  api: ApiClient,
  session: AuthSession,
  email: string,
  password: string,
): Promise<void> {
  try {
    await api.deleteAccount(session.token, password);
    return;
  } catch {
    // Token may have been invalidated (e.g. a logout test) — get a fresh one.
  }

  try {
    const fresh = await api.login(email, password);
    await api.deleteAccount(fresh.token, password);
    return;
  } catch {
    // The original credentials no longer work; establish whether the account survived.
  }

  try {
    await api.me(session.token);
  } catch (error: unknown) {
    if (error instanceof ApiError && error.status === 401) {
      return; // Token and user are both gone: the test deleted the account itself.
    }
    throw error; // Anything else (network, 5xx) is a real failure worth surfacing.
  }

  throw new Error(
    `e2e teardown leaked ${email}: the account still exists, but neither its original ` +
      `token nor its original password could delete it. A test that changes the ` +
      `throwaway user's password must delete its own account before finishing.`,
  );
}

export const test = base.extend<Fixtures>({
  api: async ({ baseURL }, use) => {
    await use(new ApiClient(baseURL));
  },

  app: async ({ context, page, api }, use) => {
    const email = uniqueEmail();
    const password = E2E_PASSWORD;
    const session = await api.signup(email, password, 'E2E Throwaway');
    await injectAuthState(context, session);
    try {
      await use({
        page,
        api,
        session,
        token: session.token,
        user: session.user,
        email,
        password,
      });
    } finally {
      // Delete the throwaway account no matter how the test ended.
      await deleteThrowawayUser(api, session, email, password);
    }
  },
});

export { expect } from '@playwright/test';
