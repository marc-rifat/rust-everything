import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, effect, inject, linkedSignal, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, map } from 'rxjs';
import { apiErrorMessage } from '../../core/auth.interceptor';
import { pruneFilterIds, storedFilterIds, storeFilterIds } from '../../core/filter-storage';
import { FinanceApiService } from '../../core/finance-api.service';
import { Account, Category, CategoryType, Transaction, TransactionRequest } from '../../core/models';
import { Icon } from '../../shared/icons';
import { Modal } from '../../shared/modal';
import { Pager, Paging } from '../../shared/pager';

interface TransactionForm {
  accountId: number | null;
  categoryId: number | null;
  amount: number | null;
  description: string;
}

export type SortKey = 'updated' | 'description' | 'category' | 'account' | 'amount';
export type SortDirection = 'asc' | 'desc';

/** Columns where "biggest/newest first" is the natural first click. */
const DESC_FIRST: SortKey[] = ['updated', 'amount'];

/** Income and expenses filter independently, so each gets its own storage key. */
function filterKey(type: CategoryType): string {
  return type === 'INCOME' ? 'income' : 'expenses';
}

function displayText(tx: Transaction): string {
  return tx.description || tx.categoryName;
}

function compareBy(key: SortKey, a: Transaction, b: Transaction): number {
  switch (key) {
    case 'updated':
      // ISO timestamps sort correctly as strings
      return a.updatedAt.localeCompare(b.updatedAt) || a.id - b.id;
    case 'description':
      return displayText(a).localeCompare(displayText(b), undefined, { sensitivity: 'base' });
    case 'category':
      return a.categoryName.localeCompare(b.categoryName, undefined, { sensitivity: 'base' });
    case 'account':
      return a.accountName.localeCompare(b.accountName, undefined, { sensitivity: 'base' });
    case 'amount':
      return a.amount - b.amount || a.id - b.id;
  }
}

/**
 * One page, two routes: /income and /expenses both load this component and the
 * route's `data.type` decides which side of the ledger it shows and creates.
 */
@Component({
  selector: 'app-transactions-page',
  imports: [CurrencyPipe, DatePipe, FormsModule, Icon, Modal, Pager],
  templateUrl: './transactions-page.html',
  styleUrl: './transactions-page.scss',
})
export class TransactionsPage {
  private readonly api = inject(FinanceApiService);
  private readonly route = inject(ActivatedRoute);

  readonly type = toSignal(
    this.route.data.pipe(map((data) => (data['type'] ?? 'EXPENSE') as CategoryType)),
    { initialValue: 'EXPENSE' as CategoryType },
  );
  readonly isIncome = computed(() => this.type() === 'INCOME');
  readonly title = computed(() => (this.isIncome() ? 'Income' : 'Expenses'));
  readonly itemLabel = computed(() => (this.isIncome() ? 'income' : 'expense'));

  readonly transactions = signal<Transaction[]>([]);
  readonly accounts = signal<Account[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly formOpen = signal(false);
  readonly editing = signal<Transaction | null>(null);
  readonly saving = signal(false);
  readonly confirmingDelete = signal<number | null>(null);

  form: TransactionForm = this.emptyForm();

  /** Only this page's side of the ledger. */
  readonly typedTransactions = computed(() =>
    this.transactions().filter((tx) => tx.type === this.type()),
  );

  /**
   * Category filter: empty selection means "show everything". Persisted per
   * route (income vs expenses); re-reads storage whenever `type` changes so
   * navigating between the two tabs doesn't leak one's selection into the other.
   */
  readonly selectedCategoryIds = linkedSignal<CategoryType, ReadonlySet<number>>({
    source: this.type,
    computation: (type) => storedFilterIds(filterKey(type)),
  });

  /** Set once reference data (accounts/categories) has loaded at least once. */
  private readonly referenceLoaded = signal(false);

  /**
   * Categories that appear in this page's entries, plus any that are selected but
   * currently match nothing — deleting the last entry of a filtered category must
   * leave its chip on screen to turn back off, not strand the "no entries" list.
   */
  readonly filterCategories = computed(() => {
    const used = new Set(this.typedTransactions().map((tx) => tx.categoryId));
    const selected = this.selectedCategoryIds();
    return this.formCategories().filter(
      (category) => used.has(category.id) || selected.has(category.id),
    );
  });

  /** One chip is nothing to choose between, but an active filter always needs "All". */
  readonly showCategoryFilter = computed(
    () => this.filterCategories().length > 1 || this.selectedCategoryIds().size > 0,
  );

  readonly filteredTransactions = computed(() => {
    const selected = this.selectedCategoryIds();
    if (selected.size === 0) {
      return this.typedTransactions();
    }
    return this.typedTransactions().filter((tx) => selected.has(tx.categoryId));
  });

  readonly formCategories = computed(() =>
    this.categories().filter((category) => category.type === this.type()),
  );

  readonly total = computed(() =>
    this.filteredTransactions().reduce((sum, tx) => sum + tx.amount, 0),
  );

  protected readonly columns: { key: SortKey; label: string }[] = [
    { key: 'updated', label: 'Updated' },
    { key: 'description', label: 'Description' },
    { key: 'category', label: 'Category' },
    { key: 'account', label: 'Account' },
    { key: 'amount', label: 'Amount' },
  ];

  readonly sortKey = signal<SortKey>('amount');
  readonly sortDirection = signal<SortDirection>('desc');

  readonly sortedTransactions = computed(() => {
    const key = this.sortKey();
    const factor = this.sortDirection() === 'asc' ? 1 : -1;
    return [...this.filteredTransactions()].sort((a, b) => factor * compareBy(key, a, b));
  });

  readonly paging = new Paging(this.sortedTransactions, 'pf.entries-size');

  categorySelected(id: number): boolean {
    return this.selectedCategoryIds().has(id);
  }

  toggleCategoryFilter(id: number): void {
    const next = new Set(this.selectedCategoryIds());
    if (!next.delete(id)) {
      next.add(id);
    }
    this.selectedCategoryIds.set(next);
    storeFilterIds(filterKey(this.type()), next);
    this.paging.goTo(0);
  }

  clearCategoryFilter(): void {
    this.selectedCategoryIds.set(new Set());
    storeFilterIds(filterKey(this.type()), new Set());
    this.paging.goTo(0);
  }

  toggleSort(key: SortKey): void {
    if (this.sortKey() === key) {
      this.sortDirection.update((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortKey.set(key);
      this.sortDirection.set(DESC_FIRST.includes(key) ? 'desc' : 'asc');
    }
    this.paging.goTo(0);
  }

  constructor() {
    this.loadReferenceData();
    this.loadTransactions();

    // Drop ids whose category is gone for good; a category that still exists but
    // has no entries right now is a legitimate filter that shows "no entries", so
    // it must survive. Waits for both loads, since pruning against not-yet-loaded
    // categories would wipe a valid stored filter on every visit.
    effect(() => {
      if (this.loading() || !this.referenceLoaded()) {
        return;
      }
      const key = filterKey(this.type());
      const existing = this.formCategories().map((category) => category.id);
      const pruned = pruneFilterIds(key, this.selectedCategoryIds(), existing);
      if (pruned !== this.selectedCategoryIds()) {
        this.selectedCategoryIds.set(pruned);
      }
    });
  }

  openCreate(): void {
    this.editing.set(null);
    this.form = this.emptyForm();
    this.formOpen.set(true);
  }

  openEdit(tx: Transaction): void {
    this.editing.set(tx);
    this.form = {
      accountId: tx.accountId,
      categoryId: tx.categoryId,
      amount: tx.amount,
      description: tx.description ?? '',
    };
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
  }

  /** Positive amounts that still don't fit the ledger: >2 decimals or >17 digits. */
  amountOutOfBounds(): boolean {
    const amount = this.form.amount;
    return amount !== null && amount > 0 && !/^\d{1,17}(\.\d{1,2})?$/.test(String(amount));
  }

  formValid(): boolean {
    return (
      this.form.accountId !== null &&
      this.form.categoryId !== null &&
      this.form.amount !== null &&
      this.form.amount > 0 &&
      !this.amountOutOfBounds()
    );
  }

  save(): void {
    if (this.saving() || !this.formValid()) {
      return;
    }
    const request: TransactionRequest = {
      accountId: Number(this.form.accountId),
      categoryId: Number(this.form.categoryId),
      amount: this.form.amount!,
      description: this.form.description.trim() || null,
    };
    this.saving.set(true);
    this.error.set(null);
    const editing = this.editing();
    const call = editing
      ? this.api.updateTransaction(editing.id, request)
      : this.api.createTransaction(request);
    call.subscribe({
      next: () => {
        this.saving.set(false);
        this.formOpen.set(false);
        this.loadTransactions();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(error, 'Could not save the entry.'));
      },
    });
  }

  requestDelete(tx: Transaction): void {
    if (this.confirmingDelete() !== tx.id) {
      this.confirmingDelete.set(tx.id);
      return;
    }
    this.confirmingDelete.set(null);
    this.api.deleteTransaction(tx.id).subscribe({
      next: () => this.loadTransactions(),
      error: (error: unknown) =>
        this.error.set(apiErrorMessage(error, 'Could not delete the entry.')),
    });
  }

  cancelDelete(): void {
    this.confirmingDelete.set(null);
  }

  private emptyForm(): TransactionForm {
    return {
      accountId: null,
      categoryId: null,
      amount: null,
      description: '',
    };
  }

  private loadReferenceData(): void {
    forkJoin({ accounts: this.api.accounts(), categories: this.api.categories() }).subscribe({
      next: ({ accounts, categories }) => {
        this.accounts.set(accounts);
        this.categories.set(categories);
        this.referenceLoaded.set(true);
      },
      error: (error: unknown) =>
        this.error.set(apiErrorMessage(error, 'Could not load accounts and categories.')),
    });
  }

  private loadTransactions(): void {
    this.loading.set(true);
    this.api.transactions().subscribe({
      next: (transactions) => {
        this.transactions.set(transactions);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(apiErrorMessage(error, 'Could not load entries.'));
        this.loading.set(false);
      },
    });
  }
}
