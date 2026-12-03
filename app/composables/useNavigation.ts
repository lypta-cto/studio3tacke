import type { NavigationMenuItem } from '@nuxt/ui'
import type { IconTileColor } from '~/utils/colors'

/** One entry in the sidebar (and the More tab) */
export interface NavLink {
  label: string
  icon: string
  to: string
  /** The icon tile's colour on the More tab (an IconTile colour) */
  color?: IconTileColor
}

/** A run of entries under one small grey heading, as in a macOS source list */
export interface NavSection {
  /** Stable id; a labelled section remembers whether it is unfolded */
  id: string
  /** The heading; the first section has none and never folds */
  label?: string
  /** The section's glyph in the collapsed rail */
  icon?: string
  items: NavLink[]
}

/** One tab of the phone's tab bar */
export interface NavTab {
  label: string
  icon: string
  /** Filled variant shown while the tab is selected, as SF Symbols do */
  activeIcon?: string
  to: string
  /** Lit for these path prefixes (the tab's own pages) */
  match: string[]
  /** …but not for these (a more specific tab owns them) */
  except?: string[]
}

/**
 * Single source of truth for navigation: the Mac sidebar (`sections`,
 * `footerNav`), the phone tab bar (`tabs`) and the search palette.
 *
 * Adding a section: a page under `app/pages/`, one line in `sections` (in its
 * group: Studio, Economy) — and, if it deserves a tab on the phone, a line in
 * `tabs` (five at most; everything else is reached through More).
 *
 * `mainNav` / `footerNav` keep the old NavigationMenu shape for anything that
 * still reads them (the search palette).
 */
export function useNavigation() {
  const route = useRoute()

  /** The current page, or a page under it (/studio/participants/<id> keeps Participants lit) */
  function isActive(to: string): boolean {
    if (to === '/') {
      return route.path === '/'
    }
    if (to === '/studio') {
      return route.path === '/studio' || route.path.startsWith('/studio/sessions')
    }
    return route.path === to || route.path.startsWith(`${to}/`)
  }

  const sections = computed<NavSection[]>(() => [
    {
      id: 'top',
      items: [
        { label: 'Home', icon: 'i-lucide-house', to: '/', color: 'tint' }
      ]
    },
    {
      id: 'studio',
      label: 'Studio',
      icon: 'i-lucide-amphora',
      items: [
        { label: 'Sessions', icon: 'i-lucide-calendar-days', to: '/studio', color: 'red' },
        { label: 'Programs', icon: 'i-lucide-shapes', to: '/studio/programs', color: 'orange' },
        { label: 'Participants', icon: 'i-lucide-users', to: '/studio/participants', color: 'blue' }
      ]
    },
    {
      id: 'economy',
      label: 'Economy',
      icon: 'i-lucide-banknote',
      items: [
        { label: 'Money', icon: 'i-lucide-banknote', to: '/money', color: 'green' },
        { label: 'Invoices', icon: 'i-lucide-receipt-text', to: '/invoices', color: 'indigo' }
      ]
    }
  ])

  const settingsLink: NavLink = { label: 'Settings', icon: 'i-lucide-settings', to: '/settings', color: 'gray' }

  /** Every page the sidebar offers, flat — the search palette and the More tab read it */
  const links = computed<NavLink[]>(() => [...sections.value.flatMap(section => section.items), settingsLink])

  const tabs: NavTab[] = [
    { label: 'Home', icon: 'i-lucide-house', to: '/', match: ['/'] },
    { label: 'Sessions', icon: 'i-lucide-calendar-days', to: '/studio', match: ['/studio'], except: ['/studio/participants', '/studio/programs'] },
    { label: 'People', icon: 'i-lucide-users', to: '/studio/participants', match: ['/studio/participants'] },
    { label: 'Money', icon: 'i-lucide-banknote', to: '/money', match: ['/money'] },
    { label: 'More', icon: 'i-lucide-ellipsis', to: '/more', match: ['/more', '/studio/programs', '/invoices', '/settings'] }
  ]

  function isTabActive(tab: NavTab): boolean {
    const under = (prefix: string) => prefix === '/'
      ? route.path === '/'
      : route.path === prefix || route.path.startsWith(`${prefix}/`)
    return tab.match.some(under) && !(tab.except ?? []).some(under)
  }

  // --- The old NavigationMenu shape ------------------------------------------------

  const mainNav = computed<NavigationMenuItem[][]>(() => sections.value.map(section => [
    ...(section.label ? [{ label: section.label, type: 'label' as const }] : []),
    ...section.items.map(item => ({ label: item.label, icon: item.icon, to: item.to, active: isActive(item.to) }))
  ]))

  const footerNav = computed<NavigationMenuItem[]>(() => [
    { label: settingsLink.label, icon: settingsLink.icon, to: settingsLink.to }
  ])

  // A browser that has never folded anything sees every section open, as a
  // macOS source list starts; from then on the owner's own choice is kept
  const openGroups = useCookie<string[]>('s3t-nav-open', {
    default: () => ['studio', 'economy'],
    maxAge: 60 * 60 * 24 * 365
  })

  return { sections, links, tabs, mainNav, footerNav, settingsLink, openGroups, isActive, isTabActive }
}
