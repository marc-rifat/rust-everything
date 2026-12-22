import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { FinanceApiService } from '../../core/finance-api.service';
import { CategoryType, Transaction } from '../../core/models';
import { TransactionsPage } from './transactions-page';

function tx(partial: Partial<Transaction> & { id: number; amount: number }): Transaction {
  return {
    accountId: 1,
    accountName: 'Checking',
    categoryId: 1,
    categoryName: 'Groceries',
    type: 'EXPENSE',
    description: null,
    updatedAt: '2026-07-10T12:00:00Z',
    ...partial,
  };
}

const TRANSACTIONS: Transaction[] = [
  tx({ id: 1, amount: 120, updatedAt: '2026-07-08T09:00:00Z', description: 'Metro pass', categoryId: 10, categoryName: 'Transport' }),
  tx({ id: 2, amount: 1800, updatedAt: '2026-07-03T09:00:00Z', description: 'Rent', categoryId: 11, categoryName: 'Rent' }),
  tx({ id: 3, amount: 650, updatedAt: '2026-07-12T09:00:00Z', description: 'Freelance', categoryId: 20, categoryName: 'Freelance', type: 'INCOME', accountName: 'Savings' }),
  tx({ id: 4, amount: 42, updatedAt: '2026-07-16T09:00:00Z', description: 'lunch spot', categoryId: 12, categoryName: 'Dining Out' }),
];

const CATEGORIES = [
  { id: 1, name: 'Groceries', type: 'EXPENSE' },
  { id: 10, name: 'Transport', type: 'EXPENSE' },
  { id: 11, name: 'Rent', type: 'EXPENSE' },
  { id: 12, name: 'Dining Out', type: 'EXPENSE' },
  { id: 2, name: 'Salary', type: 'INCOME' },
  { id: 20, name: 'Freelance', type: 'INCOME' },
];

function createPage(type: CategoryType): TransactionsPage {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: FinanceApiService,
        useValue: {
          transactions: () => of(TRANSACTIONS),
          accounts: () => of([]),
          categories: () => of(CATEGORIES),
        },
      },
      { provide: ActivatedRoute, useValue: { data: of({ type }) } },
    ],
  });
  const page = TestBed.runInInjectionContext(() => new TransactionsPage());
  TestBed.tick();
  return page;
}

describe('TransactionsPage paging', () => {
  const MANY: Transaction[] = Array.from({ length: 12 }, (_, index) =>
    tx({ id: index + 1, amount: 100 - index, categoryId: index < 3 ? 10 : 11 }),
  );

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: FinanceApiService,
          useValue: {
            transactions: () => of(MANY),
            accounts: () => of([]),
            categories: () => of(CATEGORIES),
          },
        },
        { provide: ActivatedRoute, useValue: { data: of({ type: 'EXPENSE' }) } },
      ],
    });
  });

  function page(): TransactionsPage {
    const created = TestBed.runInInjectionContext(() => new TransactionsPage());
    TestBed.tick();
    return created;
  }

  it('pages through the sorted list while the total covers every entry', () => {
    const created = page();
    expect(created.paging.items().map((entry) => entry.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    created.paging.goTo(1);
    expect(created.paging.items().map((entry) => entry.id)).toEqual([11, 12]);
    expect(created.total()).toBe(MANY.reduce((sum, entry) => sum + entry.amount, 0));
  });

  it('returns to the first page when the sort or the filter changes', () => {
    const created = page();
    created.paging.goTo(1);
    created.toggleSort('amount');
    expect(created.paging.page()).toBe(0);
    expect(created.paging.items()[0].id).toBe(12);

    created.paging.goTo(1);
    created.toggleCategoryFilter(11);
    expect(created.paging.page()).toBe(0);
    expect(created.paging.total()).toBe(9);

    created.toggleCategoryFilter(10);
    created.paging.goTo(1);
    created.clearCategoryFilter();
    expect(created.paging.page()).toBe(0);
  });
});

describe('TransactionsPage (expenses route)', () => {
  let page: TransactionsPage;

  beforeEach(() => {
    localStorage.clear();
    page = createPage('EXPENSE');
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('shows only entries of the route type', () => {
    expect(page.title()).toBe('Expenses');
    expect(page.typedTransactions().map((t) => t.id).sort()).toEqual([1, 2, 4]);
  });

  it('totals the listed entries', () => {
    expect(page.total()).toBe(120 + 1800 + 42);
  });

  it('offers only categories of the route type in the form', () => {
    expect(page.formCategories().map((c) => c.name)).toEqual([
      'Groceries', 'Transport', 'Rent', 'Dining Out',
    ]);
  });

  it('offers filter chips only for categories that appear in entries', () => {
    expect(page.filterCategories().map((c) => c.name)).toEqual(['Transport', 'Rent', 'Dining Out']);
  });

  it('filters entries and the total by one or more selected categories', () => {
    page.toggleCategoryFilter(10); // Transport
    expect(page.sortedTransactions().map((t) => t.id)).toEqual([1]);
    expect(page.total()).toBe(120);

    page.toggleCategoryFilter(11); // + Rent
    expect(page.filteredTransactions().map((t) => t.id).sort()).toEqual([1, 2]);
    expect(page.total()).toBe(1920);

    page.toggleCategoryFilter(10); // Transport off again
    expect(page.filteredTransactions().map((t) => t.id)).toEqual([2]);

    page.clearCategoryFilter();
    expect(page.filteredTransactions().length).toBe(3);
    expect(page.total()).toBe(120 + 1800 + 42);
  });

  it('marks the form invalid for zero, negative, or missing amounts', () => {
    page.openCreate();
    page.form.accountId = 1;
    page.form.categoryId = 1;

    page.form.amount = null;
    expect(page.formValid()).toBe(false);
    page.form.amount = 0;
    expect(page.formValid()).toBe(false);
    page.form.amount = -500;
    expect(page.formValid()).toBe(false);
    page.form.amount = 12.5;
    expect(page.formValid()).toBe(true);
  });

  it('marks the form invalid for more than 2 decimals or more than 17 digits', () => {
    page.openCreate();
    page.form.accountId = 1;
    page.form.categoryId = 1;

    page.form.amount = 100.999;
    expect(page.amountOutOfBounds()).toBe(true);
    expect(page.formValid()).toBe(false);
    page.form.amount = 1e18; // 19 digits, over the 17-digit cap
    expect(page.amountOutOfBounds()).toBe(true);
    expect(page.formValid()).toBe(false);
    page.form.amount = 100.99;
    expect(page.amountOutOfBounds()).toBe(false);
    expect(page.formValid()).toBe(true);
  });

  it('sorts by amount descending by default: biggest first', () => {
    expect(page.sortKey()).toBe('amount');
    expect(page.sortDirection()).toBe('desc');
    expect(page.sortedTransactions().map((t) => t.id)).toEqual([2, 1, 4]);
  });

  it('clicking the active column flips the direction', () => {
    page.toggleSort('amount');
    expect(page.sortDirection()).toBe('asc');
    expect(page.sortedTransactions().map((t) => t.id)).toEqual([4, 1, 2]);
  });

  it('updated sorting starts newest-first', () => {
    page.toggleSort('updated');
    expect(page.sortDirection()).toBe('desc');
    expect(page.sortedTransactions().map((t) => t.updatedAt)).toEqual([
      '2026-07-16T09:00:00Z',
      '2026-07-08T09:00:00Z',
      '2026-07-03T09:00:00Z',
    ]);
  });

  it('text columns start ascending and compare case-insensitively', () => {
    page.toggleSort('description');
    expect(page.sortDirection()).toBe('asc');
    expect(page.sortedTransactions().map((t) => t.description)).toEqual([
      'lunch spot',
      'Metro pass',
      'Rent',
    ]);

    page.toggleSort('category');
    expect(page.sortedTransactions().map((t) => t.categoryName)).toEqual([
      'Dining Out',
      'Rent',
      'Transport',
    ]);
  });
});

describe('TransactionsPage (income route)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('shows only income and income categories', () => {
    const page = createPage('INCOME');
    expect(page.title()).toBe('Income');
    expect(page.typedTransactions().map((t) => t.id)).toEqual([3]);
    expect(page.formCategories().map((c) => c.name)).toEqual(['Salary', 'Freelance']);
    expect(page.total()).toBe(650);
  });
});

describe('TransactionsPage (filter persistence)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('applies a stored selection on construction', () => {
    localStorage.setItem('pf.filter.expenses', JSON.stringify([11]));
    const page = createPage('EXPENSE');
    expect(page.categorySelected(11)).toBe(true);
    expect(page.sortedTransactions().map((t) => t.id)).toEqual([2]);
  });

  it('toggling and clearing write through to localStorage', () => {
    const page = createPage('EXPENSE');

    page.toggleCategoryFilter(10);
    expect(JSON.parse(localStorage.getItem('pf.filter.expenses')!)).toEqual([10]);

    page.toggleCategoryFilter(11);
    expect(JSON.parse(localStorage.getItem('pf.filter.expenses')!).sort()).toEqual([10, 11]);

    page.clearCategoryFilter();
    expect(localStorage.getItem('pf.filter.expenses')).toBeNull();
  });

  it('income and expenses do not share a stored selection', () => {
    const expenses = createPage('EXPENSE');
    expenses.toggleCategoryFilter(11); // Rent

    TestBed.resetTestingModule();
    const income = createPage('INCOME');
    income.toggleCategoryFilter(20); // Freelance

    expect(localStorage.getItem('pf.filter.expenses')).toBe(JSON.stringify([11]));
    expect(localStorage.getItem('pf.filter.income')).toBe(JSON.stringify([20]));
    expect(expenses.categorySelected(20)).toBe(false);
    expect(income.categorySelected(11)).toBe(false);
  });

  it('prunes a stored id that no longer matches any category instead of filtering to nothing', () => {
    // 999 doesn't correspond to any category in CATEGORIES/TRANSACTIONS.
    localStorage.setItem('pf.filter.expenses', JSON.stringify([11, 999]));
    const page = createPage('EXPENSE');

    expect(page.categorySelected(999)).toBe(false);
    expect(page.categorySelected(11)).toBe(true);
    expect(page.sortedTransactions().map((t) => t.id)).toEqual([2]);
    expect(JSON.parse(localStorage.getItem('pf.filter.expenses')!)).toEqual([11]);
  });

  // Deleting the last entry of a filtered category must leave the empty list and
  // its "no entries" message standing, not silently drop the user's filter. Only a
  // category that no longer exists is stale; one with zero entries is still a choice.
  it('keeps a selected category that exists but currently matches no entries', () => {
    // Groceries (id 1) is an EXPENSE category with no transactions in the fixture.
    localStorage.setItem('pf.filter.expenses', JSON.stringify([1]));
    const page = createPage('EXPENSE');

    expect(page.categorySelected(1)).toBe(true);
    expect(page.sortedTransactions()).toEqual([]);
    expect(page.total()).toBe(0);
    expect(JSON.parse(localStorage.getItem('pf.filter.expenses')!)).toEqual([1]);
  });

  it('still offers a chip row to escape a selection that matches no entries', () => {
    localStorage.setItem('pf.filter.expenses', JSON.stringify([1]));
    const page = createPage('EXPENSE');

    // The chip has to render even though nothing carries the category, or the
    // stored filter would hide every row with no way to switch it back off.
    expect(page.showCategoryFilter()).toBe(true);
    expect(page.filterCategories().map((c) => c.name)).toContain('Groceries');

    page.clearCategoryFilter();
    expect(page.sortedTransactions().map((t) => t.id).sort()).toEqual([1, 2, 4]);
  });
});
