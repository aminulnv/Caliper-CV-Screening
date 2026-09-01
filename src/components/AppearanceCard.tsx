import { Monitor, Moon, Palette, Sun, type LucideIcon } from 'lucide-react'
import { useTheme } from '@/contexts/ThemeContext'
import type { ThemePreference } from '@/lib/theme'

const OPTIONS: readonly { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
]

/** Theme picker. The preference is per-browser, so it is not synced to the workspace. */
export function AppearanceCard() {
  const { preference, theme, setPreference } = useTheme()

  return (
    <section className="card profile-panel appearance-card">
      <div className="card__head">
        <span className="profile-card-heading__icon" aria-hidden>
          <Palette size={18} strokeWidth={1.75} />
        </span>
        <span className="card__title">Appearance</span>
      </div>
      <div className="card__body">
        <p className="appearance-card__intro">Choose How Caliper Looks to You.</p>
        <div className="appearance-card__options" role="radiogroup" aria-label="Colour Theme">
          {OPTIONS.map(({ value, label, icon: OptionIcon }) => {
            const selected = preference === value
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`appearance-option${selected ? ' is-selected' : ''}`}
                onClick={(e) => setPreference(value, { x: e.clientX, y: e.clientY })}
              >
                <OptionIcon size={16} strokeWidth={1.75} aria-hidden />
                <span className="appearance-option__label">{label}</span>
              </button>
            )
          })}
        </div>
        <p className="appearance-card__note muted">
          {preference === 'system'
            ? `Matching Your Device, Which Is Currently ${theme === 'dark' ? 'Dark' : 'Light'}.`
            : `${preference === 'dark' ? 'Dark' : 'Light'} Theme Is Active.`}
        </p>
      </div>
    </section>
  )
}
