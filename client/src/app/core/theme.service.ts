import { Injectable, effect, signal } from '@angular/core';

export type Theme = 'light' | 'dark';

const THEME_KEY = 'pf.theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly themeSignal = signal<Theme>(initialTheme());
  readonly theme = this.themeSignal.asReadonly();

  constructor() {
    effect(() => {
      document.documentElement.dataset['theme'] = this.themeSignal();
    });
  }

  toggle(): void {
    const next: Theme = this.themeSignal() === 'light' ? 'dark' : 'light';
    this.themeSignal.set(next);
    localStorage.setItem(THEME_KEY, next);
  }
}

function initialTheme(): Theme {
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === 'light' || stored === 'dark') {
    return stored;
  }
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}
