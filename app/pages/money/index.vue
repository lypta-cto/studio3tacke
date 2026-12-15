<script setup lang="ts">
import type { DtColumn, DtGroup, DtTab, DtTotal } from '~/utils/dataTable'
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
 * Money — the studio's cash book, a month at a time, in the Clean list
 * recipe (docs/style.md → A list page):
 *
 * - the bar: Economy › Money with the month's line count; the book menu;
 * - the period row: ‹ month ›, This month, Month / Year, Count the jar;
 * - **KPI tiles**: the balance per account (a tile filters the ledger to
 *   it), then the total, each with the month's + / −;
 * - the quick-add row (desk; Milica types dozens of lines a month);
 * - **the ledger as one sheet** (DataTable): tabs = the kinds (All · In ·
 *   Out · Transfers · Refunds) with counts, tools = account pills, the
 *   category, Clear, and the totals of what is shown; rows with tabular
 *   amounts in Geist Mono, a band per day with its + / −; on a phone, two
 *   line rows;
 * - then the month (refunds, count differences, before payouts, to
 *   invoice), the expenses by group (marketing on its own line), payouts,
 *   where the money came from and went, and the balances per account. The
 *   Year tab adds the twelve months up.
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

/** The sheet's tab: which kind of line (the query's `kind`) */
const KIND_TABS: { key: string, label: string, kinds: EntryKind[] }[] = [
  { key: 'all', label: 'All', kinds: ['income', 'expense', 'transfer', 'refund'] },
  { key: 'in', label: 'In', kinds: ['income'] },
  { key: 'out', label: 'Out', kinds: ['expense'] },
  { key: 'transfer', label: 'Transfers', kinds: ['transfer'] },
  { key: 'refund', label: 'Refunds', kinds: ['refund'] }
]
const kindTab = computed({
  get: () => KIND_TABS.some(t => t.key === route.query.kind) ? String(route.query.kind) : 'all',
  set: (value: string) => go({ kind: value === 'all' ? undefined : value })
})
const groupOf = computed(() => Object.fromEntries(categories.value.map(c => [c.id, c.group])))

/** The lines the filters and the search let through, before the kind tab */
const narrowed = computed(() => {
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

const visible = computed(() => {
  const kinds = KIND_TABS.find(t => t.key === kindTab.value)?.kinds ?? []
  return narrowed.value.filter(entry => kinds.includes(entry.kind))
})

const kindTabs = computed<DtTab[]>(() => KIND_TABS
  .map(t => ({ key: t.key, label: t.label, n: narrowed.value.filter(e => t.kinds.includes(e.kind)).length, sep: t.key === 'refund' }))
  .filter(t => t.key !== 'refund' || t.n || kindTab.value === 'refund'))

// --- The ledger's sheet ------------------------------------------------------------

const accountName = (id: string | null) => accounts.value.find(a => a.id === id)?.name ?? '—'
const categoryOf = (id: string | null) => categories.value.find(c => c.id === id) ?? null

function lineTitle(entry: MoneyEntry) {
  return entry.counterparty ?? entry.note ?? (entry.kind === 'transfer' ? 'Transfer' : categoryOf(entry.category_id)?.name ?? '—')
}

function lineWhere(entry: MoneyEntry) {
  return entry.kind === 'transfer'
    ? `${accountName(entry.account_id)} → ${accountName(entry.to_account_id)}`
    : accountName(entry.account_id)
}

function lineAmount(entry: MoneyEntry) {
  return `${ENTRY_KINDS[entry.kind].sign}${formatNumber(entry.amount)}`
}

/** The invoice glyph: linked (green), still owed (amber), or nothing */
function invoiceMark(entry: MoneyEntry) {
  const number = invoiceLinks.value[entry.id]
  if (number) {
    return { icon: 'i-lucide-receipt-text', class: 'text-money-in', title: `Invoice ${number} (Fakturify)` }
  }
  if (entry.needs_invoice) {
    return { icon: 'i-lucide-receipt-text', class: 'text-amber', title: 'Needs an invoice (company customer)' }
  }
  return null
}

const KIND_DOT: Record<EntryKind, 'in' | 'out' | 'quiet'> = { income: 'in', expense: 'out', transfer: 'quiet', refund: 'out' }

const ledgerColumns = computed<DtColumn<MoneyEntry>[]>(() => [
  { key: 'what', label: 'Who · note', width: 260, min: 160, flex: true, locked: true, freeze: true, sort: e => lineTitle(e).toLowerCase(), text: lineTitle },
  { key: 'kind', label: 'Kind', width: 96, sort: e => ENTRY_KINDS[e.kind].short, text: e => ENTRY_KINDS[e.kind].label },
  { key: 'category', label: 'Category', width: 190, sort: e => categoryOf(e.category_id)?.name ?? null, text: e => (e.kind === 'transfer' ? '' : categoryOf(e.category_id)?.name ?? '') },
  { key: 'account', label: 'Account', width: 170, sort: lineWhere, text: lineWhere },
  { key: 'date', label: 'Date', width: 96, sort: e => e.date, first: 'desc', text: e => shortDate(e.date) ?? e.date, off: true },
  { key: 'amount', label: 'Amount', width: 140, align: 'right', sort: e => (ENTRY_KINDS[e.kind].sign === '−' ? -e.amount : e.amount), first: 'desc', text: e => `${lineAmount(e)} ${e.currency}`, csv: e => `${ENTRY_KINDS[e.kind].sign === '−' ? '-' : ''}${e.amount}` },
  { key: 'invoice', label: '', width: 44, locked: true, end: true }
])

const ledgerGroups: DtGroup<MoneyEntry>[] = [
  { key: 'day', label: 'Day', icon: 'i-lucide-calendar', by: e => e.date, rank: key => -Number(key.replaceAll('-', '')) },
  { key: 'account', label: 'Account', icon: 'i-lucide-wallet', by: e => accountName(e.account_id) },
  { key: 'category', label: 'Category', icon: 'i-lucide-tag', by: e => (e.kind === 'transfer' ? 'Transfers' : categoryOf(e.category_id)?.name ?? 'No category') }
]

function dayLabel(date: string) {
  return relativeDay(date) ?? `${weekdayOf(date)} ${shortDate(date)}`
}

/** A band's + / −, per currency, from its lines */
function bandFlow(rows: MoneyEntry[]) {
  const byCurrency = new Map<string, { in: number, out: number }>()
  for (const entry of rows) {
    const sum = byCurrency.get(entry.currency) ?? { in: 0, out: 0 }
    if (entry.kind === 'income') {
      sum.in += entry.amount
    } else if (entry.kind === 'expense' || entry.kind === 'refund') {
      sum.out += entry.amount
    }
    byCurrency.set(entry.currency, sum)
  }
  return [...byCurrency].map(([currency, sum]) => ({ currency, ...sum })).filter(f => f.in || f.out)
}

/** The totals chip follows the tab, the filters and the search */
const ledgerTotals = computed<DtTotal[]>(() => {
  const flows = bandFlow(visible.value)
  const first = flows[0]
  if (!first) {
    return [{ value: `${visible.value.length} ${visible.value.length === 1 ? 'line' : 'lines'}`, strong: true }]
  }
  return [
    { value: `${visible.value.length} ${visible.value.length === 1 ? 'line' : 'lines'}`, strong: true },
    ...(first.in ? [{ value: `+${formatNumber(first.in)}`, icon: 'i-lucide-arrow-down-left', title: `In, ${first.currency}` }] : []),
    ...(first.out ? [{ value: `−${formatNumber(first.out)}`, icon: 'i-lucide-arrow-up-right', title: `Out, ${first.currency}` }] : [])
  ]
})

function openRow(entry: MoneyEntry) {
  if (can('member')) {
    openEntry(entry)
  }
}

// --- The balance tiles -------------------------------------------------------------

const balanceRows = computed(() => (balance.value?.accounts ?? []).filter(a => !a.archived || a.balance))
const balanceTotals = computed(() => {
  const all = balance.value?.totals ?? []
  const some = all.filter(t => t.total || t.cash || t.bank || t.other)
  return some.length ? some : all.slice(0, 1)
})
/** Tiles across on a desk: all of them up to five, then even rows (6 → 3 + 3, 7–8 → 4 + 4) */
const tileCount = computed(() => {
  const n = balanceRows.value.length + balanceTotals.value.length
  return n <= 5 ? Math.max(2, n) : n === 6 ? 3 : 4
})

/** The month's money in and out of one account (transfers and the other book included) */
function accountFlow(accountId: string, currency: string) {
  const row = summary.value?.accounts.find(a => a.account_id === accountId && a.currency === currency)
  if (!row) {
    return null
  }
  const other = row.other_books + (row.adjustments ?? 0)
  return { in: row.income + row.transfers_in + Math.max(other, 0), out: row.expense + row.transfers_out + Math.max(-other, 0) }
}

/** All the accounts in one currency: transfers cancel out */
function totalFlow(currency: string) {
  const rows = (summary.value?.accounts ?? []).filter(a => a.currency === currency)
  if (!rows.length) {
    return null
  }
  return rows.reduce((sum, row) => {
    const other = row.other_books + (row.adjustments ?? 0)
    return { in: sum.in + row.income + Math.max(other, 0), out: sum.out + row.expense + Math.max(-other, 0) }
  }, { in: 0, out: 0 })
}

const jar = computed(() => balanceRows.value.find(a => a.kind === 'cash' && !a.archived) ?? null)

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

const ledgerAccounts = computed(() => accounts.value
  .filter(a => !a.archived || entries.value.some(e => e.account_id === a.id || e.to_account_id === a.id)))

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
    :count="tab === 'month' && !loading ? entries.length : null"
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
          color="neutral"
          variant="ghost"
          size="sm"
          aria-label="Book, accounts and categories"
        />
      </UDropdownMenu>
    </template>

    <!-- The period: ‹ month ›, back to now, month or year, the jar -->
    <template #header>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-3">
        <div class="flex min-w-0 items-center gap-0.5">
          <button
            type="button"
            class="ax-icon-btn pointer-coarse:size-11"
            :aria-label="tab === 'year' ? 'Previous year' : 'Previous month'"
            @click="tab === 'year' ? go({ year: String(year - 1) }) : setMonth(shiftMonth(month, -1))"
          >
            <UIcon
              name="i-lucide-chevron-left"
              class="ax-i"
            />
          </button>
          <span class="min-w-32 text-center text-[15px] font-semibold tracking-[-0.01em] tabular-nums text-ink">
            {{ tab === 'year' ? year : monthLabel(month) }}
          </span>
          <button
            type="button"
            class="ax-icon-btn pointer-coarse:size-11"
            :aria-label="tab === 'year' ? 'Next year' : 'Next month'"
            @click="tab === 'year' ? go({ year: String(year + 1) }) : setMonth(shiftMonth(month, 1))"
          >
            <UIcon
              name="i-lucide-chevron-right"
              class="ax-i"
            />
          </button>
          <UButton
            v-if="tab === 'month' && month !== thisMonth()"
            label="This month"
            color="primary"
            variant="soft"
            size="sm"
            class="ms-1 rounded-full"
            @click="setMonth(thisMonth())"
          />
        </div>

        <div class="flex w-full items-center gap-2 sm:ms-auto sm:w-auto">
          <SegmentedControl
            :model-value="tab"
            :items="periodItems"
            label="Period"
            size="sm"
            class="flex-1 sm:w-40 sm:flex-none"
            @update:model-value="setTab"
          />
          <UButton
            v-if="can('member') && jar && tab === 'month'"
            label="Count the jar"
            icon="i-lucide-hand-coins"
            color="neutral"
            variant="outline"
            @click="countOpen = true"
          />
        </div>
      </div>
    </template>

    <template v-if="tab === 'month'">
      <!-- The balance now: a tile per account (it filters the lines), then the total -->
      <section aria-label="Balance">
        <div
          v-if="!balance"
          class="ax-kpis"
          style="--ax-kpis: 4"
        >
          <KpiTile
            v-for="n in 4"
            :key="n"
            :label="n === 4 ? 'Total' : 'Account'"
            icon="i-lucide-wallet"
            value="—"
            :count="false"
            foot=" "
          />
        </div>
        <div
          v-else
          class="ax-kpis ax-stagger"
          :style="{ '--ax-kpis': tileCount }"
        >
          <KpiTile
            v-for="row in balanceRows"
            :key="`${row.account_id}-${row.currency}`"
            :label="row.name"
            :icon="accountIcon(row.kind)"
            :color="row.archived ? 'gray' : ACCOUNT_TILE[row.kind]"
            :value="formatMoney(row.balance, row.currency)"
            :negative="row.balance < 0"
            :active="accountFilter === row.account_id"
            @click="toggleAccount(row.account_id)"
          >
            <template #foot>
              <template v-if="accountFlow(row.account_id, row.currency) && (accountFlow(row.account_id, row.currency)!.in || accountFlow(row.account_id, row.currency)!.out)">
                <span class="s3t-in font-mono">+{{ formatNumber(accountFlow(row.account_id, row.currency)!.in) }}</span>
                <span class="text-ink-3"> · </span>
                <span class="s3t-out font-mono">−{{ formatNumber(accountFlow(row.account_id, row.currency)!.out) }}</span>
                <span class="text-ink-3"> in {{ monthLabel(month, 'short').split(' ')[0] }}</span>
              </template>
              <span
                v-else
                class="text-ink-3"
              >Nothing in {{ monthLabel(month, 'short').split(' ')[0] }}</span>
            </template>
          </KpiTile>
          <KpiTile
            v-for="t in balanceTotals"
            :key="`total-${t.currency}`"
            :label="balanceTotals.length > 1 ? `Total · ${t.currency}` : 'Total'"
            icon="i-lucide-sigma"
            color="tint"
            :value="formatMoney(t.total, t.currency)"
            :negative="t.total < 0"
          >
            <template #foot>
              <template v-if="totalFlow(t.currency) && (totalFlow(t.currency)!.in || totalFlow(t.currency)!.out)">
                <span class="s3t-in font-mono">+{{ formatNumber(totalFlow(t.currency)!.in) }}</span>
                <span class="text-ink-3"> · </span>
                <span class="s3t-out font-mono">−{{ formatNumber(totalFlow(t.currency)!.out) }}</span>
                <span class="text-ink-3"> in {{ monthLabel(month, 'short').split(' ')[0] }}</span>
              </template>
              <span
                v-else
                class="text-ink-3"
              >Every account, every book</span>
            </template>
          </KpiTile>
        </div>
      </section>

      <!-- Phone: the quick add opens in a sheet -->
      <ListSection
        v-if="can('member') && accounts.length"
        class="lg:hidden"
      >
        <ListRow
          title="Add line"
          icon="i-lucide-plus"
          tint
          @click="openAdd()"
        />
      </ListSection>

      <!-- On a desk the quick add stays on the page: dozens of lines a month -->
      <div
        v-if="can('member') && accounts.length"
        class="ax-rise hidden lg:block"
        style="--ax-i: 3"
      >
        <MoneyQuickAdd
          :accounts="accounts"
          :categories="categories"
          :counterparties="counterparties"
          :month="month"
          @added="added"
        />
      </div>

      <!-- The ledger: one sheet — kinds as tabs, filters as tools, a band per day -->
      <DataTable
        v-model:tab="kindTab"
        class="ax-rise"
        style="--ax-i: 4"
        :rows="visible"
        :columns="ledgerColumns"
        :row-key="(e: MoneyEntry) => e.id"
        :tabs="kindTabs"
        tabs-label="Kind of line"
        :groups="ledgerGroups"
        default-group="day"
        :totals="ledgerTotals"
        :default-sort="{ key: 'date', dir: 'desc' }"
        :loading="loading"
        :page-sizes="[100, 200, 500]"
        storage-key="money-ledger"
        export-name="money-lines"
        @open="openRow"
      >
        <template #tabs-end>
          <SearchWell
            v-model="search"
            placeholder="Search who, note or amount"
          />
        </template>

        <template #tools>
          <button
            v-for="a in ledgerAccounts"
            :key="a.id"
            type="button"
            class="dt-pill"
            :class="accountFilter === a.id && 'dt-pill--on'"
            :aria-pressed="accountFilter === a.id"
            @click="toggleAccount(a.id)"
          >
            <UIcon
              :name="accountIcon(a.kind)"
              class="dt-ic"
            />
            {{ a.name }}
            <UIcon
              v-if="accountFilter === a.id"
              name="i-lucide-x"
              class="dt-ic dt-pill__x"
            />
          </button>
          <span
            v-if="ledgerAccounts.length"
            class="dt-sep"
          />
          <USelectMenu
            :model-value="categoryFilter ?? 'all'"
            :items="categoryItems"
            value-key="value"
            :search-input="{ placeholder: 'Category…' }"
            size="sm"
            class="w-auto min-w-36 rounded-full"
            :ui="{ base: 'h-[30px] rounded-full bg-(--wb-raised) ring-1 ring-inset ring-line-strong text-[12px] font-medium text-ink-2 hover:bg-(--wb-fill) pointer-coarse:h-9', content: 'min-w-60' }"
            aria-label="Category"
            @update:model-value="(value: string) => go({ category: value === 'all' ? undefined : value })"
          />
          <span
            v-if="groupFilter"
            class="dt-pill dt-pill--on"
          >
            {{ groupMeta(groupFilter).label }}
            <button
              type="button"
              class="dt-pill__x inline-flex"
              aria-label="Show every group"
              @click="toggleGroup(groupFilter)"
            >
              <UIcon
                name="i-lucide-x"
                class="dt-ic"
              />
            </button>
          </span>
          <button
            v-if="filtering"
            type="button"
            class="ax-clear"
            @click="clearFilters"
          >
            Clear
          </button>
        </template>

        <template #band="{ group, band }">
          <template v-if="group === 'day'">
            <span class="dt-band__title">{{ dayLabel(band.key) }}</span>
            <span class="dt-band__n">{{ band.rows.length }}</span>
            <span
              v-for="f in bandFlow(band.rows)"
              :key="f.currency"
              class="dt-band__hint font-mono"
            >
              <span
                v-if="f.in"
                class="s3t-in"
              >+{{ formatNumber(f.in) }}</span>
              <template v-if="f.in && f.out"> · </template>
              <span
                v-if="f.out"
                class="s3t-out"
              >−{{ formatNumber(f.out) }}</span>
              {{ f.currency }}
            </span>
          </template>
          <template v-else>
            <span class="dt-band__title">{{ band.key }}</span>
            <span class="dt-band__n">{{ band.rows.length }}</span>
          </template>
        </template>

        <template #cell-what="{ row }">
          <span class="ax-cell">
            <IconTile
              :icon="ENTRY_KINDS[row.kind].icon"
              :color="KIND_TILE[row.kind]"
              size="sm"
            />
            <span class="min-w-0">
              <span
                class="ax-cell__title block"
                :class="!row.counterparty && 'font-normal! text-ink-2!'"
              >{{ lineTitle(row) }}</span>
              <span
                v-if="row.counterparty && row.note"
                class="ax-cell__sub block"
              >{{ row.note }}</span>
            </span>
          </span>
        </template>
        <template #cell-kind="{ row }">
          <StatusDot
            :tone="KIND_DOT[row.kind]"
            :label="ENTRY_KINDS[row.kind].short"
            bare
          />
        </template>
        <template #cell-category="{ row }">
          <span
            v-if="row.kind !== 'transfer' && categoryOf(row.category_id)"
            class="flex min-w-0 items-center gap-1.5"
          >
            <UIcon
              :name="categoryOf(row.category_id)?.icon ?? 'i-lucide-tag'"
              class="size-3.5 shrink-0 text-ink-3"
            />
            <span class="dt-c__text text-ink">{{ categoryOf(row.category_id)?.name }}</span>
          </span>
          <span
            v-else
            class="dt-c__none"
          >—</span>
        </template>
        <template #cell-amount="{ row }">
          <span
            class="font-mono font-medium"
            :class="ENTRY_KINDS[row.kind].amount"
          >{{ lineAmount(row) }}</span>
          <span class="text-[11px] text-ink-3">{{ row.currency }}</span>
        </template>
        <template #cell-invoice="{ row }">
          <UIcon
            v-if="invoiceMark(row)"
            :name="invoiceMark(row)!.icon"
            class="size-4"
            :class="invoiceMark(row)!.class"
            :title="invoiceMark(row)!.title"
          />
        </template>

        <!-- A phone: two lines a row -->
        <template #phone-row="{ row }">
          <span class="flex items-center gap-3">
            <IconTile
              :icon="ENTRY_KINDS[row.kind].icon"
              :color="KIND_TILE[row.kind]"
            />
            <span class="min-w-0 flex-1">
              <span
                class="block truncate text-[15px] font-medium"
                :class="row.counterparty ? 'text-ink' : 'text-ink-2'"
              >{{ lineTitle(row) }}</span>
              <span class="block truncate text-[13px] text-ink-3">{{ [row.counterparty && row.note ? row.note : null, row.kind === 'transfer' ? null : categoryOf(row.category_id)?.name, lineWhere(row)].filter(Boolean).join(' · ') }}</span>
            </span>
            <span class="shrink-0 text-end">
              <span
                class="block font-mono text-[14px] font-medium"
                :class="ENTRY_KINDS[row.kind].amount"
              >{{ lineAmount(row) }}</span>
              <span class="flex items-center justify-end gap-1 text-[11px] text-ink-3">
                <UIcon
                  v-if="invoiceMark(row)"
                  :name="invoiceMark(row)!.icon"
                  class="size-3"
                  :class="invoiceMark(row)!.class"
                />
                {{ row.currency }}
              </span>
            </span>
          </span>
        </template>

        <template #empty>
          <EmptyState
            compact
            icon="i-lucide-receipt"
            :title="!entries.length ? `Nothing in ${monthLabel(month)} yet` : 'Nothing matches'"
            :description="!entries.length ? (can('member') ? 'Add the first line above, or with + New.' : undefined) : 'Change or clear the filters.'"
          >
            <button
              v-if="entries.length && filtering"
              type="button"
              class="ax-btn"
              @click="clearFilters"
            >
              Clear the filters
            </button>
          </EmptyState>
        </template>

        <template #foot>
          <UIcon
            name="i-lucide-info"
            class="size-3.5"
          />
          {{ bookMeta.long }} book · every line of {{ monthLabel(month) }}. A tile above filters to its account.
        </template>
      </DataTable>

      <!-- The month in detail -->
      <div class="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
        <MoneyTotals
          :summary="summary"
          :loading="loading"
        />
        <MoneyGroups
          :summary="summary"
          :loading="loading"
          :active="groupFilter"
          stack
          @group="toggleGroup"
        />
      </div>

      <MoneyBreakdown
        :summary="summary"
        :loading="loading"
        :active="categoryFilter"
        @category="toggleCategory"
      />

      <MoneyBalances
        :summary="summary"
        :loading="loading"
        @account="toggleAccount"
      />
    </template>

    <MoneyYear
      v-else
      :year="yearSummary"
      :loading="loadingYear"
      @month="setMonth"
    />

    <!-- The quick add as a form sheet: stays open for the next line -->
    <AppSheet
      v-model:open="addOpen"
      title="New line"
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
