import { useRef, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { SidebarBrand } from './SidebarBrand'
import { SidebarNav } from './SidebarNav'
import { SidebarProfile, type SidebarAccount } from './SidebarProfile'
import type { BrandConfig, NavItem } from './types'
import {
  SidebarExpandProvider,
  SIDEBAR_WIDTH_COLLAPSED_PX,
  SIDEBAR_WIDTH_EXPANDED_PX,
  SIDEBAR_WIDTH_SPRING,
  useSidebarExpand,
} from './SidebarExpandContext'

export interface SidebarProps {
  navItems: NavItem[]
  brand: BrandConfig
  account: SidebarAccount
  bottomNavItem?: NavItem
  bottomContent?: ReactNode
  toolsSlot?: ReactNode
  languageLabel?: string
  onLanguageClick?: () => void
  headAction?: ReactNode
  variant?: 'fixed' | 'drawer'
  isOpen?: boolean
  onNavigate?: () => void
  /** Desktop hover rail: collapsed until pointer enters the sidebar. */
  hoverExpand?: boolean
}

const LEAVE_DELAY_MS = 90

function SidebarChrome({
  navItems,
  brand,
  account,
  bottomNavItem,
  bottomContent,
  toolsSlot,
  languageLabel,
  onLanguageClick,
  headAction,
  variant = 'fixed',
  isOpen = true,
  onNavigate,
  hoverExpand = false,
}: SidebarProps) {
  const isDrawer = variant === 'drawer'
  const reducedMotion = useReducedMotion()
  const expandCtx = useSidebarExpand()
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const hoverExpanded = hoverExpand && !isDrawer && expandCtx?.expanded
  const isExpanded = isDrawer || reducedMotion || !hoverExpand || hoverExpanded

  const clearLeaveTimer = () => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current)
      leaveTimerRef.current = null
    }
  }

  const handleMouseEnter = () => {
    if (!hoverExpand || isDrawer || !expandCtx) return
    clearLeaveTimer()
    expandCtx.setHovered(true)
  }

  const handleMouseLeave = () => {
    if (!hoverExpand || isDrawer || !expandCtx) return
    clearLeaveTimer()
    leaveTimerRef.current = setTimeout(() => {
      expandCtx.setHovered(false)
      leaveTimerRef.current = null
    }, LEAVE_DELAY_MS)
  }

  const widthPx = isExpanded ? SIDEBAR_WIDTH_EXPANDED_PX : SIDEBAR_WIDTH_COLLAPSED_PX

  return (
    <motion.aside
      className={[
        'app-shell-sidebar',
        isDrawer ? 'app-shell-sidebar--drawer' : '',
        isDrawer && isOpen ? 'is-open' : '',
        hoverExpand && !isDrawer ? 'app-shell-sidebar--hover-rail' : '',
        isExpanded ? 'is-expanded' : 'is-collapsed',
      ].filter(Boolean).join(' ')}
      aria-label="Application"
      aria-hidden={isDrawer ? !isOpen : undefined}
      initial={false}
      animate={{ width: isDrawer ? undefined : widthPx }}
      transition={reducedMotion ? { duration: 0 } : SIDEBAR_WIDTH_SPRING}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div className="app-shell-sidebar__head">
        <SidebarBrand brand={brand} onNavigate={onNavigate} />
        {isExpanded && headAction}
      </div>

      <div className="app-shell-sidebar__nav">
        <SidebarNav
          navItems={navItems}
          bottomNavItem={bottomNavItem}
          onNavigate={onNavigate}
        />
      </div>

      <div className="app-shell-sidebar__footer">
        {isExpanded && bottomContent}
        <div className="app-shell-sidebar__account">
          <SidebarProfile {...account} />
          <div className="app-shell-sidebar__tools">
            {languageLabel != null && onLanguageClick && isExpanded && (
              <button type="button" className="shell-icon-btn" onClick={onLanguageClick}>
                {languageLabel}
              </button>
            )}
            {toolsSlot}
          </div>
        </div>
      </div>
    </motion.aside>
  )
}

export function Sidebar(props: SidebarProps) {
  const needsProvider = props.hoverExpand && props.variant !== 'drawer'

  if (!needsProvider) {
    return <SidebarChrome {...props} />
  }

  return (
    <SidebarExpandProvider>
      <SidebarChrome {...props} />
    </SidebarExpandProvider>
  )
}
