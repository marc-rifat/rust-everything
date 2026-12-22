import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { apiErrorMessage, authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import { API_BASE } from './models';

/** Componentless stub so the 401 redirect to /login resolves inside tests. */
const TEST_ROUTES = [{ path: 'login', children: [] }];

describe('authInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter(TEST_ROUTES),
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    controller.verify();
    localStorage.clear();
  });

  it('adds the bearer token when a session exists', () => {
    localStorage.setItem('pf.token', 'tok-abc');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter(TEST_ROUTES),
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);

    http.get(`${API_BASE}/accounts`).subscribe();
    const request = controller.expectOne(`${API_BASE}/accounts`);
    expect(request.request.headers.get('Authorization')).toBe('Bearer tok-abc');
    request.flush([]);
  });

  it('sends no Authorization header without a session', () => {
    http.get(`${API_BASE}/accounts`).subscribe({ error: () => undefined });
    const request = controller.expectOne(`${API_BASE}/accounts`);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush([]);
  });

  it('clears the session on a 401 from a protected endpoint', () => {
    const auth = TestBed.inject(AuthService);
    http.get(`${API_BASE}/accounts`).subscribe({ error: () => undefined });
    controller
      .expectOne(`${API_BASE}/accounts`)
      .flush({ detail: 'expired' }, { status: 401, statusText: 'Unauthorized' });

    expect(auth.isAuthenticated()).toBe(false);
  });
});

describe('apiErrorMessage', () => {
  it('prefers field validation errors', () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: { detail: 'Validation failed', errors: { amount: 'must be greater than 0' } },
    });
    expect(apiErrorMessage(error, 'fallback')).toBe('amount: must be greater than 0');
  });

  it('falls back to the problem detail', () => {
    const error = new HttpErrorResponse({ status: 409, error: { detail: 'Account has transactions' } });
    expect(apiErrorMessage(error, 'fallback')).toBe('Account has transactions');
  });

  it('reports unreachable server for status 0', () => {
    const error = new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') });
    expect(apiErrorMessage(error, 'fallback')).toContain('Cannot reach the server');
  });

  it('uses the fallback for unknown errors', () => {
    expect(apiErrorMessage(new Error('boom'), 'fallback')).toBe('fallback');
  });
});
