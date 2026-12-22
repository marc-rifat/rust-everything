import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../core/auth.interceptor';
import { AuthService } from '../../core/auth.service';
import { FeatureFlagsService } from '../../core/feature-flags.service';

@Component({
  selector: 'app-signup-page',
  imports: [FormsModule, RouterLink],
  templateUrl: './signup-page.html',
  styleUrl: './auth-layout.scss',
})
export class SignupPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly features = inject(FeatureFlagsService);

  displayName = '';
  email = '';
  password = '';
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  get valid(): boolean {
    return this.displayName.trim().length > 0 && this.email.trim().length > 3 && this.password.length >= 8;
  }

  async submit(): Promise<void> {
    if (this.busy() || !this.valid) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.signup(this.email.trim(), this.password, this.displayName.trim());
      this.router.navigateByUrl('/');
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'Sign-up failed. Please try again.'));
    } finally {
      this.busy.set(false);
    }
  }
}
