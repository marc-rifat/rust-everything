import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
  });

  it('applies the theme to the document root', () => {
    const service = TestBed.inject(ThemeService);
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe(service.theme());
  });

  it('toggle flips the theme, persists it, and updates the DOM', () => {
    const service = TestBed.inject(ThemeService);
    TestBed.tick();
    const before = service.theme();
    const after = before === 'light' ? 'dark' : 'light';

    service.toggle();
    TestBed.tick();

    expect(service.theme()).toBe(after);
    expect(localStorage.getItem('pf.theme')).toBe(after);
    expect(document.documentElement.dataset['theme']).toBe(after);
  });

  it('honors a stored preference on startup', () => {
    localStorage.setItem('pf.theme', 'dark');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});

    const service = TestBed.inject(ThemeService);
    expect(service.theme()).toBe('dark');
  });
});
