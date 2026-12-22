import type { Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';

/**
 * /settings/account — change password + delete account (features/account-settings).
 * Both cards render their own role=alert; use changeError / deleteError to
 * disambiguate instead of the shared BasePage.errorAlert.
 */
export class AccountSettingsPage extends BasePage {
  readonly changeCard: Locator;
  readonly currentPasswordInput: Locator;
  readonly newPasswordInput: Locator;
  readonly changePasswordButton: Locator;
  /** "Password changed. Your current session stays signed in." */
  readonly changedNotice: Locator;
  readonly changeError: Locator;

  readonly resetCard: Locator;

  readonly dangerCard: Locator;
  readonly deleteMyAccountButton: Locator;
  readonly deletePasswordInput: Locator;
  readonly deleteEverythingButton: Locator;
  readonly cancelDeleteButton: Locator;
  readonly deleteError: Locator;

  constructor(page: Page) {
    super(page);
    this.changeCard = page
      .locator('.card')
      .filter({ has: page.getByRole('heading', { name: 'Change password' }) });
    this.currentPasswordInput = this.changeCard.getByLabel('Current password');
    this.newPasswordInput = this.changeCard.getByLabel('New password');
    this.changePasswordButton = this.changeCard.getByRole('button', { name: 'Change password' });
    this.changedNotice = this.changeCard.locator('.notice');
    this.changeError = this.changeCard.getByRole('alert');

    this.resetCard = page
      .locator('.card')
      .filter({ has: page.getByRole('heading', { name: 'Reset savings history' }) });

    this.dangerCard = page.locator('.danger-card');
    this.deleteMyAccountButton = this.dangerCard.getByRole('button', { name: 'Delete my account' });
    this.deletePasswordInput = this.dangerCard.getByLabel('Enter your password to confirm');
    this.deleteEverythingButton = this.dangerCard.getByRole('button', { name: 'Delete everything' });
    this.cancelDeleteButton = this.dangerCard.getByRole('button', { name: 'Cancel', exact: true });
    this.deleteError = this.dangerCard.getByRole('alert');
  }

  async open(): Promise<void> {
    await this.goto('/settings/account');
  }

  /** Fill both password fields and submit. Does not assert the outcome. */
  async changePassword(current: string, next: string): Promise<void> {
    await this.currentPasswordInput.fill(current);
    await this.newPasswordInput.fill(next);
    await this.changePasswordButton.click();
  }

  /** Two-step delete: reveal the confirm form, enter the password, submit. */
  async deleteAccount(password: string): Promise<void> {
    await this.deleteMyAccountButton.click();
    await this.deletePasswordInput.fill(password);
    await this.deleteEverythingButton.click();
  }
}
