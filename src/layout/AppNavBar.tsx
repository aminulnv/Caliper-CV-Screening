import { useEffect, useState, type ReactNode } from 'react'
import { Menu, PanelLeftClose, X } from 'lucide-react'
import { Sidebar } from './Sidebar'
import { SidebarBrand } from './SidebarBrand'
import type { BrandConfig, NavItem } from './types'
import { NotificationBell } from '@/components/NotificationBell'

export interface AppNavBarProps {
  navItems: NavItem[]
  brand: BrandConfig
  bottomNavItem?: NavItem
  bottomContent?: ReactNode
  userName?: string
  avatarUrl?: string | null
  profileSubtext?: string
  onSignOut?: () => void
  rightSlot?: ReactNode
  languageLabel?: string
  onLanguageClick?: () => void
  showSettingsLink?: boolean
  isMobile?: boolean
  sidebarHidden?: boolean
  onToggleSidebar?: () => void
}

/**
 * Chooses the chrome for the current breakpoint: a persistent sidebar on
 * desktop, or a top bar plus slide-over drawer on mobile. All sidebar
 * presentation lives in Sidebar.
 */
export function AppNavBar({
  navItems,
  brand,
  bottomNavItem,
  bottomContent,
  userName,
  avatarUrl,
  profileSubtext,
  onSignOut,
  rightSlot,
  languageLabel,
  onLanguageClick,
  showSettingsLink = true,
  isMobile = false,
  sidebarHidden = false,
  onToggleSidebar,
}: AppNavBarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false)

  useEffect(() => {
    if (!isMobile) setDrawerOpen(false)
  }, [isMobile])

  useEffect(() => {
    if (!drawerOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [drawerOpen])

  const account = { userName, avatarUrl, profileSubtext, onSignOut, showSettingsLink }
  const tools = rightSlot ?? <NotificationBell />

  if (isMobile) {
    return (
      <>
        <header className="app-shell-nav app-shell-nav--mobile-top">
          <button
            type="button"
            className="app-shell-mobile-menu-btn"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
          >
            <Menu size={16} strokeWidth={2} />
          </button>
          <SidebarBrand brand={brand} onNavigate={() => setDrawerOpen(false)} />
          <div className="app-shell-nav__right">{tools}</div>
        </header>
        <div
          className="app-shell-mobile-overlay"
          onClick={() => setDrawerOpen(false)}
          style={{
            opacity: drawerOpen ? 1 : 0,
            pointerEvents: drawerOpen ? 'auto' : 'none',
          }}
        />
        <Sidebar
          variant="drawer"
          isOpen={drawerOpen}
          onNavigate={() => setDrawerOpen(false)}
          navItems={navItems}
          brand={brand}
          account={account}
          bottomNavItem={bottomNavItem}
          bottomContent={bottomContent}
          toolsSlot={tools}
          languageLabel={languageLabel}
          onLanguageClick={onLanguageClick}
          headAction={
            <button
              type="button"
              className="app-shell-mobile-drawer__close"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
            >
              <X size={14} strokeWidth={2.5} />
            </button>
          }
        />
      </>
    )
  }

  if (sidebarHidden) {
    return null
  }

  return (
    <Sidebar
      navItems={navItems}
      brand={brand}
      account={account}
      bottomNavItem={bottomNavItem}
      bottomContent={bottomContent}
      toolsSlot={tools}
      languageLabel={languageLabel}
      onLanguageClick={onLanguageClick}
      headAction={
        onToggleSidebar && (
          <button
            type="button"
            className="app-shell-sidebar__collapse"
            onClick={onToggleSidebar}
            aria-label="Hide sidebar"
            title="Hide sidebar"
          >
            <PanelLeftClose size={16} strokeWidth={2} />
          </button>
        )
      }
    />
  )
}
