import { useEffect, useState, useCallback } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { PanelLeft } from 'lucide-react'
import { AppNavBar } from './AppNavBar'
import { ContentHeader } from './TopBar'
import { useBreakpoint } from './useBreakpoint'
import type { AppLayoutConfig, NavItem } from './types'
import { applyBrandTheme } from '@/config/brand-theme'
import { assets } from '@/config/assets'
import { usePageTitle } from '@/caliper/PageTitleContext'

const SIDEBAR_HIDDEN_KEY = 'caliper.sidebar.hidden'

function readSidebarHidden(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_HIDDEN_KEY) === '1'
  } catch {
    return false
  }
}

interface AppLayoutProps extends AppLayoutConfig {
  banner?: React.ReactNode
  bottomNavItem?: NavItem
  sidebarBottomContent?: React.ReactNode
  profileLabel?: string
  profileSubtext?: string
  onProfileClick?: () => void
  onSignOut?: () => void
  getPageTitle?: (pathname: string) => string
  searchPlaceholder?: string
  topBarCenterSlot?: React.ReactNode
  topBarRightSlot?: React.ReactNode
  userName?: string
  avatarUrl?: string | null
  languageLabel?: string
  onLanguageClick?: () => void
  showSettingsLink?: boolean
}

export function AppLayout({
  navItems,
  brand,
  getPageTitle = () => '',
  fullScreenPaths = [],
  banner,
  bottomNavItem,
  sidebarBottomContent,
  profileSubtext,
  onSignOut,
  searchPlaceholder,
  topBarCenterSlot,
  topBarRightSlot,
  userName,
  avatarUrl,
  languageLabel,
  onLanguageClick,
  showSettingsLink = true,
}: AppLayoutProps) {
  const location = useLocation()
  const { isMobile } = useBreakpoint()
  const { title: pageTitleOverride } = usePageTitle()
  const [sidebarHidden, setSidebarHidden] = useState(readSidebarHidden)

  useEffect(() => {
    applyBrandTheme(assets.layoutBackgroundValue)
  }, [])

  const setHidden = useCallback((hidden: boolean) => {
    setSidebarHidden(hidden)
    try {
      localStorage.setItem(SIDEBAR_HIDDEN_KEY, hidden ? '1' : '0')
    } catch {
      /* ignore */
    }
  }, [])

  const toggleSidebar = useCallback(() => {
    setHidden(!sidebarHidden)
  }, [setHidden, sidebarHidden])

  const isFullScreen = fullScreenPaths.some(
    (p) => location.pathname === p || location.pathname.startsWith(p + '/'),
  )

  const pathname = location.pathname
  const hideContentHeader = /^\/jobs\/[^/]+/.test(pathname)
  const title = pageTitleOverride || getPageTitle(pathname) || pathname || 'App'
  const currentNavItem = navItems
    .filter((item) => {
      const end = item.end ?? item.path === '/'
      return end ? pathname === item.path : pathname === item.path || pathname.startsWith(item.path + '/')
    })
    .sort((a, b) => b.path.length - a.path.length)[0]
  const titleIcon = currentNavItem?.icon

  if (isFullScreen) {
    return (
      <div className="app-shell app-shell--fullscreen">
        {banner}
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <Outlet />
        </div>
      </div>
    )
  }

  const desktopSidebarHidden = !isMobile && sidebarHidden

  return (
    <div
      className={[
        'app-shell',
        'app-shell--sidebar',
        isMobile ? 'app-shell--mobile' : '',
        desktopSidebarHidden ? 'app-shell--sidebar-hidden' : '',
      ].filter(Boolean).join(' ')}
    >
      {banner}
      <AppNavBar
        navItems={navItems}
        brand={brand}
        bottomNavItem={bottomNavItem}
        bottomContent={sidebarBottomContent}
        userName={userName}
        avatarUrl={avatarUrl}
        profileSubtext={profileSubtext}
        onSignOut={onSignOut}
        rightSlot={topBarRightSlot}
        languageLabel={languageLabel}
        onLanguageClick={onLanguageClick}
        showSettingsLink={showSettingsLink}
        isMobile={isMobile}
        sidebarHidden={desktopSidebarHidden}
        onToggleSidebar={toggleSidebar}
      />
      <div className="app-shell-body">
        {!hideContentHeader && (
          <ContentHeader
            title={title}
            titleIcon={titleIcon}
            centerSlot={topBarCenterSlot}
            searchPlaceholder={searchPlaceholder}
            showSidebarReveal={desktopSidebarHidden}
            onRevealSidebar={() => setHidden(false)}
          />
        )}
        {hideContentHeader && desktopSidebarHidden && (
          <button
            type="button"
            className="app-shell-sidebar-reveal app-shell-sidebar-reveal--floating"
            onClick={() => setHidden(false)}
            aria-label="Show sidebar"
            title="Show sidebar"
          >
            <PanelLeft size={16} strokeWidth={2} />
          </button>
        )}
        <main className={`app-shell-main${isMobile ? ' app-shell-main--mobile' : ''}`}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
