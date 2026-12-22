import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
import { API_BASE } from './models';

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: '**', children: [] }]),
      ],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('starts unauthenticated when nothing is stored', () => {
    expect(service.isAuthenticated()).toBe(false);
    expect(service.user()).toBeNull();
  });

  it('stores the session after login', async () => {
    const pending = service.login('demo@example.com', 'secret1234');
    const request = http.expectOne(`${API_BASE}/auth/login`);
    expect(request.request.method).toBe('POST');
    request.flush({ token: 'tok-123', user: { id: 1, email: 'demo@example.com', displayName: 'Demo' } });
    await pending;

    expect(service.isAuthenticated()).toBe(true);
    expect(service.token).toBe('tok-123');
    expect(service.user()?.displayName).toBe('Demo');
    expect(localStorage.getItem('pf.token')).toBe('tok-123');
  });

  it('stores the session after signup', async () => {
    const pending = service.signup('new@test.dev', 'password123', 'New User');
    const request = http.expectOne(`${API_BASE}/auth/signup`);
    expect(request.request.body).toEqual({
      email: 'new@test.dev',
      password: 'password123',
      displayName: 'New User',
    });
    request.flush({ token: 'tok-9', user: { id: 2, email: 'new@test.dev', displayName: 'New User' } });
    await pending;

    expect(service.isAuthenticated()).toBe(true);
  });

  it('clearSession wipes memory and storage', async () => {
    const pending = service.login('demo@example.com', 'secret1234');
    http.expectOne(`${API_BASE}/auth/login`).flush({
      token: 'tok-123',
      user: { id: 1, email: 'demo@example.com', displayName: 'Demo' },
    });
    await pending;

    service.clearSession();

    expect(service.isAuthenticated()).toBe(false);
    expect(service.user()).toBeNull();
    expect(localStorage.getItem('pf.token')).toBeNull();
    expect(localStorage.getItem('pf.user')).toBeNull();
  });

  it('flags an account as restored when login reports restored', async () => {
    const pending = service.login('demo@example.com', 'secret1234');
    http.expectOne(`${API_BASE}/auth/login`).flush({
      token: 'tok-123',
      user: { id: 1, email: 'demo@example.com', displayName: 'Demo' },
      restored: true,
    });
    await pending;

    expect(service.accountRestored()).toBe(true);
    service.dismissAccountRestored();
    expect(service.accountRestored()).toBe(false);
  });

  it('does not flag a normal login as restored', async () => {
    const pending = service.login('demo@example.com', 'secret1234');
    http.expectOne(`${API_BASE}/auth/login`).flush({
      token: 'tok-123',
      user: { id: 1, email: 'demo@example.com', displayName: 'Demo' },
      restored: false,
    });
    await pending;

    expect(service.accountRestored()).toBe(false);
  });

  it('marks the account scheduled for deletion for a single login-page visit', async () => {
    const pending = service.deleteAccount('mypassword');
    http.expectOne(`${API_BASE}/auth/delete-account`).flush(null, { status: 204, statusText: 'No Content' });
    await pending;

    expect(service.isAuthenticated()).toBe(false);
    expect(service.consumeScheduledForDeletion()).toBe(true);
    expect(service.consumeScheduledForDeletion()).toBe(false);
  });

  it('restores the session from localStorage', () => {
    localStorage.setItem('pf.token', 'stored-token');
    localStorage.setItem('pf.user', JSON.stringify({ id: 3, email: 'a@b.c', displayName: 'Stored' }));

    // A fresh injector re-runs the service constructor against storage.
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const restored = TestBed.inject(AuthService);

    expect(restored.isAuthenticated()).toBe(true);
    expect(restored.user()?.displayName).toBe('Stored');
  });
});
