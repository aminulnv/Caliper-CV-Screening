import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, LogOut, Settings, User } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { ConfirmModal } from '@/components/ConfirmModal'
import { AnimatedLucide } from '@/components/AnimatedLucide'
import { SIDEBAR_LABEL_SPRING, useSidebarExpand, useSidebarOverlayLock } from './SidebarExpandContext'

export interface SidebarAccount {
  userName?: string
  avatarUrl?: string | null
  profileSubtext?: string
  onSignOut?: () => void
  showSettingsLink?: boolean
}

/**
 * Account trigger pinned to the sidebar footer. The menu opens outside the
 * sidebar's right edge, so the sidebar must not clip its overflow.
 */
export function SidebarProfile({
  userName,
  avatarUrl,
  profileSubtext,
  onSignOut,
  showSettingsLink = true,
}: SidebarAccount) {
  const [open, setOpen] = useState(false)
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false)
  const [avatarFailed, setAvatarFailed] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  const expandCtx = useSidebarExpand()
  const reducedMotion = useReducedMotion()
  const showMeta = (expandCtx?.expanded ?? true) || Boolean(reducedMotion)
  const initials = userName ? userName.slice(0, 2).toUpperCase() : '?'
  const showAvatarImage = Boolean(avatarUrl) && !avatarFailed

  useSidebarOverlayLock('profile-menu', open)

  useEffect(() => {
    setAvatarFailed(false)
  }, [avatarUrl])

  useEffect(() => {
    if (!open) return
    const closeOnOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  const goTo = (path: string) => {
    setOpen(false)
    navigate(path)
  }

  return (
    <div ref={containerRef} className="shell-profile">
      <button
        type="button"
        className="shell-profile-trigger shell-profile-trigger--sidebar"
        onClick={() => setOpen((isOpen) => !isOpen)}
        aria-label="Account Menu"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <div className="shell-profile-trigger__avatar">
          {showAvatarImage ? (
            <img
              className="shell-profile-trigger__avatar-img"
              src={avatarUrl as string}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            initials
          )}
        </div>
        {showMeta && (
          <motion.span
            className="shell-profile-trigger__meta"
            initial={reducedMotion ? false : { opacity: 0, x: -6, filter: 'blur(4px)' }}
            animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
            transition={reducedMotion ? { duration: 0 } : { ...SIDEBAR_LABEL_SPRING, delay: 0.05 }}
          >
            {userName != null && (
              <span className="shell-profile-trigger__name">{userName}</span>
            )}
            {profileSubtext && (
              <span className="shell-profile-trigger__email">{profileSubtext}</span>
            )}
          </motion.span>
        )}
        {showMeta && (
          <AnimatedLucide
            icon={ChevronDown}
            motionKey="chevron-down"
            size={12}
            strokeWidth={2}
            className="shell-profile-trigger__chevron"
            style={{ transform: open ? 'rotate(180deg)' : 'none' }}
          />
        )}
      </button>

      {open && (
        <div
          className="shell-dropdown shell-dropdown--profile shell-dropdown--sidebar"
          role="menu"
          aria-label="Profile Menu"
        >
          <div className="shell-dropdown__head">
            <div className="shell-dropdown__title" title={userName ?? undefined}>
              {userName ?? 'User'}
            </div>
            {profileSubtext && (
              <div className="shell-dropdown__subtext" title={profileSubtext}>
                {profileSubtext}
              </div>
            )}
          </div>
          <button
            type="button"
            className="shell-dropdown-item"
            onClick={() => goTo('/profile')}
            role="menuitem"
          >
            <AnimatedLucide icon={User} motionKey="users" size={14} strokeWidth={1.5} />
            Profile
          </button>
          {showSettingsLink && (
            <button
              type="button"
              className="shell-dropdown-item"
              onClick={() => goTo('/settings')}
              role="menuitem"
            >
              <AnimatedLucide icon={Settings} motionKey="sliders" size={14} strokeWidth={1.5} />
              Settings
            </button>
          )}
          <div className="shell-dropdown__divider" />
          <button
            type="button"
            className="shell-dropdown-item shell-dropdown-item--danger"
            onClick={() => {
              setOpen(false)
              setShowSignOutConfirm(true)
            }}
            role="menuitem"
          >
            <AnimatedLucide icon={LogOut} motionKey="external" size={14} strokeWidth={1.5} />
            Sign Out
          </button>
        </div>
      )}

      <ConfirmModal
        open={showSignOutConfirm}
        onClose={() => setShowSignOutConfirm(false)}
        onConfirm={() => {
          setShowSignOutConfirm(false)
          onSignOut?.()
        }}
        title="Sign Out?"
        message="Are You Sure You Want to Sign Out?"
        confirmLabel="Sign Out"
        cancelLabel="Cancel"
        variant="danger"
      />
    </div>
  )
}
