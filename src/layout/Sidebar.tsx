import type { ReactNode } from 'react'
import { SidebarBrand } from './SidebarBrand'
import { SidebarNav } from './SidebarNav'
import { SidebarProfile, type SidebarAccount } from './SidebarProfile'
import type { BrandConfig, NavItem } from './types'

export interface SidebarProps {
  navItems: NavItem[]
  brand: BrandConfig
  account: SidebarAccount
  /** Appended to the primary nav list. */
  bottomNavItem?: NavItem
  /** Rendered above the footer tools (e.g. workspace switcher). */
  bottomContent?: ReactNode
  /** Footer tools row, typically the notification bell. */
  toolsSlot?: ReactNode
  languageLabel?: string
  onLanguageClick?: () => void
  /** Head-aligned control: collapse on desktop, close on the mobile drawer. */
  headAction?: ReactNode
  /** Drawer slides over the content and closes when a link is followed. */
  variant?: 'fixed' | 'drawer'
  isOpen?: boolean
  onNavigate?: () => void
}

/**
 * Workspace chrome: brand, primary nav, and the account footer.
 *
 * Owns its own full-viewport height (see .app-shell-sidebar) so the footer
 * stays reachable no matter how tall the routed page grows — only the nav list
 * scrolls internally.
 */
export function Sidebar({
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
}: SidebarProps) {
  const isDrawer = variant === 'drawer'

  return (
    <aside
      className={[
        'app-shell-sidebar',
        isDrawer ? 'app-shell-sidebar--drawer' : '',
        isDrawer && isOpen ? 'is-open' : '',
      ].filter(Boolean).join(' ')}
      aria-label="Application"
      aria-hidden={isDrawer ? !isOpen : undefined}
    >
      <div className="app-shell-sidebar__head">
        <SidebarBrand brand={brand} onNavigate={onNavigate} />
        {headAction}
      </div>

      <div className="app-shell-sidebar__nav">
        <SidebarNav
          navItems={navItems}
          bottomNavItem={bottomNavItem}
          onNavigate={onNavigate}
        />
      </div>

      <div className="app-shell-sidebar__footer">
        {bottomContent}
        <div className="app-shell-sidebar__account">
          <SidebarProfile {...account} />
          <div className="app-shell-sidebar__tools">
            {languageLabel != null && onLanguageClick && (
              <button type="button" className="shell-icon-btn" onClick={onLanguageClick}>
                {languageLabel}
              </button>
            )}
            {toolsSlot}
          </div>
        </div>
      </div>
    </aside>
  )
}
