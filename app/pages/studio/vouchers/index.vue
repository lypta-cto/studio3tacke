<script setup lang="ts">
import type { DtColumn, DtTab, DtTotal } from '~/utils/dataTable'
import type { Voucher, VoucherResult } from '~/composables/useSales'

/**
 * Vouchers — gift vouchers sold and still to use, and those redeemed: the
 * code, who it is for, who bought it, the value. A voucher is income the day
 * it is sold; redeeming it brings no new money.
 *
 * The Clean list recipe (docs/style.md → A list page): the bar names the
 * page and how many are still to use; KPI tiles (what the studio still
 * owes, what is not paid, what was used, this month's sales — a tile
 * filters); then one sheet with the states as tabs (`?status=redeemed|all`,
 * "To use" by default), the search well and a "Not paid" pill
 * (`?unpaid=1`), two-line rows on a phone.
 */
const route = useRoute()
const router = useRouter()
const api = useSales()
const { can } = useAuth()
const toast = useToast()

type StatusTab = 'sold' | 'redeemed' | 'all'

const status = computed<StatusTab>({
  get: () => (['redeemed', 'all'].includes(String(route.query.status)) ? route.query.status as 'redeemed' | 'all' : 'sold'),
  set: value => router.replace({ query: { ...route.query, status: value === 'sold' ? undefined : value } })
})
const unpaidOnly = computed({
  get: () => route.query.unpaid === '1',
  set: (value: boolean) => router.replace({ query: { ...route.query, unpaid: value ? '1' : undefined } })
})
const search = ref('')

const vouchers = ref<Voucher[]>([])
const loading = ref(true)

/** Every voucher at once (a short list): the tabs count from it */
async function load() {
  loading.value = true
  try {
    vouchers.value = await api.vouchers({})
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the vouchers'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

onMounted(load)

const isUnpaid = (v: Voucher) => v.status === 'sold' && v.payment.status !== 'paid'

/** The search and the "Not paid" pill, before the tab */
const narrowed = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return vouchers.value.filter(v =>
    (!unpaidOnly.value || isUnpaid(v))
    && (!needle || [v.code, v.recipient_name, v.buyer_name].some(t => (t ?? '').toLowerCase().includes(needle))))
})

function inTab(v: Voucher, tab: StatusTab) {
  return tab === 'all' || v.status === tab
}

const visible = computed(() => narrowed.value.filter(v => inTab(v, status.value)))

const tabs = computed<DtTab[]>(() => [
  { key: 'sold', label: 'To use', n: narrowed.value.filter(v => inTab(v, 'sold')).length },
  { key: 'redeemed', label: 'Redeemed', n: narrowed.value.filter(v => inTab(v, 'redeemed')).length },
  { key: 'all', label: 'All', n: narrowed.value.length, sep: true }
])

// --- The tiles ------------------------------------------------------------------------

const currency = computed(() => vouchers.value[0]?.currency ?? 'RSD')
const toUse = computed(() => vouchers.value.filter(v => v.status === 'sold'))
const toUseValue = computed(() => toUse.value.filter(v => v.currency === currency.value).reduce((sum, v) => sum + v.value, 0))
const unpaid = computed(() => vouchers.value.filter(isUnpaid))
const redeemed = computed(() => vouchers.value.filter(v => v.status === 'redeemed'))
const month = thisMonth()
const soldThisMonth = computed(() => vouchers.value.filter(v => v.sold_on.startsWith(month) && v.status !== 'void'))
const soldThisMonthValue = computed(() => soldThisMonth.value.filter(v => v.currency === currency.value).reduce((sum, v) => sum + v.value, 0))

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function showTab(value: StatusTab) {
  router.replace({ query: { ...route.query, status: value === 'sold' ? undefined : value, unpaid: undefined } })
}

// --- The sheet ------------------------------------------------------------------------

const forWhom = (v: Voucher) => (v.recipient_name ? `For ${v.recipient_name}` : v.code)
const useOn = (v: Voucher) => v.program_name ?? (v.program_kind ? programKindLabel(v.program_kind) : 'Anything')

/** The state as a dot and a word; a sold voucher not paid yet reads "Not paid" in amber */
function stateOf(v: Voucher) {
  if (isUnpaid(v)) {
    return { tone: 'progress' as const, label: 'Not paid' }
  }
  const meta = VOUCHER_STATUSES[v.status]
  return { tone: v.status === 'sold' ? 'data' as const : meta?.tone === 'done' ? 'done' as const : 'quiet' as const, label: meta?.label ?? v.status }
}

const columns: DtColumn<Voucher>[] = [
  { key: 'who', label: 'Voucher', width: 240, min: 160, flex: true, locked: true, freeze: true, sort: v => forWhom(v).toLowerCase(), text: forWhom },
  { key: 'code', label: 'Code', width: 110, sort: v => v.code, text: v => v.code },
  { key: 'buyer', label: 'Bought by', width: 170, sort: v => v.buyer_name.toLowerCase(), text: v => v.buyer_name },
  { key: 'for', label: 'Use on', width: 150, sort: useOn, text: useOn },
  { key: 'sold', label: 'Sold', width: 96, sort: v => v.sold_on, first: 'desc', text: v => shortDate(v.sold_on) ?? v.sold_on },
  { key: 'valid', label: 'Valid until', width: 110, sort: v => v.valid_until, text: v => (v.valid_until ? shortDate(v.valid_until) ?? v.valid_until : ''), off: true },
  { key: 'value', label: 'Value', width: 130, align: 'right', sort: v => v.value, first: 'desc', text: v => formatMoney(v.value, v.currency), csv: v => String(v.value) },
  { key: 'status', label: 'State', width: 120, sort: v => stateOf(v).label, text: v => stateOf(v).label }
]

const totals = computed<DtTotal[]>(() => {
  const sum = visible.value.filter(v => v.currency === currency.value).reduce((total, v) => total + v.value, 0)
  return [
    { value: count(visible.value.length, 'voucher', 'vouchers'), strong: true },
    ...(sum ? [{ value: formatMoney(sum, currency.value), icon: 'i-lucide-gift', title: 'Their value' }] : [])
  ]
})

function openRow(v: Voucher) {
  navigateTo(`/studio/vouchers/${v.id}`)
}

const filtering = computed(() => unpaidOnly.value || !!search.value.trim())

function clearFilters() {
  search.value = ''
  unpaidOnly.value = false
}

// --- Selling one ----------------------------------------------------------------------

const formOpen = ref(false)

async function saved(result: VoucherResult) {
  toast.add({
    title: `${result.voucher.code} sold`,
    description: result.warning ?? (result.entry ? `${formatMoney(result.entry.amount, result.entry.currency)} — in Money.` : 'Not paid yet.'),
    color: result.warning ? 'warning' : 'success',
    icon: 'i-lucide-gift'
  })
  await navigateTo(`/studio/vouchers/${result.voucher.id}`)
}

useQuickActions().consumeAdd(['voucher'] as const, () => {
  formOpen.value = true
})
</script>

<template>
  <AppPage
    title="Vouchers"
    :count="loading ? null : toUse.length"
  >
    <template
      v-if="can('member')"
      #actions
    >
      <UButton
        icon="i-lucide-gift"
        color="neutral"
        variant="outline"
        size="sm"
        aria-label="Sell Voucher"
        @click="formOpen = true"
      >
        <span class="hidden sm:inline">Sell Voucher</span>
      </UButton>
    </template>

    <!-- What the vouchers add up to; a tile filters the sheet -->
    <div
      class="ax-kpis ax-stagger"
      style="--ax-kpis: 4"
    >
      <KpiTile
        label="Not used yet"
        icon="i-lucide-gift"
        color="purple"
        :value="loading ? null : formatMoney(toUseValue, currency)"
        :foot="loading ? ' ' : `${count(toUse.length, 'voucher', 'vouchers')} to use`"
        :active="status === 'sold' && !unpaidOnly"
        @click="showTab('sold')"
      />
      <KpiTile
        label="Not paid"
        icon="i-lucide-hand-coins"
        color="orange"
        :value="loading ? null : unpaid.length"
        :alert="unpaid.length ? 'Take the payment' : null"
        :foot="unpaid.length ? null : 'All paid'"
        :active="unpaidOnly"
        @click="unpaidOnly = !unpaidOnly"
      />
      <KpiTile
        label="Redeemed"
        icon="i-lucide-ticket-check"
        color="green"
        :value="loading ? null : redeemed.length"
        foot="Used on a session"
        :active="status === 'redeemed'"
        @click="showTab('redeemed')"
      />
      <KpiTile
        :label="`Sold in ${monthLabel(month).split(' ')[0]}`"
        icon="i-lucide-calendar"
        color="tint"
        :value="loading ? null : formatMoney(soldThisMonthValue, currency)"
        :foot="loading ? ' ' : count(soldThisMonth.length, 'voucher', 'vouchers')"
      />
    </div>

    <DataTable
      v-model:tab="status"
      class="ax-rise"
      style="--ax-i: 4"
      :rows="visible"
      :columns="columns"
      :row-key="(v: Voucher) => v.id"
      :tabs="tabs"
      tabs-label="Which vouchers"
      :totals="totals"
      :default-sort="{ key: 'sold', dir: 'desc' }"
      :loading="loading"
      storage-key="vouchers"
      export-name="vouchers"
      @open="openRow"
    >
      <template #tabs-end>
        <SearchWell
          v-model="search"
          placeholder="Code, for whom or bought by"
        />
      </template>

      <template #tools>
        <button
          type="button"
          class="dt-pill"
          :class="unpaidOnly && 'dt-pill--on'"
          :aria-pressed="unpaidOnly"
          @click="unpaidOnly = !unpaidOnly"
        >
          <UIcon
            name="i-lucide-hand-coins"
            class="dt-ic"
          />
          Not paid
          <UIcon
            v-if="unpaidOnly"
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

      <template #cell-who="{ row }">
        <span class="ax-cell">
          <IconTile
            icon="i-lucide-gift"
            :color="row.status === 'sold' ? 'purple' : 'gray'"
            size="sm"
          />
          <span class="min-w-0">
            <span class="ax-cell__title block">{{ forWhom(row) }}</span>
            <span
              v-if="row.note"
              class="ax-cell__sub block"
            >{{ row.note }}</span>
          </span>
        </span>
      </template>
      <template #cell-code="{ row }">
        <span class="font-mono text-[12px] text-ink-2">{{ row.code }}</span>
      </template>
      <template #cell-value="{ row }">
        <span class="font-mono font-medium text-ink">{{ formatNumber(row.value) }}</span>
        <span class="ms-1 text-[11px] text-ink-3">{{ row.currency }}</span>
      </template>
      <template #cell-status="{ row }">
        <StatusDot
          :tone="stateOf(row).tone"
          :label="stateOf(row).label"
          bare
        />
      </template>

      <!-- A phone: two lines a row -->
      <template #phone-row="{ row }">
        <span class="flex w-full min-w-0 items-center gap-3">
          <IconTile
            icon="i-lucide-gift"
            :color="row.status === 'sold' ? 'purple' : 'gray'"
          />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[15px] font-medium text-ink">{{ forWhom(row) }}</span>
            <span class="block truncate text-[13px] text-ink-3">{{ [row.recipient_name ? row.code : null, `from ${row.buyer_name}`, shortDate(row.sold_on)].filter(Boolean).join(' · ') }}</span>
          </span>
          <span class="flex shrink-0 flex-col items-end gap-0.5">
            <span class="font-mono text-[14px] font-medium text-ink">{{ formatNumber(row.value) }}</span>
            <StatusDot
              :tone="stateOf(row).tone"
              :label="stateOf(row).label"
              bare
              class="text-[11px]"
            />
          </span>
        </span>
      </template>

      <template #empty>
        <EmptyState
          compact
          icon="i-lucide-gift"
          :title="!vouchers.length ? 'No vouchers yet' : filtering ? 'Nothing matches' : status === 'sold' ? 'No voucher waiting to be used' : 'No vouchers here'"
          :description="!vouchers.length && can('member') ? 'Sell the first one — it is income the day it is sold.' : undefined"
        >
          <UButton
            v-if="!vouchers.length && can('member')"
            label="Sell Voucher"
            icon="i-lucide-gift"
            color="neutral"
            variant="outline"
            @click="formOpen = true"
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
        A voucher is income the day it is sold; using it brings no new money.
      </template>
    </DataTable>

    <StudioVoucherForm
      v-model:open="formOpen"
      @saved="saved"
    />
  </AppPage>
</template>
