<script setup lang="ts">
import type { FakturifyStatus, Invoice } from '~/composables/useInvoices'

/**
 * Invoices — the ones Milica issues in Fakturify, mirrored read-only, next
 * to her Money ledger. A row is an invoice: number, date, client, amount,
 * Fakturify's status and whether it is linked to the Money income line it
 * covers. "Sync" reads Fakturify again; a row opens the invoice to link it
 * (the API suggests the line) or to open its PDF.
 *
 * Filters live in the URL (`?year=2026&month=11&status=paid&linked=no&q=`)
 * and run in the page — a studio issues dozens of invoices a year, not
 * thousands.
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

const statusItems = computed(() => {
  const present = new Set(invoices.value.map(i => i.status).filter(Boolean) as string[])
  return [
    { label: 'Any status', value: 'all' },
    ...[...new Set([...Object.keys(INVOICE_STATUSES), ...present])]
      .filter(value => present.has(value))
      .map(value => ({ label: invoiceStatus(value).label, value, icon: invoiceStatus(value).icon }))
  ]
})

const linkedItems = [
  { label: 'Linked or not', value: 'all' },
  { label: 'Linked to Money', value: 'yes', icon: 'i-lucide-link' },
  { label: 'Not linked', value: 'no', icon: 'i-lucide-unlink' }
]

const visible = computed(() => {
  const needle = search.value.trim().toLowerCase()
  const prefix = yearFilter.value ? `${yearFilter.value}-${monthFilter.value ?? ''}` : ''
  return invoices.value.filter(invoice =>
    (!prefix || (invoice.issue_date ?? '').startsWith(prefix))
    && (!statusFilter.value || invoice.status === statusFilter.value)
    && (!linkedFilter.value || (linkedFilter.value === 'yes') === !!invoice.money_entry_id)
    && (!needle
      || invoice.number.toLowerCase().includes(needle)
      || (invoice.client_name ?? '').toLowerCase().includes(needle)
      || String(invoice.total).includes(needle))
  )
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

function clearFilters() {
  search.value = ''
  go({ year: undefined, month: undefined, status: undefined, linked: undefined, q: undefined })
}

// --- The sheet -----------------------------------------------------------------------

// Number · date · client · amount · status · linked · PDF (sm and up; a phone gets rows)
const COLUMNS = 'grid items-center gap-x-3 '
  + 'grid-cols-[5rem_3.75rem_minmax(0,1fr)_7.5rem_5.5rem_1.5rem_2rem]'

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

const HEADERS = [
  { label: 'No.', align: 'center' as const },
  { label: 'Issued', align: 'center' as const },
  { label: 'Client' },
  { label: 'Amount', align: 'right' as const },
  { label: 'Status', align: 'center' as const },
  { label: '', align: 'center' as const },
  { label: '' }
]

function linkTitle(invoice: Invoice) {
  const entry = invoice.money_entry
  if (!entry) {
    return 'Not linked to a Money line'
  }
  return `Linked to Money: ${longDate(entry.date)} · ${entry.counterparty ?? entry.note ?? 'Income'} · ${formatMoney(entry.amount, entry.currency)}`
}

const emptyLine = computed(() => {
  if (loading.value) {
    return 'Loading…'
  }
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
    :description="syncedLine"
    wide
  >
    <template
      v-if="canSync"
      #actions
    >
      <UButton
        icon="i-lucide-refresh-cw"
        color="primary"
        variant="ghost"
        class="p-1.5"
        :loading="syncing"
        aria-label="Sync from Fakturify"
        title="Sync from Fakturify"
        @click="sync"
      />
    </template>

    <!-- Not connected: what it is and what the server needs -->
    <ListSection
      v-if="status && !status.configured"
      footer="Nothing is ever changed in Fakturify. The settings are secret and live on the server only — see docs/deploy.md."
    >
      <div class="flex flex-col items-center gap-2 px-6 py-8 text-center">
        <UIcon
          name="i-lucide-plug-zap"
          class="size-11 text-dimmed"
        />
        <p class="text-headline text-highlighted">
          Fakturify is not connected yet
        </p>
        <p class="max-w-sm text-pretty text-subhead text-muted">
          Once the server knows her account, every invoice she issues shows up here, with its PDF and the Money line it was paid with.
        </p>
        <ul
          v-if="status.missing?.length"
          class="mt-2 flex flex-wrap justify-center gap-1.5"
        >
          <li
            v-for="name in status.missing"
            :key="name"
            class="rounded-full bg-elevated px-2.5 py-0.5 font-mono text-caption-1 text-muted"
          >
            {{ name }}
          </li>
        </ul>
        <UButton
          to="/money"
          label="Open Money"
          variant="soft"
          class="mt-3"
        />
      </div>
    </ListSection>

    <!-- Connected, but Fakturify said no -->
    <ListSection v-else-if="status?.configured && status.account_found === false">
      <ListRow
        title="Fakturify can't be read right now"
        :subtitle="status.error ?? 'Her account was not found.'"
        icon="i-lucide-triangle-alert"
        icon-color="orange"
        wrap
      />
    </ListSection>

    <div
      v-if="invoices.length || connected"
      class="flex flex-col gap-4"
    >
      <!-- Filters -->
      <div class="flex flex-wrap items-center gap-2">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Search number, client or amount"
          class="w-full sm:w-64"
          :ui="{ base: 'bg-default' }"
        />
        <USelect
          :model-value="yearFilter ?? 'all'"
          :items="yearItems"
          class="w-[calc(50%-0.25rem)] sm:w-32"
          :ui="{ base: 'bg-default' }"
          aria-label="Year"
          @update:model-value="(value: string) => go({ year: value === 'all' ? undefined : value, month: undefined })"
        />
        <USelect
          :model-value="monthFilter ?? 'all'"
          :items="monthItems"
          class="w-[calc(50%-0.25rem)] sm:w-32"
          :ui="{ base: 'bg-default' }"
          aria-label="Month"
          :disabled="!yearFilter"
          @update:model-value="(value: string) => go({ month: value === 'all' ? undefined : value })"
        />
        <USelect
          :model-value="statusFilter ?? 'all'"
          :items="statusItems"
          class="w-[calc(50%-0.25rem)] sm:w-36"
          :ui="{ base: 'bg-default' }"
          aria-label="Status"
          @update:model-value="(value: string) => go({ status: value === 'all' ? undefined : value })"
        />
        <USelect
          :model-value="linkedFilter ?? 'all'"
          :items="linkedItems"
          class="w-[calc(50%-0.25rem)] sm:w-44"
          :ui="{ base: 'bg-default' }"
          aria-label="Linked to Money"
          @update:model-value="(value: string) => go({ linked: value === 'all' ? undefined : value })"
        />
        <UButton
          v-if="filtering"
          label="Clear"
          color="primary"
          variant="ghost"
          @click="clearFilters"
        />
      </div>

      <!-- Phone: a row per invoice -->
      <ListSection
        class="sm:hidden"
        :header="`Invoices · ${visible.length}`"
        :footer="totals ? `Total ${totals}` : undefined"
      >
        <div
          v-if="loading && !visible.length"
          class="p-4"
        >
          <USkeleton class="h-4 w-2/3" />
        </div>
        <p
          v-else-if="!visible.length"
          class="px-4 py-3 text-subhead text-muted"
        >
          {{ emptyLine }}
        </p>
        <ListRow
          v-for="invoice in visible"
          :key="invoice.id"
          :title="invoice.client_name ?? '—'"
          :subtitle="rowSubtitle(invoice)"
          icon="i-lucide-receipt-text"
          icon-color="indigo"
          numeric
          @click="openInvoice(invoice)"
        >
          <template #value>
            <span :class="invoice.status === 'cancelled' ? 'text-dimmed line-through' : 'text-highlighted'">{{ formatMoney(invoice.total, invoice.currency) }}</span>
          </template>
          <template #trailing>
            <span class="w-7 shrink-0">
              <StatePill
                :icon="invoiceStatus(invoice.status).icon"
                :color="invoiceStatus(invoice.status).pill"
                :title="invoiceStatus(invoice.status).label"
              />
            </span>
          </template>
        </ListRow>
      </ListSection>

      <!-- sm and up: the table -->
      <div class="hidden sm:block">
        <SheetCard
          title="Invoices"
          :count="visible.length"
          :hint="totals || undefined"
          :columns="COLUMNS"
          :headers="HEADERS"
          :loading="loading"
          :is-empty="!visible.length"
          :empty="emptyLine"
        >
          <div
            v-for="invoice in visible"
            :key="invoice.id"
            class="s3t-pressable cursor-pointer px-4 py-2"
            :class="COLUMNS"
            role="button"
            tabindex="0"
            @click="openInvoice(invoice)"
            @keydown.enter="openInvoice(invoice)"
          >
            <span
              class="truncate text-center text-subhead font-medium tabular-nums text-highlighted"
              :title="`Invoice ${invoice.number}`"
            >{{ invoice.number }}</span>

            <span
              class="text-center text-subhead tabular-nums text-muted"
              :title="longDate(invoice.issue_date) ?? undefined"
            >{{ shortDate(invoice.issue_date) ?? '—' }}</span>

            <span
              class="truncate text-body"
              :class="invoice.client_name ? 'text-highlighted' : 'text-muted'"
            >{{ invoice.client_name ?? '—' }}</span>

            <span
              class="truncate text-right text-body font-medium tabular-nums"
              :class="invoice.status === 'cancelled' ? 'text-dimmed line-through' : 'text-highlighted'"
            >{{ formatMoney(invoice.total, invoice.currency) }}</span>

            <StatePill
              :icon="invoiceStatus(invoice.status).icon"
              :label="invoiceStatus(invoice.status).label"
              :color="invoiceStatus(invoice.status).pill"
              :title="`${invoiceStatus(invoice.status).label}${invoice.paid_date ? ` on ${longDate(invoice.paid_date)}` : ''}`"
            />

            <span class="flex justify-center">
              <UIcon
                v-if="invoice.money_entry_id"
                name="i-lucide-link"
                class="size-4 text-money-in"
                :title="linkTitle(invoice)"
              />
              <span
                v-else
                class="text-subhead text-dimmed"
                :title="linkTitle(invoice)"
              >—</span>
            </span>

            <span class="flex justify-center">
              <UButton
                v-if="invoice.pdf_available && connected"
                icon="i-lucide-file-text"
                color="primary"
                variant="ghost"
                size="xs"
                :loading="opening === invoice.id"
                :aria-label="`Open the PDF of ${invoice.number}`"
                title="Open the PDF"
                @click.stop="openPdf(invoice)"
              />
            </span>
          </div>
        </SheetCard>
      </div>
    </div>

    <InvoicesLinkPanel
      v-model:open="panelOpen"
      :invoice="selected"
      :connected="connected"
      @updated="updated"
      @pdf="openPdf"
    />
  </AppPage>
</template>
