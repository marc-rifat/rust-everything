import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../core/auth.interceptor';
import { AuthService } from '../../core/auth.service';
import { FeatureFlagsService } from '../../core/feature-flags.service';
import { FinanceApiService } from '../../core/finance-api.service';
import { Icon } from '../../shared/icons';

@Component({
  selector: 'app-account-settings-page',
  imports: [FormsModule, Icon],
  templateUrl: './account-settings-page.html',
  styleUrl: './account-settings-page.scss',
})
export class AccountSettingsPage {
  protected readonly auth = inject(AuthService);
  protected readonly features = inject(FeatureFlagsService);
  private readonly api = inject(FinanceApiService);

  currentPassword = '';
  newPassword = '';
  deletePassword = '';

  readonly changing = signal(false);
  readonly changed = signal(false);
  readonly changeError = signal<string | null>(null);

  readonly confirmingDelete = signal(false);
  readonly deleting = signal(false);
  readonly deleteError = signal<string | null>(null);

  readonly confirmingReset = signal(false);
  readonly resetting = signal(false);
  readonly resetDone = signal(false);
  readonly resetError = signal<string | null>(null);

  passwordFormValid(): boolean {
    return this.currentPassword.length > 0 && this.newPassword.length >= 8;
  }

  async changePassword(): Promise<void> {
    if (!this.passwordFormValid() || this.changing()) {
      return;
    }
    this.changing.set(true);
    this.changed.set(false);
    this.changeError.set(null);
    try {
      await this.auth.changePassword(this.currentPassword, this.newPassword);
      this.changed.set(true);
      this.currentPassword = '';
      this.newPassword = '';
    } catch (error: unknown) {
      this.changeError.set(apiErrorMessage(error, 'Could not change the password.'));
    } finally {
      this.changing.set(false);
    }
  }

  async deleteAccount(): Promise<void> {
    if (!this.confirmingDelete()) {
      this.confirmingDelete.set(true);
      return;
    }
    if (this.deletePassword.length === 0 || this.deleting()) {
      return;
    }
    this.deleting.set(true);
    this.deleteError.set(null);
    try {
      await this.auth.deleteAccount(this.deletePassword);
    } catch (error: unknown) {
      this.deleteError.set(apiErrorMessage(error, 'Could not delete the account.'));
      this.deleting.set(false);
    }
  }

  cancelDelete(): void {
    this.confirmingDelete.set(false);
    this.deletePassword = '';
    this.deleteError.set(null);
  }

  async resetSavingsHistory(): Promise<void> {
    if (!this.confirmingReset()) {
      this.confirmingReset.set(true);
      return;
    }
    if (this.resetting()) {
      return;
    }
    this.resetting.set(true);
    this.resetDone.set(false);
    this.resetError.set(null);
    try {
      await firstValueFrom(this.api.resetSavingsHistory());
      this.resetDone.set(true);
      this.confirmingReset.set(false);
    } catch (error: unknown) {
      this.resetError.set(apiErrorMessage(error, 'Could not reset the savings history.'));
    } finally {
      this.resetting.set(false);
    }
  }

  cancelReset(): void {
    this.confirmingReset.set(false);
    this.resetError.set(null);
  }
}
