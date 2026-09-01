import { Search, PanelLeft } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { AnimatedLucide } from '@/components/AnimatedLucide'
import { ThemeToggle } from '@/components/ThemeToggle'

export interface ContentHeaderProps {
  title: string | ((pathname: string) => string)
  titleIcon?: LucideIcon
  centerSlot?: React.ReactNode
  rightSlot?: React.ReactNode
  searchPlaceholder?: string
  showSidebarReveal?: boolean
  onRevealSidebar?: () => void
  /** When true (default), show the light/dark theme control on the right. */
  showThemeToggle?: boolean
}

/** Page title row below the global nav. */
export function ContentHeader({
  title,
  titleIcon: TitleIcon,
  centerSlot,
  rightSlot,
  searchPlaceholder,
  showSidebarReveal = false,
  onRevealSidebar,
  showThemeToggle = true,
}: ContentHeaderProps) {
  const location = useLocation()
  const pathname = location.pathname
  const titleText = typeof title === 'function' ? title(pathname) : title

  const centerContent =
    centerSlot ??
    (searchPlaceholder != null && (
      <div className="shell-search">
        <AnimatedLucide icon={Search} motionKey="search" size={13} strokeWidth={1.5} className="shell-search__icon" />
        <input className="shell-search__input" placeholder={searchPlaceholder} />
      </div>
    ))

  return (
    <header className="app-shell-content-header">
      <div className="app-shell-content-header__title-wrap">
        {showSidebarReveal && (
          <button
            type="button"
            className="app-shell-sidebar-reveal"
            onClick={onRevealSidebar}
            aria-label="Show Sidebar"
            title="Show Sidebar"
          >
            <AnimatedLucide icon={PanelLeft} motionKey="panel" size={16} strokeWidth={1.5} />
          </button>
        )}
        {TitleIcon && (
          <AnimatedLucide
            icon={TitleIcon}
            motionKey="generic"
            size={16}
            strokeWidth={1.5}
            className="app-shell-content-header__icon"
          />
        )}
        <h1 key={titleText} className="app-shell-content-header__title">
          {titleText}
        </h1>
      </div>
      {centerContent}
      {(showThemeToggle || rightSlot) && (
        <div className="app-shell-content-header__actions">
          {showThemeToggle ? <ThemeToggle /> : null}
          {rightSlot}
        </div>
      )}
    </header>
  )
}

/** @deprecated Use ContentHeader */
export const TopBar = ContentHeader
export type TopBarProps = ContentHeaderProps
