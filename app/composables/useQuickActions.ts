import type { IconTileColor } from '~/utils/colors'

/** One choice in the "+" action sheet and on Home */
export interface QuickAction {
  id: string
  label: string
  icon: string
  color: IconTileColor
  /** The one to reach for first: drawn in the tint on Home */
  prominent?: boolean
  /** Not built yet: shown greyed out with this hint */
  comingSoon?: boolean
  run?: () => unknown
  /** A second question before the form ("Payment for?") */
  children?: QuickAction[]
  /** Its title */
  childrenTitle?: string
}

/** A labelled group of choices: People, Sell, Studio, Money */
export interface QuickGroup {
  id: string
  label: string
  actions: QuickAction[]
}

/** Sheets that open where she is, without going to another page */
export type QuickSheet = 'walkin' | 'client'

/** The four she uses daily, up front on Today and on top of the "+" (docs/ux-milica.md §6) */
export const DAILY_ACTIONS = ['walkin', 'payment', 'expense', 'session'] as const

/**
 * What the one "+" asks: *what happened?* (docs/v1-spec.md, simplicity rules).
 *
 * **Up front, the four she uses daily** (`daily`): Add person (find or add
 * someone, put them on a session, take the payment: `StudioWalkIn`), Payment
 * in (asks what for first), Expense, New session. **The rest behind More**
 * (`moreGroups`), in groups:
 *
 * - **People** — New profile (the profile only, no session), Join /
 *   membership (the tablet's form);
 * - **Sell** — Voucher, Product sale;
 * - **Studio** — Course block, Event, Service;
 * - **Money** — Transfer, Count the jar.
 *
 * `groups` still holds every choice in its group (the four included), for
 * anything that reads the whole set.
 *
 * A choice either opens a sheet right here (`sheet`, hosted by `QuickSheets`
 * inside the "+", or on Today) or routes to the page that owns the form with
 * `?add=<id>`; that page opens its sheet and clears the query (`consumeAdd`).
 * A screen that later owns a new form adds its choice here and reads `?add=`
 * the same way.
 */
export function useQuickActions() {
  const router = useRouter()
  const { can } = useAuth()

  /** The sheet open over the current page, if any */
  const sheet = useState<QuickSheet | null>('s3t-quick-sheet', () => null)
  /** Goes up when one of those sheets saved something: a page showing it re-reads */
  const changed = useState<number>('s3t-quick-changed', () => 0)

  const go = (path: string, add: string) => router.push({ path, query: { add } })
  const show = (which: QuickSheet) => {
    sheet.value = which
  }

  const paymentFor: QuickAction[] = [
    { id: 'booking', label: 'Workshop booking', icon: 'i-lucide-hand', color: 'red', run: () => go('/studio', 'booking') },
    { id: 'enrollment', label: 'Course block', icon: 'i-lucide-layers', color: 'teal', run: () => go('/studio/courses', 'enrollment') },
    { id: 'event', label: 'Event', icon: 'i-lucide-party-popper', color: 'pink', run: () => go('/studio/events', 'event') },
    { id: 'service', label: 'Service', icon: 'i-lucide-flame', color: 'orange', run: () => go('/studio/sales', 'service') },
    { id: 'voucher', label: 'Voucher', icon: 'i-lucide-gift', color: 'purple', run: () => go('/studio/vouchers', 'voucher') },
    { id: 'sale', label: 'Product sale', icon: 'i-lucide-shopping-bag', color: 'indigo', run: () => go('/studio/sales', 'sale') },
    { id: 'income', label: 'Other income', icon: 'i-lucide-arrow-down-left', color: 'green', run: () => go('/money', 'income') }
  ]

  const groups = computed<QuickGroup[]>(() => {
    if (!can('member')) {
      return []
    }
    return [
      {
        id: 'people',
        label: 'People',
        actions: [
          { id: 'walkin', label: 'Add person', icon: 'i-lucide-user-round-plus', color: 'tint', prominent: true, run: () => show('walkin') },
          { id: 'client', label: 'New profile', icon: 'i-lucide-contact-round', color: 'blue', run: () => show('client') },
          // The tablet's join form for a guest (and the membership card)
          { id: 'join', label: 'Join / membership', icon: 'i-lucide-id-card', color: 'orange', run: () => router.push('/join') }
        ]
      },
      {
        id: 'sell',
        label: 'Sell',
        actions: [
          { id: 'voucher', label: 'Voucher', icon: 'i-lucide-gift', color: 'purple', run: () => go('/studio/vouchers', 'voucher') },
          { id: 'sale', label: 'Product sale', icon: 'i-lucide-shopping-bag', color: 'indigo', run: () => go('/studio/sales', 'sale') }
        ]
      },
      {
        id: 'studio',
        label: 'Studio',
        actions: [
          { id: 'session', label: 'New session', icon: 'i-lucide-calendar-plus', color: 'red', run: () => go('/studio', 'session') },
          { id: 'enrollment', label: 'Course block', icon: 'i-lucide-layers', color: 'teal', run: () => go('/studio/courses', 'enrollment') },
          { id: 'event', label: 'Event', icon: 'i-lucide-party-popper', color: 'pink', run: () => go('/studio/events', 'event') },
          { id: 'service', label: 'Service', icon: 'i-lucide-flame', color: 'orange', run: () => go('/studio/sales', 'service') }
        ]
      },
      {
        id: 'money',
        label: 'Money',
        actions: [
          { id: 'payment', label: 'Payment in', icon: 'i-lucide-arrow-down-left', color: 'green', children: paymentFor, childrenTitle: 'Payment for' },
          { id: 'expense', label: 'Expense', icon: 'i-lucide-arrow-up-right', color: 'red', run: () => go('/money', 'expense') },
          { id: 'transfer', label: 'Transfer', icon: 'i-lucide-arrow-left-right', color: 'gray', run: () => go('/money', 'transfer') },
          { id: 'count', label: 'Count the jar', icon: 'i-lucide-coins', color: 'yellow', run: () => go('/money', 'count') }
        ]
      }
    ]
  })

  /** Every choice, in the groups' order */
  const actions = computed<QuickAction[]>(() => groups.value.flatMap(group => group.actions))

  const isDaily = (action: QuickAction) => (DAILY_ACTIONS as readonly string[]).includes(action.id)

  /** The four up front, in their order: Add person, Payment in, Expense, New session */
  const daily = computed<QuickAction[]>(() => DAILY_ACTIONS
    .map(id => actions.value.find(action => action.id === id))
    .filter((action): action is QuickAction => !!action))

  /** Everything else, still grouped — behind "More" */
  const moreGroups = computed<QuickGroup[]>(() => groups.value
    .map(group => ({ ...group, actions: group.actions.filter(action => !isDaily(action)) }))
    .filter(group => group.actions.length))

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

  return { groups, actions, daily, moreGroups, paymentFor, sheet, changed, consumeAdd }
}
