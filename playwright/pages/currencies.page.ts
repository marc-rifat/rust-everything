import type { Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';

/** /settings/currencies — 3-letter currency codes accounts can use (features/currencies). */
export class CurrenciesPage extends BasePage {
  readonly codeInput: Locator;
  readonly addButton: Locator;
  /** Inline "Use a 3-letter code like USD." validation hint. */
  readonly fieldError: Locator;
  readonly emptyCard: Locator;

  constructor(page: Page) {
    super(page);
    const addForm = page.locator('form.add-form');
    this.codeInput = addForm.getByLabel('New currency');
    this.addButton = addForm.getByRole('button', { name: 'Add' });
    this.fieldError = addForm.locator('.field-error');
    this.emptyCard = page.locator('.card.empty');
  }

  async open(): Promise<void> {
    await this.goto('/settings/currencies');
  }

  row(code: string): Locator {
    return this.page
      .locator('.currency-row')
      .filter({ has: this.page.getByText(code, { exact: true }) });
  }

  async addCurrency(code: string): Promise<void> {
    await this.codeInput.fill(code);
    await this.addButton.click();
  }

  async requestDelete(code: string): Promise<void> {
    await this.row(code).getByRole('button', { name: `Delete ${code}` }).click();
  }

  confirmDeleteButton(code: string): Locator {
    return this.row(code).getByRole('button', { name: 'Confirm' });
  }

  async deleteCurrency(code: string): Promise<void> {
    await this.requestDelete(code);
    await this.confirmDeleteButton(code).click();
  }
}
