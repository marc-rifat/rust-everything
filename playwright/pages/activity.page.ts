import type { Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';

/**
 * The Activity audit log (/settings/activity, features/activity/activity-page.html).
 *
 * Entries render newest-first as `<li>` rows grouped under per-day headings; each
 * row has an action badge (created/updated/deleted), an entity label, a details
 * string and a HH:mm time. The pager shows Newer/Older buttons (only when there
 * is more than one page), a "Page X of Y · N entries" status and a per-page size
 * select (10/25/50) persisted in localStorage ('pf.activity-size').
 */
export class ActivityPage extends BasePage {
  /** All audit rows on the current page, newest first. */
  readonly rows: Locator;
  readonly dayHeadings: Locator;
  readonly emptyState: Locator;

  readonly newerButton: Locator;
  readonly olderButton: Locator;
  /** "Page X of Y · N entries". */
  readonly pagerStatus: Locator;
  readonly pageSizeSelect: Locator;

  constructor(page: Page) {
    super(page);
    this.rows = page.locator('.activity-rows li');
    this.dayHeadings = page.locator('.act-day');
    this.emptyState = page.getByText('No activity yet');

    this.newerButton = page.getByRole('button', { name: 'Newer' });
    this.olderButton = page.getByRole('button', { name: 'Older' });
    this.pagerStatus = page.locator('.pager-status');
    this.pageSizeSelect = page.getByLabel('Per page');
  }

  async open(): Promise<void> {
    await this.goto('/settings/activity');
  }

  /** Rows whose text contains the given string/pattern. */
  row(text: string | RegExp): Locator {
    return this.rows.filter({ hasText: text });
  }

  /** created / updated / deleted badge of a row. */
  badge(row: Locator): Locator {
    return row.locator('.act-badge');
  }

  /** entity label of a row (entry, target, account, ...). */
  entity(row: Locator): Locator {
    return row.locator('.act-entity');
  }

  /** details string of a row. */
  details(row: Locator): Locator {
    return row.locator('.act-details');
  }

  async setPageSize(size: 10 | 25 | 50): Promise<void> {
    await this.pageSizeSelect.selectOption(String(size));
  }
}
