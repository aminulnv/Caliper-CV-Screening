import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

export const SIDEBAR_WIDTH_COLLAPSED_PX = 52
export const SIDEBAR_WIDTH_EXPANDED_PX = 216

export const SIDEBAR_WIDTH_SPRING = {
  type: 'spring' as const,
  stiffness: 540,
  damping: 46,
  mass: 0.66,
}

export const SIDEBAR_LABEL_SPRING = {
  type: 'spring' as const,
  stiffness: 480,
  damping: 38,
  mass: 0.55,
}

type SidebarExpandContextValue = {
  expanded: boolean
  setHovered: (hovered: boolean) => void
  registerOverlayLock: (key: string, locked: boolean) => void
}

const SidebarExpandContext = createContext<SidebarExpandContextValue | null>(null)

export function SidebarExpandProvider({ children }: { children: ReactNode }) {
  const [hovered, setHovered] = useState(false)
  const locksRef = useRef(new Set<string>())
  const [lockCount, setLockCount] = useState(0)

  const registerOverlayLock = useCallback((key: string, locked: boolean) => {
    if (locked) locksRef.current.add(key)
    else locksRef.current.delete(key)
    setLockCount(locksRef.current.size)
  }, [])

  const expanded = hovered || lockCount > 0

  useEffect(() => {
    document.documentElement.style.setProperty(
      '--shell-sidebar-active-width',
      expanded ? '13.5rem' : '3.25rem',
    )
  }, [expanded])

  const value = useMemo(
    () => ({ expanded, setHovered, registerOverlayLock }),
    [expanded, registerOverlayLock],
  )

  return (
    <SidebarExpandContext.Provider value={value}>
      {children}
    </SidebarExpandContext.Provider>
  )
}

export function useSidebarExpand(): SidebarExpandContextValue | null {
  return useContext(SidebarExpandContext)
}

/** Keeps the rail expanded while a sidebar popover (profile, notifications) is open. */
export function useSidebarOverlayLock(key: string, locked: boolean) {
  const ctx = useContext(SidebarExpandContext)
  useEffect(() => {
    if (!ctx) return
    ctx.registerOverlayLock(key, locked)
  }, [ctx, key, locked])
}
