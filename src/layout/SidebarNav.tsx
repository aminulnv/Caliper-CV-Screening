import { NavLink, useLocation } from 'react-router-dom'
import type { NavItem } from './types'

const NAV_ICON_SIZE = 16
const NAV_ICON_STROKE = 1.75

function isPathUnder(parentPath: string, pathname: string): boolean {
  return pathname === parentPath || (parentPath !== '/' && pathname.startsWith(parentPath + '/'))
}

function NavComingSoon({ item }: { item: NavItem }) {
  const Icon = item.icon
  return (
    <span className="shell-nav__coming-soon" aria-disabled="true" title="Coming soon">
      <Icon size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />
      {item.label}
      <span className="shell-nav__coming-soon-badge mono">Soon</span>
    </span>
  )
}

function SidebarNavItem({
  item,
  pathname,
  onNavigate,
}: {
  item: NavItem
  pathname: string
  onNavigate?: () => void
}) {
  if (item.comingSoon) {
    return <NavComingSoon item={item} />
  }

  const { icon: Icon, label, path, end, children } = item
  const parentActive = Boolean(
    isPathUnder(path, pathname)
    || children?.some((child) => pathname === child.path || pathname.startsWith(`${child.path}/`)),
  )
  const showChildren = Boolean(children?.length)

  return (
    <div className="shell-nav__group">
      <NavLink
        to={path}
        end={end ?? path === '/'}
        onClick={onNavigate}
        className={({ isActive }) =>
          `shell-nav__link${isActive || parentActive ? ' is-active' : ''}`
        }
      >
        <Icon size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} />
        <span className="shell-nav__label">{label}</span>
      </NavLink>
      {showChildren && (
        <div className="shell-nav__children">
          {children!.map((child) => (
            <NavLink
              key={child.path}
              to={child.path}
              end
              onClick={onNavigate}
              className={({ isActive }) =>
                `shell-nav__child${isActive ? ' is-active' : ''}`
              }
            >
              {child.label}
              {child.comingSoon && <span className="shell-nav-badge">Soon</span>}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  )
}

/** Primary navigation list. Scrolls independently of the sidebar head and footer. */
export function SidebarNav({
  navItems,
  bottomNavItem,
  onNavigate,
}: {
  navItems: NavItem[]
  bottomNavItem?: NavItem
  onNavigate?: () => void
}) {
  const { pathname } = useLocation()
  const items = bottomNavItem ? [...navItems, bottomNavItem] : navItems

  return (
    <nav className="shell-nav shell-nav--sidebar" aria-label="Primary">
      {items.map((item) => (
        <SidebarNavItem
          key={item.path}
          item={item}
          pathname={pathname}
          onNavigate={onNavigate}
        />
      ))}
    </nav>
  )
}
