import { Briefcase, DraftingCompass, List, BarChart3, Activity } from 'lucide-react'
import type { AppLayoutConfig } from '@/layout'
import { assets } from './assets'
import { BRAND, NAV } from './copy'

/**
 * App shell config: brand, sidebar nav items, and page titles.
 * Settings lives in the account menu (not primary nav) to keep the rail focused.
 */
export const layoutConfig: Omit<AppLayoutConfig, 'getPageTitle'> = {
  brand: {
    name: BRAND.name,
    subtitle: BRAND.subtitle,
    icon: DraftingCompass,
    logoColor: assets.brandLogoColor,
    logoUrl: assets.logoUrl || undefined,
  },
  navItems: [
    {
      path: '/jobs',
      label: NAV.jobs,
      icon: Briefcase,
      children: [
        { path: '/talent-search', label: NAV.talentSearch, requiresEdit: true },
      ],
    },
    { path: '/runs', label: NAV.processedCvs, icon: List, end: true },
    { path: '/activity', label: NAV.activity, icon: Activity, end: true },
    { path: '/usage', label: NAV.usage, icon: BarChart3, end: true, requiresEdit: true as const },
  ],
}

export function getPageTitle(pathname: string): string {
  if (pathname.startsWith('/runs/')) {
    const id = pathname.slice('/runs/'.length)
    return id ? `Screening ${id}` : NAV.processedCvs
  }
  if (pathname.startsWith('/jobs/') && pathname.length > '/jobs/'.length) {
    return 'Job'
  }
  const titles: Record<string, string> = {
    '/runs': NAV.processedCvs,
    '/jobs': NAV.jobs,
    '/activity': NAV.activity,
    '/usage': NAV.usage,
    '/settings': NAV.settings,
    '/profile': NAV.profile,
    '/talent-search': NAV.talentSearch,
  }
  return titles[pathname] ?? BRAND.name
}
