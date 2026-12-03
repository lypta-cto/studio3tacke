<script setup lang="ts">
import type { Sale, SaleKind } from '~/composables/useSales'

/**
 * Sales — the mugs and vases sold at the studio and through the shops that
 * sell her work, and the services (kiln firing): a month at a time, newest
 * first, with the month's total per sales point. "Products & Shops" keeps
 * the catalogue.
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

function setMonth(value: string) {
  router.replace({ query: { ...route.query, month: value === thisMonth() ? undefined : value } })
}

const sales = ref<Sale[]>([])
const loading = ref(true)

async function load() {
  loading.value = true
  try {
    const from = `${month.value}-01`
    const to = addDays(`${shiftMonth(month.value, 1)}-01`, -1)
    sales.value = await api.sales({ from, to, ...(kind.value === 'all' ? {} : { kind: kind.value }) })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the sales'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch([month, kind], load)

/** "Studio 12,000 · Shop Mala 4,500" — the month per sales point */
const byPoint = computed(() => {
  const sums = new Map<string, { name: string, currency: string, amount: number, count: number }>()
  for (const sale of sales.value) {
    const name = sale.kind === 'service' ? 'Services' : sale.sales_point_name ?? 'Studio'
    const key = `${name}|${sale.currency}`
    const row = sums.get(key) ?? { name, currency: sale.currency, amount: 0, count: 0 }
    row.amount += sale.total
    row.count += sale.quantity
    sums.set(key, row)
  }
  return [...sums.values()].sort((a, b) => b.amount - a.amount)
})

/** The month's sales: how many, for how much, how much is still to come in */
const summary = computed(() => {
  const currency = sales.value[0]?.currency ?? 'RSD'
  const mine = sales.value.filter(sale => sale.currency === currency)
  const total = mine.reduce((sum, sale) => sum + sale.total, 0)
  const due = mine.reduce((sum, sale) => sum + Math.max(sale.payment.due ?? 0, 0), 0)
  return [
    { label: 'Sold', value: sales.value.length, detail: sales.value.length === 1 ? 'sale' : 'sales' },
    { label: 'Total', value: formatNumber(total), detail: currency, tone: 'in' as const },
    { label: 'Not paid', value: formatNumber(due), detail: currency, tone: due > 0 ? 'warning' as const : undefined }
  ]
})

const formOpen = ref(false)
const formKind = ref<SaleKind>('product')

function sell(which: SaleKind) {
  formKind.value = which
  formOpen.value = true
}

useQuickActions().consumeAdd(['sale', 'service'] as const, (which) => {
  sell(which === 'service' ? 'service' : 'product')
})
</script>

<template>
  <AppPage title="Sales">
    <template #actions>
      <UButton
        to="/studio/sales/catalogue"
        icon="i-lucide-settings-2"
        color="primary"
        variant="ghost"
        class="p-1.5"
        aria-label="Products and shops"
        title="Products and shops"
      />
    </template>

    <template #header>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-3">
        <div class="flex min-w-0 items-center gap-1">
          <UButton
            icon="i-lucide-chevron-left"
            color="primary"
            variant="ghost"
            class="p-1.5"
            aria-label="Previous month"
            @click="setMonth(shiftMonth(month, -1))"
          />
          <span class="min-w-36 text-center text-headline tabular-nums text-highlighted">{{ monthLabel(month) }}</span>
          <UButton
            icon="i-lucide-chevron-right"
            color="primary"
            variant="ghost"
            class="p-1.5"
            aria-label="Next month"
            @click="setMonth(shiftMonth(month, 1))"
          />
        </div>
        <SegmentedControl
          v-model="kind"
          label="Show"
          class="w-full sm:ms-auto sm:w-64"
          :items="[{ label: 'All', value: 'all' }, { label: 'Products', value: 'product' }, { label: 'Services', value: 'service' }]"
        />
      </div>
    </template>

    <StudioSplit>
      <template #side>
        <ListSection v-if="can('member')">
          <ListRow
            title="Sell Product"
            icon="i-lucide-shopping-bag"
            tint
            @click="sell('product')"
          />
          <ListRow
            title="Sell Service"
            subtitle="Kiln firing…"
            icon="i-lucide-flame"
            tint
            @click="sell('service')"
          />
        </ListSection>

        <StudioSummaryTiles
          v-if="sales.length"
          :header="monthLabel(month)"
          :items="summary"
        />

        <ListSection
          v-if="byPoint.length"
          header="Where it sold"
        >
          <ListRow
            v-for="p in byPoint"
            :key="`${p.name}|${p.currency}`"
            :title="p.name"
            :subtitle="`${p.count} sold`"
            :value="formatMoney(p.amount, p.currency)"
            numeric
          />
        </ListSection>
      </template>

      <ListSection v-if="loading && !sales.length">
        <div class="p-4">
          <USkeleton class="h-4 w-2/3" />
        </div>
      </ListSection>
      <EmptyState
        v-else-if="!sales.length"
        icon="i-lucide-shopping-bag"
        title="Nothing sold this month"
      />
      <ListSection
        v-else
        header="Sales"
      >
        <ListRow
          v-for="sale in sales"
          :key="sale.id"
          :to="`/studio/sales/${sale.id}`"
          :title="sale.quantity > 1 ? `${sale.quantity} × ${sale.description}` : sale.description"
          :subtitle="[shortDate(sale.date), sale.kind === 'service' ? 'Service' : sale.sales_point_name, sale.client_name].filter(Boolean).join(' · ')"
          :icon="sale.kind === 'service' ? 'i-lucide-flame' : 'i-lucide-shopping-bag'"
          :icon-color="sale.kind === 'service' ? 'orange' : 'indigo'"
          numeric
        >
          <template #value>
            <span class="text-highlighted">{{ formatMoney(sale.total, sale.currency) }}</span>
          </template>
          <template #trailing>
            <span class="hidden w-24 shrink-0 sm:block">
              <StatePill v-bind="paymentPill(sale.payment, sale.currency)" />
            </span>
          </template>
        </ListRow>
      </ListSection>
    </StudioSplit>

    <StudioSaleForm
      v-model:open="formOpen"
      :kind="formKind"
      @saved="load"
    />
  </AppPage>
</template>
