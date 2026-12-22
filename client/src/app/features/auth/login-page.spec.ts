import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { FeatureFlagsService } from '../../core/feature-flags.service';
import { LoginPage } from './login-page';

describe('LoginPage', () => {
  function build(scheduledForDeletion: boolean): LoginPage {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { consumeScheduledForDeletion: () => scheduledForDeletion },
        },
        { provide: FeatureFlagsService, useValue: { accountSignup: () => true } },
      ],
    });
    return TestBed.runInInjectionContext(() => new LoginPage());
  }

  it('shows the scheduled-deletion notice once after a deletion', () => {
    expect(build(true).scheduledForDeletion).toBe(true);
  });

  it('does not show the scheduled-deletion notice on an ordinary visit', () => {
    expect(build(false).scheduledForDeletion).toBe(false);
  });
});
