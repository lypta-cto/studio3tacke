import type { IconTileColor } from '~/utils/colors'

/** One choice in the "+" action sheet */
export interface QuickAction {
  id: string
  label: string
  icon: string
  color: IconTileColor
  /** Not built yet: shown greyed out with this hint */
  comingSoon?: boolean
  run?: () => unknown
  /** A second question before the form ("Payment for?") */
  children?: QuickAction[]
  /** Its title */
  childrenTitle?: string
}

/**
 * What the one "+" asks: *what happened?* (docs/v1-spec.md, simplicity rules).
 * Payment in · Expense · Transfer · Session · Voucher; Payment in asks what
 * for first (a workshop booking, a course block, an event, a service, a
 * voucher, a product sale, other income).
 *
 * Each choice routes to the page that owns the form, with `?add=<id>` in the
 * query; that page opens its sheet and clears the query. A screen that later
 * owns a new form adds its choice here and reads `?add=` the same way.
 */
export function useQuickActions() {
  const router = useRouter()
  const { can } = useAuth()

  const go = (path: string, add: string) => router.push({ path, query: { add } })

  const paymentFor: QuickAction[] = [
    { id: 'booking', label: 'Workshop booking', icon: 'i-lucide-hand', color: 'red', run: () => go('/studio', 'booking') },
    { id: 'enrollment', label: 'Course block', icon: 'i-lucide-layers', color: 'teal', run: () => go('/studio/courses', 'enrollment') },
    { id: 'event', label: 'Event', icon: 'i-lucide-party-popper', color: 'pink', run: () => go('/studio/events', 'event') },
    { id: 'service', label: 'Service', icon: 'i-lucide-flame', color: 'orange', run: () => go('/studio/sales', 'service') },
    { id: 'voucher', label: 'Voucher', icon: 'i-lucide-gift', color: 'purple', run: () => go('/studio/vouchers', 'voucher') },
    { id: 'sale', label: 'Product sale', icon: 'i-lucide-shopping-bag', color: 'indigo', run: () => go('/studio/sales', 'sale') },
    { id: 'income', label: 'Other income', icon: 'i-lucide-arrow-down-left', color: 'green', run: () => go('/money', 'income') }
  ]

  const actions = computed<QuickAction[]>(() => {
    if (!can('member')) {
      return []
    }
    return [
      { id: 'payment', label: 'Payment in', icon: 'i-lucide-arrow-down-left', color: 'green', children: paymentFor, childrenTitle: 'Payment for' },
      { id: 'expense', label: 'Expense', icon: 'i-lucide-arrow-up-right', color: 'red', run: () => go('/money', 'expense') },
      { id: 'transfer', label: 'Transfer', icon: 'i-lucide-arrow-left-right', color: 'gray', run: () => go('/money', 'transfer') },
      { id: 'session', label: 'Session', icon: 'i-lucide-calendar-plus', color: 'orange', run: () => go('/studio', 'session') },
      { id: 'voucher', label: 'Voucher', icon: 'i-lucide-gift', color: 'purple', run: () => go('/studio/vouchers', 'voucher') }
    ]
  })

  /**
   * For the page that owns a form: call with the ids it handles; returns the
   * one asked for (once) and clears `?add=` so a reload or back does not
   * reopen the sheet.
   */
  function consumeAdd<T extends string>(ids: readonly T[], open: (id: T) => void) {
    const route = useRoute()
    watch(() => route.query.add, (value) => {
      if (typeof value === 'string' && (ids as readonly string[]).includes(value)) {
        // After the page's own data has started to load, so the sheet opens on a ready page
        nextTick(() => open(value as T))
        const { add: _drop, ...rest } = route.query
        router.replace({ query: rest })
      }
    }, { immediate: true })
  }

  return { actions, paymentFor, consumeAdd }
}
