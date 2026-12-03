<script setup lang="ts">
import type {
  Counterparty,
  MoneyAccount,
  MoneyCategory,
  MoneyEntry,
  MonthSummary,
  YearSummary
} from '~/composables/useMoney'

/**
 * Money — the studio's cash book, a month at a time.
 *
 * Top to bottom the way it is used: the month's in / out / net and each
 * account's balance; the quick-add row (Milica types dozens of lines a
 * month, on her phone too); the month's lines; then the balances per
 * account and where the money came from and went. The Year tab adds the
 * twelve months up.
 *
 * The URL carries the state (`?month=2026-11&tab=year&account=…`), so the
 * back button and a shared link land on the same view.
 */
const route = useRoute()
const router = useRouter()
const api = useMoney()
const { can } = useAuth()
const toast = useToast()

// --- Where we are ------------------------------------------------------------------

const month = computed(() => {
  const value = String(route.query.month ?? '')
  return /^\d{4}-\d{2}$/.test(value) ? value : thisMonth()
})
const tab = computed<'month' | 'year'>(() => route.query.tab === 'year' ? 'year' : 'month')
const year = computed(() => {
  const value = Number(route.query.year)
  return Number.isInteger(value) && value > 2000 ? value : Number(month.value.slice(0, 4))
})

function go(query: Record<string, string | undefined>) {
  const next = Object.fromEntries(
    Object.entries({ ...route.query, ...query }).filter(([, value]) => value !== undefined && value !== '')
  )
  router.replace({ query: next })
}

function setMonth(value: string) {
  go({ month: value === thisMonth() ? undefined : value, tab: undefined, year: undefined })
}

// --- Data --------------------------------------------------------------------------

const accounts = ref<MoneyAccount[]>([])
const categories = ref<MoneyCategory[]>([])
const entries = ref<MoneyEntry[]>([])
const summary = ref<MonthSummary | null>(null)
const yearSummary = ref<YearSummary | null>(null)
const counterparties = ref<Counterparty[]>([])
const loading = ref(true)
const loadingYear = ref(false)
// Lines with a Fakturify invoice linked (entry id → its number), for the ledger's icon
const invoiceLinks = ref<Record<string, string>>({})
const invoicesApi = useInvoices()

async function loadInvoiceLinks() {
  try {
    const links = await invoicesApi.links(month.value)
    invoiceLinks.value = Object.fromEntries(links.map(link => [link.money_entry_id, link.number]))
  } catch {
    // Only an icon — the ledger works without it
    invoiceLinks.value = {}
  }
}

async function loadBook() {
  // Accounts and categories first: the first visit creates the defaults
  const [a, c] = await Promise.all([api.accounts(), api.categories()])
  accounts.value = a
  categories.value = c
}

async function loadMonth() {
  loading.value = true
  try {
    loadInvoiceLinks()
    const [list, sums] = await Promise.all([api.entries({ month: month.value }), api.summary(month.value)])
    entries.value = list
    summary.value = sums
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the month'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

async function loadYear() {
  loadingYear.value = true
  try {
    yearSummary.value = await api.year(year.value)
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the year'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loadingYear.value = false
  }
}

async function loadCounterparties() {
  try {
    counterparties.value = await api.counterparties()
  } catch {
    // Suggestions only — typing still works
  }
}

/** The sums are the API's to work out; re-read them after a line changes */
async function refreshSummary() {
  try {
    summary.value = await api.summary(month.value)
  } catch {
    // The line saved; a stale strip is not worth a toast
  }
}

onMounted(async () => {
  try {
    await loadBook()
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not open the book'), color: 'error', icon: 'i-lucide-circle-alert' })
    loading.value = false
    return
  }
  await Promise.all([
    tab.value === 'year' ? loadYear() : loadMonth(),
    loadCounterparties()
  ])
})

watch(month, () => {
  if (tab.value === 'month') {
    loadMonth()
  }
})
watch([tab, year], ([value]) => {
  if (value === 'year') {
    loadYear()
  } else if (!summary.value || summary.value.month !== month.value) {
    loadMonth()
  }
})

// --- Filters (on the month's lines, in the page) -------------------------------------

const accountFilter = computed(() => (route.query.account as string | undefined) || undefined)
const categoryFilter = computed(() => (route.query.category as string | undefined) || undefined)
const search = ref(String(route.query.q ?? ''))
watch(search, value => go({ q: value.trim() || undefined }))

const filtering = computed(() => !!(accountFilter.value || categoryFilter.value || search.value.trim()))

const visible = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return entries.value.filter(entry =>
    (!accountFilter.value || entry.account_id === accountFilter.value || entry.to_account_id === accountFilter.value)
    && (!categoryFilter.value || entry.category_id === categoryFilter.value)
    && (!needle
      || (entry.counterparty ?? '').toLowerCase().includes(needle)
      || (entry.note ?? '').toLowerCase().includes(needle)
      || String(entry.amount).includes(needle))
  )
})

const accountItems = computed(() => [
  { label: 'All accounts', value: 'all' },
  ...accounts.value
    .filter(a => !a.archived || entries.value.some(e => e.account_id === a.id || e.to_account_id === a.id))
    .map(a => ({ label: a.name, value: a.id, icon: accountIcon(a.kind) }))
])

const categoryItems = computed(() => [
  { label: 'All categories', value: 'all' },
  ...categories.value
    .filter(c => !c.archived || entries.value.some(e => e.category_id === c.id))
    .map(c => ({ label: `${c.direction === 'income' ? 'In' : 'Out'} · ${c.name}`, value: c.id, icon: c.icon ?? undefined }))
])

function toggleAccount(id: string) {
  go({ account: accountFilter.value === id ? undefined : id })
}

function toggleCategory(id: string) {
  go({ category: categoryFilter.value === id ? undefined : id })
}

function clearFilters() {
  search.value = ''
  go({ account: undefined, category: undefined, q: undefined })
}

const emptyLine = computed(() => {
  if (loading.value) {
    return 'Loading…'
  }
  if (!entries.value.length) {
    return `Nothing in ${monthLabel(month.value)} yet.${can('member') ? ' Type the first line above.' : ''}`
  }
  return 'Nothing matches — change or clear the filters.'
})

// --- Changing lines --------------------------------------------------------------------

const formOpen = ref(false)
const editing = ref<MoneyEntry | null>(null)

function openEntry(entry: MoneyEntry) {
  editing.value = entry
  formOpen.value = true
}

function sortLines(list: MoneyEntry[]) {
  return [...list].sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
}

async function added(entry: MoneyEntry) {
  if (entry.date.startsWith(month.value)) {
    entries.value = sortLines([entry, ...entries.value])
  } else {
    toast.add({
      title: `Added to ${monthLabel(entry.date.slice(0, 7))}`,
      description: 'The line is dated outside the month on screen.',
      color: 'info',
      icon: 'i-lucide-calendar'
    })
  }
  await Promise.all([refreshSummary(), loadCounterparties()])
}

async function saved(entry: MoneyEntry) {
  entries.value = entry.date.startsWith(month.value)
    ? sortLines(entries.value.map(e => (e.id === entry.id ? entry : e)))
    : entries.value.filter(e => e.id !== entry.id)
  await Promise.all([refreshSummary(), loadCounterparties()])
}

async function removed(entry: MoneyEntry) {
  entries.value = entries.value.filter(e => e.id !== entry.id)
  toast.add({ title: 'Line deleted', color: 'neutral', icon: 'i-lucide-trash-2' })
  await refreshSummary()
}
</script>

<template>
  <AppPage
    title="Money"
    :breadcrumb="[{ icon: 'i-lucide-house', to: '/' }, { label: 'Money' }]"
  >
    <template #actions>
      <UButton
        to="/money/settings"
        icon="i-lucide-settings-2"
        color="neutral"
        variant="ghost"
        aria-label="Accounts and categories"
        title="Accounts and categories"
      />
    </template>

    <!-- Month (or year) and the tab — sticky, so it never scrolls away -->
    <div class="sticky -top-4 z-20 -mx-4 -mt-2 flex flex-wrap items-center gap-2 bg-(--app-canvas) px-4 py-2 sm:-top-6 sm:-mx-6 sm:px-6">
      <div class="flex items-center gap-0.5 rounded-lg bg-elevated/70 p-0.5">
        <UButton
          icon="i-lucide-chevron-left"
          color="neutral"
          variant="ghost"
          size="sm"
          :aria-label="tab === 'year' ? 'Previous year' : 'Previous month'"
          @click="tab === 'year' ? go({ year: String(year - 1) }) : setMonth(shiftMonth(month, -1))"
        />
        <span class="min-w-32 text-center text-sm font-semibold text-highlighted tabular-nums">
          {{ tab === 'year' ? year : monthLabel(month) }}
        </span>
        <UButton
          icon="i-lucide-chevron-right"
          color="neutral"
          variant="ghost"
          size="sm"
          :aria-label="tab === 'year' ? 'Next year' : 'Next month'"
          @click="tab === 'year' ? go({ year: String(year + 1) }) : setMonth(shiftMonth(month, 1))"
        />
      </div>

      <UButton
        v-if="tab === 'month' && month !== thisMonth()"
        label="This month"
        color="neutral"
        variant="ghost"
        size="sm"
        @click="setMonth(thisMonth())"
      />

      <div class="ml-auto flex items-center gap-0.5 rounded-lg bg-elevated/70 p-0.5">
        <button
          v-for="option in [{ value: 'month', label: 'Month', icon: 'i-lucide-calendar' }, { value: 'year', label: 'Year', icon: 'i-lucide-calendar-range' }]"
          :key="option.value"
          type="button"
          class="flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
          :class="tab === option.value ? 'bg-default text-highlighted shadow-sm' : 'text-muted hover:text-default'"
          @click="go({ tab: option.value === 'year' ? 'year' : undefined, year: undefined })"
        >
          <UIcon
            :name="option.icon"
            class="size-3.5"
          />
          {{ option.label }}
        </button>
      </div>
    </div>

    <template v-if="tab === 'month'">
      <MoneyTotals
        :summary="summary"
        :loading="loading"
        @account="toggleAccount"
      />

      <MoneyQuickAdd
        v-if="can('member') && accounts.length"
        :accounts="accounts"
        :categories="categories"
        :counterparties="counterparties"
        :month="month"
        @added="added"
      />

      <div class="grid gap-2">
        <!-- Filters -->
        <div class="flex flex-wrap items-center gap-2">
          <UInput
            v-model="search"
            icon="i-lucide-search"
            placeholder="Search who, note or amount"
            size="sm"
            class="w-full sm:w-64"
          />
          <USelect
            :model-value="accountFilter ?? 'all'"
            :items="accountItems"
            size="sm"
            class="min-w-0 flex-1 sm:w-44 sm:flex-none"
            aria-label="Account"
            @update:model-value="(value: string) => go({ account: value === 'all' ? undefined : value })"
          />
          <USelect
            :model-value="categoryFilter ?? 'all'"
            :items="categoryItems"
            size="sm"
            class="min-w-0 flex-1 sm:w-56 sm:flex-none"
            aria-label="Category"
            @update:model-value="(value: string) => go({ category: value === 'all' ? undefined : value })"
          />
          <UButton
            v-if="filtering"
            label="Clear"
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            size="sm"
            @click="clearFilters"
          />
        </div>

        <MoneyLedger
          :entries="visible"
          :total="entries.length"
          :accounts="accounts"
          :categories="categories"
          :loading="loading"
          :empty="emptyLine"
          :invoice-links="invoiceLinks"
          @open="openEntry"
        />
      </div>

      <MoneyBalances
        :summary="summary"
        :loading="loading"
        @account="toggleAccount"
      />

      <MoneyBreakdown
        :summary="summary"
        :loading="loading"
        :active="categoryFilter"
        @category="toggleCategory"
      />
    </template>

    <MoneyYear
      v-else
      :year="yearSummary"
      :loading="loadingYear"
      @month="setMonth"
    />

    <MoneyEntryForm
      v-model:open="formOpen"
      :entry="editing"
      :accounts="accounts"
      :categories="categories"
      :counterparties="counterparties"
      @saved="saved"
      @removed="removed"
    />
  </AppPage>
</template>
