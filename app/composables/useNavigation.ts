import type { NavigationMenuItem } from '@nuxt/ui'

/**
 * Single source of truth for the sidebar navigation.
 *
 * Every section is a page under `app/pages/` plus one line here; nothing else in the
 * shell needs to know about it. Groups are separate arrays, each opened by a
 * `type: 'label'` line (hidden when the sidebar is collapsed). A section with
 * pages under it sets `active` itself: its sub-pages are sibling routes, so
 * the router would not light it up on its own.
 */
export function useNavigation() {
  const route = useRoute()
  const under = (...prefixes: string[]) => prefixes.some(prefix => route.path === prefix || route.path.startsWith(`${prefix}/`))

  const mainNav = computed<NavigationMenuItem[][]>(() => [
    [
      { label: 'Home', icon: 'i-lucide-house', to: '/' }
    ],
    [
      { label: 'Studio', type: 'label' },
      { label: 'Sessions', icon: 'i-lucide-calendar-days', to: '/studio', active: route.path === '/studio' || under('/studio/sessions') },
      { label: 'Programs', icon: 'i-lucide-shapes', to: '/studio/programs' },
      { label: 'Participants', icon: 'i-lucide-users', to: '/studio/participants', active: under('/studio/participants') }
    ],
    [
      { label: 'Economy', type: 'label' },
      { label: 'Money', icon: 'i-lucide-banknote', to: '/money', active: under('/money') },
      { label: 'Invoices', icon: 'i-lucide-receipt-text', to: '/invoices', active: under('/invoices') }
    ]
  ])

  const footerNav = computed<NavigationMenuItem[]>(() => [
    { label: 'Settings', icon: 'i-lucide-settings', to: '/settings' }
  ])

  return { mainNav, footerNav }
}
