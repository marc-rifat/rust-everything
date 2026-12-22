import { environment } from '../../environments/environment';

export type AccountType = 'CHECKING' | 'SAVINGS' | 'CASH' | 'CREDIT';
export type CategoryType = 'INCOME' | 'EXPENSE';

export interface User {
  id: number;
  email: string;
  displayName: string;
}

export interface AuthResponse {
  token: string;
  user: User;
  restored: boolean;
}

export interface Label {
  id: number;
  name: string;
  color: string;
}

export interface LabelRequest {
  name: string;
  color: string;
}

/** Preset swatches offered when creating a label. */
export const LABEL_COLORS = [
  '#0e7259',
  '#3d7ba3',
  '#c78f3d',
  '#9a5a50',
  '#6b8455',
  '#49707f',
  '#8b8bab',
  '#b0432d',
];

export interface Currency {
  id: number;
  code: string;
}

export interface CurrencyRequest {
  code: string;
}

export interface Account {
  id: number;
  name: string;
  type: AccountType;
  balance: number;
  currency: string;
  labels: Label[];
  updatedAt: string;
}

export interface AccountRequest {
  name: string;
  type: AccountType;
  balance: number;
  currency: string;
  labelIds: number[];
}

export interface Category {
  id: number;
  name: string;
  type: CategoryType;
}

export interface CategoryRequest {
  name: string;
  type: CategoryType;
}

export interface Transaction {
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

export interface TransactionRequest {
  accountId: number;
  categoryId: number;
  amount: number;
  description: string | null;
}

export interface CategoryTotal {
  category: string;
  total: number;
}

export interface LabelTotal {
  label: string;
  color: string;
  total: number;
  accountCount: number;
}

export interface DashboardSummary {
  totalIncome: number;
  totalExpenses: number;
  netSavings: number;
  totalSavings: number;
  expenseByCategory: CategoryTotal[];
  incomeByCategory: CategoryTotal[];
  labelTotals: LabelTotal[];
}

export type TargetType = 'SAVINGS' | 'LOAN_PAYOFF';

/** A financial goal. For LOAN_PAYOFF, amount is the current loan balance. */
export interface Target {
  id: number;
  name: string;
  type: TargetType;
  amount: number;
  interestRate: number | null;
  monthlyPayment: number | null;
  /** Optional annual yield (%) the savings pool earns while projecting. */
  savingsApy: number | null;
}

export interface TargetRequest {
  name: string;
  type: TargetType;
  amount: number;
  interestRate: number | null;
  monthlyPayment: number | null;
  savingsApy: number | null;
}

/** Total savings at a moment in time; recorded at signup and on account changes. */
export interface SavingsPoint {
  at: string;
  total: number;
}

export type AuditAction = 'CREATED' | 'UPDATED' | 'DELETED';

export interface AuditLog {
  id: number;
  at: string;
  action: AuditAction;
  entityType: string;
  entityId: number;
  details: string;
}

/** One page of the audit log, newest first. */
export interface ActivityFeed {
  items: AuditLog[];
  page: number;
  totalPages: number;
  totalItems: number;
}

/** Shape of RFC 7807 problem responses produced by the server. */
export interface ApiProblem {
  status: number;
  detail?: string;
  errors?: Record<string, string>;
}

export const API_BASE = environment.apiBase;

/** Public feature flags served by GET /api/config, read once at startup. */
export interface AppConfig {
  accountDeletion: boolean;
  savingsHistoryReset: boolean;
  accountSignup: boolean;
  activityLog: boolean;
  passwordChange: boolean;
}

/** One runtime feature flag, as served by GET/PUT /api/config/flags. */
export interface FeatureFlag {
  name: string;
  enabled: boolean;
}
