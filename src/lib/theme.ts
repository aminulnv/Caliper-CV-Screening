/**
 * Theme preference. The resolved value lands on <html data-theme>, which the
 * colour tokens in caliper/styles/tokens.css key off.
 *
 * NOTE: index.html repeats STORAGE_KEY and DEFAULT_PREFERENCE in a blocking
 * inline script. That duplication is deliberate — the theme has to be on <html>
 * before first paint, which is earlier than any module can run. Change both.
 */

const STORAGE_KEY = 'caliper-theme'
/** Dark was the only theme before this preference existed, so it stays the default. */
const DEFAULT_PREFERENCE: ThemePreference = 'dark'

export type ThemePreference = 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_PREFERENCES: readonly ThemePreference[] = ['light', 'dark']

function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'light' || value === 'dark'
}

export function readThemePreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (isThemePreference(stored)) return stored
  } catch {
    // ignore
  }
  return DEFAULT_PREFERENCE
}

export function resolveTheme(preference: ThemePreference): ResolvedTheme {
  return preference
}

export function applyTheme(preference: ThemePreference): ResolvedTheme {
  const resolved = resolveTheme(preference)
  document.documentElement.dataset.theme = resolved
  return resolved
}

export function writeThemePreference(preference: ThemePreference): ResolvedTheme {
  try {
    localStorage.setItem(STORAGE_KEY, preference)
  } catch {
    // ignore
  }
  return applyTheme(preference)
}
