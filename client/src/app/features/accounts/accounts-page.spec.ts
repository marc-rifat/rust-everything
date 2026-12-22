import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { FinanceApiService } from '../../core/finance-api.service';
import { Account } from '../../core/models';
import { AccountsPage } from './accounts-page';

const ACCOUNTS: Account[] = [
  { id: 1, name: 'Everyday Checking', type: 'CHECKING', balance: 15561, currency: 'USD', labels: [], updatedAt: '2026-07-10T09:00:00Z' },
  { id: 2, name: 'Rewards Credit Card', type: 'CREDIT', balance: -3732.91, currency: 'USD', labels: [], updatedAt: '2026-07-16T09:00:00Z' },
  { id: 3, name: 'Wallet Cash', type: 'CASH', balance: 156, currency: 'EUR', labels: [], updatedAt: '2026-07-01T09:00:00Z' },
  { id: 4, name: 'High-Yield Savings', type: 'SAVINGS', balance: 13115, currency: 'USD', labels: [], updatedAt: '2026-07-13T09:00:00Z' },
];

describe('AccountsPage sorting', () => {
  let page: AccountsPage;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: FinanceApiService,
          useValue: {
            accounts: () => of(ACCOUNTS),
            labels: () => of([{ id: 7, name: 'Liquid', color: '#0e7259' }]),
            currencies: () => of([{ id: 1, code: 'USD' }, { id: 2, code: 'EUR' }]),
          },
        },
      ],
    });
    page = TestBed.runInInjectionContext(() => new AccountsPage());
    TestBed.tick();
  });

  it('totals all account balances', () => {
    expect(page.totalBalance()).toBeCloseTo(15561 - 3732.91 + 156 + 13115, 2);
  });

  it('sorts by balance descending by default', () => {
    expect(page.sortKey()).toBe('balance');
    expect(page.sortDirection()).toBe('desc');
    expect(page.sortedAccounts().map((a) => a.id)).toEqual([1, 4, 3, 2]);
  });

  it('clicking the active column flips the direction', () => {
    page.toggleSort('balance');
    expect(page.sortedAccounts().map((a) => a.id)).toEqual([2, 3, 4, 1]);
  });

  it('name sorting starts ascending', () => {
    page.toggleSort('name');
    expect(page.sortDirection()).toBe('asc');
    expect(page.sortedAccounts().map((a) => a.name)).toEqual([
      'Everyday Checking',
      'High-Yield Savings',
      'Rewards Credit Card',
      'Wallet Cash',
    ]);
  });

  it('toggles labels on the form', () => {
    page.openCreate();
    expect(page.form.labelIds).toEqual([]);

    page.toggleLabel(7);
    expect(page.labelSelected(7)).toBe(true);
    expect(page.form.labelIds).toEqual([7]);

    page.toggleLabel(7);
    expect(page.form.labelIds).toEqual([]);
  });

  it('pre-selects an account’s labels when editing', () => {
    page.openEdit({ ...ACCOUNTS[0], labels: [{ id: 7, name: 'Liquid', color: '#0e7259' }] });
    expect(page.form.labelIds).toEqual([7]);
  });

  it('sorts by type label and currency', () => {
    page.toggleSort('type');
    expect(page.sortedAccounts().map((a) => a.type)).toEqual(['CASH', 'CHECKING', 'CREDIT', 'SAVINGS']);

    page.toggleSort('currency');
    expect(page.sortedAccounts()[0].currency).toBe('EUR');
  });

  it('updated sorting starts newest-first', () => {
    page.toggleSort('updated');
    expect(page.sortDirection()).toBe('desc');
    expect(page.sortedAccounts().map((a) => a.id)).toEqual([2, 4, 1, 3]);

    page.toggleSort('updated');
    expect(page.sortDirection()).toBe('asc');
    expect(page.sortedAccounts().map((a) => a.id)).toEqual([3, 1, 4, 2]);
  });
});

describe('AccountsPage label filter', () => {
  const LIQUID = { id: 7, name: 'Liquid', color: '#0e7259' };
  const DEBT = { id: 8, name: 'Debt', color: '#b3261e' };
  const UNUSED = { id: 9, name: 'Retirement', color: '#3b5bdb' };

  const LABELLED: Account[] = [
    { ...ACCOUNTS[0], labels: [LIQUID] },
    { ...ACCOUNTS[1], labels: [DEBT] },
    { ...ACCOUNTS[2], labels: [LIQUID, DEBT] },
    { ...ACCOUNTS[3], labels: [] },
  ];

  let page: AccountsPage;

  function configure(): void {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: FinanceApiService,
          useValue: {
            accounts: () => of(LABELLED),
            labels: () => of([LIQUID, DEBT, UNUSED]),
            currencies: () => of([{ id: 1, code: 'USD' }]),
          },
        },
      ],
    });
  }

  beforeEach(() => {
    localStorage.clear();
    configure();
    page = TestBed.runInInjectionContext(() => new AccountsPage());
    TestBed.tick();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('offers filter chips only for labels attached to an account', () => {
    expect(page.filterLabels().map((l) => l.name)).toEqual(['Liquid', 'Debt']);
  });

  it('filters accounts and the total by one or more selected labels', () => {
    page.toggleLabelFilter(LIQUID.id);
    expect(page.filteredAccounts().map((a) => a.id)).toEqual([1, 3]);
    expect(page.totalBalance()).toBeCloseTo(15561 + 156, 2);

    // An account carrying either label matches, and is only listed once.
    page.toggleLabelFilter(DEBT.id);
    expect(page.filteredAccounts().map((a) => a.id)).toEqual([1, 2, 3]);
    expect(page.totalBalance()).toBeCloseTo(15561 - 3732.91 + 156, 2);

    page.toggleLabelFilter(LIQUID.id);
    expect(page.filteredAccounts().map((a) => a.id)).toEqual([2, 3]);

    page.clearLabelFilter();
    expect(page.filteredAccounts().length).toBe(4);
    expect(page.totalBalance()).toBeCloseTo(15561 - 3732.91 + 156 + 13115, 2);
  });
});

describe('AccountsPage label filter persistence', () => {
  const LIQUID = { id: 7, name: 'Liquid', color: '#0e7259' };
  const DEBT = { id: 8, name: 'Debt', color: '#b3261e' };
  /** Exists, but no account carries it. */
  const UNUSED_LABEL = { id: 9, name: 'Retirement', color: '#3b5bdb' };

  const LABELLED: Account[] = [
    { ...ACCOUNTS[0], labels: [LIQUID] },
    { ...ACCOUNTS[1], labels: [DEBT] },
    { ...ACCOUNTS[2], labels: [LIQUID, DEBT] },
    { ...ACCOUNTS[3], labels: [] },
  ];

  function configure(): void {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: FinanceApiService,
          useValue: {
            accounts: () => of(LABELLED),
            labels: () => of([LIQUID, DEBT]),
            currencies: () => of([{ id: 1, code: 'USD' }]),
          },
        },
      ],
    });
  }

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('applies a stored selection on construction', () => {
    localStorage.setItem('pf.filter.accounts', JSON.stringify([LIQUID.id]));
    configure();
    const page = TestBed.runInInjectionContext(() => new AccountsPage());
    TestBed.tick();

    expect(page.labelFilterSelected(LIQUID.id)).toBe(true);
    expect(page.filteredAccounts().map((a) => a.id)).toEqual([1, 3]);
  });

  it('toggling writes the selection to localStorage', () => {
    configure();
    const page = TestBed.runInInjectionContext(() => new AccountsPage());
    TestBed.tick();

    page.toggleLabelFilter(LIQUID.id);
    expect(JSON.parse(localStorage.getItem('pf.filter.accounts')!)).toEqual([LIQUID.id]);

    page.toggleLabelFilter(DEBT.id);
    expect(JSON.parse(localStorage.getItem('pf.filter.accounts')!).sort()).toEqual(
      [LIQUID.id, DEBT.id].sort(),
    );
  });

  it('clearing removes the stored selection', () => {
    localStorage.setItem('pf.filter.accounts', JSON.stringify([LIQUID.id]));
    configure();
    const page = TestBed.runInInjectionContext(() => new AccountsPage());
    TestBed.tick();

    page.clearLabelFilter();
    expect(localStorage.getItem('pf.filter.accounts')).toBeNull();
  });

  it('prunes a stored id that matches no existing label instead of filtering to zero', () => {
    localStorage.setItem('pf.filter.accounts', JSON.stringify([999]));
    configure();
    const page = TestBed.runInInjectionContext(() => new AccountsPage());
    TestBed.tick();

    expect(page.selectedLabelIds().size).toBe(0);
    expect(page.filteredAccounts().length).toBe(4);
    expect(localStorage.getItem('pf.filter.accounts')).toBeNull();
  });

  // A stored filter that hides rows with no chip on screen to clear it would be
  // unrecoverable: pruning keeps the id (the label is real) and a refresh reloads
  // it from storage, so the chip row has to stay put whenever a filter is active.
  it('keeps the chip row when the only label still in use is the selected one', () => {
    const onlyLiquid: Account[] = [
      { ...ACCOUNTS[0], labels: [LIQUID] },
      { ...ACCOUNTS[1], labels: [] },
    ];
    localStorage.setItem('pf.filter.accounts', JSON.stringify([LIQUID.id]));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: FinanceApiService,
          useValue: {
            accounts: () => of(onlyLiquid),
            labels: () => of([LIQUID]),
            currencies: () => of([{ id: 1, code: 'USD' }]),
          },
        },
      ],
    });
    const page = TestBed.runInInjectionContext(() => new AccountsPage());
    TestBed.tick();

    // The selection survives pruning — Liquid is genuinely still in use.
    expect(page.filterLabels().length).toBe(1);
    expect(page.labelFilterSelected(LIQUID.id)).toBe(true);
    expect(page.filteredAccounts().map((a) => a.id)).toEqual([1]);
    expect(page.showLabelFilter()).toBe(true);
  });

  // Mirrors the income/expenses rule: only a label that no longer exists is stale.
  // One that exists but sits on no account is still a legitimate filter, and must
  // keep both its chip and its empty list rather than being silently dropped.
  it('keeps a selected label that exists but is attached to no account', () => {
    localStorage.setItem('pf.filter.accounts', JSON.stringify([UNUSED_LABEL.id]));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: FinanceApiService,
          useValue: {
            accounts: () => of(LABELLED),
            labels: () => of([LIQUID, DEBT, UNUSED_LABEL]),
            currencies: () => of([{ id: 1, code: 'USD' }]),
          },
        },
      ],
    });
    const page = TestBed.runInInjectionContext(() => new AccountsPage());
    TestBed.tick();

    expect(page.labelFilterSelected(UNUSED_LABEL.id)).toBe(true);
    expect(page.filteredAccounts()).toEqual([]);
    expect(page.showLabelFilter()).toBe(true);
    expect(page.filterLabels().map((l) => l.name)).toContain('Retirement');
    expect(JSON.parse(localStorage.getItem('pf.filter.accounts')!)).toEqual([UNUSED_LABEL.id]);
  });

  it('hides the chip row when one label is in use and nothing is selected', () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: FinanceApiService,
          useValue: {
            accounts: () => of([{ ...ACCOUNTS[0], labels: [LIQUID] }, { ...ACCOUNTS[1], labels: [] }]),
            labels: () => of([LIQUID]),
            currencies: () => of([{ id: 1, code: 'USD' }]),
          },
        },
      ],
    });
    const page = TestBed.runInInjectionContext(() => new AccountsPage());
    TestBed.tick();

    expect(page.showLabelFilter()).toBe(false);
  });
});

describe('AccountsPage blocked delete', () => {
  const TRANSACTIONS = [
    { id: 1, accountId: 1, accountName: 'Everyday Checking', categoryId: 1, categoryName: 'Salary', type: 'INCOME', amount: 5000, description: null, updatedAt: '2026-07-10T09:00:00Z' },
    { id: 2, accountId: 1, accountName: 'Everyday Checking', categoryId: 2, categoryName: 'Rent', type: 'EXPENSE', amount: 1800, description: null, updatedAt: '2026-07-10T09:00:00Z' },
    { id: 3, accountId: 1, accountName: 'Everyday Checking', categoryId: 3, categoryName: 'Groceries', type: 'EXPENSE', amount: 400, description: null, updatedAt: '2026-07-10T09:00:00Z' },
    { id: 4, accountId: 2, accountName: 'Rewards Credit Card', categoryId: 3, categoryName: 'Groceries', type: 'EXPENSE', amount: 120, description: null, updatedAt: '2026-07-10T09:00:00Z' },
  ];

  function configure(overrides: Partial<Record<string, unknown>>): AccountsPage {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: FinanceApiService,
          useValue: {
            accounts: () => of(ACCOUNTS),
            labels: () => of([]),
            currencies: () => of([{ id: 1, code: 'USD' }]),
            transactions: () => of(TRANSACTIONS),
            ...overrides,
          },
        },
      ],
    });
    const page = TestBed.runInInjectionContext(() => new AccountsPage());
    TestBed.tick();
    return page;
  }

  beforeEach(() => localStorage.clear());

  it('explains a 409 delete with the entry counts blocking it', () => {
    const page = configure({
      deleteAccount: () =>
        throwError(() => new HttpErrorResponse({ status: 409, error: { detail: 'Account has transactions; delete them first' } })),
    });
    page.requestDelete(ACCOUNTS[0]);
    page.requestDelete(ACCOUNTS[0]); // second click confirms
    expect(page.deleteBlocked()).toEqual({
      name: 'Everyday Checking',
      summary: '1 income entry and 2 expense entries',
    });
    expect(page.error()).toBeNull();
  });

  it('falls back to the server message when the entry counts cannot be fetched', () => {
    const page = configure({
      deleteAccount: () =>
        throwError(() => new HttpErrorResponse({ status: 409, error: { detail: 'Account has transactions; delete them first' } })),
      transactions: () => throwError(() => new HttpErrorResponse({ status: 500 })),
    });
    page.requestDelete(ACCOUNTS[0]);
    page.requestDelete(ACCOUNTS[0]);
    expect(page.deleteBlocked()).toBeNull();
    expect(page.error()).toBe('Account has transactions; delete them first');
  });

  it('shows a plain error for non-409 delete failures', () => {
    const page = configure({
      deleteAccount: () => throwError(() => new HttpErrorResponse({ status: 500 })),
    });
    page.requestDelete(ACCOUNTS[1]);
    page.requestDelete(ACCOUNTS[1]);
    expect(page.deleteBlocked()).toBeNull();
    expect(page.error()).toBe('Could not delete the account.');
  });
});
