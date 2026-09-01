import { NavLink, useLocation } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import type { LucideIcon } from 'lucide-react'
import type { NavItem } from './types'
import { SIDEBAR_LABEL_SPRING, useSidebarExpand } from './SidebarExpandContext'
import { AnimatedLucide } from '@/components/AnimatedLucide'

const NAV_ICON_SIZE = 16
const NAV_ICON_STROKE = 1.5

const LUCIDE_MOTION_KEYS: Record<string, string> = {
  Briefcase: 'briefcase',
  List: 'list',
  Activity: 'activity',
  History: 'history',
  BarChart3: 'chart',
  DraftingCompass: 'sliders',
}

function motionKeyFor(Icon: LucideIcon): string {
  const name = Icon.displayName || Icon.name || ''
  return LUCIDE_MOTION_KEYS[name] || 'generic'
}

function isPathUnder(parentPath: string, pathname: string): boolean {
  return pathname === parentPath || (parentPath !== '/' && pathname.startsWith(parentPath + '/'))
}

function NavComingSoon({ item, showLabel }: { item: NavItem; showLabel: boolean }) {
  return (
    <span
      className="shell-nav__coming-soon"
      aria-disabled="true"
      title={!showLabel ? item.label : undefined}
    >
      <AnimatedLucide
        icon={item.icon}
        motionKey={motionKeyFor(item.icon)}
        size={NAV_ICON_SIZE}
        strokeWidth={NAV_ICON_STROKE}
      />
      {showLabel && item.label}
      {showLabel && <span className="shell-nav__coming-soon-badge mono">Soon</span>}
    </span>
  )
}

function SidebarNavItem({
  item,
  pathname,
  onNavigate,
  showLabel,
}: {
  item: NavItem
  pathname: string
  onNavigate?: () => void
  showLabel: boolean
}) {
  if (item.comingSoon) {
    return <NavComingSoon item={item} showLabel={showLabel} />
  }

  const { icon, label, path, end, children } = item
  const parentActive = Boolean(
    isPathUnder(path, pathname)
    || children?.some((child) => pathname === child.path || pathname.startsWith(`${child.path}/`)),
  )
  const showChildren = Boolean(children?.length && showLabel)

  return (
    <div className="shell-nav__group">
      <NavLink
        to={path}
        end={end ?? path === '/'}
        onClick={onNavigate}
        title={!showLabel ? label : undefined}
        className={({ isActive }) =>
          `shell-nav__link${isActive || parentActive ? ' is-active' : ''}`
        }
      >
        <span className="shell-nav__icon-wrap">
          <AnimatedLucide
            icon={icon}
            motionKey={motionKeyFor(icon)}
            size={NAV_ICON_SIZE}
            strokeWidth={NAV_ICON_STROKE}
          />
        </span>
        {showLabel && (
          <motion.span
            className="shell-nav__label"
            initial={{ opacity: 0, x: -6, filter: 'blur(4px)' }}
            animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
            transition={{ ...SIDEBAR_LABEL_SPRING, delay: 0.03 }}
          >
            {label}
          </motion.span>
        )}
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
  const expandCtx = useSidebarExpand()
  const reducedMotion = useReducedMotion()
  const showLabel = (expandCtx?.expanded ?? true) || Boolean(reducedMotion)
  const items = bottomNavItem ? [...navItems, bottomNavItem] : navItems

  return (
    <nav className="shell-nav shell-nav--sidebar" aria-label="Primary">
      {items.map((item) => (
        <SidebarNavItem
          key={item.path}
          item={item}
          pathname={pathname}
          onNavigate={onNavigate}
          showLabel={showLabel}
        />
      ))}
    </nav>
  )
}
