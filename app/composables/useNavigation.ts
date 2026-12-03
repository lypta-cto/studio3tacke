import type { NavigationMenuItem } from '@nuxt/ui'

/**
 * Single source of truth for the sidebar navigation.
 *
 * The app starts with two surfaces on purpose — Home and Settings. Every new
 * section is a page under `app/pages/` plus one line here; nothing else in the
 * shell needs to know about it.
 */
export function useNavigation() {
  const mainNav = computed<NavigationMenuItem[][]>(() => [
    [
      { label: 'Home', icon: 'i-lucide-house', to: '/' }
    ]
  ])

  const footerNav = computed<NavigationMenuItem[]>(() => [
    { label: 'Settings', icon: 'i-lucide-settings', to: '/settings' }
  ])

  return { mainNav, footerNav }
}
