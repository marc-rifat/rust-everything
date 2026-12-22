import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  API_BASE,
  Account,
  AccountRequest,
  ActivityFeed,
  Category,
  CategoryRequest,
  Currency,
  CurrencyRequest,
  DashboardSummary,
  SavingsPoint,
  Label,
  LabelRequest,
  Target,
  TargetRequest,
  Transaction,
  TransactionRequest,
} from './models';

@Injectable({ providedIn: 'root' })
export class FinanceApiService {
  private readonly http = inject(HttpClient);

  dashboard(): Observable<DashboardSummary> {
    return this.http.get<DashboardSummary>(`${API_BASE}/dashboard`);
  }

  savingsHistory(): Observable<SavingsPoint[]> {
    return this.http.get<SavingsPoint[]>(`${API_BASE}/dashboard/savings-history`);
  }

  resetSavingsHistory(): Observable<void> {
    return this.http.post<void>(`${API_BASE}/dashboard/savings-history/reset`, {});
  }

  accounts(): Observable<Account[]> {
    return this.http.get<Account[]>(`${API_BASE}/accounts`);
  }

  createAccount(request: AccountRequest): Observable<Account> {
    return this.http.post<Account>(`${API_BASE}/accounts`, request);
  }

  updateAccount(id: number, request: AccountRequest): Observable<Account> {
    return this.http.put<Account>(`${API_BASE}/accounts/${id}`, request);
  }

  deleteAccount(id: number): Observable<void> {
    return this.http.delete<void>(`${API_BASE}/accounts/${id}`);
  }

  labels(): Observable<Label[]> {
    return this.http.get<Label[]>(`${API_BASE}/labels`);
  }

  createLabel(request: LabelRequest): Observable<Label> {
    return this.http.post<Label>(`${API_BASE}/labels`, request);
  }

  updateLabel(id: number, request: LabelRequest): Observable<Label> {
    return this.http.put<Label>(`${API_BASE}/labels/${id}`, request);
  }

  deleteLabel(id: number): Observable<void> {
    return this.http.delete<void>(`${API_BASE}/labels/${id}`);
  }

  currencies(): Observable<Currency[]> {
    return this.http.get<Currency[]>(`${API_BASE}/currencies`);
  }

  createCurrency(request: CurrencyRequest): Observable<Currency> {
    return this.http.post<Currency>(`${API_BASE}/currencies`, request);
  }

  deleteCurrency(id: number): Observable<void> {
    return this.http.delete<void>(`${API_BASE}/currencies/${id}`);
  }

  categories(): Observable<Category[]> {
    return this.http.get<Category[]>(`${API_BASE}/categories`);
  }

  createCategory(request: CategoryRequest): Observable<Category> {
    return this.http.post<Category>(`${API_BASE}/categories`, request);
  }

  updateCategory(id: number, request: CategoryRequest): Observable<Category> {
    return this.http.put<Category>(`${API_BASE}/categories/${id}`, request);
  }

  deleteCategory(id: number): Observable<void> {
    return this.http.delete<void>(`${API_BASE}/categories/${id}`);
  }

  targets(): Observable<Target[]> {
    return this.http.get<Target[]>(`${API_BASE}/targets`);
  }

  createTarget(request: TargetRequest): Observable<Target> {
    return this.http.post<Target>(`${API_BASE}/targets`, request);
  }

  updateTarget(id: number, request: TargetRequest): Observable<Target> {
    return this.http.put<Target>(`${API_BASE}/targets/${id}`, request);
  }

  deleteTarget(id: number): Observable<void> {
    return this.http.delete<void>(`${API_BASE}/targets/${id}`);
  }

  activity(page: number, size = 25): Observable<ActivityFeed> {
    return this.http.get<ActivityFeed>(`${API_BASE}/activity`, { params: { page, size } });
  }

  transactions(): Observable<Transaction[]> {
    return this.http.get<Transaction[]>(`${API_BASE}/transactions`);
  }

  createTransaction(request: TransactionRequest): Observable<Transaction> {
    return this.http.post<Transaction>(`${API_BASE}/transactions`, request);
  }

  updateTransaction(id: number, request: TransactionRequest): Observable<Transaction> {
    return this.http.put<Transaction>(`${API_BASE}/transactions/${id}`, request);
  }

  deleteTransaction(id: number): Observable<void> {
    return this.http.delete<void>(`${API_BASE}/transactions/${id}`);
  }
}
