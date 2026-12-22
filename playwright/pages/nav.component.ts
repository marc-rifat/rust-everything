import type { Locator, Page } from '@playwright/test';

/**
 * The authenticated shell's sidebar navigation (features/shell/shell.ts).
 *
 * Nav links: Dashboard (/), Income, Expenses, Accounts, Targets (/target —
 * singular), Settings. The settings page has its own sub-tabs (Categories,
 * Labels, Currencies, Activity, Account) which are also exposed here.
 *
 * Sign-out is a two-step confirm: click "Sign out", then "Confirm sign out".
 */
export class NavComponent {
  readonly sidebar: Locator;
  readonly brand: Locator;

  readonly dashboardLink: Locator;
  readonly incomeLink: Locator;
  readonly expensesLink: Locator;
  readonly accountsLink: Locator;
  readonly targetsLink: Locator;
  readonly settingsLink: Locator;

  /** The signed-in user's display name in the sidebar footer. */
  readonly userName: Locator;
  readonly signOutButton: Locator;
  readonly confirmSignOutButton: Locator;
  readonly cancelSignOutButton: Locator;

  /**
   * Dismissible notice above the router outlet after a restoring login (the
   * account had been scheduled for deletion). In-memory only — a full page
   * reload clears it, so assert within one page session.
   */
  readonly restoredNotice: Locator;
  readonly dismissRestoredNoticeButton: Locator;

  constructor(readonly page: Page) {
    this.sidebar = page.locator('aside.side');
    this.brand = this.sidebar.getByRole('link', { name: 'Ledgerline' });

    const nav = this.sidebar.getByRole('navigation');
    this.dashboardLink = nav.getByRole('link', { name: 'Dashboard' });
    this.incomeLink = nav.getByRole('link', { name: 'Income' });
    this.expensesLink = nav.getByRole('link', { name: 'Expenses' });
    this.accountsLink = nav.getByRole('link', { name: 'Accounts' });
    this.targetsLink = nav.getByRole('link', { name: 'Targets' });
    this.settingsLink = nav.getByRole('link', { name: 'Settings' });

    this.userName = this.sidebar.locator('.user-name');
    this.signOutButton = this.sidebar.getByRole('button', { name: 'Sign out', exact: true });
    this.confirmSignOutButton = this.sidebar.getByRole('button', { name: 'Confirm sign out' });
    this.cancelSignOutButton = this.sidebar.getByRole('button', { name: 'Cancel sign out' });

    this.restoredNotice = page.locator('main.main .restored-notice');
    this.dismissRestoredNoticeButton = this.restoredNotice.getByRole('button', { name: 'Dismiss' });
  }

  // ---------- top-level routes (click through the sidebar) ----------

  async gotoDashboard(): Promise<void> {
    await this.dashboardLink.click();
    await this.page.waitForURL('/');
  }

  async gotoIncome(): Promise<void> {
    await this.incomeLink.click();
    await this.page.waitForURL('**/income');
  }

  async gotoExpenses(): Promise<void> {
    await this.expensesLink.click();
    await this.page.waitForURL('**/expenses');
  }

  async gotoAccounts(): Promise<void> {
    await this.accountsLink.click();
    await this.page.waitForURL('**/accounts');
  }

  async gotoTargets(): Promise<void> {
    await this.targetsLink.click();
    await this.page.waitForURL('**/target');
  }

  async gotoSettings(): Promise<void> {
    await this.settingsLink.click();
    await this.page.waitForURL('**/settings/**');
  }

  // ---------- settings sub-routes (settings-page tab bar) ----------

  private async gotoSettingsTab(name: string, path: string): Promise<void> {
    if (!/\/settings\//.test(this.page.url())) {
      await this.gotoSettings();
    }
    await this.page.getByRole('link', { name, exact: true }).click();
    await this.page.waitForURL(`**${path}`);
  }

  gotoSettingsCategories(): Promise<void> {
    return this.gotoSettingsTab('Categories', '/settings/categories');
  }

  gotoSettingsLabels(): Promise<void> {
    return this.gotoSettingsTab('Labels', '/settings/labels');
  }

  gotoSettingsCurrencies(): Promise<void> {
    return this.gotoSettingsTab('Currencies', '/settings/currencies');
  }

  gotoSettingsActivity(): Promise<void> {
    return this.gotoSettingsTab('Activity', '/settings/activity');
  }

  gotoSettingsAccount(): Promise<void> {
    return this.gotoSettingsTab('Account', '/settings/account');
  }

  // ---------- session ----------

  /** Two-step sign-out; lands on /login. */
  async signOut(): Promise<void> {
    await this.signOutButton.click();
    await this.confirmSignOutButton.click();
    await this.page.waitForURL('**/login');
  }
}
