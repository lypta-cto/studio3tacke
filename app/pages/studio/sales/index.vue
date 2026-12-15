<script setup lang="ts">
import type { DtColumn, DtGroup, DtTab, DtTotal } from '~/utils/dataTable'
import type { Sale, SaleKind } from '~/composables/useSales'

/**
 * Sales — the mugs and vases sold at the studio and through the shops that
 * sell her work, and the services (kiln firing): a month at a time, newest
 * first. "Products & Shops" keeps the catalogue.
 *
 * The Clean list recipe (docs/style.md → A list page): ‹ month › in the
 * header; KPI tiles (the month's total, products, services — a tile
 * filters — and what is not paid yet); one sheet with the kinds as tabs
 * (`?kind=product|service`), the sales points as pills (`?point=`), the
 * search well, two-line rows on a phone; then where it sold.
 */
const route = useRoute()
const router = useRouter()
const api = useSales()
const { can } = useAuth()
const toast = useToast()

const month = computed(() => (/^\d{4}-\d{2}$/.test(String(route.query.month)) ? String(route.query.month) : thisMonth()))
const kind = computed<SaleKind | 'all'>({
  get: () => (['product', 'service'].includes(String(route.query.kind)) ? route.query.kind as SaleKind : 'all'),
  set: value => router.replace({ query: { ...route.query, kind: value === 'all' ? undefined : value } })
})
const point = computed({
  get: () => (route.query.point as string | undefined) || undefined,
  set: (value: string | undefined) => router.replace({ query: { ...route.query, point: value } })
})
const search = ref('')

function setMonth(value: string) {
  router.replace({ query: { ...route.query, month: value === thisMonth() ? undefined : value, point: undefined } })
}

const sales = ref<Sale[]>([])
const loading = ref(true)

/** The whole month, both kinds: the tabs count from it */
async function load() {
  loading.value = true
  try {
    const from = `${month.value}-01`
    const to = addDays(`${shiftMonth(month.value, 1)}-01`, -1)
    sales.value = await api.sales({ from, to })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the sales'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(month, load)

/** Where a sale happened: a shop, the studio, or "Services" */
const pointOf = (sale: Sale) => (sale.kind === 'service' ? 'Services' : sale.sales_point_name ?? 'Studio')
const titleOf = (sale: Sale) => (sale.quantity > 1 ? `${sale.quantity} × ${sale.description}` : sale.description)

/** The search and the point, before the tab */
const narrowed = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return sales.value.filter(sale =>
    (!point.value || pointOf(sale) === point.value)
    && (!needle || [sale.description, sale.client_name, sale.sales_point_name, sale.note].some(t => (t ?? '').toLowerCase().includes(needle))))
})

const visible = computed(() => narrowed.value.filter(sale => kind.value === 'all' || sale.kind === kind.value))

const tabs = computed<DtTab[]>(() => [
  { key: 'all', label: 'All', n: narrowed.value.length },
  { key: 'product', label: 'Products', n: narrowed.value.filter(s => s.kind === 'product').length, dot: 'var(--s3t-sys-indigo)' },
  { key: 'service', label: 'Services', n: narrowed.value.filter(s => s.kind === 'service').length, dot: 'var(--s3t-sys-orange)' }
])

// --- The tiles ------------------------------------------------------------------------

const currency = computed(() => sales.value[0]?.currency ?? 'RSD')
const mine = computed(() => sales.value.filter(sale => sale.currency === currency.value))
const sumOf = (list: Sale[]) => list.reduce((sum, sale) => sum + sale.total, 0)
const total = computed(() => sumOf(mine.value))
const products = computed(() => mine.value.filter(s => s.kind === 'product'))
const services = computed(() => mine.value.filter(s => s.kind === 'service'))
const due = computed(() => mine.value.reduce((sum, sale) => sum + Math.max(sale.payment.due ?? 0, 0), 0))
const unpaidCount = computed(() => mine.value.filter(sale => (sale.payment.due ?? 0) > 0).length)
const items = (list: Sale[]) => list.reduce((sum, sale) => sum + sale.quantity, 0)

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function toggleKind(value: SaleKind) {
  kind.value = kind.value === value ? 'all' : value
}

/** "Studio 12,000 · Shop Mala 4,500" — the month per sales point */
const byPoint = computed(() => {
  const sums = new Map<string, { name: string, currency: string, amount: number, count: number }>()
  for (const sale of sales.value) {
    const name = pointOf(sale)
    const key = `${name}|${sale.currency}`
    const row = sums.get(key) ?? { name, currency: sale.currency, amount: 0, count: 0 }
    row.amount += sale.total
    row.count += sale.quantity
    sums.set(key, row)
  }
  return [...sums.values()].sort((a, b) => b.amount - a.amount)
})

/** The pills: the points that sold this month (and the one picked) */
const points = computed(() => {
  const names = [...new Set(sales.value.map(pointOf))]
  if (point.value && !names.includes(point.value)) {
    names.push(point.value)
  }
  return names
})

// --- The sheet ------------------------------------------------------------------------

const columns: DtColumn<Sale>[] = [
  { key: 'what', label: 'What', width: 260, min: 160, flex: true, locked: true, freeze: true, sort: s => s.description.toLowerCase(), text: titleOf },
  { key: 'kind', label: 'Kind', width: 104, sort: s => s.kind, text: s => (s.kind === 'service' ? 'Service' : 'Product') },
  { key: 'point', label: 'Sold at', width: 150, sort: pointOf, text: pointOf },
  { key: 'client', label: 'Bought by', width: 160, sort: s => s.client_name?.toLowerCase() ?? null, text: s => s.client_name ?? '' },
  { key: 'date', label: 'Day', width: 96, sort: s => s.date, first: 'desc', text: s => shortDate(s.date) ?? s.date },
  { key: 'quantity', label: 'Qty', width: 64, align: 'right', sort: s => s.quantity, text: s => String(s.quantity), off: true },
  { key: 'total', label: 'Total', width: 130, align: 'right', sort: s => s.total, first: 'desc', text: s => formatMoney(s.total, s.currency), csv: s => String(s.total) },
  { key: 'payment', label: 'Payment', width: 120, sort: s => s.payment.due ?? 0, text: s => paymentPill(s.payment, s.currency).label }
]

const groups: DtGroup<Sale>[] = [
  { key: 'day', label: 'Day', icon: 'i-lucide-calendar', by: s => s.date, rank: key => -Number(key.replaceAll('-', '')) },
  { key: 'point', label: 'Sold at', icon: 'i-lucide-store', by: pointOf }
]

const totals = computed<DtTotal[]>(() => {
  const sum = sumOf(visible.value.filter(s => s.currency === currency.value))
  return [
    { value: count(visible.value.length, 'sale', 'sales'), strong: true },
    ...(sum ? [{ value: `+${formatNumber(sum)}`, icon: 'i-lucide-arrow-down-left', title: `In, ${currency.value}` }] : [])
  ]
})

function openRow(sale: Sale) {
  navigateTo(`/studio/sales/${sale.id}`)
}

const filtering = computed(() => !!point.value || !!search.value.trim())

function clearFilters() {
  search.value = ''
  point.value = undefined
}

// --- Selling --------------------------------------------------------------------------

const formOpen = ref(false)
const formKind = ref<SaleKind>('product')

function sell(which: SaleKind) {
  formKind.value = which
  formOpen.value = true
}

const sellMenu = [[
  { label: 'Sell Product', icon: 'i-lucide-shopping-bag', onSelect: () => sell('product') },
  { label: 'Sell Service', description: 'Kiln firing…', icon: 'i-lucide-flame', onSelect: () => sell('service') }
]]

useQuickActions().consumeAdd(['sale', 'service'] as const, (which) => {
  sell(which === 'service' ? 'service' : 'product')
})
</script>

<template>
  <AppPage
    title="Sales"
    :count="loading ? null : sales.length"
  >
    <template #actions>
      <UButton
        to="/studio/sales/catalogue"
        icon="i-lucide-settings-2"
        color="neutral"
        variant="ghost"
        size="sm"
        aria-label="Products and shops"
        title="Products and shops"
      />
      <UDropdownMenu
        v-if="can('member')"
        :items="sellMenu"
        :content="{ align: 'end', sideOffset: 8 }"
      >
        <UButton
          icon="i-lucide-shopping-bag"
          trailing-icon="i-lucide-chevron-down"
          color="neutral"
          variant="outline"
          size="sm"
          aria-label="Sell"
        >
          <span class="hidden sm:inline">Sell</span>
        </UButton>
      </UDropdownMenu>
    </template>

    <!-- The period: ‹ month ›, back to now -->
    <template #header>
      <div class="flex min-w-0 items-center gap-0.5">
        <button
          type="button"
          class="ax-icon-btn pointer-coarse:size-11"
          aria-label="Previous month"
          @click="setMonth(shiftMonth(month, -1))"
        >
          <UIcon
            name="i-lucide-chevron-left"
            class="ax-i"
          />
        </button>
        <span class="min-w-32 text-center text-[15px] font-semibold tracking-[-0.01em] tabular-nums text-ink">
          {{ monthLabel(month) }}
        </span>
        <button
          type="button"
          class="ax-icon-btn pointer-coarse:size-11"
          aria-label="Next month"
          @click="setMonth(shiftMonth(month, 1))"
        >
          <UIcon
            name="i-lucide-chevron-right"
            class="ax-i"
          />
        </button>
        <UButton
          v-if="month !== thisMonth()"
          label="This month"
          color="primary"
          variant="soft"
          size="sm"
          class="ms-1 rounded-full"
          @click="setMonth(thisMonth())"
        />
      </div>
    </template>

    <!-- The month in figures; Products and Services filter the sheet -->
    <div
      class="ax-kpis ax-stagger"
      style="--ax-kpis: 4"
    >
      <KpiTile
        label="Sold"
        icon="i-lucide-sigma"
        color="tint"
        :value="loading ? null : formatMoney(total, currency)"
        :foot="loading ? ' ' : count(sales.length, 'sale', 'sales')"
      />
      <KpiTile
        label="Products"
        icon="i-lucide-shopping-bag"
        color="indigo"
        :value="loading ? null : formatMoney(sumOf(products), currency)"
        :foot="loading ? ' ' : count(items(products), 'piece', 'pieces')"
        :active="kind === 'product'"
        @click="toggleKind('product')"
      />
      <KpiTile
        label="Services"
        icon="i-lucide-flame"
        color="orange"
        :value="loading ? null : formatMoney(sumOf(services), currency)"
        :foot="loading ? ' ' : count(services.length, 'service', 'services')"
        :active="kind === 'service'"
        @click="toggleKind('service')"
      />
      <KpiTile
        label="Not paid"
        icon="i-lucide-hand-coins"
        color="yellow"
        :value="loading ? null : formatMoney(due, currency)"
        :alert="unpaidCount ? count(unpaidCount, 'sale', 'sales') : null"
        :foot="unpaidCount ? null : 'All paid'"
      />
    </div>

    <DataTable
      v-model:tab="kind"
      class="ax-rise"
      style="--ax-i: 4"
      :rows="visible"
      :columns="columns"
      :row-key="(s: Sale) => s.id"
      :tabs="tabs"
      tabs-label="Kind of sale"
      :groups="groups"
      :totals="totals"
      :default-sort="{ key: 'date', dir: 'desc' }"
      :loading="loading"
      storage-key="sales"
      export-name="sales"
      @open="openRow"
    >
      <template #tabs-end>
        <SearchWell
          v-model="search"
          placeholder="Search what or who"
        />
      </template>

      <template #tools>
        <button
          v-for="name in points"
          :key="name"
          type="button"
          class="dt-pill"
          :class="point === name && 'dt-pill--on'"
          :aria-pressed="point === name"
          @click="point = point === name ? undefined : name"
        >
          <UIcon
            :name="name === 'Services' ? 'i-lucide-flame' : name === 'Studio' ? 'i-lucide-house' : 'i-lucide-store'"
            class="dt-ic"
          />
          {{ name }}
          <UIcon
            v-if="point === name"
            name="i-lucide-x"
            class="dt-ic dt-pill__x"
          />
        </button>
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
        <span class="dt-band__title">{{ group === 'day' ? (relativeDay(band.key) ?? `${weekdayOf(band.key)} ${shortDate(band.key)}`) : band.key }}</span>
        <span class="dt-band__n">{{ band.rows.length }}</span>
      </template>

      <template #cell-what="{ row }">
        <span class="ax-cell">
          <IconTile
            :icon="row.kind === 'service' ? 'i-lucide-flame' : 'i-lucide-shopping-bag'"
            :color="row.kind === 'service' ? 'orange' : 'indigo'"
            size="sm"
          />
          <span class="min-w-0">
            <span class="ax-cell__title block">{{ titleOf(row) }}</span>
            <span
              v-if="row.note"
              class="ax-cell__sub block"
            >{{ row.note }}</span>
          </span>
        </span>
      </template>
      <template #cell-kind="{ row }">
        <StatusDot
          :color="row.kind === 'service' ? 'orange' : 'indigo'"
          :label="row.kind === 'service' ? 'Service' : 'Product'"
          bare
        />
      </template>
      <template #cell-client="{ row }">
        <span
          v-if="row.client_name"
          class="dt-c__text text-ink"
        >{{ row.client_name }}</span>
        <span
          v-else
          class="dt-c__none"
        >—</span>
      </template>
      <template #cell-total="{ row }">
        <span class="font-mono font-medium text-money-in">+{{ formatNumber(row.total) }}</span>
        <span class="ms-1 text-[11px] text-ink-3">{{ row.currency }}</span>
      </template>
      <template #cell-payment="{ row }">
        <StatePill v-bind="paymentPill(row.payment, row.currency)" />
      </template>

      <!-- A phone: two lines a row -->
      <template #phone-row="{ row }">
        <span class="flex w-full min-w-0 items-center gap-3">
          <IconTile
            :icon="row.kind === 'service' ? 'i-lucide-flame' : 'i-lucide-shopping-bag'"
            :color="row.kind === 'service' ? 'orange' : 'indigo'"
          />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[15px] font-medium text-ink">{{ titleOf(row) }}</span>
            <span class="block truncate text-[13px] text-ink-3">{{ [shortDate(row.date), row.kind === 'service' ? 'Service' : pointOf(row), row.client_name].filter(Boolean).join(' · ') }}</span>
          </span>
          <span class="flex shrink-0 flex-col items-end gap-0.5">
            <span class="font-mono text-[14px] font-medium text-money-in">+{{ formatNumber(row.total) }}</span>
            <span
              v-if="(row.payment.due ?? 0) > 0"
              class="text-[11px] font-medium text-amber"
            >{{ formatNumber(row.payment.due ?? 0) }} due</span>
            <span
              v-else
              class="text-[11px] text-ink-3"
            >{{ row.currency }}</span>
          </span>
        </span>
      </template>

      <template #empty>
        <EmptyState
          compact
          icon="i-lucide-shopping-bag"
          :title="!sales.length ? `Nothing sold in ${monthLabel(month)}` : 'Nothing matches'"
          :description="!sales.length && can('member') ? 'A mug at the studio, a vase through a shop, a kiln firing.' : undefined"
        >
          <UButton
            v-if="!sales.length && can('member')"
            label="Sell Product"
            icon="i-lucide-shopping-bag"
            color="neutral"
            variant="outline"
            @click="sell('product')"
          />
          <button
            v-else-if="filtering"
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
        Every sale of {{ monthLabel(month) }}; a paid sale is a line in Money.
      </template>
    </DataTable>

    <!-- Where it sold -->
    <div
      v-if="byPoint.length"
      class="grid items-start gap-4 lg:grid-cols-2 lg:gap-5"
    >
      <ListSection
        header="Where it sold"
        :count="byPoint.length"
      >
        <ListRow
          v-for="p in byPoint"
          :key="`${p.name}|${p.currency}`"
          :title="p.name"
          :subtitle="`${p.count} sold`"
          :icon="p.name === 'Services' ? 'i-lucide-flame' : p.name === 'Studio' ? 'i-lucide-house' : 'i-lucide-store'"
          :icon-color="p.name === 'Services' ? 'orange' : p.name === 'Studio' ? 'tint' : 'indigo'"
          :selected="point === p.name"
          numeric
          @click="point = point === p.name ? undefined : p.name"
        >
          <template #value>
            <span class="font-mono text-ink">{{ formatNumber(p.amount) }}</span>
            <span class="ms-1 text-[11px] text-ink-3">{{ p.currency }}</span>
          </template>
        </ListRow>
      </ListSection>
    </div>

    <StudioSaleForm
      v-model:open="formOpen"
      :kind="formKind"
      @saved="load"
    />
  </AppPage>
</template>
