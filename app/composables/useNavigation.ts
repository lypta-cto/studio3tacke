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
  /** Extra paths that light this entry (Calendar is lit on the sessions list and records) */
  also?: string[]
}

/** A run of entries under one small grey heading, as in a macOS source list */
export interface NavSection {
  /** Stable id; a labelled section remembers whether it is unfolded */
  id: string
  /** The heading; the first section has none and never folds */
  label?: string
  /** The section's glyph in the collapsed rail */
  icon?: string
  /** A quieter group: grey glyphs until current, no area crumb */
  quiet?: boolean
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
 * The shape follows her day (docs/ux-milica.md, "Fewer places"): **Today ·
 * Calendar · People · Money** first, then a quieter group (Courses, Events,
 * Vouchers, Sales, Invoices), then Settings — where Programs and the weekly
 * schedule live. The sessions list is the Calendar's List view, so `/studio`,
 * a session and a booking light Calendar.
 *
 * Adding a section: a page under `app/pages/`, one line in `sections` (the
 * quiet group unless she opens it daily) — and, if it deserves a tab on the
 * phone, a line in `tabs` (five at most; everything else is reached through
 * More).
 *
 * `mainNav` / `footerNav` keep the old NavigationMenu shape for anything that
 * still reads them (the search palette).
 */
export function useNavigation() {
  const route = useRoute()

  /** The path is this one or under it */
  const under = (prefix: string) => route.path === prefix || route.path.startsWith(`${prefix}/`)

  /** The current page, or a page under it (/studio/clients/<id> keeps People lit) */
  function isActive(to: string): boolean {
    if (to === '/') {
      return route.path === '/'
    }
    // The members and their card print belong to People
    if (to === '/studio/clients' && under('/studio/members')) {
      return true
    }
    // Programs and the weekly schedule live in Settings
    if (to === '/settings' && under('/studio/programs')) {
      return true
    }
    const link = allLinks.value.find(item => item.to === to)
    if (link?.also?.some(path => path === '/studio' ? route.path === '/studio' : under(path))) {
      return true
    }
    return under(to)
  }

  const sections = computed<NavSection[]>(() => [
    {
      id: 'top',
      items: [
        { label: 'Today', icon: 'i-lucide-house', glyph: 'i-ph-house-fill', to: '/', color: 'tint' },
        { label: 'Calendar', icon: 'i-lucide-calendar-range', glyph: 'i-ph-calendar-fill', to: '/studio/calendar', color: 'red', also: ['/studio', '/studio/sessions', '/studio/bookings'] },
        { label: 'People', icon: 'i-lucide-users', glyph: 'i-ph-users-three-fill', to: '/studio/clients', color: 'blue' },
        { label: 'Money', icon: 'i-lucide-banknote', glyph: 'i-ph-wallet-fill', to: '/money', color: 'green' }
      ]
    },
    {
      id: 'more',
      label: 'More',
      icon: 'i-lucide-ellipsis',
      quiet: true,
      items: [
        { label: 'Courses', icon: 'i-lucide-graduation-cap', glyph: 'i-ph-graduation-cap-fill', to: '/studio/courses', color: 'teal' },
        { label: 'Events', icon: 'i-lucide-party-popper', glyph: 'i-ph-confetti-fill', to: '/studio/events', color: 'pink' },
        { label: 'Vouchers', icon: 'i-lucide-gift', glyph: 'i-ph-gift-fill', to: '/studio/vouchers', color: 'purple' },
        { label: 'Sales', icon: 'i-lucide-shopping-bag', glyph: 'i-ph-shopping-bag-fill', to: '/studio/sales', color: 'indigo' },
        { label: 'Invoices', icon: 'i-lucide-receipt-text', glyph: 'i-ph-receipt-fill', to: '/invoices', color: 'cyan' }
      ]
    }
  ])

  const settingsLink: NavLink = { label: 'Settings', icon: 'i-lucide-settings', glyph: 'i-ph-gear-six-fill', to: '/settings', color: 'gray' }

  /** Pages that live inside Settings: not in the sidebar, still in the search palette */
  const settingsPages: NavLink[] = [
    { label: 'Programs', icon: 'i-lucide-shapes', glyph: 'i-ph-shapes-fill', to: '/studio/programs', color: 'orange' },
    { label: 'Weekly Schedule', icon: 'i-lucide-calendar-cog', glyph: 'i-ph-calendar-dots-fill', to: '/settings/schedule', color: 'red' }
  ]

  const allLinks = computed<NavLink[]>(() => [...sections.value.flatMap(section => section.items), settingsLink])

  /** Every page the sidebar offers, flat, and the pages inside Settings — the search palette reads it */
  const links = computed<NavLink[]>(() => [...allLinks.value, ...settingsPages])

  const tabs: NavTab[] = [
    { label: 'Today', icon: 'i-lucide-house', activeIcon: 'i-ph-house-fill', color: 'tint', to: '/', match: ['/'] },
    { label: 'Calendar', icon: 'i-lucide-calendar-range', activeIcon: 'i-ph-calendar-fill', color: 'red', to: '/studio/calendar', match: ['/studio'], except: ['/studio/clients', '/studio/members', '/studio/programs', '/studio/courses', '/studio/events', '/studio/vouchers', '/studio/sales'] },
    { label: 'People', icon: 'i-lucide-users', activeIcon: 'i-ph-users-three-fill', color: 'blue', to: '/studio/clients', match: ['/studio/clients', '/studio/members'] },
    { label: 'Money', icon: 'i-lucide-wallet', activeIcon: 'i-ph-wallet-fill', color: 'green', to: '/money', match: ['/money'] },
    { label: 'More', icon: 'i-lucide-circle-ellipsis', activeIcon: 'i-ph-dots-three-circle-fill', color: 'gray', to: '/more', match: ['/more', '/studio/programs', '/studio/courses', '/studio/events', '/studio/vouchers', '/studio/sales', '/invoices', '/settings'] }
  ]

  function isTabActive(tab: NavTab): boolean {
    const hit = (prefix: string) => prefix === '/' ? route.path === '/' : under(prefix)
    return tab.match.some(hit) && !(tab.except ?? []).some(hit)
  }

  /**
   * Where the current page sits: its sidebar entry (the most specific one
   * that is active) and the section holding it — AppPage's breadcrumb. A
   * quiet section is not named in the crumbs ("Courses", not "More › Courses")
   */
  const current = computed(() => {
    const all = [...sections.value.flatMap(section => section.items.map(link => ({ link, section }))), { link: settingsLink, section: undefined }]
    const hits = all.filter(({ link }) => isActive(link.to))
    // The entry whose own path matches beats one lit through `also`
    const best = hits.sort((a, b) => Number(under(b.link.to)) - Number(under(a.link.to)) || b.link.to.length - a.link.to.length)[0]
    return best ? { link: best.link, section: best.section?.label && !best.section.quiet ? best.section : undefined } : null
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
