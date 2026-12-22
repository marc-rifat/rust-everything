import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FeatureFlagsService } from '../../core/feature-flags.service';
import { ThemeService } from '../../core/theme.service';
import { Icon } from '../../shared/icons';

@Component({
  selector: 'app-settings-page',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon],
  template: `
    <div class="page">
      <header class="page-header">
        <div>
          <h1>Settings</h1>
          <div class="sub">Categories, labels, and how the app looks</div>
        </div>
        <button class="btn btn-ghost" (click)="theme.toggle()">
          <app-icon [name]="theme.theme() === 'dark' ? 'sun' : 'moon'" [size]="16" />
          {{ theme.theme() === 'dark' ? 'Light theme' : 'Dark theme' }}
        </button>
      </header>

      <nav class="tabs">
        <a routerLink="categories" routerLinkActive="active">Categories</a>
        <a routerLink="labels" routerLinkActive="active">Labels</a>
        <a routerLink="currencies" routerLinkActive="active">Currencies</a>
        @if (features.activityLog()) {
          <a routerLink="activity" routerLinkActive="active">Activity</a>
        }
        <a routerLink="account" routerLinkActive="active">Account</a>
      </nav>

      <router-outlet />
    </div>
  `,
  styles: `
    .tabs {
      display: flex;
      gap: 4px;
      border-bottom: 1px solid var(--line);
      /* Narrow viewports: scroll the tab bar rather than forcing the page wider. */
      overflow-x: auto;
      scrollbar-width: none;

      &::-webkit-scrollbar { display: none; }

      a {
        padding: 9px 16px;
        font-size: 14px;
        font-weight: 500;
        white-space: nowrap;
        color: var(--ink-2);
        border-bottom: 2px solid transparent;
        margin-bottom: -1px;
        transition: color 0.2s var(--ease), border-color 0.2s var(--ease);

        &:hover { color: var(--ink); }

        &.active {
          color: var(--accent-ink);
          font-weight: 600;
          border-bottom-color: var(--accent);
        }
      }
    }

    @media (pointer: coarse), (max-width: 860px) {
      .tabs a {
        display: inline-flex;
        align-items: center;
        min-height: 44px;
      }
    }
  `,
})
export class SettingsPage {
  protected readonly theme = inject(ThemeService);
  protected readonly features = inject(FeatureFlagsService);
}
