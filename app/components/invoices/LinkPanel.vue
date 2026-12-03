<script setup lang="ts">
import type { Invoice, InvoiceMatch, LinkedEntry } from '~/composables/useInvoices'

/**
 * One invoice in a slideover: what Fakturify says about it, its PDF, and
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
  <USlideover
    v-model:open="open"
    :title="invoice ? `Invoice ${invoice.number}` : 'Invoice'"
    :description="invoice?.client_name ?? undefined"
    :ui="{ content: 'max-w-lg', body: 'flex-1 overflow-y-auto' }"
  >
    <template #body>
      <div
        v-if="invoice"
        class="space-y-6"
      >
        <!-- What Fakturify says -->
        <div class="space-y-3">
          <div class="flex items-center gap-3">
            <span class="text-2xl font-semibold tabular-nums text-highlighted">
              {{ formatMoney(invoice.total, invoice.currency) }}
            </span>
            <span class="w-24">
              <StatePill
                :icon="invoiceStatus(invoice.status).icon"
                :label="invoiceStatus(invoice.status).label"
                :color="invoiceStatus(invoice.status).pill"
              />
            </span>
          </div>
          <dl class="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
            <template
              v-for="fact in facts"
              :key="fact.label"
            >
              <dt class="text-muted">
                {{ fact.label }}
              </dt>
              <dd class="truncate tabular-nums text-default">
                {{ fact.value }}
              </dd>
            </template>
          </dl>
          <UButton
            v-if="invoice.pdf_available && connected"
            label="Open the PDF"
            icon="i-lucide-file-text"
            color="neutral"
            variant="outline"
            size="sm"
            @click="emit('pdf', invoice)"
          />
        </div>

        <!-- The Money line it covers -->
        <section class="space-y-2">
          <h3 class="text-[10px] font-semibold uppercase tracking-wide text-dimmed">
            Money line
          </h3>

          <div
            v-if="invoice.money_entry"
            class="flex items-center gap-3 rounded-lg bg-emerald-500/10 px-3 py-2"
          >
            <UIcon
              name="i-lucide-link"
              class="size-4 shrink-0 text-emerald-500"
            />
            <NuxtLink
              :to="moneyMonth(invoice.money_entry)"
              class="min-w-0 flex-1 hover:underline"
            >
              <span class="block truncate text-sm text-highlighted">{{ who(invoice.money_entry) }}</span>
              <span class="block text-xs tabular-nums text-muted">
                {{ longDate(invoice.money_entry.date) }} · {{ formatMoney(invoice.money_entry.amount, invoice.money_entry.currency) }}
              </span>
            </NuxtLink>
            <UButton
              v-if="can('member')"
              label="Unlink"
              icon="i-lucide-unlink"
              color="neutral"
              variant="ghost"
              size="xs"
              :loading="saving === 'unlink'"
              @click="link(null)"
            />
          </div>

          <template v-else>
            <p
              v-if="!can('member')"
              class="text-xs text-muted"
            >
              Not linked to a Money line.
            </p>
            <div
              v-else-if="loadingMatches"
              class="space-y-2"
            >
              <USkeleton class="h-10 w-full" />
              <USkeleton class="h-10 w-full" />
            </div>
            <p
              v-else-if="!matches.length"
              class="text-xs text-muted"
            >
              No income line fits — none in {{ invoice.currency }} with the same amount or the
              client's name, from two weeks before the invoice to four months after.
              <NuxtLink
                v-if="invoice.issue_date"
                :to="`/money?month=${invoice.issue_date.slice(0, 7)}`"
                class="text-primary hover:underline"
              >Open Money</NuxtLink>
            </p>
            <ul
              v-else
              class="divide-y divide-default overflow-hidden rounded-lg ring-1 ring-default"
            >
              <li
                v-for="match in matches"
                :key="match.entry.id"
                class="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-2"
              >
                <span
                  class="rounded-md bg-elevated px-1 py-1 text-center text-xs font-semibold tabular-nums text-highlighted"
                  :title="longDate(match.entry.date) ?? undefined"
                >{{ dayOf(match.entry.date) }}</span>
                <span class="min-w-0">
                  <span class="block truncate text-sm text-highlighted">{{ who(match.entry) }}</span>
                  <span class="block truncate text-xs tabular-nums text-muted">
                    {{ shortDate(match.entry.date) }} · {{ formatMoney(match.entry.amount, match.entry.currency) }}
                  </span>
                  <span class="mt-0.5 flex flex-wrap gap-1">
                    <span
                      v-for="reason in match.reasons"
                      :key="reason"
                      class="rounded bg-elevated px-1 text-[10px] text-muted"
                    >{{ reason }}</span>
                  </span>
                </span>
                <UButton
                  label="Link"
                  icon="i-lucide-link"
                  size="xs"
                  :loading="saving === match.entry.id"
                  :disabled="!!saving"
                  @click="link(match.entry.id)"
                />
              </li>
            </ul>
          </template>
        </section>
      </div>
    </template>
  </USlideover>
</template>
