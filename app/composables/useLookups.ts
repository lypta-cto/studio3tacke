import type { MoneyAccount, MoneyCategory } from '~/composables/useMoney'
import type { Client, Program } from '~/composables/useStudio'
import type { Product, SalesPoint } from '~/composables/useSales'
import type { TeamMember } from '~/composables/useTeam'

/**
 * The short lists every form picks from — accounts, categories, programs,
 * the team, clients, products, sales points — read once per visit and shared
 * (`useState`), so opening the fifth sheet does not ask the API again.
 * `refresh(…)` re-reads the named lists after something was added.
 *
 *   const { accounts, ensure } = useLookups()
 *   onMounted(() => ensure('accounts', 'categories'))
 */
type Name = 'accounts' | 'categories' | 'programs' | 'team' | 'clients' | 'products' | 'salesPoints'

export function useLookups() {
  const accounts = useState<MoneyAccount[]>('lookup-accounts', () => [])
  const categories = useState<MoneyCategory[]>('lookup-categories', () => [])
  const programs = useState<Program[]>('lookup-programs', () => [])
  const team = useState<TeamMember[]>('lookup-team', () => [])
  const clients = useState<Client[]>('lookup-clients', () => [])
  const products = useState<Product[]>('lookup-products', () => [])
  const salesPoints = useState<SalesPoint[]>('lookup-sales-points', () => [])
  const loaded = useState<Partial<Record<Name, boolean>>>('lookup-loaded', () => ({}))

  const money = useMoney()
  const studio = useStudio()
  const sales = useSales()
  const teamApi = useTeam()

  const loaders: Record<Name, () => Promise<void>> = {
    accounts: async () => {
      accounts.value = await money.accounts()
    },
    categories: async () => {
      categories.value = await money.categories()
    },
    programs: async () => {
      programs.value = await studio.programs()
    },
    team: async () => {
      team.value = await teamApi.list({ include_inactive: true })
    },
    clients: async () => {
      clients.value = await studio.clients({ sort: 'name', include_archived: true })
    },
    products: async () => {
      products.value = await sales.products()
    },
    salesPoints: async () => {
      salesPoints.value = await sales.salesPoints()
    }
  }

  async function refresh(...names: Name[]) {
    await Promise.all(names.map(async (name) => {
      try {
        await loaders[name]()
        loaded.value = { ...loaded.value, [name]: true }
      } catch {
        // A form says what is missing; the page still works
      }
    }))
  }

  /** Loads the lists not loaded yet */
  function ensure(...names: Name[]) {
    return refresh(...names.filter(name => !loaded.value[name]))
  }

  const activeAccounts = computed(() => accounts.value.filter(a => !a.archived))
  /** The cash jar (the first cash account): every payment's default */
  const cashJar = computed(() => activeAccounts.value.find(a => a.kind === 'cash') ?? activeAccounts.value[0] ?? null)
  const activeTeam = computed(() => team.value.filter(t => t.active))

  return { accounts, categories, programs, team, clients, products, salesPoints, activeAccounts, cashJar, activeTeam, ensure, refresh }
}
