/**
 * Thin fetch-based client for the Ledgerline server API (proxied under /api).
 *
 * Used by fixtures for fast setup/teardown: create a throwaway user, seed data
 * with a bearer token, and delete the user's account when the test finishes.
 *
 * Endpoint contracts mirror server/src/main/java/com/marc/finance/web/*Controller.java
 * and dto/*.java exactly.
 */

import type { BrowserContext } from '@playwright/test';

// ---------- localStorage keys the Angular app uses (core/auth.service.ts) ----------
export const TOKEN_STORAGE_KEY = 'pf.token';
export const USER_STORAGE_KEY = 'pf.user';

// ---------- API types (mirroring server DTOs) ----------
export type AccountType = 'CHECKING' | 'SAVINGS' | 'CASH' | 'CREDIT';
export type CategoryType = 'INCOME' | 'EXPENSE';
export type TargetType = 'SAVINGS' | 'LOAN_PAYOFF';

export interface User {
  id: number;
  email: string;
  displayName: string;
}

export interface AuthSession {
  token: string;
  user: User;
  /** True when this login just revived a soft-deleted account within its grace period. */
  restored: boolean;
}

export interface AppConfig {
  accountDeletion: boolean;
  savingsHistoryReset: boolean;
  accountSignup: boolean;
  activityLog: boolean;
  passwordChange: boolean;
}

export interface FeatureFlag {
  name: string;
  enabled: boolean;
}

export interface AccountRequest {
  name: string;
  type: AccountType;
  balance: number;
  currency: string; // 3-letter code, e.g. "USD"
  labelIds?: number[];
}

export interface AccountDto {
  id: number;
  name: string;
  type: AccountType;
  balance: number;
  currency: string;
  labels: LabelDto[];
}

export interface TransactionRequest {
  accountId: number;
  categoryId: number;
  amount: number; // positive; category type decides income vs expense
  description?: string;
}

export interface TransactionDto {
  id: number;
  accountId: number;
  accountName: string;
  categoryId: number;
  categoryName: string;
  type: CategoryType;
  amount: number;
  description: string | null;
  updatedAt: string;
}

export interface TargetRequest {
  name: string;
  type: TargetType;
  amount: number;
  interestRate?: number; // required by service for LOAN_PAYOFF
  monthlyPayment?: number; // required by service for LOAN_PAYOFF
  savingsApy?: number;
}

export interface TargetDto {
  id: number;
  name: string;
  type: TargetType;
  amount: number;
  interestRate: number | null;
  monthlyPayment: number | null;
  savingsApy: number | null;
}

export interface CategoryRequest {
  name: string;
  type: CategoryType;
}

export interface CategoryDto {
  id: number;
  name: string;
  type: CategoryType;
}

export interface LabelRequest {
  name: string;
  color: string; // hex like "#0e7259"
}

export interface LabelDto {
  id: number;
  name: string;
  color: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly method: string;
  readonly url: string;
  readonly body: string;

  constructor(status: number, method: string, url: string, body: string) {
    super(`${method} ${url} -> ${status}: ${body}`);
    this.name = 'ApiError';
    this.status = status;
    this.method = method;
    this.url = url;
    this.body = body;
  }
}

/** Raw API client. All mutating helpers require a bearer token from signup/login. */
export class ApiClient {
  readonly baseURL: string;

  constructor(baseURL: string = process.env['BASE_URL'] ?? 'http://localhost:8090') {
    this.baseURL = baseURL;
  }

  private async request<T>(
    method: string,
    path: string,
    options: { token?: string; body?: unknown } = {},
  ): Promise<T> {
    const url = `${this.baseURL}${path}`;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (options.token) {
      headers['Authorization'] = `Bearer ${options.token}`;
    }
    const response = await fetch(url, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    if (!response.ok) {
      throw new ApiError(response.status, method, url, await response.text());
    }
    if (response.status === 204) {
      return undefined as T;
    }
    const text = await response.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }

  // ---------- config ----------

  /** GET /api/config — public feature flags; no token required. */
  config(): Promise<AppConfig> {
    return this.request<AppConfig>('GET', '/api/config');
  }

  /** GET /api/config/flags — public list of runtime flags; no token required. */
  flags(): Promise<FeatureFlag[]> {
    return this.request<FeatureFlag[]>('GET', '/api/config/flags');
  }

  // ---------- auth ----------

  /** POST /api/auth/signup — creates a brand-new user and returns { token, user }. */
  signup(email: string, password: string, displayName: string): Promise<AuthSession> {
    return this.request<AuthSession>('POST', '/api/auth/signup', {
      body: { email, password, displayName },
    });
  }

  /** POST /api/auth/login — returns { token, user }. */
  login(email: string, password: string): Promise<AuthSession> {
    return this.request<AuthSession>('POST', '/api/auth/login', { body: { email, password } });
  }

  /** POST /api/auth/logout — invalidates the token. */
  logout(token: string): Promise<void> {
    return this.request<void>('POST', '/api/auth/logout', { token, body: {} });
  }

  /** GET /api/auth/me — current user for a token. */
  me(token: string): Promise<User> {
    return this.request<User>('GET', '/api/auth/me', { token });
  }

  /**
   * POST /api/auth/delete-account — soft-deletes the token's user (marks it for
   * deletion, revokes every token, keeps the data for a 30-day grace period).
   * Requires the user's password. This is the teardown for every throwaway e2e
   * account; a later login within the window would restore it.
   */
  deleteAccount(token: string, password: string): Promise<void> {
    return this.request<void>('POST', '/api/auth/delete-account', { token, body: { password } });
  }

  // ---------- seed helpers (bearer token = the throwaway user's token) ----------

  createAccount(token: string, request: AccountRequest): Promise<AccountDto> {
    return this.request<AccountDto>('POST', '/api/accounts', { token, body: request });
  }

  listAccounts(token: string): Promise<AccountDto[]> {
    return this.request<AccountDto[]>('GET', '/api/accounts', { token });
  }

  createTransaction(token: string, request: TransactionRequest): Promise<TransactionDto> {
    return this.request<TransactionDto>('POST', '/api/transactions', { token, body: request });
  }

  listTransactions(token: string): Promise<TransactionDto[]> {
    return this.request<TransactionDto[]>('GET', '/api/transactions', { token });
  }

  createTarget(token: string, request: TargetRequest): Promise<TargetDto> {
    return this.request<TargetDto>('POST', '/api/targets', { token, body: request });
  }

  listTargets(token: string): Promise<TargetDto[]> {
    return this.request<TargetDto[]>('GET', '/api/targets', { token });
  }

  createCategory(token: string, request: CategoryRequest): Promise<CategoryDto> {
    return this.request<CategoryDto>('POST', '/api/categories', { token, body: request });
  }

  listCategories(token: string): Promise<CategoryDto[]> {
    return this.request<CategoryDto[]>('GET', '/api/categories', { token });
  }

  createLabel(token: string, request: LabelRequest): Promise<LabelDto> {
    return this.request<LabelDto>('POST', '/api/labels', { token, body: request });
  }

  listLabels(token: string): Promise<LabelDto[]> {
    return this.request<LabelDto[]>('GET', '/api/labels', { token });
  }
}

/**
 * Injects an authenticated session into a browser context so pages load already
 * signed in (the Angular AuthService reads localStorage 'pf.token' / 'pf.user'
 * at startup). Call BEFORE any page in the context navigates.
 */
export async function injectAuthState(context: BrowserContext, session: AuthSession): Promise<void> {
  await context.addInitScript(
    ({ tokenKey, userKey, token, user }) => {
      window.localStorage.setItem(tokenKey, token);
      window.localStorage.setItem(userKey, JSON.stringify(user));
    },
    {
      tokenKey: TOKEN_STORAGE_KEY,
      userKey: USER_STORAGE_KEY,
      token: session.token,
      user: session.user,
    },
  );
}
