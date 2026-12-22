import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'signup',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/signup-page').then((m) => m.SignupPage),
  },
  {
    path: 'feature-flags',
    loadComponent: () =>
      import('./features/feature-flags/feature-flags-page').then((m) => m.FeatureFlagsPage),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./features/shell/shell').then((m) => m.Shell),
    children: [
      {
        path: '',
        loadComponent: () => import('./features/dashboard/dashboard-page').then((m) => m.DashboardPage),
      },
      {
        path: 'accounts',
        loadComponent: () => import('./features/accounts/accounts-page').then((m) => m.AccountsPage),
      },
      {
        path: 'target',
        loadComponent: () => import('./features/target/target-page').then((m) => m.TargetPage),
      },
      {
        path: 'settings',
        loadComponent: () => import('./features/settings/settings-page').then((m) => m.SettingsPage),
        children: [
          { path: '', redirectTo: 'categories', pathMatch: 'full' },
          {
            path: 'categories',
            loadComponent: () =>
              import('./features/categories/categories-page').then((m) => m.CategoriesPage),
          },
          {
            path: 'labels',
            loadComponent: () => import('./features/labels/labels-page').then((m) => m.LabelsPage),
          },
          {
            path: 'currencies',
            loadComponent: () =>
              import('./features/currencies/currencies-page').then((m) => m.CurrenciesPage),
          },
          {
            path: 'activity',
            loadComponent: () =>
              import('./features/activity/activity-page').then((m) => m.ActivityPage),
          },
          {
            path: 'account',
            loadComponent: () =>
              import('./features/account-settings/account-settings-page').then(
                (m) => m.AccountSettingsPage,
              ),
          },
        ],
      },
      { path: 'categories', redirectTo: 'settings/categories' },
      { path: 'labels', redirectTo: 'settings/labels' },
      {
        path: 'income',
        data: { type: 'INCOME' },
        loadComponent: () =>
          import('./features/transactions/transactions-page').then((m) => m.TransactionsPage),
      },
      {
        path: 'expenses',
        data: { type: 'EXPENSE' },
        loadComponent: () =>
          import('./features/transactions/transactions-page').then((m) => m.TransactionsPage),
      },
      { path: 'transactions', redirectTo: 'expenses' },
    ],
  },
  { path: '**', redirectTo: '' },
];
