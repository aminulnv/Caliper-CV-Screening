import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  applyTheme,
  readThemePreference,
  resolveTheme,
  watchSystemTheme,
  writeThemePreference,
  type ResolvedTheme,
  type ThemePreference,
} from '@/lib/theme'

export interface ThemeContextValue {
  /** What the user picked, which may be 'system'. */
  preference: ThemePreference
  /** The theme actually on screen, once 'system' is resolved. */
  theme: ResolvedTheme
  setPreference: (preference: ThemePreference) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(readThemePreference)
  const [theme, setTheme] = useState<ResolvedTheme>(() => resolveTheme(readThemePreference()))

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next)
    setTheme(writeThemePreference(next))
  }, [])

  // index.html applies the theme before first paint; re-apply here so the DOM
  // and React state cannot drift if storage changed in the meantime.
  useEffect(() => {
    setTheme(applyTheme(preference))
  }, [preference])

  // Follow the OS only while the user has asked us to.
  useEffect(() => {
    if (preference !== 'system') return undefined
    return watchSystemTheme(() => setTheme(applyTheme('system')))
  }, [preference])

  const value = useMemo<ThemeContextValue>(
    () => ({ preference, theme, setPreference }),
    [preference, theme, setPreference],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider')
  return ctx
}
