import fs from 'node:fs';
import path from 'node:path';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ThemeProvider, useTheme } from '../../src/context/ThemeContext.jsx';

const wrapper = ({ children }) => <ThemeProvider>{children}</ThemeProvider>;

describe('ThemeContext (unit)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.classList.remove('dark');
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.classList.remove('dark');
  });

  it('defaults to light, toggles cleanly to dark and back, and syncs document attributes', () => {
    const { result } = renderHook(() => useTheme(), { wrapper });

    expect(result.current.theme).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    act(() => {
      result.current.toggleTheme();
    });

    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('smartstock_theme')).toBe('dark');

    act(() => {
      result.current.toggleTheme();
    });

    expect(result.current.theme).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('smartstock_theme')).toBe('light');
  });

  it('ignores invalid persisted localStorage theme values safely', () => {
    localStorage.setItem('smartstock_theme', '<script>alert(1)</script>');
    const { result } = renderHook(() => useTheme(), { wrapper });
    expect(result.current.theme).toBe('light');
  });

  it('syncs theme across browser tabs via window storage events', () => {
    const { result } = renderHook(() => useTheme(), { wrapper });
    expect(result.current.theme).toBe('light');

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'smartstock_theme',
          newValue: 'dark',
        })
      );
    });

    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'smartstock_theme',
          newValue: 'invalid-value',
        })
      );
    });

    expect(result.current.theme).toBe('light');
  });

  it('applies dark theme before React mounts via external public/theme-init.js', () => {
    localStorage.setItem('smartstock_theme', 'dark');
    const script = fs.readFileSync(path.resolve('public/theme-init.js'), 'utf8');
    new Function(script)();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});
