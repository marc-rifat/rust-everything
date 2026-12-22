import type { Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';

/** /settings/categories — Income and Expense category columns (features/categories). */
export class CategoriesPage extends BasePage {
  readonly nameInput: Locator;
  readonly typeSelect: Locator;
  readonly incomeColumn: Locator;
  readonly expenseColumn: Locator;
  /** The inline rename input (only one row is ever in edit mode). */
  readonly editInput: Locator;
  readonly saveEditButton: Locator;
  readonly cancelEditButton: Locator;

  constructor(page: Page) {
    super(page);
    const addForm = page.locator('form.add-form');
    this.nameInput = addForm.getByLabel('New category');
    this.typeSelect = addForm.getByLabel('Type');
    this.incomeColumn = page
      .locator('.card.col')
      .filter({ has: page.getByRole('heading', { name: 'Income', exact: true }) });
    this.expenseColumn = page
      .locator('.card.col')
      .filter({ has: page.getByRole('heading', { name: 'Expense', exact: true }) });
    this.editInput = page.locator('.cat-row.editing input');
    this.saveEditButton = page.getByRole('button', { name: 'Save name' });
    this.cancelEditButton = page.getByRole('button', { name: 'Cancel edit' });
  }

  async open(): Promise<void> {
    await this.goto('/settings/categories');
  }

  /** Count badge next to a column heading. */
  columnCount(column: 'Income' | 'Expense'): Locator {
    const col = column === 'Income' ? this.incomeColumn : this.expenseColumn;
    return col.locator('.col-head .badge');
  }

  row(column: 'Income' | 'Expense', name: string): Locator {
    const col = column === 'Income' ? this.incomeColumn : this.expenseColumn;
    return col.locator('.cat-row').filter({ has: this.page.getByText(name, { exact: true }) });
  }

  async addCategory(name: string, type: 'Income' | 'Expense'): Promise<void> {
    await this.nameInput.fill(name);
    await this.typeSelect.selectOption({ label: type });
    // Submit with Enter rather than clicking Add: in Playwright's touch-WebKit
    // emulation (tablet-safari), a synthetic click on the submit button does not
    // fire form submission once this add-form wraps the button to a second row.
    // Enter triggers implicit submission reliably on every browser/viewport.
    await this.nameInput.press('Enter');
  }

  /** Inline rename via the pencil icon, type the new name, save with the check icon. */
  async renameCategory(column: 'Income' | 'Expense', from: string, to: string): Promise<void> {
    await this.row(column, from).getByRole('button', { name: `Rename ${from}` }).click();
    await this.editInput.fill(to);
    await this.saveEditButton.click();
  }

  async requestDelete(column: 'Income' | 'Expense', name: string): Promise<void> {
    await this.row(column, name).getByRole('button', { name: `Delete ${name}` }).click();
  }

  confirmDeleteButton(column: 'Income' | 'Expense', name: string): Locator {
    return this.row(column, name).getByRole('button', { name: 'Confirm' });
  }

  /** Full two-step delete: trash icon, then Confirm. */
  async deleteCategory(column: 'Income' | 'Expense', name: string): Promise<void> {
    await this.requestDelete(column, name);
    await this.confirmDeleteButton(column, name).click();
  }
}
