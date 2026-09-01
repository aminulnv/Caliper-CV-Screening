import type { ResolvedTheme } from '@/lib/theme'

const THEME_BG: Record<ResolvedTheme, string> = {
  light: '#f7f8fa',
  dark: '#10121b',
}

export type ThemeWaveOrigin = { x: number; y: number }

type ViewTransitionDoc = Document & {
  startViewTransition?: (update: () => void) => { finished: Promise<void> }
}

/**
 * Plays a circular wave wipe when the resolved theme changes.
 * Uses the View Transitions API when available; otherwise a fixed overlay.
 */
export function withThemeWave(
  nextTheme: ResolvedTheme,
  apply: () => void,
  origin?: ThemeWaveOrigin | null,
): void {
  if (typeof window === 'undefined') {
    apply()
    return
  }

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    apply()
    return
  }

  const x = origin?.x ?? window.innerWidth * 0.5
  const y = origin?.y ?? window.innerHeight * 0.5
  const root = document.documentElement
  root.style.setProperty('--theme-wave-x', `${x}px`)
  root.style.setProperty('--theme-wave-y', `${y}px`)
  root.dataset.themeWave = nextTheme

  const cleanup = () => {
    delete root.dataset.themeWave
    root.style.removeProperty('--theme-wave-x')
    root.style.removeProperty('--theme-wave-y')
  }

  spawnWaveRipple(nextTheme, x, y)

  const doc = document as ViewTransitionDoc
  if (typeof doc.startViewTransition === 'function') {
    const transition = doc.startViewTransition(() => {
      apply()
    })
    void transition.finished.finally(cleanup)
    return
  }

  runOverlayWave(nextTheme, x, y, apply, cleanup)
}

function spawnWaveRipple(nextTheme: ResolvedTheme, x: number, y: number) {
  const el = document.createElement('div')
  el.className = `theme-wave-ripple theme-wave-ripple--${nextTheme}`
  el.style.setProperty('--theme-wave-x', `${x}px`)
  el.style.setProperty('--theme-wave-y', `${y}px`)
  el.setAttribute('aria-hidden', 'true')
  el.innerHTML = `
    <svg class="theme-wave-ripple__svg" viewBox="0 0 100 100" preserveAspectRatio="none">
      <circle class="theme-wave-ripple__ring" cx="50" cy="50" r="48" fill="none" />
      <path
        class="theme-wave-ripple__crest"
        d="M2 50 Q18 38 34 50 T66 50 T98 50"
        fill="none"
      />
    </svg>
  `
  document.body.appendChild(el)
  el.addEventListener(
    'animationend',
    () => {
      el.remove()
    },
    { once: true },
  )
}

function runOverlayWave(
  nextTheme: ResolvedTheme,
  x: number,
  y: number,
  apply: () => void,
  cleanup: () => void,
) {
  const overlay = document.createElement('div')
  overlay.className = `theme-wave-overlay theme-wave-overlay--${nextTheme}`
  overlay.style.setProperty('--theme-wave-x', `${x}px`)
  overlay.style.setProperty('--theme-wave-y', `${y}px`)
  overlay.style.setProperty('--theme-wave-color', THEME_BG[nextTheme])
  overlay.setAttribute('aria-hidden', 'true')
  document.body.appendChild(overlay)

  // Start collapsed, then expand.
  requestAnimationFrame(() => {
    overlay.classList.add('theme-wave-overlay--run')
  })

  let applied = false
  const doApply = () => {
    if (applied) return
    applied = true
    apply()
  }

  // Apply once the wave largely covers the viewport so the cutover is hidden.
  const applyTimer = window.setTimeout(doApply, 320)

  const finish = () => {
    window.clearTimeout(applyTimer)
    doApply()
    overlay.remove()
    cleanup()
  }

  overlay.addEventListener('animationend', finish, { once: true })
  window.setTimeout(finish, 900)
}
