import type { NavigationMenuItem } from '@nuxt/ui'
import type { IconTileColor } from '~/utils/colors'

/** One entry in the sidebar (and the More tab) */
export interface NavLink {
  label: string
  /** Lucide outline: the search palette */
  icon: string
  /** Phosphor fill: where the page is named — the sidebar, the crumbs, the More tab */
  glyph: string
  to: string
  /** The area colour: the sidebar glyph, the More tab's tile, the tab bar when current */
  color?: IconTileColor
  /** A quiet count after the label (sidebar) */
  count?: number | null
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
  /** Filled variant shown while the tab is selected (Phosphor fill) */
  activeIcon?: string
  /** The area colour of the filled glyph while selected */
  color?: IconTileColor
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

  /** The current page, or a page under it (/studio/clients/<id> keeps People lit) */
  function isActive(to: string): boolean {
    if (to === '/') {
      return route.path === '/'
    }
    if (to === '/studio') {
      return route.path === '/studio' || route.path.startsWith('/studio/sessions') || route.path.startsWith('/studio/bookings')
    }
    // The members and their card print belong to People
    if (to === '/studio/clients' && (route.path === '/studio/members' || route.path.startsWith('/studio/members/'))) {
      return true
    }
    return route.path === to || route.path.startsWith(`${to}/`)
  }

  const sections = computed<NavSection[]>(() => [
    {
      id: 'top',
      items: [
        { label: 'Home', icon: 'i-lucide-house', glyph: 'i-ph-house-fill', to: '/', color: 'tint' }
      ]
    },
    {
      id: 'studio',
      label: 'Studio',
      icon: 'i-lucide-amphora',
      items: [
        { label: 'Sessions', icon: 'i-lucide-calendar-days', glyph: 'i-ph-calendar-dots-fill', to: '/studio', color: 'red' },
        { label: 'Calendar', icon: 'i-lucide-calendar-range', glyph: 'i-ph-calendar-fill', to: '/studio/calendar', color: 'red' },
        { label: 'Courses', icon: 'i-lucide-graduation-cap', glyph: 'i-ph-graduation-cap-fill', to: '/studio/courses', color: 'teal' },
        { label: 'Events', icon: 'i-lucide-party-popper', glyph: 'i-ph-confetti-fill', to: '/studio/events', color: 'pink' },
        { label: 'Vouchers', icon: 'i-lucide-gift', glyph: 'i-ph-gift-fill', to: '/studio/vouchers', color: 'purple' },
        { label: 'Sales', icon: 'i-lucide-shopping-bag', glyph: 'i-ph-shopping-bag-fill', to: '/studio/sales', color: 'indigo' },
        { label: 'People', icon: 'i-lucide-users', glyph: 'i-ph-users-three-fill', to: '/studio/clients', color: 'blue' },
        { label: 'Programs', icon: 'i-lucide-shapes', glyph: 'i-ph-shapes-fill', to: '/studio/programs', color: 'orange' }
      ]
    },
    {
      id: 'economy',
      label: 'Economy',
      icon: 'i-lucide-banknote',
      items: [
        { label: 'Money', icon: 'i-lucide-banknote', glyph: 'i-ph-wallet-fill', to: '/money', color: 'green' },
        { label: 'Invoices', icon: 'i-lucide-receipt-text', glyph: 'i-ph-receipt-fill', to: '/invoices', color: 'cyan' }
      ]
    }
  ])

  const settingsLink: NavLink = { label: 'Settings', icon: 'i-lucide-settings', glyph: 'i-ph-gear-six-fill', to: '/settings', color: 'gray' }

  /** Every page the sidebar offers, flat — the search palette and the More tab read it */
  const links = computed<NavLink[]>(() => [...sections.value.flatMap(section => section.items), settingsLink])

  const tabs: NavTab[] = [
    { label: 'Home', icon: 'i-lucide-house', activeIcon: 'i-ph-house-fill', color: 'tint', to: '/', match: ['/'] },
    { label: 'Sessions', icon: 'i-lucide-calendar-days', activeIcon: 'i-ph-calendar-dots-fill', color: 'red', to: '/studio', match: ['/studio'], except: ['/studio/clients', '/studio/members', '/studio/programs', '/studio/courses', '/studio/events', '/studio/vouchers', '/studio/sales'] },
    { label: 'People', icon: 'i-lucide-users', activeIcon: 'i-ph-users-three-fill', color: 'blue', to: '/studio/clients', match: ['/studio/clients', '/studio/members'] },
    { label: 'Money', icon: 'i-lucide-wallet', activeIcon: 'i-ph-wallet-fill', color: 'green', to: '/money', match: ['/money'] },
    { label: 'More', icon: 'i-lucide-circle-ellipsis', activeIcon: 'i-ph-dots-three-circle-fill', color: 'gray', to: '/more', match: ['/more', '/studio/programs', '/studio/courses', '/studio/events', '/studio/vouchers', '/studio/sales', '/invoices', '/settings'] }
  ]

  function isTabActive(tab: NavTab): boolean {
    const under = (prefix: string) => prefix === '/'
      ? route.path === '/'
      : route.path === prefix || route.path.startsWith(`${prefix}/`)
    return tab.match.some(under) && !(tab.except ?? []).some(under)
  }

  /**
   * Where the current page sits: its sidebar entry (the most specific one
   * that is active) and the section holding it — AppPage's breadcrumb
   */
  const current = computed(() => {
    const all = [...sections.value.flatMap(section => section.items.map(link => ({ link, section }))), { link: settingsLink, section: undefined }]
    const hits = all.filter(({ link }) => isActive(link.to))
    const best = hits.sort((a, b) => b.link.to.length - a.link.to.length)[0]
    return best ? { link: best.link, section: best.section?.label ? best.section : undefined } : null
  })

  // --- The old NavigationMenu shape ------------------------------------------------

  const mainNav = computed<NavigationMenuItem[][]>(() => sections.value.map(section => [
    ...(section.label ? [{ label: section.label, type: 'label' as const }] : []),
    ...section.items.map(item => ({ label: item.label, icon: item.icon, to: item.to, active: isActive(item.to) }))
  ]))

  const footerNav = computed<NavigationMenuItem[]>(() => [
    { label: settingsLink.label, icon: settingsLink.icon, to: settingsLink.to }
  ])

  // Every section starts open, as a macOS source list does; only what the
  // owner folds is remembered. Stored as the *folded* ids under a new name:
  // the old `s3t-nav-open` cookie kept the open ones, so a section it did
  // not list (one folded by a stray click, or added later) stayed shut with
  // no visible chevron — the empty "Studio" heading. That cookie is ignored
  // and cleared (AppSidebar).
  const foldedGroups = useCookie<string[]>('s3t-nav-folded', {
    default: () => [],
    maxAge: 60 * 60 * 24 * 365
  })

  return { sections, links, tabs, mainNav, footerNav, settingsLink, foldedGroups, current, isActive, isTabActive }
}
