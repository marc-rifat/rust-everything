import type { Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';

/** /login — guest-only sign-in page (features/auth/login-page.html). */
export class LoginPage extends BasePage {
  readonly heading: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly signInButton: Locator;
  readonly signupLink: Locator;
  /**
   * One-time info notice shown only right after the app schedules the account
   * for deletion (consume-once, in-memory). Absent on ordinary /login visits.
   */
  readonly scheduledForDeletionNotice: Locator;

  constructor(page: Page) {
    super(page);
    this.heading = page.getByRole('heading', { name: 'Welcome back' });
    this.emailInput = page.getByLabel('Email');
    this.passwordInput = page.getByLabel('Password');
    this.signInButton = page.getByRole('button', { name: 'Sign in', exact: true });
    this.signupLink = page.getByRole('link', { name: 'Create an account' });
    this.scheduledForDeletionNotice = page.locator('.notice');
  }

  async open(): Promise<void> {
    await this.goto('/login');
  }

  /** Fill the form and submit. Does not assert the outcome. */
  async login(email: string, password: string): Promise<void> {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.signInButton.click();
  }
}
