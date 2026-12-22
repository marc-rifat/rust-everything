import type { Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';

/** /settings/labels — label list with color swatches (features/labels). */
export class LabelsPage extends BasePage {
  readonly addForm: Locator;
  readonly nameInput: Locator;
  readonly emptyCard: Locator;
  /** The inline edit row (only one row is ever in edit mode). */
  readonly editRow: Locator;
  readonly editInput: Locator;
  readonly saveEditButton: Locator;
  readonly cancelEditButton: Locator;

  constructor(page: Page) {
    super(page);
    this.addForm = page.locator('form.add-form');
    this.nameInput = this.addForm.getByLabel('New label');
    this.emptyCard = page.locator('.card.empty');
    this.editRow = page.locator('.label-row.editing');
    this.editInput = this.editRow.locator('input');
    this.saveEditButton = page.getByRole('button', { name: 'Save label' });
    this.cancelEditButton = page.getByRole('button', { name: 'Cancel edit' });
  }

  async open(): Promise<void> {
    await this.goto('/settings/labels');
  }

  row(name: string): Locator {
    return this.page
      .locator('.label-row')
      .filter({ has: this.page.getByText(name, { exact: true }) });
  }

  /** Swatch button in the add form for a hex color like "#3d7ba3". */
  addFormSwatch(color: string): Locator {
    return this.addForm.getByRole('button', { name: `Pick color ${color}` });
  }

  async addLabel(name: string, color?: string): Promise<void> {
    await this.nameInput.fill(name);
    if (color) {
      await this.addFormSwatch(color).click();
    }
    // Submit with Enter, not a button click: in touch-WebKit emulation
    // (tablet-safari) a synthetic click on the submit button fails to fire form
    // submission once this add-form wraps the button onto a second row. Enter
    // triggers implicit submission reliably on every browser/viewport.
    await this.nameInput.press('Enter');
  }

  async startEdit(name: string): Promise<void> {
    await this.row(name).getByRole('button', { name: `Edit ${name}` }).click();
  }

  /** Inline edit: rename and optionally pick a new color, then save. */
  async editLabel(from: string, to: string, color?: string): Promise<void> {
    await this.startEdit(from);
    await this.editInput.fill(to);
    if (color) {
      await this.editRow.getByRole('button', { name: `Pick color ${color}` }).click();
    }
    await this.saveEditButton.click();
  }

  async requestDelete(name: string): Promise<void> {
    await this.row(name).getByRole('button', { name: `Delete ${name}` }).click();
  }

  confirmDeleteButton(name: string): Locator {
    return this.row(name).getByRole('button', { name: 'Confirm' });
  }

  async deleteLabel(name: string): Promise<void> {
    await this.requestDelete(name);
    await this.confirmDeleteButton(name).click();
  }
}
