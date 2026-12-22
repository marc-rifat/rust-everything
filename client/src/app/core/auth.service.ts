import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { API_BASE, AuthResponse, User } from './models';

const TOKEN_KEY = 'pf.token';
const USER_KEY = 'pf.user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly tokenSignal = signal<string | null>(localStorage.getItem(TOKEN_KEY));
  private readonly userSignal = signal<User | null>(readStoredUser());

  /** One-time flag: a login just revived a soft-deleted account. Not persisted. */
  private readonly accountRestoredSignal = signal(false);
  /** One-time flag consumed by the login page after a scheduled deletion. */
  private scheduledForDeletion = false;

  readonly user = this.userSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.tokenSignal() !== null);
  readonly accountRestored = this.accountRestoredSignal.asReadonly();

  get token(): string | null {
    return this.tokenSignal();
  }

  async login(email: string, password: string): Promise<void> {
    const response = await firstValueFrom(
      this.http.post<AuthResponse>(`${API_BASE}/auth/login`, { email, password }),
    );
    this.storeSession(response);
    if (response.restored) {
      this.accountRestoredSignal.set(true);
    }
  }

  dismissAccountRestored(): void {
    this.accountRestoredSignal.set(false);
  }

  /** Reads and clears the pending scheduled-deletion notice for the login page. */
  consumeScheduledForDeletion(): boolean {
    const pending = this.scheduledForDeletion;
    this.scheduledForDeletion = false;
    return pending;
  }

  async signup(email: string, password: string, displayName: string): Promise<void> {
    const response = await firstValueFrom(
      this.http.post<AuthResponse>(`${API_BASE}/auth/signup`, { email, password, displayName }),
    );
    this.storeSession(response);
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await firstValueFrom(
      this.http.post<void>(`${API_BASE}/auth/change-password`, { currentPassword, newPassword }),
    );
  }

  async deleteAccount(password: string): Promise<void> {
    await firstValueFrom(this.http.post<void>(`${API_BASE}/auth/delete-account`, { password }));
    this.clearSession();
    this.scheduledForDeletion = true;
    this.router.navigateByUrl('/login');
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.http.post<void>(`${API_BASE}/auth/logout`, {}));
    } finally {
      this.clearSession();
      this.router.navigateByUrl('/login');
    }
  }

  clearSession(): void {
    this.tokenSignal.set(null);
    this.userSignal.set(null);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  private storeSession(response: AuthResponse): void {
    this.tokenSignal.set(response.token);
    this.userSignal.set(response.user);
    localStorage.setItem(TOKEN_KEY, response.token);
    localStorage.setItem(USER_KEY, JSON.stringify(response.user));
  }
}

function readStoredUser(): User | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}
