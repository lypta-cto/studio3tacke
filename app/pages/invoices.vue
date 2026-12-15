<script setup lang="ts">
import type { DtColumn, DtTab, DtTotal } from '~/utils/dataTable'
import type { FakturifyStatus, Invoice } from '~/composables/useInvoices'

/**
 * Invoices — the ones Milica issues in Fakturify, mirrored read-only, next
 * to her Money ledger, in the Clean list recipe (docs/style.md → A list
 * page):
 *
 * - the bar: Economy › Invoices with the count; Sync (a grey icon button);
 * - the period (year, month) above;
 * - **KPI tiles**: invoiced, paid, open (sent, not paid), not linked to
 *   Money — the last three filter the sheet;
 * - **one sheet** (DataTable): Fakturify's statuses as tabs with counts,
 *   the search well, Linked / Not linked as pills; number, date, client,
 *   amount (Geist Mono), status (a dot and a word), the Money link, the PDF.
 *   On a phone, two-line rows.
 *
 * "Sync" reads Fakturify again; a row opens the invoice to link it (the API
 * suggests the line) or to open its PDF. Filters live in the URL
 * (`?year=2026&month=11&status=paid&linked=no&q=`) and run in the page — a
 * studio issues dozens of invoices a year, not thousands.
 */
const route = useRoute()
const router = useRouter()
const api = useInvoices()
const { can } = useAuth()
const toast = useToast()

// --- Data --------------------------------------------------------------------------

const status = ref<FakturifyStatus | null>(null)
const invoices = ref<Invoice[]>([])
const loading = ref(true)
const syncing = ref(false)

async function load() {
  loading.value = true
  try {
    const [state, list] = await Promise.all([api.status(), api.list({})])
    status.value = state
    invoices.value = list
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the invoices'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

onMounted(load)

const connected = computed(() => !!status.value?.configured)
const canSync = computed(() => connected.value && status.value?.account_found !== false && can('member'))

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

async function sync() {
  syncing.value = true
  try {
    const result = await api.sync()
    const changes = [
      result.new ? `${result.new} new` : null,
      result.updated ? `${result.updated} updated` : null
    ].filter(Boolean)
    toast.add({
      title: changes.length ? changes.join(' · ') : 'Up to date',
      description: `${plural(result.fetched, 'invoice')} in Fakturify${result.missing ? ` · ${result.missing} no longer there (kept here)` : ''}`,
      color: 'success',
      icon: 'i-lucide-refresh-cw'
    })
    await load()
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not sync with Fakturify'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    syncing.value = false
  }
}

/** "just now", "12 min ago", "3 h ago", then the date */
function ago(iso: string | null) {
  if (!iso) {
    return null
  }
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) {
    return 'just now'
  }
  if (minutes < 60) {
    return `${minutes} min ago`
  }
  if (minutes < 24 * 60) {
    return `${Math.round(minutes / 60)} h ago`
  }
  return shortDate(iso.slice(0, 10))
}

// --- Filters -------------------------------------------------------------------------

function go(query: Record<string, string | undefined>) {
  const next = Object.fromEntries(
    Object.entries({ ...route.query, ...query }).filter(([, value]) => value !== undefined && value !== '')
  )
  router.replace({ query: next })
}

const yearFilter = computed(() => (route.query.year as string | undefined) || undefined)
const monthFilter = computed(() => (yearFilter.value && (route.query.month as string | undefined)) || undefined)
const statusFilter = computed(() => (route.query.status as string | undefined) || undefined)
const linkedFilter = computed(() => (route.query.linked as string | undefined) || undefined)
const search = ref(String(route.query.q ?? ''))
watch(search, value => go({ q: value.trim() || undefined }))

const filtering = computed(() =>
  !!(yearFilter.value || statusFilter.value || linkedFilter.value || search.value.trim())
)

const yearItems = computed(() => {
  const years = new Set(invoices.value.map(i => i.issue_date?.slice(0, 4)).filter(Boolean) as string[])
  return [
    { label: 'All years', value: 'all' },
    ...[...years].sort().reverse().map(year => ({ label: year, value: year }))
  ]
})

const monthItems = computed(() => [
  { label: 'All months', value: 'all' },
  ...Array.from({ length: 12 }, (_, index) => {
    const value = String(index + 1).padStart(2, '0')
    return { label: monthLabel(`2000-${value}`, 'short'), value }
  })
])

/** The period, the link filter and the search — before the status tab */
const periodRows = computed(() => {
  const needle = search.value.trim().toLowerCase()
  const prefix = yearFilter.value ? `${yearFilter.value}-${monthFilter.value ?? ''}` : ''
  return invoices.value.filter(invoice =>
    (!prefix || (invoice.issue_date ?? '').startsWith(prefix))
    && (!linkedFilter.value || (linkedFilter.value === 'yes') === !!invoice.money_entry_id)
    && (!needle
      || invoice.number.toLowerCase().includes(needle)
      || (invoice.client_name ?? '').toLowerCase().includes(needle)
      || String(invoice.total).includes(needle))
  )
})

const visible = computed(() => periodRows.value.filter(invoice => !statusFilter.value || invoice.status === statusFilter.value))

/** The sheet's tab is the status filter */
const statusTab = computed({
  get: () => statusFilter.value ?? 'all',
  set: (value: string) => go({ status: value === 'all' ? undefined : value })
})

/** All, then every status that is there (Fakturify's order first) */
const statusTabs = computed<DtTab[]>(() => {
  const present = new Set(invoices.value.map(i => i.status).filter(Boolean) as string[])
  if (statusFilter.value) {
    present.add(statusFilter.value)
  }
  const keys = [...new Set([...Object.keys(INVOICE_STATUSES), ...present])].filter(key => present.has(key))
  return [
    { key: 'all', label: 'All', n: periodRows.value.length },
    ...keys.map(key => ({
      key,
      label: invoiceStatus(key).label,
      n: periodRows.value.filter(i => i.status === key).length,
      sep: key === 'cancelled'
    }))
  ]
})

/** What the visible invoices add up to, per currency — cancelled ones left out */
const totals = computed(() => {
  const sums = new Map<string, number>()
  for (const invoice of visible.value) {
    if (invoice.status !== 'cancelled') {
      sums.set(invoice.currency, (sums.get(invoice.currency) ?? 0) + invoice.total)
    }
  }
  return [...sums].map(([currency, amount]) => formatMoney(amount, currency)).join(' + ')
})

const sheetTotals = computed<DtTotal[]>(() => [
  { value: plural(visible.value.length, 'invoice'), strong: true },
  ...(totals.value ? [{ value: totals.value, icon: 'i-lucide-sigma', title: 'Total, cancelled ones left out' }] : [])
])

function clearFilters() {
  search.value = ''
  go({ year: undefined, month: undefined, status: undefined, linked: undefined, q: undefined })
}

function toggleLinked(value: 'yes' | 'no') {
  go({ linked: linkedFilter.value === value ? undefined : value })
}

function toggleStatus(value: string) {
  go({ status: statusFilter.value === value ? undefined : value })
}

// --- The tiles -----------------------------------------------------------------------

/** The currency most invoices are in: the tiles sum that one */
const currency = computed(() => {
  const counts = new Map<string, number>()
  for (const invoice of periodRows.value) {
    counts.set(invoice.currency, (counts.get(invoice.currency) ?? 0) + 1)
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'RSD'
})

function sumOf(list: Invoice[]) {
  return list.filter(i => i.currency === currency.value).reduce((sum, i) => sum + i.total, 0)
}

/** Issued: not a draft, not cancelled */
const issued = computed(() => periodRows.value.filter(i => i.status !== 'cancelled' && i.status !== 'draft'))
const paid = computed(() => issued.value.filter(i => i.status === 'paid'))
/** Sent and not paid yet */
const unpaid = computed(() => issued.value.filter(i => i.status !== 'paid'))
const pastDue = computed(() => unpaid.value.filter(i => i.due_date && i.due_date < todayIso()))
const unlinked = computed(() => issued.value.filter(i => !i.money_entry_id))

// --- The sheet -----------------------------------------------------------------------

/** "No. 12 · 3 Dec · Linked" — the phone row's second line */
function rowSubtitle(invoice: Invoice) {
  return [
    `No. ${invoice.number}`,
    shortDate(invoice.issue_date),
    invoice.money_entry_id ? 'Linked to Money' : null
  ].filter(Boolean).join(' · ')
}

const syncedLine = computed(() =>
  connected.value && status.value?.last_synced_at ? `Synced from Fakturify ${ago(status.value.last_synced_at)}` : undefined
)

const columns = computed<DtColumn<Invoice>[]>(() => [
  { key: 'number', label: 'No.', width: 104, min: 72, locked: true, freeze: true, sort: i => i.number, text: i => i.number },
  { key: 'issued', label: 'Issued', width: 96, sort: i => i.issue_date, first: 'desc', text: i => shortDate(i.issue_date) ?? '' },
  { key: 'client', label: 'Client', width: 260, min: 140, flex: true, sort: i => (i.client_name ?? '').toLowerCase(), text: i => i.client_name ?? '' },
  { key: 'amount', label: 'Amount', width: 140, align: 'right', sort: i => i.total, first: 'desc', text: i => formatMoney(i.total, i.currency), csv: i => String(i.total) },
  { key: 'status', label: 'Status', width: 120, sort: i => invoiceStatus(i.status).label, text: i => invoiceStatus(i.status).label },
  { key: 'due', label: 'Due', width: 96, off: true, sort: i => i.due_date, text: i => shortDate(i.due_date) ?? '' },
  { key: 'paid', label: 'Paid on', width: 96, off: true, sort: i => i.paid_date, text: i => shortDate(i.paid_date) ?? '' },
  { key: 'linked', label: 'Money', width: 120, sort: i => (i.money_entry_id ? 1 : 0), text: i => (i.money_entry_id ? 'Linked' : '') },
  { key: 'pdf', label: '', width: 52, locked: true, end: true }
])

function linkTitle(invoice: Invoice) {
  const entry = invoice.money_entry
  if (!entry) {
    return 'Not linked to a Money line'
  }
  return `Linked to Money: ${longDate(entry.date)} · ${entry.counterparty ?? entry.note ?? 'Income'} · ${formatMoney(entry.amount, entry.currency)}`
}

const emptyLine = computed(() => {
  if (!invoices.value.length) {
    return connected.value
      ? `No invoices here yet.${canSync.value ? ' Sync to bring them over from Fakturify.' : ''}`
      : 'No invoices yet — connect Fakturify first.'
  }
  return 'Nothing matches — change or clear the filters.'
})

const opening = ref<string | null>(null)

async function openPdf(invoice: Invoice) {
  opening.value = invoice.id
  try {
    await api.openPdf(invoice.id)
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not open the PDF'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    opening.value = null
  }
}

// --- One invoice -----------------------------------------------------------------------

const panelOpen = ref(false)
const selected = ref<Invoice | null>(null)

function openInvoice(invoice: Invoice) {
  selected.value = invoice
  panelOpen.value = true
}

function updated(invoice: Invoice) {
  invoices.value = invoices.value.map(i => (i.id === invoice.id ? invoice : i))
  selected.value = invoice
}
</script>

<template>
  <AppPage
    title="Invoices"
    :count="invoices.length || connected ? visible.length : null"
    :description="syncedLine"
  >
    <template
      v-if="canSync"
      #actions
    >
      <UButton
        icon="i-lucide-refresh-cw"
        color="neutral"
        variant="ghost"
        :loading="syncing"
        aria-label="Sync from Fakturify"
        title="Sync from Fakturify"
        @click="sync"
      />
    </template>

    <!-- The period: the year, then a month of it -->
    <template
      v-if="invoices.length || connected"
      #header
    >
      <div class="flex items-center gap-2">
        <USelect
          :model-value="yearFilter ?? 'all'"
          :items="yearItems"
          size="sm"
          class="w-32"
          aria-label="Year"
          @update:model-value="(value: string) => go({ year: value === 'all' ? undefined : value, month: undefined })"
        />
        <USelect
          :model-value="monthFilter ?? 'all'"
          :items="monthItems"
          size="sm"
          class="w-32"
          aria-label="Month"
          :disabled="!yearFilter"
          @update:model-value="(value: string) => go({ month: value === 'all' ? undefined : value })"
        />
        <button
          v-if="filtering"
          type="button"
          class="ax-clear ms-1"
          @click="clearFilters"
        >
          Clear
        </button>
      </div>
    </template>

    <!-- Not connected: what it is and what the server needs (an empty state, no card) -->
    <EmptyState
      v-if="status && !status.configured"
      icon="i-lucide-plug-zap"
      title="Fakturify is not connected yet"
      description="Once the server knows her account, every invoice she issues shows up here, with its PDF and the Money line it was paid with."
    >
      <div class="flex flex-col items-center gap-4">
        <ul
          v-if="status.missing?.length"
          class="flex flex-wrap justify-center gap-1.5"
          aria-label="Server settings still missing"
        >
          <li
            v-for="name in status.missing"
            :key="name"
            class="rounded-lg bg-pill px-2.5 py-0.5 text-center font-mono text-[12px] text-ink-2"
          >
            {{ name }}
          </li>
        </ul>
        <UButton
          to="/money"
          label="Open Money"
          color="neutral"
          variant="outline"
        />
        <p class="max-w-sm text-pretty text-[12px] text-ink-3">
          Nothing is ever changed in Fakturify. The settings are secret and live on the server only — see docs/deploy.md.
        </p>
      </div>
    </EmptyState>

    <!-- Connected, but Fakturify said no -->
    <ListSection v-if="status?.configured && status.account_found === false">
      <ListRow
        title="Fakturify can't be read right now"
        :subtitle="status.error ?? 'Her account was not found.'"
        icon="i-lucide-triangle-alert"
        icon-color="orange"
        wrap
      />
    </ListSection>

    <template v-if="invoices.length || connected">
      <!-- What the period adds up to; Paid, Open and Not linked filter the sheet -->
      <div
        class="ax-kpis ax-stagger"
        style="--ax-kpis: 4"
      >
        <KpiTile
          label="Invoiced"
          icon="i-lucide-receipt-text"
          color="cyan"
          :value="loading ? null : formatMoney(sumOf(issued), currency)"
          :foot="loading ? ' ' : plural(issued.length, 'invoice')"
        />
        <KpiTile
          label="Paid"
          icon="i-lucide-check"
          color="green"
          :value="loading ? null : formatMoney(sumOf(paid), currency)"
          :foot="loading ? ' ' : `${paid.length} paid`"
          :active="statusFilter === 'paid'"
          @click="toggleStatus('paid')"
        />
        <KpiTile
          label="Open"
          icon="i-lucide-send"
          color="orange"
          :value="loading ? null : formatMoney(sumOf(unpaid), currency)"
          :alert="pastDue.length ? `${pastDue.length} past due` : undefined"
          :foot="loading ? ' ' : `${unpaid.length} not paid`"
          :active="statusFilter === 'sent'"
          @click="toggleStatus('sent')"
        />
        <KpiTile
          label="Not linked"
          icon="i-lucide-unlink"
          color="gray"
          :value="loading ? null : unlinked.length"
          foot="To a Money line"
          :active="linkedFilter === 'no'"
          @click="toggleLinked('no')"
        />
      </div>

      <!-- The invoices: one sheet — statuses as tabs, the link as pills -->
      <DataTable
        v-model:tab="statusTab"
        class="ax-rise"
        style="--ax-i: 4"
        :rows="visible"
        :columns="columns"
        :row-key="(i: Invoice) => i.id"
        :tabs="statusTabs"
        tabs-label="Status"
        :totals="sheetTotals"
        :default-sort="{ key: 'issued', dir: 'desc' }"
        :loading="loading"
        storage-key="invoices"
        export-name="invoices"
        @open="openInvoice"
      >
        <template #tabs-end>
          <SearchWell
            v-model="search"
            placeholder="Search invoices"
          />
        </template>

        <template #tools>
          <button
            type="button"
            class="dt-pill"
            :class="linkedFilter === 'yes' && 'dt-pill--on'"
            :aria-pressed="linkedFilter === 'yes'"
            @click="toggleLinked('yes')"
          >
            <UIcon
              name="i-lucide-link"
              class="dt-ic"
            />
            Linked
          </button>
          <button
            type="button"
            class="dt-pill"
            :class="linkedFilter === 'no' && 'dt-pill--on'"
            :aria-pressed="linkedFilter === 'no'"
            @click="toggleLinked('no')"
          >
            <UIcon
              name="i-lucide-unlink"
              class="dt-ic"
            />
            Not linked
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

        <template #cell-number="{ row }">
          <span
            class="dt-c__text font-mono font-medium text-ink"
            :title="`Invoice ${row.number}`"
          >{{ row.number }}</span>
        </template>
        <template #cell-issued="{ row }">
          <span
            class="dt-c__text tabular-nums text-ink-2"
            :title="longDate(row.issue_date) ?? undefined"
          >{{ shortDate(row.issue_date) ?? '—' }}</span>
        </template>
        <template #cell-client="{ row }">
          <span
            class="dt-c__text"
            :class="row.client_name ? 'font-medium text-ink' : 'text-ink-3'"
          >{{ row.client_name ?? '—' }}</span>
        </template>
        <template #cell-amount="{ row }">
          <span
            class="font-mono font-medium"
            :class="row.status === 'cancelled' ? 'text-ink-3 line-through' : 'text-ink'"
          >{{ formatNumber(row.total) }}</span>
          <span class="text-[11px] text-ink-3">{{ row.currency }}</span>
        </template>
        <template #cell-status="{ row }">
          <StatusDot
            :tone="invoiceStatus(row.status).tone"
            :label="invoiceStatus(row.status).label"
            bare
          />
        </template>
        <template #cell-linked="{ row }">
          <span
            v-if="row.money_entry_id"
            class="flex min-w-0 items-center gap-1.5 text-ink-2"
            :title="linkTitle(row)"
          >
            <UIcon
              name="i-lucide-link"
              class="size-3.5 shrink-0 text-money-in"
            />
            <span class="dt-c__text">Linked</span>
          </span>
          <span
            v-else
            class="dt-c__none"
            :title="linkTitle(row)"
          >—</span>
        </template>
        <template #cell-pdf="{ row }">
          <UButton
            v-if="row.pdf_available && connected"
            icon="i-lucide-file-text"
            color="neutral"
            variant="ghost"
            size="xs"
            :loading="opening === row.id"
            :aria-label="`Open the PDF of ${row.number}`"
            title="Open the PDF"
            @click.stop="openPdf(row)"
          />
        </template>

        <!-- A phone: two lines a row -->
        <template #phone-row="{ row }">
          <span class="flex items-center gap-3">
            <IconTile
              icon="i-lucide-receipt-text"
              color="cyan"
            />
            <span class="min-w-0 flex-1">
              <span
                class="block truncate text-[15px] font-medium"
                :class="row.client_name ? 'text-ink' : 'text-ink-2'"
              >{{ row.client_name ?? '—' }}</span>
              <span class="block truncate text-[13px] text-ink-3">{{ rowSubtitle(row) }}</span>
            </span>
            <span class="flex shrink-0 flex-col items-end gap-0.5">
              <span class="text-[11px] text-ink-3">
                <span
                  class="font-mono text-[14px] font-medium"
                  :class="row.status === 'cancelled' ? 'text-ink-3 line-through' : 'text-ink'"
                >{{ formatNumber(row.total) }}</span>
                {{ row.currency }}
              </span>
              <StatusDot
                :tone="invoiceStatus(row.status).tone"
                :label="invoiceStatus(row.status).label"
                bare
                class="text-[12px]"
              />
            </span>
          </span>
        </template>

        <template #empty>
          <EmptyState
            compact
            icon="i-lucide-receipt-text"
            :title="!invoices.length ? 'No invoices yet' : 'Nothing matches'"
            :description="emptyLine"
          >
            <button
              v-if="invoices.length && filtering"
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
          Mirrored from Fakturify, read-only — nothing here changes an invoice. A row links it to the Money line it was paid with.
        </template>
      </DataTable>
    </template>

    <InvoicesLinkPanel
      v-model:open="panelOpen"
      :invoice="selected"
      :connected="connected"
      @updated="updated"
      @pdf="openPdf"
    />
  </AppPage>
</template>
