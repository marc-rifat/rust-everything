import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { Icon } from '../../shared/icons';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon],
  template: `
    <div class="shell">
      <aside class="side">
        <a class="brand" routerLink="/" aria-label="Ledgerline">
          <span class="brand-mark"></span>
          <span class="brand-name">Ledgerline</span>
        </a>

        <nav class="nav">
          <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }" aria-label="Dashboard">
            <app-icon name="grid" /><span>Dashboard</span>
          </a>
          <a routerLink="/income" routerLinkActive="active" aria-label="Income">
            <app-icon name="trend-up" /><span>Income</span>
          </a>
          <a routerLink="/expenses" routerLinkActive="active" aria-label="Expenses">
            <app-icon name="trend-down" /><span>Expenses</span>
          </a>
          <a routerLink="/accounts" routerLinkActive="active" aria-label="Accounts">
            <app-icon name="wallet" /><span>Accounts</span>
          </a>
          <a routerLink="/target" routerLinkActive="active" aria-label="Targets">
            <app-icon name="target" /><span>Targets</span>
          </a>
          <a routerLink="/settings" routerLinkActive="active" aria-label="Settings">
            <app-icon name="gear" /><span>Settings</span>
          </a>
        </nav>

        <div class="user">
          <span class="avatar">{{ initials }}</span>
          @if (confirmingLogout()) {
            <span class="user-name logout-warn">Sign out?</span>
            <button class="btn-icon" (click)="auth.logout()" title="Confirm sign out" aria-label="Confirm sign out">
              <app-icon name="check" [size]="16" />
            </button>
            <button class="btn-icon" (click)="confirmingLogout.set(false)" title="Cancel" aria-label="Cancel sign out">
              <app-icon name="close" [size]="16" />
            </button>
          } @else {
            <span class="user-name">{{ auth.user()?.displayName }}</span>
            <button class="btn-icon" (click)="confirmingLogout.set(true)" title="Sign out" aria-label="Sign out">
              <app-icon name="logout" />
            </button>
          }
        </div>
      </aside>

      <main class="main">
        @if (auth.accountRestored()) {
          <div class="restored-notice" role="status">
            <span>Your account was scheduled for deletion and has been restored.</span>
            <button class="btn-icon" (click)="auth.dismissAccountRestored()" title="Dismiss" aria-label="Dismiss">
              <app-icon name="close" [size]="16" />
            </button>
          </div>
        }
        <router-outlet />
      </main>
    </div>
  `,
  styles: `
    .shell {
      display: grid;
      grid-template-columns: 232px minmax(0, 1fr);
      min-height: 100dvh;
    }

    .side {
      display: flex;
      flex-direction: column;
      gap: 28px;
      padding: 26px 18px;
      border-right: 1px solid var(--line);
      background: var(--surface);
      position: sticky;
      top: 0;
      height: 100dvh;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 0 10px;
      color: var(--ink);
    }

    .brand-mark {
      width: 22px;
      height: 22px;
      border-radius: 7px;
      background:
        linear-gradient(135deg, var(--accent) 0%, var(--accent) 55%, transparent 55%),
        linear-gradient(315deg, var(--accent-soft) 0%, var(--accent-soft) 40%, transparent 40%),
        var(--surface-2);
      border: 1px solid var(--line-strong);
    }

    .brand-name {
      font-weight: 700;
      font-size: 17px;
      letter-spacing: -0.02em;
    }

    .nav {
      display: flex;
      flex-direction: column;
      gap: 2px;
      flex: 1;

      a {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px 12px;
        border-radius: var(--radius-sm);
        color: var(--ink-2);
        font-weight: 500;
        font-size: 14px;
        transition: background 0.2s var(--ease), color 0.2s var(--ease);

        &:hover { background: var(--surface-2); color: var(--ink); }
        &.active { background: var(--accent-soft); color: var(--accent-ink); font-weight: 600; }
      }
    }

    .user {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 2px 0;
      border-top: 1px solid var(--line);

      .btn-icon { padding: 6px; flex: none; }
    }

    .avatar {
      width: 30px;
      height: 30px;
      border-radius: 999px;
      background: var(--accent);
      color: #fdfdfb;
      display: grid;
      place-items: center;
      font-size: 12px;
      font-weight: 700;
      flex: none;
    }

    .user-name {
      flex: 1;
      font-size: 13px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .logout-warn { color: var(--negative); }

    .main {
      padding: 30px clamp(18px, 4vw, 44px);
      max-width: 1240px;
      width: 100%;
      margin: 0 auto;
    }

    .restored-notice {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 20px;
      padding: 12px 16px;
      border-radius: var(--radius-md);
      background: var(--accent-soft);
      color: var(--accent-ink);
      font-size: 14px;
      font-weight: 500;

      span { flex: 1; }
      .btn-icon { padding: 4px; flex: none; }
    }

    @media (pointer: coarse) {
      .nav a { min-height: 44px; }
      .brand { min-height: 44px; }
    }

    @media (max-width: 860px) {
      /* minmax(0, …) lets the content column shrink below its min-content width
         (long names, the tab bar) instead of overflowing the viewport. */
      .shell {
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: auto 1fr;
      }

      .side {
        position: sticky;
        top: 0;
        z-index: 10;
        height: auto;
        flex-direction: row;
        align-items: center;
        padding: max(8px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) 8px max(14px, env(safe-area-inset-left));
        gap: 14px;
        border-right: none;
        border-bottom: 1px solid var(--line);
      }

      .brand { padding: 0; min-width: 44px; min-height: 44px; justify-content: center; }
      .brand-name { display: none; }

      .nav {
        flex-direction: row;
        overflow-x: auto;
        gap: 4px;

        a {
          flex-direction: column;
          justify-content: center;
          gap: 3px;
          min-width: 64px;
          min-height: 52px;
          padding: 6px 8px;
          font-size: 11px;
          white-space: nowrap;
        }
      }

      .user {
        border-top: none;
        padding: 0;

        .user-name { display: none; }
        .btn-icon { min-width: 44px; min-height: 44px; justify-content: center; align-items: center; }
      }

      .main { padding: 20px max(16px, env(safe-area-inset-right)) 28px max(16px, env(safe-area-inset-left)); }
    }

    @media (max-width: 560px) {
      .side { justify-content: space-between; }
      .brand-name { display: inline; }
      .user .logout-warn { display: inline; }

      .nav {
        position: fixed;
        left: 0;
        right: 0;
        bottom: 0;
        display: grid;
        grid-template-columns: repeat(6, minmax(0, 1fr));
        gap: 0;
        overflow: visible;
        padding: 4px max(4px, env(safe-area-inset-right)) max(4px, env(safe-area-inset-bottom)) max(4px, env(safe-area-inset-left));
        background: var(--surface);
        border-top: 1px solid var(--line);

        a {
          min-width: 0;
          min-height: 54px;
          padding: 6px 2px;
          font-size: 10.5px;

          span { overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
        }
      }

      .main { padding-bottom: calc(88px + env(safe-area-inset-bottom)); }
    }
  `,
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly confirmingLogout = signal(false);

  get initials(): string {
    const name = this.auth.user()?.displayName ?? '';
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('');
  }
}
