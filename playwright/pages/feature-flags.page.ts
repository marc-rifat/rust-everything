import type { Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';

/**
 * /feature-flags — open (unauthenticated) runtime flag admin page
 * (features/feature-flags). One row per flag with a humanised title and a
 * role=switch toggle whose aria-checked reflects the enabled state.
 *
 * READ-ONLY in tests: the flags are global server state shared across all
 * parallel projects, so never click a toggle. This page object deliberately
 * exposes no method that mutates a flag.
 */
export class FeatureFlagsPage extends BasePage {
  readonly heading: Locator;

  constructor(page: Page) {
    super(page);
    this.heading = page.getByRole('heading', { name: 'Feature flags' });
  }

  async open(): Promise<void> {
    await this.goto('/feature-flags');
  }

  /** The row for a humanised flag title, e.g. "Account deletion". */
  row(title: string): Locator {
    return this.page.locator('.flag-row').filter({ hasText: title });
  }

  /** The role=switch toggle inside a flag's row, matched by aria-label = title. */
  toggle(title: string): Locator {
    return this.page.getByRole('switch', { name: title });
  }
}
