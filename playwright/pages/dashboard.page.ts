import type { Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';

export type DashboardStat = 'Income' | 'Expenses' | 'Net savings' | 'Total savings';
export type DashboardSection =
  | 'Spending by category'
  | 'Balances by label'
  | 'Income sources'
  | 'Savings over time';

/** / — dashboard with 4 stat cards and a chart card of stacked sections (features/dashboard). */
export class DashboardPage extends BasePage {
  readonly heading: Locator;
  readonly stats: Locator;
  readonly chartCard: Locator;
  readonly legendNames: Locator;
  readonly lineChart: Locator;

  constructor(page: Page) {
    super(page);
    this.heading = page.getByRole('heading', { name: 'Dashboard' });
    this.stats = page.locator('.stats .stat');
    this.chartCard = page.locator('.chart-card');
    this.legendNames = this.chartCard.locator('.legend .legend-name');
    this.lineChart = this.chartCard.locator('.line-wrap canvas');
  }

  async open(): Promise<void> {
    await this.goto('/');
  }

  /** The formatted currency value of one of the 4 stat cards. */
  statValue(label: DashboardStat): Locator {
    return this.stats
      .filter({ has: this.page.getByText(label, { exact: true }) })
      .locator('.stat-value');
  }

  /** One of the dashboard chart cards, addressed by its heading. */
  chartSection(name: DashboardSection): Locator {
    return this.page
      .locator('.chart-section')
      .filter({ has: this.page.getByRole('heading', { name, exact: true }) });
  }

  /** The empty-state title inside one section — every section renders at once. */
  emptyTitle(name: DashboardSection): Locator {
    return this.chartSection(name).locator('.empty-title');
  }

  /** Legend row (name/share/amount) for a category or label in any donut. */
  legendRow(name: string): Locator {
    return this.chartCard
      .locator('.legend li')
      .filter({ has: this.page.getByText(name, { exact: true }) });
  }
}
