import type { Locator, Page } from '@playwright/test';
import type { CategoryType } from '../utils/api';
import { BasePage } from './base.page';

/** Column labels of the sortable list header (aria-label = "Sort by <label>"). */
export type TransactionsSortColumn = 'Updated' | 'Description' | 'Category' | 'Account' | 'Amount';

export interface TransactionFormFields {
  /** Category name to pick from the Category select. */
  category?: string;
  /** Account name to pick from the Account select. */
  account?: string;
  /** Amount to type — string allowed so specs can enter invalid values like '100.999'. */
  amount?: number | string;
  /** Optional note (description). */
  note?: string;
}

/**
 * One Angular component serves both /income and /expenses (route data decides
 * the side of the ledger), so a single POM takes the type in the constructor.
 */
export class TransactionsPage extends BasePage {
  readonly type: CategoryType;
  /** '/income' or '/expenses'. */
  readonly path: string;
  /** 'income' or 'expense' — mirrors the app's itemLabel(). */
  readonly itemLabel: string;

  readonly heading: Locator;
  /** Header total value, e.g. "$150.00" (sum of the currently filtered rows). */
  readonly totalValue: Locator;
  readonly newButton: Locator;

  // ---- create/edit form panel ----
  readonly formPanel: Locator;
  readonly formHeading: Locator;
  readonly categorySelect: Locator;
  readonly accountSelect: Locator;
  readonly amountInput: Locator;
  readonly noteInput: Locator;
  /** Inline amount validation message (.field-error). */
  readonly amountError: Locator;
  readonly submitButton: Locator;
  readonly cancelButton: Locator;

  // ---- list ----
  readonly rows: Locator;
  /** The description cell of every visible row, in rendered (sorted) order. */
  readonly rowDescriptions: Locator;
  /** "No <income|expense> entries yet" card shown when the user has no entries. */
  readonly emptyState: Locator;
  /** "No entries in the selected categories." shown when a filter matches nothing. */
  readonly noMatchesMessage: Locator;
  /** Category filter chip row (only rendered when >1 category is in use). */
  readonly filterChips: Locator;

  constructor(page: Page, type: CategoryType) {
    super(page);
    this.type = type;
    this.path = type === 'INCOME' ? '/income' : '/expenses';
    this.itemLabel = type === 'INCOME' ? 'income' : 'expense';

    this.heading = page.getByRole('heading', {
      level: 1,
      name: type === 'INCOME' ? 'Income' : 'Expenses',
    });
    this.totalValue = page.locator('.header-total .ht-value');
    this.newButton = page.getByRole('button', { name: `New ${this.itemLabel}` });

    this.formPanel = page.locator('form.form-panel');
    this.formHeading = this.formPanel.getByRole('heading', { level: 2 });
    this.categorySelect = this.formPanel.getByLabel('Category');
    this.accountSelect = this.formPanel.getByLabel('Account');
    this.amountInput = this.formPanel.getByLabel('Amount');
    this.noteInput = this.formPanel.getByLabel('Note');
    this.amountError = this.formPanel.locator('.field-error');
    this.submitButton = this.formPanel.locator('button[type="submit"]');
    this.cancelButton = this.formPanel.getByRole('button', { name: 'Cancel' });

    this.rows = page.locator('.tx-row');
    this.rowDescriptions = page.locator('.tx-row .tx-desc');
    this.emptyState = page.getByText(`No ${this.itemLabel} entries yet`);
    this.noMatchesMessage = page.getByText('No entries in the selected categories.');
    this.filterChips = page.getByRole('group', { name: 'Filter by category' });
  }

  async open(): Promise<void> {
    await this.goto(this.path);
  }

  /** The row whose text (description/category/account/amount) contains `text`. */
  row(text: string): Locator {
    return this.rows.filter({ hasText: text });
  }

  /** The formatted amount cell of a row, e.g. "$1,234.50". */
  rowAmount(text: string): Locator {
    return this.row(text).locator('.tx-amount');
  }

  /** A category filter chip ("All" clears the filter). */
  chip(name: string): Locator {
    return this.filterChips.getByRole('button', { name, exact: true });
  }

  /** A column-header sort button. */
  sortButton(column: TransactionsSortColumn): Locator {
    return this.page.getByRole('button', { name: `Sort by ${column}`, exact: true });
  }

  async openCreateForm(): Promise<void> {
    await this.newButton.click();
  }

  async fillForm(fields: TransactionFormFields): Promise<void> {
    if (fields.category !== undefined) {
      await this.categorySelect.selectOption({ label: fields.category });
    }
    if (fields.account !== undefined) {
      await this.accountSelect.selectOption({ label: fields.account });
    }
    if (fields.amount !== undefined) {
      await this.amountInput.fill(String(fields.amount));
    }
    if (fields.note !== undefined) {
      await this.noteInput.fill(fields.note);
    }
  }

  async submitForm(): Promise<void> {
    await this.submitButton.click();
  }

  /** Open the form, fill it, and submit — the whole "add entry" flow. */
  async addEntry(fields: TransactionFormFields): Promise<void> {
    await this.openCreateForm();
    await this.fillForm(fields);
    await this.submitForm();
  }

  /** Open the edit form for the row matching `rowText`. */
  async startEdit(rowText: string): Promise<void> {
    const row = this.row(rowText);
    await row.hover();
    await row.getByRole('button', { name: 'Edit entry' }).click();
  }

  /** Click the row's trash icon (first step of the two-step delete). */
  async startDelete(rowText: string): Promise<void> {
    const row = this.row(rowText);
    await row.hover();
    await row.getByRole('button', { name: 'Delete entry' }).click();
  }

  /** Back out of a pending delete confirmation on the row. */
  async cancelDelete(rowText: string): Promise<void> {
    await this.row(rowText).getByRole('button', { name: 'Cancel delete' }).click();
  }

  /** Full delete flow: trash icon, then the inline Confirm button. */
  async deleteEntry(rowText: string): Promise<void> {
    await this.startDelete(rowText);
    await this.row(rowText).getByRole('button', { name: 'Confirm' }).click();
  }
}
