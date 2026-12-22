import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE, AppConfig, FeatureFlag } from './models';

/**
 * Client-side view of the server feature flags (GET /api/config), loaded once at
 * startup via an app initializer. Flags default to enabled so a transient config
 * failure degrades open — it never hides a feature the server still allows.
 * The server remains the real gate; these flags only decide what UI to show.
 */
@Injectable({ providedIn: 'root' })
export class FeatureFlagsService {
  private readonly http = inject(HttpClient);

  private readonly accountDeletionSignal = signal(true);
  readonly accountDeletion = this.accountDeletionSignal.asReadonly();

  private readonly savingsHistoryResetSignal = signal(true);
  readonly savingsHistoryReset = this.savingsHistoryResetSignal.asReadonly();

  private readonly accountSignupSignal = signal(true);
  readonly accountSignup = this.accountSignupSignal.asReadonly();

  private readonly activityLogSignal = signal(true);
  readonly activityLog = this.activityLogSignal.asReadonly();

  private readonly passwordChangeSignal = signal(true);
  readonly passwordChange = this.passwordChangeSignal.asReadonly();

  async load(): Promise<void> {
    try {
      const config = await firstValueFrom(this.http.get<AppConfig>(`${API_BASE}/config`));
      this.accountDeletionSignal.set(config.accountDeletion);
      this.savingsHistoryResetSignal.set(config.savingsHistoryReset);
      this.accountSignupSignal.set(config.accountSignup);
      this.activityLogSignal.set(config.activityLog);
      this.passwordChangeSignal.set(config.passwordChange);
    } catch {
      // Keep the enabled defaults; the server still enforces the real gate.
    }
  }

  listFlags(): Promise<FeatureFlag[]> {
    return firstValueFrom(this.http.get<FeatureFlag[]>(`${API_BASE}/config/flags`));
  }

  async setFlag(name: string, enabled: boolean): Promise<FeatureFlag> {
    const flag = await firstValueFrom(
      this.http.put<FeatureFlag>(`${API_BASE}/config/flags/${name}`, { enabled }),
    );
    // Keep the startup signals in step so the rest of the SPA reacts without a reload.
    if (flag.name === 'account-deletion') {
      this.accountDeletionSignal.set(flag.enabled);
    } else if (flag.name === 'savings-history-reset') {
      this.savingsHistoryResetSignal.set(flag.enabled);
    } else if (flag.name === 'account-signup') {
      this.accountSignupSignal.set(flag.enabled);
    } else if (flag.name === 'activity-log') {
      this.activityLogSignal.set(flag.enabled);
    } else if (flag.name === 'password-change') {
      this.passwordChangeSignal.set(flag.enabled);
    }
    return flag;
  }
}
