import type { Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';

/**
 * /signup — guest-only account creation (features/auth/signup-page.html).
 * Note: there is NO confirm-password field; client-side validity is
 * name non-empty + email > 3 chars + password >= 8 chars (submit disabled otherwise).
 */
export class SignupPage extends BasePage {
  readonly heading: Locator;
  readonly nameInput: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly createAccountButton: Locator;
  readonly loginLink: Locator;

  constructor(page: Page) {
    super(page);
    this.heading = page.getByRole('heading', { name: 'Create your account' });
    this.nameInput = page.getByLabel('Name');
    this.emailInput = page.getByLabel('Email');
    this.passwordInput = page.getByLabel('Password');
    this.createAccountButton = page.getByRole('button', { name: 'Create account', exact: true });
    this.loginLink = page.getByRole('link', { name: 'Sign in' });
  }

  async open(): Promise<void> {
    await this.goto('/signup');
  }

  /** Fill the form and submit. Does not assert the outcome. */
  async signup(displayName: string, email: string, password: string): Promise<void> {
    await this.nameInput.fill(displayName);
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.createAccountButton.click();
  }
}
