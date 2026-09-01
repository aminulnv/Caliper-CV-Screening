import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme } from '@/contexts/ThemeContext'
import type { ThemePreference } from '@/lib/theme'
import { AnimatedLucide } from '@/components/AnimatedLucide'

const CYCLE: readonly ThemePreference[] = ['light', 'dark', 'system']

const LABELS: Record<ThemePreference, string> = {
  light: 'Light',
  dark: 'Dark',
  system: 'System',
}

type ThemeToggleProps = {
  className?: string
  /** Use page-header colours instead of sidebar tool styling. */
  variant?: 'header' | 'shell'
}

/** Compact theme control. Cycles light → dark → system. */
export function ThemeToggle({ className = '', variant = 'header' }: ThemeToggleProps) {
  const { preference, theme, setPreference } = useTheme()

  const next = CYCLE[(CYCLE.indexOf(preference) + 1) % CYCLE.length]
  const Icon = preference === 'system' ? Monitor : theme === 'dark' ? Moon : Sun
  const motionKey = preference === 'system' ? 'sliders' : theme === 'dark' ? 'sparkle' : 'sparkle'

  return (
    <button
      type="button"
      className={[
        variant === 'header' ? 'shell-theme-toggle' : 'shell-icon-btn',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label={`Theme: ${LABELS[preference]}. Switch to ${LABELS[next]}.`}
      title={`Theme: ${LABELS[preference]}`}
      onClick={(e) => setPreference(next, { x: e.clientX, y: e.clientY })}
    >
      <AnimatedLucide icon={Icon} motionKey={motionKey} size={14} strokeWidth={1.5} />
    </button>
  )
}
