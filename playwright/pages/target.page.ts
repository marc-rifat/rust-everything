import type { Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';

/** Fields for the target form (features/target/target-page.html). */
export interface TargetFormFields {
  name?: string;
  /** Form select values: 'SAVINGS' or 'LOAN_PAYOFF'. */
  type?: 'SAVINGS' | 'LOAN_PAYOFF';
  /** Labelled "Target amount" (savings) or "Current loan balance" (loan). */
  amount?: number;
  interestRate?: number;
  monthlyPayment?: number;
  savingsApy?: number;
}

/**
 * The Targets page (/target — singular route). Targets render as cards with
 * mini-stats (Target/Loan balance, Rate / payment, Status, Projected,
 * Balance at payoff), a progress bar and an inline edit/delete confirm flow.
 */
export class TargetPage extends BasePage {
  readonly heading: Locator;
  readonly monthlyPace: Locator;
  readonly newTargetButton: Locator;
  readonly emptyState: Locator;
  readonly cards: Locator;

  // ---------- inline create/edit form ----------
  readonly form: Locator;
  readonly formHeading: Locator;
  readonly nameInput: Locator;
  readonly typeSelect: Locator;
  /** The amount field — its label switches between savings and loan wording. */
  readonly amountInput: Locator;
  readonly rateInput: Locator;
  readonly paymentInput: Locator;
  readonly apyInput: Locator;
  readonly submitButton: Locator;
  readonly cancelButton: Locator;

  constructor(page: Page) {
    super(page);
    this.heading = page.getByRole('heading', { name: 'Targets' });
    this.monthlyPace = page.locator('.header-total .ht-value');
    this.newTargetButton = page.getByRole('button', { name: 'New target' });
    this.emptyState = page.getByText('No targets yet');
    this.cards = page.locator('.target-card');

    this.form = page.locator('form.form-panel');
    this.formHeading = this.form.getByRole('heading', { name: /New target|Edit target/ });
    this.nameInput = this.form.getByLabel('Name');
    this.typeSelect = this.form.getByLabel('Type');
    this.amountInput = this.form.getByLabel(/Target amount|Current loan balance/);
    this.rateInput = this.form.getByLabel('Interest rate (% per year)');
    this.paymentInput = this.form.getByLabel('Monthly payment');
    this.apyInput = this.form.getByLabel('Savings APY (%)');
    this.submitButton = this.form.getByRole('button', { name: /Add target|Save changes/ });
    this.cancelButton = this.form.getByRole('button', { name: 'Cancel' });
  }

  async open(): Promise<void> {
    await this.goto('/target');
  }

  // ---------- card accessors ----------

  /** The card for the target with the given (unique) name. */
  card(name: string): Locator {
    return this.cards.filter({ has: this.page.locator('.target-name', { hasText: name }) });
  }

  /** The SAVINGS/LOAN_PAYOFF badge on a card. */
  badge(name: string): Locator {
    return this.card(name).locator('.badge');
  }

  /** The value of a mini-stat by its label, e.g. stat('X', 'Projected'). */
  stat(name: string, label: string): Locator {
    return this.card(name)
      .locator('.mini-stat')
      .filter({ has: this.page.locator('.ms-label').getByText(label, { exact: true }) })
      .locator('.ms-value');
  }

  /** The whole mini-stat (label + value + note) by its label. */
  statBlock(name: string, label: string): Locator {
    return this.card(name)
      .locator('.mini-stat')
      .filter({ has: this.page.locator('.ms-label').getByText(label, { exact: true }) });
  }

  /** The red underpaying-loan warning paragraph on a card. */
  warning(name: string): Locator {
    return this.card(name).locator('.target-warning');
  }

  /** The "$X saved · Y%" note under the progress bar. */
  progressNote(name: string): Locator {
    return this.card(name).locator('.card-note');
  }

  // ---------- form interaction ----------

  async openCreateForm(): Promise<void> {
    await this.newTargetButton.click();
  }

  async openEditForm(name: string): Promise<void> {
    await this.card(name).getByRole('button', { name: `Edit ${name}` }).click();
  }

  async fillForm(fields: TargetFormFields): Promise<void> {
    if (fields.name !== undefined) {
      await this.nameInput.fill(fields.name);
    }
    if (fields.type !== undefined) {
      await this.typeSelect.selectOption(fields.type);
    }
    if (fields.amount !== undefined) {
      await this.amountInput.fill(String(fields.amount));
    }
    if (fields.interestRate !== undefined) {
      await this.rateInput.fill(String(fields.interestRate));
    }
    if (fields.monthlyPayment !== undefined) {
      await this.paymentInput.fill(String(fields.monthlyPayment));
    }
    if (fields.savingsApy !== undefined) {
      await this.apyInput.fill(String(fields.savingsApy));
    }
  }

  async submitForm(): Promise<void> {
    await this.submitButton.click();
  }

  // ---------- delete confirm flow ----------

  async requestDelete(name: string): Promise<void> {
    await this.card(name).getByRole('button', { name: `Delete ${name}` }).click();
  }

  confirmDeleteButton(name: string): Locator {
    return this.card(name).getByRole('button', { name: 'Confirm' });
  }

  cancelDeleteButton(name: string): Locator {
    return this.card(name).getByRole('button', { name: 'Cancel delete' });
  }

  /** Two-step delete: trash icon, then the inline Confirm button. */
  async deleteTarget(name: string): Promise<void> {
    await this.requestDelete(name);
    await this.confirmDeleteButton(name).click();
  }
}
