import type { Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';

export interface AccountFormInput {
  name?: string;
  type?: 'Checking' | 'Savings' | 'Cash' | 'Credit';
  balance?: string;
  currency?: string;
  /** Label names to toggle in the label picker. */
  labels?: string[];
}

/** /accounts — account list with inline create/edit form panel (features/accounts). */
export class AccountsPage extends BasePage {
  readonly heading: Locator;
  readonly newAccountButton: Locator;
  readonly headerTotal: Locator;
  readonly emptyCard: Locator;
  /** Guidance banner shown when a delete is blocked (409) by entries on the account. */
  readonly blockedDeleteAlert: Locator;

  // inline form panel
  readonly formPanel: Locator;
  readonly nameInput: Locator;
  readonly typeSelect: Locator;
  readonly balanceInput: Locator;
  readonly currencySelect: Locator;
  readonly addAccountButton: Locator;
  readonly saveChangesButton: Locator;
  readonly cancelButton: Locator;

  constructor(page: Page) {
    super(page);
    this.heading = page.getByRole('heading', { name: 'Accounts' });
    this.newAccountButton = page.getByRole('button', { name: 'New account' });
    this.headerTotal = page.locator('.header-total .ht-value');
    this.emptyCard = page.locator('.card.empty');
    this.blockedDeleteAlert = page.getByRole('alert').filter({ hasText: "Can't delete" });

    this.formPanel = page.locator('form.form-panel');
    this.nameInput = this.formPanel.getByLabel('Name');
    this.typeSelect = this.formPanel.getByLabel('Type');
    this.balanceInput = this.formPanel.getByLabel('Balance');
    this.currencySelect = this.formPanel.getByLabel('Currency');
    this.addAccountButton = this.formPanel.getByRole('button', { name: 'Add account' });
    this.saveChangesButton = this.formPanel.getByRole('button', { name: 'Save changes' });
    this.cancelButton = this.formPanel.getByRole('button', { name: 'Cancel', exact: true });
  }

  async open(): Promise<void> {
    await this.goto('/accounts');
  }

  row(name: string): Locator {
    return this.page
      .locator('.acc-row')
      .filter({ has: this.page.getByText(name, { exact: true }) });
  }

  rowBalance(name: string): Locator {
    return this.row(name).locator('.account-balance');
  }

  labelChip(accountName: string, labelName: string): Locator {
    return this.row(accountName).locator('.label-chip').filter({ hasText: labelName });
  }

  labelOption(labelName: string): Locator {
    return this.formPanel.locator('.label-option').filter({ hasText: labelName });
  }

  async fillForm(input: AccountFormInput): Promise<void> {
    if (input.name !== undefined) {
      await this.nameInput.fill(input.name);
    }
    if (input.type !== undefined) {
      await this.typeSelect.selectOption({ label: input.type });
    }
    if (input.balance !== undefined) {
      await this.balanceInput.fill(input.balance);
    }
    if (input.currency !== undefined) {
      await this.currencySelect.selectOption(input.currency);
    }
    for (const label of input.labels ?? []) {
      await this.labelOption(label).click();
    }
  }

  /** Open the form, fill it, and submit a new account. */
  async createAccount(input: AccountFormInput): Promise<void> {
    await this.newAccountButton.click();
    await this.fillForm(input);
    await this.addAccountButton.click();
  }

  /** Open the edit form for a row, apply changes, and save. */
  async editAccount(name: string, changes: AccountFormInput): Promise<void> {
    await this.row(name).getByRole('button', { name: `Edit ${name}` }).click();
    await this.fillForm(changes);
    await this.saveChangesButton.click();
  }

  /** First click of the two-step delete (reveals Confirm / cancel). */
  async requestDelete(name: string): Promise<void> {
    await this.row(name).getByRole('button', { name: `Delete ${name}` }).click();
  }

  confirmDeleteButton(name: string): Locator {
    return this.row(name).getByRole('button', { name: 'Confirm' });
  }

  cancelDeleteButton(name: string): Locator {
    return this.row(name).getByRole('button', { name: 'Cancel delete' });
  }

  /** Full two-step delete: trash icon, then Confirm. */
  async deleteAccount(name: string): Promise<void> {
    await this.requestDelete(name);
    await this.confirmDeleteButton(name).click();
  }
}
