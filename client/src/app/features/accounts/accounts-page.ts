import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../core/auth.interceptor';
import { pruneFilterIds, storedFilterIds, storeFilterIds } from '../../core/filter-storage';
import { FinanceApiService } from '../../core/finance-api.service';
import { Account, AccountRequest, AccountType, Currency, Label } from '../../core/models';
import { Icon } from '../../shared/icons';
import { Modal } from '../../shared/modal';
import { Pager, Paging } from '../../shared/pager';

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  CHECKING: 'Checking',
  SAVINGS: 'Savings',
  CASH: 'Cash',
  CREDIT: 'Credit',
};

const ACCOUNTS_FILTER_KEY = 'accounts';

export type AccountSortKey = 'name' | 'type' | 'currency' | 'updated' | 'balance';

function compareAccounts(key: AccountSortKey, a: Account, b: Account): number {
  switch (key) {
    case 'name':
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    case 'type':
      return ACCOUNT_TYPE_LABELS[a.type].localeCompare(ACCOUNT_TYPE_LABELS[b.type]);
    case 'currency':
      return a.currency.localeCompare(b.currency);
    case 'updated':
      // ISO timestamps sort correctly as strings
      return a.updatedAt.localeCompare(b.updatedAt) || a.id - b.id;
    case 'balance':
      return a.balance - b.balance || a.id - b.id;
  }
}

@Component({
  selector: 'app-accounts-page',
  imports: [CurrencyPipe, DatePipe, FormsModule, Icon, Modal, Pager, RouterLink],
  templateUrl: './accounts-page.html',
  styleUrl: './accounts-page.scss',
})
export class AccountsPage {
  private readonly api = inject(FinanceApiService);

  protected readonly typeLabels = ACCOUNT_TYPE_LABELS;
  protected readonly types = Object.keys(ACCOUNT_TYPE_LABELS) as AccountType[];

  protected readonly columns: { key: AccountSortKey; label: string }[] = [
    { key: 'updated', label: 'Updated' },
    { key: 'name', label: 'Name' },
    { key: 'type', label: 'Type' },
    { key: 'currency', label: 'Currency' },
    { key: 'balance', label: 'Balance' },
  ];

  readonly accounts = signal<Account[]>([]);
  readonly availableLabels = signal<Label[]>([]);
  readonly availableCurrencies = signal<Currency[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  /** Set when a delete came back 409: the account's name and what still blocks it. */
  readonly deleteBlocked = signal<{ name: string; summary: string } | null>(null);

  readonly sortKey = signal<AccountSortKey>('balance');
  readonly sortDirection = signal<'asc' | 'desc'>('desc');

  /** Label filter: empty selection means "show everything". */
  readonly selectedLabelIds = signal<ReadonlySet<number>>(storedFilterIds(ACCOUNTS_FILTER_KEY));

  /** Set once the label list has loaded at least once. */
  private readonly labelsLoaded = signal(false);

  /**
   * Labels attached to an account, plus any that are selected but currently match
   * nothing — unpinning a filtered label from the last account must leave its chip
   * on screen to turn back off, mirroring the income/expenses chip row.
   */
  readonly filterLabels = computed(() => {
    const used = new Set(this.accounts().flatMap((account) => account.labels.map((l) => l.id)));
    const selected = this.selectedLabelIds();
    return this.availableLabels().filter((label) => used.has(label.id) || selected.has(label.id));
  });

  /**
   * One chip is pointless to choose between, but a persisted selection must always
   * have a chip to clear it: a label can end up the only one in use while still
   * selected, and storage would otherwise keep the list filtered with no way out.
   */
  readonly showLabelFilter = computed(
    () => this.filterLabels().length > 1 || this.selectedLabelIds().size > 0,
  );

  readonly filteredAccounts = computed(() => {
    const selected = this.selectedLabelIds();
    if (selected.size === 0) {
      return this.accounts();
    }
    return this.accounts().filter((account) =>
      account.labels.some((label) => selected.has(label.id)),
    );
  });

  readonly totalBalance = computed(() =>
    this.filteredAccounts().reduce((sum, account) => sum + account.balance, 0),
  );

  readonly sortedAccounts = computed(() => {
    const key = this.sortKey();
    const factor = this.sortDirection() === 'asc' ? 1 : -1;
    return [...this.filteredAccounts()].sort((a, b) => factor * compareAccounts(key, a, b));
  });

  readonly paging = new Paging(this.sortedAccounts, 'pf.accounts-size');

  labelFilterSelected(id: number): boolean {
    return this.selectedLabelIds().has(id);
  }

  toggleLabelFilter(id: number): void {
    const next = new Set(this.selectedLabelIds());
    if (!next.delete(id)) {
      next.add(id);
    }
    this.selectedLabelIds.set(next);
    storeFilterIds(ACCOUNTS_FILTER_KEY, next);
    this.paging.goTo(0);
  }

  clearLabelFilter(): void {
    this.selectedLabelIds.set(new Set());
    storeFilterIds(ACCOUNTS_FILTER_KEY, new Set());
    this.paging.goTo(0);
  }

  toggleSort(key: AccountSortKey): void {
    if (this.sortKey() === key) {
      this.sortDirection.update((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortKey.set(key);
      // Balance and dates read best biggest/newest-first on the first click.
      this.sortDirection.set(key === 'balance' || key === 'updated' ? 'desc' : 'asc');
    }
    this.paging.goTo(0);
  }

  readonly formOpen = signal(false);
  readonly editing = signal<Account | null>(null);
  readonly saving = signal(false);
  readonly confirmingDelete = signal<number | null>(null);

  form: AccountRequest = emptyForm();

  constructor() {
    this.load();
    this.loadLabels();
    this.loadCurrencies();

    // Drop ids whose label is gone for good; a label that still exists but is on no
    // account is a legitimate filter that shows "no accounts", so it must survive.
    // Waits for the label list, which loads separately from the accounts — pruning
    // against an empty one would wipe a valid stored filter on every visit.
    effect(() => {
      if (this.loading() || !this.labelsLoaded()) {
        return;
      }
      const existing = this.availableLabels().map((label) => label.id);
      const pruned = pruneFilterIds(ACCOUNTS_FILTER_KEY, this.selectedLabelIds(), existing);
      if (pruned !== this.selectedLabelIds()) {
        this.selectedLabelIds.set(pruned);
      }
    });
  }

  openCreate(): void {
    this.editing.set(null);
    this.form = emptyForm();
    this.formOpen.set(true);
  }

  openEdit(account: Account): void {
    this.editing.set(account);
    this.form = {
      name: account.name,
      type: account.type,
      balance: account.balance,
      currency: account.currency,
      labelIds: account.labels.map((label) => label.id),
    };
    this.formOpen.set(true);
  }

  labelSelected(id: number): boolean {
    return this.form.labelIds.includes(id);
  }

  toggleLabel(id: number): void {
    this.form.labelIds = this.labelSelected(id)
      ? this.form.labelIds.filter((labelId) => labelId !== id)
      : [...this.form.labelIds, id];
  }

  closeForm(): void {
    this.formOpen.set(false);
    this.error.set(null);
  }

  save(): void {
    if (this.saving()) {
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    const editing = this.editing();
    const request = editing
      ? this.api.updateAccount(editing.id, this.form)
      : this.api.createAccount(this.form);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.formOpen.set(false);
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(error, 'Could not save the account.'));
      },
    });
  }

  requestDelete(account: Account): void {
    if (this.confirmingDelete() !== account.id) {
      this.confirmingDelete.set(account.id);
      return;
    }
    this.confirmingDelete.set(null);
    this.error.set(null);
    this.deleteBlocked.set(null);
    this.api.deleteAccount(account.id).subscribe({
      next: () => this.load(),
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 409) {
          this.explainBlockedDelete(account, apiErrorMessage(error, 'Could not delete the account.'));
        } else {
          this.error.set(apiErrorMessage(error, 'Could not delete the account.'));
        }
      },
    });
  }

  /**
   * A 409 delete means entries still reference the account. Count them so the
   * banner can say what blocks the delete and where to resolve it; if the count
   * can't be fetched, fall back to the server's plain message.
   */
  private explainBlockedDelete(account: Account, fallback: string): void {
    this.api.transactions().subscribe({
      next: (transactions) => {
        const blocking = transactions.filter((tx) => tx.accountId === account.id);
        const parts = [
          entryCount(blocking.filter((tx) => tx.type === 'INCOME').length, 'income'),
          entryCount(blocking.filter((tx) => tx.type === 'EXPENSE').length, 'expense'),
        ].filter((part) => part !== null);
        if (parts.length === 0) {
          this.error.set(fallback);
          return;
        }
        this.deleteBlocked.set({ name: account.name, summary: parts.join(' and ') });
      },
      error: () => this.error.set(fallback),
    });
  }

  cancelDelete(): void {
    this.confirmingDelete.set(null);
  }

  private load(): void {
    this.loading.set(true);
    this.api.accounts().subscribe({
      next: (accounts) => {
        this.accounts.set(accounts);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(apiErrorMessage(error, 'Could not load accounts.'));
        this.loading.set(false);
      },
    });
  }

  private loadLabels(): void {
    this.api.labels().subscribe({
      next: (labels) => {
        this.availableLabels.set(labels);
        this.labelsLoaded.set(true);
      },
      error: () => this.availableLabels.set([]),
    });
  }

  private loadCurrencies(): void {
    this.api.currencies().subscribe({
      next: (currencies) => this.availableCurrencies.set(currencies),
      error: () => this.availableCurrencies.set([]),
    });
  }
}

function emptyForm(): AccountRequest {
  return { name: '', type: 'CHECKING', balance: 0, currency: 'USD', labelIds: [] };
}

function entryCount(count: number, type: string): string | null {
  return count === 0 ? null : `${count} ${type} ${count === 1 ? 'entry' : 'entries'}`;
}
