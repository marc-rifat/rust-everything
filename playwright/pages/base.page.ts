import type { Locator, Page } from '@playwright/test';

/**
 * Base class for all page objects. Subclasses take a Page in the constructor,
 * expose readonly Locators and intent-level methods; assertions live in specs
 * or in explicit expect* helpers, never in navigation methods.
 */
export abstract class BasePage {
  /**
   * Shared error UI: every feature page (and the auth pages) renders errors as
   * a `<div class="alert" role="alert">` — there is no toast/snackbar system.
   */
  readonly errorAlert: Locator;

  protected constructor(readonly page: Page) {
    this.errorAlert = page.getByRole('alert');
  }

  /** Navigate to an app path (relative to baseURL), e.g. "/expenses". */
  async goto(path: string): Promise<void> {
    await this.page.goto(path);
  }
}
