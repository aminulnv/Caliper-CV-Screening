import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { BrandConfig } from './types'
import { assets } from '@/config/assets'
import { SIDEBAR_LABEL_SPRING, useSidebarExpand } from './SidebarExpandContext'

/** Logo + wordmark that returns to the workspace root. Shared by the sidebar head and the mobile top bar. */
export function SidebarBrand({
  brand,
  onNavigate,
}: {
  brand: BrandConfig
  onNavigate?: () => void
}) {
  const navigate = useNavigate()
  const expandCtx = useSidebarExpand()
  const reducedMotion = useReducedMotion()
  const showText = (expandCtx?.expanded ?? true) || Boolean(reducedMotion)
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
      <AnimatePresence initial={false}>
        {showText && (
          <motion.div
            key="brand-text"
            className="app-shell-brand__text"
            initial={reducedMotion ? false : { opacity: 0, x: -8, filter: 'blur(6px)' }}
            animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, x: -6, filter: 'blur(4px)' }}
            transition={reducedMotion ? { duration: 0 } : { ...SIDEBAR_LABEL_SPRING, delay: 0.04 }}
          >
            <div className="app-shell-brand__name">{name}</div>
            {subtitle && <div className="app-shell-brand__subtitle">{subtitle}</div>}
          </motion.div>
        )}
      </AnimatePresence>
    </button>
  )
}
