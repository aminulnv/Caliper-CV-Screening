import { createContext, useContext, useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import { prefetchJobs } from '@/lib/jobs-cache'
import { useAuth } from '@/contexts/AuthContext'
import {
  useTweaks,
  TweaksPanel,
  TweakSection,
  TweakColor,
  TweakRadio,
} from '@/caliper/tweaks-panel'
import { assets } from '@/config/assets'
import { applyBrandTheme, getDefaultAccentTweaks } from '@/config/brand-theme'
import { applyTableDensity, readTableDensity, writeTableDensity } from '@/lib/table-density'

export type CaliperTweaksState = {
  accent: string
  accentSoft: string
  accentInk: string
  density: string
  scoreStyle: string
  detailLayout: string
}

const brandAccent = getDefaultAccentTweaks(assets.layoutBackgroundValue)

const TWEAK_DEFAULTS: CaliperTweaksState = {
  ...brandAccent,
  density: 'regular',
  scoreStyle: 'stacked',
  detailLayout: 'split',
}

const TweaksContext = createContext<CaliperTweaksState>(TWEAK_DEFAULTS)

export function useCaliperTweaks(): CaliperTweaksState {
  return useContext(TweaksContext)
}

export default function CaliperShellLayout() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS)
  const { user } = useAuth()

  useEffect(() => {
    applyTableDensity(readTableDensity())
  }, [])

  useEffect(() => {
    applyBrandTheme(assets.layoutBackgroundValue)
    // Only publish accents the dev tweaks panel actually changed. Writing them
    // unconditionally would pin --accent-ink to its dark value as an inline
    // style, which outranks the light theme's override.
    const root = document.documentElement.style
    const overrideAccent = (property: string, value: string, fallback: string) => {
      if (value === fallback) root.removeProperty(property)
      else root.setProperty(property, value)
    }
    overrideAccent('--accent', t.accent, TWEAK_DEFAULTS.accent)
    overrideAccent('--accent-soft', t.accentSoft, TWEAK_DEFAULTS.accentSoft)
    overrideAccent('--accent-ink', t.accentInk, TWEAK_DEFAULTS.accentInk)
    const density = t.density === 'compact' ? 'compact' : 'comfy'
    document.documentElement.dataset.density = density
    writeTableDensity(density)
  }, [t.accent, t.accentSoft, t.accentInk, t.density])

  useEffect(() => {
    if (!user?.sub) return
    prefetchJobs({ userId: user.sub })
    void import('@/caliper/pages/ProfilesPage')
  }, [user?.sub])

  return (
    <>
      <TweaksContext.Provider value={t}>
        <Outlet />
      </TweaksContext.Provider>
      {import.meta.env.DEV && (
      <TweaksPanel title="Tweaks">
        <TweakSection label="Theme">{null}</TweakSection>
        <TweakColor
          label="Accent"
          value={t.accent}
          options={[
            brandAccent.accent,
            '#635bff',
            '#4f46e5',
            '#059669',
            '#0284c7',
            '#ea580c',
          ]}
          onChange={(v: string | string[]) => {
            const accent = String(v)
            const m = /oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)\)/.exec(accent)
            if (m) {
              const hue = m[3]
              setTweak({
                accent,
                accentSoft: `oklch(0.95 0.04 ${hue})`,
                accentInk: `oklch(0.32 0.07 ${hue})`,
              })
            } else {
              setTweak({
                accent,
                accentSoft: `color-mix(in srgb, ${accent} 14%, var(--tint-base))`,
                accentInk: `color-mix(in srgb, ${accent} 65%, white)`,
              })
            }
          }}
        />
        <TweakRadio
          label="Density"
          value={t.density}
          options={['compact', 'regular', 'comfy']}
          onChange={(v: string) => setTweak('density', v)}
        />
        <TweakSection label="Score Visual">{null}</TweakSection>
        <TweakRadio
          label="Style"
          value={t.scoreStyle}
          options={['stacked', 'radial', 'badge']}
          onChange={(v: string) => setTweak('scoreStyle', v)}
        />
        <TweakSection label="Detail Panel">{null}</TweakSection>
        <TweakRadio
          label="Layout"
          value={t.detailLayout}
          options={['split', 'stacked']}
          onChange={(v: string) => setTweak('detailLayout', v)}
        />
      </TweaksPanel>
      )}
    </>
  )
}
