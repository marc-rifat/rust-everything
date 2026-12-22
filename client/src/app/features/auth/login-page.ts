import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../core/auth.interceptor';
import { AuthService } from '../../core/auth.service';
import { FeatureFlagsService } from '../../core/feature-flags.service';

@Component({
  selector: 'app-login-page',
  imports: [FormsModule, RouterLink],
  templateUrl: './login-page.html',
  styleUrl: './auth-layout.scss',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly features = inject(FeatureFlagsService);

  email = '';
  password = '';
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly scheduledForDeletion = this.auth.consumeScheduledForDeletion();

  async submit(): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.login(this.email.trim(), this.password);
      this.router.navigateByUrl('/');
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'Sign-in failed. Please try again.'));
    } finally {
      this.busy.set(false);
    }
  }
}
