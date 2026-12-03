import type { IconTileColor } from '~/utils/colors'

/** One choice in the "+" action sheet */
export interface QuickAction {
  id: 'income' | 'expense' | 'transfer' | 'session' | 'voucher'
  label: string
  icon: string
  color: IconTileColor
  /** Not built yet: shown greyed out with this hint */
  comingSoon?: boolean
  run?: () => unknown
}

/**
 * What the one "+" asks: *what happened?* (docs/v1-spec.md, simplicity rules).
 *
 * Each choice routes to the page that owns the form, with `?add=<id>` in the
 * query; that page opens its sheet and clears the query (Money: the quick
 * add with the kind picked; Sessions: a new session). A screen that later
 * owns a new form adds its choice here and reads `?add=` the same way.
 */
export function useQuickActions() {
  const router = useRouter()
  const { can } = useAuth()

  const go = (path: string, add: string) => router.push({ path, query: { add } })

  const actions = computed<QuickAction[]>(() => {
    if (!can('member')) {
      return []
    }
    return [
      { id: 'income', label: 'Payment in', icon: 'i-lucide-arrow-down-left', color: 'green', run: () => go('/money', 'income') },
      { id: 'expense', label: 'Expense', icon: 'i-lucide-arrow-up-right', color: 'red', run: () => go('/money', 'expense') },
      { id: 'transfer', label: 'Transfer', icon: 'i-lucide-arrow-left-right', color: 'gray', run: () => go('/money', 'transfer') },
      { id: 'session', label: 'Session', icon: 'i-lucide-calendar-plus', color: 'orange', run: () => go('/studio', 'session') },
      { id: 'voucher', label: 'Voucher', icon: 'i-lucide-gift', color: 'purple', comingSoon: true }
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
        open(value as T)
        const { add: _drop, ...rest } = route.query
        router.replace({ query: rest })
      }
    }, { immediate: true })
  }

  return { actions, consumeAdd }
}
