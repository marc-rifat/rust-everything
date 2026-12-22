import { Component, computed, inject, signal } from '@angular/core';
import { apiErrorMessage } from '../../core/auth.interceptor';
import { FeatureFlagsService } from '../../core/feature-flags.service';
import { FeatureFlag } from '../../core/models';
import { Icon } from '../../shared/icons';

/** Copy for the flags the app ships with; unknown names fall back to the humanised title. */
const FLAG_COPY: Record<string, { blurb: string; gates: string }> = {
  'account-deletion': {
    blurb:
      'Self-service account deletion from Settings. Off hides the card and the API refuses the call.',
    gates: 'POST /api/auth/delete-account',
  },
  'savings-history-reset': {
    blurb:
      "Restarting the savings chart from today's total. Off hides the card and the API refuses the call.",
    gates: 'POST /api/dashboard/savings-history/reset',
  },
  'account-signup': {
    blurb:
      'Creating new accounts from the sign-up page. Off hides the link and the API refuses registrations.',
    gates: 'POST /api/auth/signup',
  },
  'activity-log': {
    blurb:
      'The audit trail under Settings. Off hides the Activity tab and the API refuses the feed.',
    gates: 'GET /api/activity',
  },
  'password-change': {
    blurb:
      'Changing the password from Settings. Off hides the card and the API refuses the call.',
    gates: 'POST /api/auth/change-password',
  },
};

@Component({
  selector: 'app-feature-flags-page',
  imports: [Icon],
  templateUrl: './feature-flags-page.html',
  styleUrl: './feature-flags-page.scss',
})
export class FeatureFlagsPage {
  private readonly features = inject(FeatureFlagsService);

  readonly flags = signal<FeatureFlag[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly saving = signal<string | null>(null);

  readonly activeCount = computed(() => this.flags().filter((flag) => flag.enabled).length);

  constructor() {
    this.load();
  }

  /** "account-deletion" → "Account deletion". */
  title(name: string): string {
    const text = name.replace(/-/g, ' ');
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  blurb(name: string): string {
    return FLAG_COPY[name]?.blurb ?? this.title(name);
  }

  gates(name: string): string | null {
    return FLAG_COPY[name]?.gates ?? null;
  }

  async toggle(flag: FeatureFlag): Promise<void> {
    if (this.saving()) {
      return;
    }
    this.saving.set(flag.name);
    this.error.set(null);
    try {
      const updated = await this.features.setFlag(flag.name, !flag.enabled);
      this.flags.update((flags) => flags.map((f) => (f.name === updated.name ? updated : f)));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Could not update the flag.'));
    } finally {
      this.saving.set(null);
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.flags.set(await this.features.listFlags());
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Could not load feature flags.'));
    } finally {
      this.loading.set(false);
    }
  }
}
