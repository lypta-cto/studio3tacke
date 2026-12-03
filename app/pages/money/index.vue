<script setup lang="ts">
import type {
  Balance,
  Book,
  Counterparty,
  EntryKind,
  ExpenseGroup,
  MoneyAccount,
  MoneyCategory,
  MoneyEntry,
  MonthSummary,
  YearSummary
} from '~/composables/useMoney'

/**
 * Money — the studio's cash book, a month at a time.
 *
 * Top to bottom the way it is used: the balance now (cash, bank, total, each
 * account with the month's + / −, and Count the Jar); the month's in / out /
 * net with refunds and count differences apart; the quick-add row (Milica
 * types dozens of lines a month, on her phone too); the month's lines; then
 * the expenses by group (marketing on its own line), payouts, where the
 * money came from and went, and the balances per account. The Year tab adds
 * the twelve months up.
 *
 * The book (Studio or Radnja — Milica's own shop) is switched from the
 * header's menu and remembered. The URL carries the rest
 * (`?month=2026-11&tab=year&account=…&group=marketing`), and `?line=<id>`
 * opens one line — every "paid" row elsewhere links here.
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
const balance = ref<Balance | null>(null)
const book = useBook()
const bookMeta = computed(() => BOOKS.find(b => b.value === book.value) ?? BOOKS[0]!)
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
    loadBalance()
    const [list, sums] = await Promise.all([api.entries({ month: month.value, book: book.value }), api.summary(month.value, book.value)])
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
    yearSummary.value = await api.year(year.value, book.value)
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

async function loadBalance() {
  try {
    balance.value = await api.balance()
  } catch {
    // The month still shows; the balance strip waits for the next load
  }
}

/** The sums are the API's to work out; re-read them after a line changes */
async function refreshSummary() {
  try {
    const [sums] = await Promise.all([api.summary(month.value, book.value), loadBalance()])
    summary.value = sums
  } catch {
    // The line saved; a stale strip is not worth a toast
  }
}

function setBook(value: Book) {
  book.value = value
}

watch(book, () => {
  if (tab.value === 'year') {
    loadYear()
  } else {
    loadMonth()
  }
})

const bookMenu = computed(() => [
  BOOKS.map(b => ({
    label: b.long,
    type: 'checkbox' as const,
    checked: book.value === b.value,
    onUpdateChecked: () => setBook(b.value)
  })),
  [{ label: 'Accounts and Categories', icon: 'i-lucide-settings-2', to: '/money/settings' }]
])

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
const groupFilter = computed(() => (route.query.group as ExpenseGroup | undefined) || undefined)
const search = ref(String(route.query.q ?? ''))
watch(search, value => go({ q: value.trim() || undefined }))

const filtering = computed(() => !!(accountFilter.value || categoryFilter.value || groupFilter.value || search.value.trim()))
const groupOf = computed(() => Object.fromEntries(categories.value.map(c => [c.id, c.group])))

const visible = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return entries.value.filter(entry =>
    (!accountFilter.value || entry.account_id === accountFilter.value || entry.to_account_id === accountFilter.value)
    && (!categoryFilter.value || entry.category_id === categoryFilter.value)
    && (!groupFilter.value || (entry.kind === 'expense' && groupOf.value[entry.category_id ?? ''] === groupFilter.value))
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

function toggleGroup(group: string) {
  go({ group: groupFilter.value === group ? undefined : group, category: undefined })
}

function clearFilters() {
  search.value = ''
  go({ account: undefined, category: undefined, group: undefined, q: undefined })
}

const emptyLine = computed(() => {
  if (loading.value) {
    return 'Loading…'
  }
  if (!entries.value.length) {
    return `Nothing in ${monthLabel(month.value)} yet.${can('member') ? ' Add the first line above.' : ''}`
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

// --- The quick-add sheet (the "+", and "Add Line" on a phone) -------------------------

const addOpen = ref(false)
const addKind = ref<EntryKind | undefined>(undefined)

function openAdd(kind?: EntryKind) {
  addKind.value = kind
  addOpen.value = true
}

// The "+" (Expense, Transfer, Payment in → Other income): the guided form
const lineOpen = ref(false)
const lineKind = ref<Exclude<EntryKind, 'refund'>>('expense')

function openLine(kind: Exclude<EntryKind, 'refund'>) {
  lineKind.value = kind
  lineOpen.value = true
}

// `?line=<id>`: open that line (the links from bookings, vouchers, sales…)
watch(() => route.query.line, async (value) => {
  if (typeof value !== 'string' || !value) {
    return
  }
  try {
    const entry = entries.value.find(e => e.id === value) ?? await api.entry(value)
    if (!accounts.value.length) {
      await loadBook()
    }
    openEntry(entry)
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not open that line'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
  go({ line: undefined })
}, { immediate: true })

// The jar count
const countOpen = ref(false)

// The "+": Payment in → Other income, Expense, Transfer, Count the jar
useQuickActions().consumeAdd(['income', 'expense', 'transfer', 'count'] as const, (what) => {
  if (what === 'count') {
    countOpen.value = true
  } else {
    openLine(what)
  }
})

async function counted() {
  await loadMonth()
}

const periodItems = [
  { label: 'Month', value: 'month' as const },
  { label: 'Year', value: 'year' as const }
]

function setTab(value: 'month' | 'year') {
  go({ tab: value === 'year' ? 'year' : undefined, year: undefined })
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
    :description="book === 'radnja' ? 'Radnja (Milica) — her own shop book' : undefined"
  >
    <template #actions>
      <UDropdownMenu
        :items="bookMenu"
        :content="{ align: 'end', sideOffset: 8 }"
      >
        <UButton
          :label="bookMeta.label"
          trailing-icon="i-lucide-chevron-down"
          color="primary"
          variant="ghost"
          class="px-2 py-1.5"
          aria-label="Book, accounts and categories"
        />
      </UDropdownMenu>
    </template>

    <!-- The period, and month or year -->
    <template #header>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-3">
        <div class="flex min-w-0 items-center gap-1">
          <UButton
            icon="i-lucide-chevron-left"
            color="primary"
            variant="ghost"
            class="p-1.5"
            :aria-label="tab === 'year' ? 'Previous year' : 'Previous month'"
            @click="tab === 'year' ? go({ year: String(year - 1) }) : setMonth(shiftMonth(month, -1))"
          />
          <span class="min-w-36 text-center text-headline tabular-nums text-highlighted">
            {{ tab === 'year' ? year : monthLabel(month) }}
          </span>
          <UButton
            icon="i-lucide-chevron-right"
            color="primary"
            variant="ghost"
            class="p-1.5"
            :aria-label="tab === 'year' ? 'Next year' : 'Next month'"
            @click="tab === 'year' ? go({ year: String(year + 1) }) : setMonth(shiftMonth(month, 1))"
          />
          <UButton
            v-if="tab === 'month' && month !== thisMonth()"
            label="This Month"
            color="primary"
            variant="soft"
            size="sm"
            class="ms-1"
            @click="setMonth(thisMonth())"
          />
        </div>

        <SegmentedControl
          :model-value="tab"
          :items="periodItems"
          label="Period"
          class="w-full sm:ms-auto sm:w-48"
          @update:model-value="setTab"
        />
      </div>
    </template>

    <template v-if="tab === 'month'">
      <!-- Phone: the quick add opens in a sheet -->
      <ListSection
        v-if="can('member') && accounts.length"
        class="lg:hidden"
      >
        <ListRow
          title="Add Line"
          icon="i-lucide-plus"
          tint
          @click="openAdd()"
        />
      </ListSection>

      <!--
        Phone: one column — balance, the month, the lines, groups, categories,
        balances. Wide: the balance on the left; the month and where the money
        went on the right; then the quick add, the lines, the categories and
        the balances across the page.
      -->
      <div class="grid gap-7 lg:grid-cols-2 lg:items-start lg:gap-x-6 lg:gap-y-8">
        <div class="contents lg:flex lg:flex-col lg:gap-7">
          <MoneyBalance
            class="order-1 lg:order-none"
            :balance="balance"
            :accounts="summary?.accounts"
            :loading="loading"
            :active="accountFilter"
            :can-count="can('member')"
            @account="toggleAccount"
            @count="countOpen = true"
          />
        </div>
        <div class="contents lg:flex lg:flex-col lg:gap-7">
          <MoneyTotals
            class="order-2 lg:order-none"
            :summary="summary"
            :loading="loading"
          />
          <MoneyGroups
            class="order-4 lg:order-none"
            :summary="summary"
            :loading="loading"
            :active="groupFilter"
            stack
            @group="toggleGroup"
          />
        </div>

        <!-- On a wide screen the quick add stays on the page: dozens of lines a month -->
        <div
          v-if="can('member') && accounts.length"
          class="hidden lg:col-span-2 lg:block"
        >
          <MoneyQuickAdd
            :accounts="accounts"
            :categories="categories"
            :counterparties="counterparties"
            :month="month"
            @added="added"
          />
        </div>

        <div class="order-3 flex min-w-0 flex-col gap-4 lg:order-none lg:col-span-2">
          <!-- Filters -->
          <div class="flex flex-wrap items-center gap-2">
            <UInput
              v-model="search"
              icon="i-lucide-search"
              placeholder="Search who, note or amount"
              class="w-full sm:w-64"
              :ui="{ base: 'bg-default' }"
            />
            <USelect
              :model-value="accountFilter ?? 'all'"
              :items="accountItems"
              class="min-w-0 flex-1 sm:w-44 sm:flex-none"
              :ui="{ base: 'bg-default' }"
              aria-label="Account"
              @update:model-value="(value: string) => go({ account: value === 'all' ? undefined : value })"
            />
            <USelect
              :model-value="categoryFilter ?? 'all'"
              :items="categoryItems"
              class="min-w-0 flex-1 sm:w-56 sm:flex-none"
              :ui="{ base: 'bg-default' }"
              aria-label="Category"
              @update:model-value="(value: string) => go({ category: value === 'all' ? undefined : value })"
            />
            <UButton
              v-if="filtering"
              label="Clear"
              color="primary"
              variant="ghost"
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

        <MoneyBreakdown
          class="order-5 lg:order-none lg:col-span-2"
          :summary="summary"
          :loading="loading"
          :active="categoryFilter"
          @category="toggleCategory"
        />

        <div class="order-6 min-w-0 lg:order-none lg:col-span-2">
          <MoneyBalances
            :summary="summary"
            :loading="loading"
            @account="toggleAccount"
          />
        </div>
      </div>
    </template>

    <MoneyYear
      v-else
      :year="yearSummary"
      :loading="loadingYear"
      @month="setMonth"
    />

    <!-- The quick add as an iOS form: stays open for the next line -->
    <AppSheet
      v-model:open="addOpen"
      title="New Line"
      hide-cancel
      done-label="Done"
      @done="addOpen = false"
    >
      <MoneyQuickAdd
        v-if="accounts.length"
        stacked
        :kind="addKind"
        :accounts="accounts"
        :categories="categories"
        :counterparties="counterparties"
        :month="month"
        @added="added"
      />
      <div
        v-else
        class="flex justify-center py-10"
      >
        <USkeleton class="h-6 w-1/2" />
      </div>
    </AppSheet>

    <MoneyLineForm
      v-model:open="lineOpen"
      :kind="lineKind"
      lock-kind
      @added="added"
    />
    <MoneyCountForm
      v-model:open="countOpen"
      @saved="counted"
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
