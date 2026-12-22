import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { FeatureFlagsService } from '../../core/feature-flags.service';
import { FinanceApiService } from '../../core/finance-api.service';
import { AccountSettingsPage } from './account-settings-page';

describe('AccountSettingsPage', () => {
  let changeCalls: [string, string][];
  let deleteCalls: string[];
  let resetCalls: number;
  let page: AccountSettingsPage;

  beforeEach(() => {
    changeCalls = [];
    deleteCalls = [];
    resetCalls = 0;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: {
            changePassword: (current: string, next: string) => {
              changeCalls.push([current, next]);
              return Promise.resolve();
            },
            deleteAccount: (password: string) => {
              deleteCalls.push(password);
              return Promise.resolve();
            },
          },
        },
        {
          provide: FinanceApiService,
          useValue: {
            resetSavingsHistory: () => {
              resetCalls += 1;
              return of(undefined);
            },
          },
        },
        {
          provide: FeatureFlagsService,
          useValue: { accountDeletion: () => true, savingsHistoryReset: () => true, passwordChange: () => true },
        },
      ],
    });
    page = TestBed.runInInjectionContext(() => new AccountSettingsPage());
  });

  it('requires a current password and 8+ character new password', () => {
    expect(page.passwordFormValid()).toBe(false);
    page.currentPassword = 'oldpass123';
    page.newPassword = 'short';
    expect(page.passwordFormValid()).toBe(false);
    page.newPassword = 'longenough';
    expect(page.passwordFormValid()).toBe(true);
  });

  it('changes the password and clears the form', async () => {
    page.currentPassword = 'oldpass123';
    page.newPassword = 'newpass123';
    await page.changePassword();
    expect(changeCalls).toEqual([['oldpass123', 'newpass123']]);
    expect(page.changed()).toBe(true);
    expect(page.currentPassword).toBe('');
    expect(page.newPassword).toBe('');
  });

  it('deletes only after confirmation with a password', async () => {
    await page.deleteAccount(); // first click only arms the confirmation
    expect(page.confirmingDelete()).toBe(true);
    expect(deleteCalls).toEqual([]);

    await page.deleteAccount(); // no password typed yet
    expect(deleteCalls).toEqual([]);

    page.deletePassword = 'mypassword';
    await page.deleteAccount();
    expect(deleteCalls).toEqual(['mypassword']);
  });

  it('resets savings history only after confirmation', async () => {
    await page.resetSavingsHistory(); // first click only arms the warning
    expect(page.confirmingReset()).toBe(true);
    expect(resetCalls).toBe(0);

    await page.resetSavingsHistory(); // confirms
    expect(resetCalls).toBe(1);
    expect(page.resetDone()).toBe(true);
    expect(page.confirmingReset()).toBe(false);
  });

  it('cancelling the reset disarms without calling the API', () => {
    page.confirmingReset.set(true);
    page.cancelReset();
    expect(page.confirmingReset()).toBe(false);
    expect(resetCalls).toBe(0);
  });
});
