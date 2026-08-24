import { useMemo, useState } from 'react'
import { AppLayout } from './AppLayout'
import { useAuth } from '@/contexts/AuthContext'
import { layoutConfig, getPageTitle } from '@/config/layout'
import { semanticCvSearchEnabled } from '@/config/features'
import type { NavItem } from '@/layout/types'
import { GlobalSearch } from '@/components/GlobalSearch'
import { CommandPalette } from '@/components/CommandPalette'
import { PageTitleProvider } from '@/caliper/PageTitleContext'

/**
 * App shell layout with left sidebar navigation, wired to auth (user in sidebar footer).
 * Use as the element of the protected layout route.
 */
export default function AuthenticatedLayout() {
  const { user, displayName, avatarUrl, signOut, isAdmin, canEdit } = useAuth()
  const [paletteOpen, setPaletteOpen] = useState(false)

  const navItems = useMemo(
    () => layoutConfig.navItems
      .filter((item) => {
        if (item.requiresAdmin) return isAdmin
        if (item.requiresEdit) return canEdit
        return true
      })
      .map((item): NavItem => {
        if (!item.children?.length) return item
        const children = item.children
          .filter((child) => !child.requiresEdit || canEdit)
          .filter((child) => semanticCvSearchEnabled || child.path !== '/talent-search')
        return children.length ? { ...item, children } : { ...item, children: undefined }
      }),
    [isAdmin, canEdit],
  )

  return (
    <PageTitleProvider>
      <AppLayout
        {...layoutConfig}
        navItems={navItems}
        getPageTitle={getPageTitle}
        userName={displayName}
        profileLabel={displayName}
        profileSubtext={user?.email}
        avatarUrl={avatarUrl}
        onSignOut={signOut}
        showSettingsLink={isAdmin}
        topBarCenterSlot={<GlobalSearch onOpenPalette={() => setPaletteOpen(true)} />}
      />
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </PageTitleProvider>
  )
}
