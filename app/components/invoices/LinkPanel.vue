<script setup lang="ts">
import type { Invoice, InvoiceMatch, LinkedEntry } from '~/composables/useInvoices'

/**
 * One invoice in a sheet: what Fakturify says about it, its PDF, and
 * the Money income line it covers — linked, or the lines the API suggests
 * (same amount, the client's name, paid that day), one tap to link.
 */
const props = defineProps<{
  invoice: Invoice | null
  /** Fakturify settings on the server — the PDF needs them */
  connected: boolean
}>()

const emit = defineEmits<{
  updated: [Invoice]
  pdf: [Invoice]
}>()

const open = defineModel<boolean>('open', { default: false })

const api = useInvoices()
const { can } = useAuth()
const toast = useToast()

const matches = ref<InvoiceMatch[]>([])
const loadingMatches = ref(false)
const saving = ref<string | null>(null)

async function loadMatches() {
  matches.value = []
  if (!props.invoice || props.invoice.money_entry_id || !can('member')) {
    return
  }
  loadingMatches.value = true
  try {
    matches.value = await api.matches(props.invoice.id)
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not find matching lines'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loadingMatches.value = false
  }
}

watch(() => [open.value, props.invoice?.id, props.invoice?.money_entry_id], () => {
  if (open.value) {
    loadMatches()
  }
}, { immediate: true })

async function link(entryId: string | null) {
  if (!props.invoice) {
    return
  }
  saving.value = entryId ?? 'unlink'
  try {
    const invoice = await api.link(props.invoice.id, entryId)
    emit('updated', invoice)
    toast.add({
      title: entryId ? `${invoice.number} linked to Money` : `${invoice.number} unlinked`,
      color: 'success',
      icon: entryId ? 'i-lucide-link' : 'i-lucide-unlink'
    })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save the link'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = null
  }
}

function who(entry: LinkedEntry) {
  return entry.counterparty ?? entry.note ?? 'Income'
}

function moneyMonth(entry: LinkedEntry) {
  return `/money?month=${entry.date.slice(0, 7)}`
}

const facts = computed(() => {
  const invoice = props.invoice
  if (!invoice) {
    return []
  }
  return [
    { label: 'Issued', value: longDate(invoice.issue_date) },
    { label: 'Due', value: longDate(invoice.due_date) },
    { label: 'Paid', value: longDate(invoice.paid_date) },
    { label: 'Client PIB', value: invoice.client_pib },
    { label: 'Client MB', value: invoice.client_mb },
    {
      label: 'Type',
      value: invoice.invoice_type && invoice.invoice_type !== 'regular'
        ? invoice.invoice_type.replace(/_/g, ' ')
        : null
    }
  ].filter(fact => fact.value)
})
</script>

<template>
  <AppSheet
    v-model:open="open"
    :title="invoice ? `Invoice ${invoice.number}` : 'Invoice'"
    :description="invoice?.client_name ?? undefined"
    hide-cancel
    done-label="Done"
    @done="open = false"
  >
    <div
      v-if="invoice"
      class="flex flex-col gap-6"
    >
      <!-- What Fakturify says -->
      <div class="flex flex-col items-center gap-2 pt-2 text-center">
        <IconTile
          icon="i-lucide-receipt-text"
          color="cyan"
          size="lg"
        />
        <p
          class="mt-1 font-mono text-[28px] font-semibold tracking-[-0.02em] text-ink"
          :class="invoice.status === 'cancelled' && 'text-ink-3 line-through'"
        >
          {{ formatNumber(invoice.total) }}<span class="ms-1.5 text-[15px] font-medium text-ink-3">{{ invoice.currency }}</span>
        </p>
        <span class="w-28">
          <StatePill
            :icon="invoiceStatus(invoice.status).icon"
            :label="invoiceStatus(invoice.status).label"
            :tone="invoiceStatus(invoice.status).tone"
          />
        </span>
      </div>

      <ListSection v-if="facts.length || (invoice.pdf_available && connected)">
        <ListRow
          v-for="fact in facts"
          :key="fact.label"
          :title="fact.label"
          :value="fact.value"
          numeric
        />
        <ListRow
          v-if="invoice.pdf_available && connected"
          title="Open the PDF"
          icon="i-lucide-file-text"
          tint
          @click="emit('pdf', invoice)"
        />
      </ListSection>

      <!-- The Money line it covers -->
      <ListSection
        header="Money Line"
        :footer="!invoice.money_entry && can('member') && !loadingMatches && !matches.length
          ? `No income line fits — none in ${invoice.currency} with the same amount or the client's name, from two weeks before the invoice to four months after.`
          : undefined"
      >
        <template v-if="invoice.money_entry">
          <ListRow
            :to="moneyMonth(invoice.money_entry)"
            :title="who(invoice.money_entry)"
            :subtitle="`${longDate(invoice.money_entry.date)} · ${formatMoney(invoice.money_entry.amount, invoice.money_entry.currency)}`"
            icon="i-lucide-link"
            icon-color="green"
          />
          <ListRow
            v-if="can('member')"
            title="Unlink"
            :disabled="saving === 'unlink'"
            destructive
            @click="link(null)"
          />
        </template>

        <template v-else>
          <p
            v-if="!can('member')"
            class="px-4 py-3 text-[13px] text-ink-2"
          >
            Not linked to a Money line.
          </p>
          <div
            v-else-if="loadingMatches"
            class="space-y-3 p-4"
          >
            <USkeleton class="h-4 w-2/3" />
            <USkeleton class="h-4 w-1/2" />
          </div>
          <ListRow
            v-else-if="!matches.length && invoice.issue_date"
            :to="`/money?month=${invoice.issue_date.slice(0, 7)}`"
            title="Open Money"
            icon="i-lucide-banknote"
            icon-color="green"
          />
          <template v-else>
            <ListRow
              v-for="match in matches"
              :key="match.entry.id"
              :title="who(match.entry)"
              icon="i-lucide-arrow-down-left"
              icon-color="green"
            >
              <template #subtitle>
                <span class="font-mono">{{ shortDate(match.entry.date) }} · {{ formatMoney(match.entry.amount, match.entry.currency) }}</span>
                <span class="mt-1 flex flex-wrap gap-1">
                  <span
                    v-for="reason in match.reasons"
                    :key="reason"
                    class="rounded-full bg-pill px-2 text-[11px] text-ink-2"
                  >{{ reason }}</span>
                </span>
              </template>
              <template #trailing>
                <UButton
                  label="Link"
                  size="sm"
                  variant="soft"
                  :loading="saving === match.entry.id"
                  :disabled="!!saving"
                  @click="link(match.entry.id)"
                />
              </template>
            </ListRow>
          </template>
        </template>
      </ListSection>
    </div>
  </AppSheet>
</template>
