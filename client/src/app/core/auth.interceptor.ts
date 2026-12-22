import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/** Attaches the bearer token and redirects to /login when a session expires. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  const token = auth.token;
  const authorized = token
    ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : request;

  return next(authorized).pipe(
    catchError((error: unknown) => {
      const isAuthCall = request.url.includes('/auth/login') || request.url.includes('/auth/signup');
      if (error instanceof HttpErrorResponse && error.status === 401 && !isAuthCall) {
        auth.clearSession();
        router.navigateByUrl('/login');
      }
      return throwError(() => error);
    }),
  );
};

/** Extracts a human-readable message from a server problem response. */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'Cannot reach the server. Is it running?';
    }
    const problem = error.error as { detail?: string; errors?: Record<string, string> } | null;
    if (problem?.errors && Object.keys(problem.errors).length > 0) {
      const [field, message] = Object.entries(problem.errors)[0];
      return `${field}: ${message}`;
    }
    if (problem?.detail) {
      return problem.detail;
    }
  }
  return fallback;
}
