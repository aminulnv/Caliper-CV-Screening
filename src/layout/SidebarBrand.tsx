import { useNavigate } from 'react-router-dom'
import type { BrandConfig } from './types'
import { assets } from '@/config/assets'

/** Logo + wordmark that returns to the workspace root. Shared by the sidebar head and the mobile top bar. */
export function SidebarBrand({
  brand,
  onNavigate,
}: {
  brand: BrandConfig
  onNavigate?: () => void
}) {
  const navigate = useNavigate()
  const { name, subtitle, icon: BrandIcon, logoColor = assets.brandLogoColor, logoUrl } = brand

  return (
    <button
      type="button"
      className="app-shell-brand"
      onClick={() => {
        navigate('/')
        onNavigate?.()
      }}
    >
      <div
        className="app-shell-brand__mark"
        style={{ background: logoUrl ? 'transparent' : logoColor }}
      >
        {logoUrl ? (
          <img src={logoUrl} alt={name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
        ) : (
          <BrandIcon size={17} color="#fff" strokeWidth={2.5} />
        )}
      </div>
      <div className="app-shell-brand__text">
        <div className="app-shell-brand__name">{name}</div>
        {subtitle && <div className="app-shell-brand__subtitle">{subtitle}</div>}
      </div>
    </button>
  )
}
