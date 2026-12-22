import { TestBed } from '@angular/core/testing';
import { parseTheme, ThemeStore } from './theme-store';

const KEY = 'cramless.v1.theme';
const colorScheme = () => document.documentElement.style.colorScheme;

describe('ThemeStore', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.style.colorScheme = '';
  });

  it('follows the device until the user chooses', () => {
    const store = TestBed.inject(ThemeStore);

    expect(store.theme()).toBe('system');
    expect(colorScheme()).toBe('');
  });

  it('applies a choice and remembers it after a reload', () => {
    TestBed.inject(ThemeStore).choose('dark');
    expect(colorScheme()).toBe('dark');

    TestBed.resetTestingModule(); // a fresh app on the same storage
    document.documentElement.style.colorScheme = '';
    const store = TestBed.inject(ThemeStore);

    expect(store.isDark()).toBe(true);
    expect(colorScheme()).toBe('dark');
  });

  it('goes back to the device setting', () => {
    const store = TestBed.inject(ThemeStore);
    store.choose('light');
    store.choose('system');

    expect(colorScheme()).toBe('');
  });

  it('ignores a saved value that is not a theme', () => {
    localStorage.setItem(KEY, JSON.stringify('purple'));

    expect(TestBed.inject(ThemeStore).theme()).toBe('system');
  });
});

describe('parseTheme', () => {
  it('accepts only the three choices', () => {
    expect(parseTheme('dark')).toEqual({ ok: true, value: 'dark' });
    expect(parseTheme('Dark').ok).toBe(false);
    expect(parseTheme(null).ok).toBe(false);
  });
});
