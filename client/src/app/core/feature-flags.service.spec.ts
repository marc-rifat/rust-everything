import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FeatureFlagsService } from './feature-flags.service';
import { API_BASE } from './models';

describe('FeatureFlagsService', () => {
  let service: FeatureFlagsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FeatureFlagsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('defaults to enabled before loading', () => {
    expect(service.accountDeletion()).toBe(true);
    expect(service.savingsHistoryReset()).toBe(true);
    expect(service.accountSignup()).toBe(true);
    expect(service.activityLog()).toBe(true);
    expect(service.passwordChange()).toBe(true);
  });

  it('reflects the flags returned by /api/config', async () => {
    const pending = service.load();
    http.expectOne(`${API_BASE}/config`).flush({
      accountDeletion: false,
      savingsHistoryReset: false,
      accountSignup: false,
      activityLog: false,
      passwordChange: false,
    });
    await pending;
    expect(service.accountDeletion()).toBe(false);
    expect(service.savingsHistoryReset()).toBe(false);
    expect(service.accountSignup()).toBe(false);
    expect(service.activityLog()).toBe(false);
    expect(service.passwordChange()).toBe(false);
  });

  it('degrades open when the config request fails', async () => {
    const pending = service.load();
    http.expectOne(`${API_BASE}/config`).error(new ProgressEvent('network error'));
    await pending;
    expect(service.accountDeletion()).toBe(true);
    expect(service.savingsHistoryReset()).toBe(true);
    expect(service.accountSignup()).toBe(true);
    expect(service.activityLog()).toBe(true);
    expect(service.passwordChange()).toBe(true);
  });

  it('lists the flags from /api/config/flags', async () => {
    const pending = service.listFlags();
    http.expectOne(`${API_BASE}/config/flags`).flush([
      { name: 'account-deletion', enabled: true },
      { name: 'savings-history-reset', enabled: false },
    ]);
    expect(await pending).toEqual([
      { name: 'account-deletion', enabled: true },
      { name: 'savings-history-reset', enabled: false },
    ]);
  });

  it('setFlag PUTs the new state and returns the updated flag', async () => {
    const pending = service.setFlag('account-deletion', false);
    const req = http.expectOne(`${API_BASE}/config/flags/account-deletion`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ enabled: false });
    req.flush({ name: 'account-deletion', enabled: false });
    expect(await pending).toEqual({ name: 'account-deletion', enabled: false });
  });

  it('setFlag updates the matching in-app signal', async () => {
    const deletion = service.setFlag('account-deletion', false);
    http.expectOne(`${API_BASE}/config/flags/account-deletion`).flush({
      name: 'account-deletion',
      enabled: false,
    });
    await deletion;
    expect(service.accountDeletion()).toBe(false);
    expect(service.savingsHistoryReset()).toBe(true);

    const reset = service.setFlag('savings-history-reset', false);
    http.expectOne(`${API_BASE}/config/flags/savings-history-reset`).flush({
      name: 'savings-history-reset',
      enabled: false,
    });
    await reset;
    expect(service.savingsHistoryReset()).toBe(false);

    const signup = service.setFlag('account-signup', false);
    http.expectOne(`${API_BASE}/config/flags/account-signup`).flush({
      name: 'account-signup',
      enabled: false,
    });
    await signup;
    expect(service.accountSignup()).toBe(false);

    const activity = service.setFlag('activity-log', false);
    http.expectOne(`${API_BASE}/config/flags/activity-log`).flush({
      name: 'activity-log',
      enabled: false,
    });
    await activity;
    expect(service.activityLog()).toBe(false);

    const password = service.setFlag('password-change', false);
    http.expectOne(`${API_BASE}/config/flags/password-change`).flush({
      name: 'password-change',
      enabled: false,
    });
    await password;
    expect(service.passwordChange()).toBe(false);
  });
});
