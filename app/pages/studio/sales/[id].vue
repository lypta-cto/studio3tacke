<script setup lang="ts">
import type { Sale } from '~/composables/useSales'

/**
 * One sale: what, how many, the price, where it was sold, who bought it,
 * and its payment — the income line in Money, take the rest, or refund.
 */
const route = useRoute()
const api = useSales()
const { can } = useAuth()
const { confirm } = useConfirm()
const toast = useToast()

const id = computed(() => String(route.params.id))
const sale = ref<Sale | null>(null)
const loading = ref(true)
const missing = ref(false)

async function load() {
  try {
    sale.value = await api.sale(id.value)
  } catch (error) {
    if ((error as { response?: { status?: number } })?.response?.status === 404) {
      missing.value = true
    } else {
      toast.add({ title: apiErrorMessage(error, 'Could not load the sale'), color: 'error', icon: 'i-lucide-circle-alert' })
    }
  } finally {
    loading.value = false
  }
}

onMounted(load)

const writable = computed(() => can('member'))
const payOpen = ref(false)
const refundOpen = ref(false)

/* Edit: how many, price each, day, note */
const editOpen = ref(false)
const edit = reactive({ quantity: 1, unit_price: '', date: '', note: '' })
const editSaving = ref(false)

function openEdit() {
  if (!sale.value) {
    return
  }
  Object.assign(edit, {
    quantity: sale.value.quantity,
    unit_price: numberInput(sale.value.unit_price),
    date: sale.value.date,
    note: sale.value.note ?? ''
  })
  editOpen.value = true
}

async function saveEdit() {
  if (!sale.value || editSaving.value) {
    return
  }
  const price = parseQuickAmount(edit.unit_price).amount
  if (price === null || price < 0) {
    toast.add({ title: 'What does it cost?', color: 'warning', icon: 'i-lucide-circle-alert' })
    return
  }
  editSaving.value = true
  try {
    sale.value = await api.updateSale(sale.value.id, { quantity: edit.quantity, unit_price: price, date: edit.date, note: edit.note.trim() || null })
    editOpen.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    editSaving.value = false
  }
}

async function remove() {
  if (!sale.value || !await confirm({ title: 'Delete this sale?', description: 'A sale with a payment line cannot go — delete the line in Money first.', confirmLabel: 'Delete', color: 'error' })) {
    return
  }
  try {
    await api.removeSale(sale.value.id)
    await navigateTo('/studio/sales')
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not delete'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}
</script>

<template>
  <AppPage
    :title="sale ? sale.description : 'Sale'"
    :description="sale ? `${longDate(sale.date)} · ${formatMoney(sale.total, sale.currency)}` : undefined"
    back="Sales"
    back-to="/studio/sales"
  >
    <EmptyState
      v-if="missing"
      icon="i-lucide-shopping-bag"
      title="No such sale"
    />
    <div
      v-else-if="loading && !sale"
      class="flex flex-col gap-3"
    >
      <USkeleton class="h-32 w-full rounded-section" />
    </div>

    <template v-else-if="sale">
      <div class="grid gap-7 xl:grid-cols-2 xl:items-start xl:gap-8">
        <div class="flex min-w-0 flex-col gap-7 xl:gap-8">
          <ListSection>
            <ListRow
              title="What"
              :value="sale.description"
            />
            <ListRow
              title="How many"
              :value="String(sale.quantity)"
              numeric
            />
            <ListRow
              title="Price each"
              :value="formatMoney(sale.unit_price, sale.currency)"
              numeric
            />
            <ListRow
              title="Total"
              :value="formatMoney(sale.total, sale.currency)"
              numeric
            />
            <ListRow
              v-if="sale.kind === 'product'"
              title="Sold at"
              :value="sale.sales_point_name ?? 'Studio'"
            />
            <ListRow
              v-if="sale.client_id"
              title="Bought by"
              :value="sale.client_name ?? ''"
              :to="`/studio/clients/${sale.client_id}`"
            />
          </ListSection>
        </div>
        <div class="flex min-w-0 flex-col gap-7 xl:gap-8">
          <ListSection header="Payment">
            <template #actions>
              <span class="w-24">
                <StatePill v-bind="paymentPill(sale.payment, sale.currency)" />
              </span>
            </template>
            <MoneyEntryRows
              :entries="sale.payments"
              empty="Not paid yet."
            />
            <ListRow
              v-if="writable && sale.payment.due !== null && sale.payment.due > 0"
              title="Take Payment"
              icon="i-lucide-banknote"
              tint
              @click="payOpen = true"
            />
            <ListRow
              v-if="writable && sale.payment.paid > 0"
              title="Refund"
              icon="i-lucide-undo-2"
              tint
              @click="refundOpen = true"
            />
          </ListSection>

          <ListSection
            v-if="sale.note"
            header="Note"
          >
            <p class="px-4 py-3 text-body whitespace-pre-line">
              {{ sale.note }}
            </p>
          </ListSection>

          <ListSection v-if="writable">
            <ListRow
              title="Edit"
              icon="i-lucide-pencil"
              tint
              @click="openEdit"
            />
            <ListRow
              title="Delete"
              icon="i-lucide-trash-2"
              destructive
              @click="remove"
            />
          </ListSection>
        </div>
      </div>
    </template>

    <StudioPayForm
      v-model:open="payOpen"
      :target="sale ? { sale_id: sale.id } : null"
      :description="sale?.description"
      :due="sale?.payment.due"
      :currency="sale?.currency"
      @saved="load"
    />
    <StudioRefundForm
      v-model:open="refundOpen"
      :target="sale ? { sale_id: sale.id } : null"
      :paid="sale?.payment.paid ?? 0"
      :currency="sale?.currency"
      @saved="load"
    />

    <FormSlideover
      v-model:open="editOpen"
      title="Edit Sale"
      :loading="editSaving"
      @submit="saveEdit"
    >
      <ListSection footer="The total follows how many × the price each.">
        <FieldRow label="How many">
          <UInputNumber
            v-model="edit.quantity"
            :min="1"
            :max="999"
            size="sm"
            class="w-28"
          />
        </FieldRow>
        <FieldRow label="Price each">
          <UInput
            v-model="edit.unit_price"
            variant="none"
            inputmode="decimal"
            class="min-w-0 flex-1"
            :ui="{ base: 'px-0 text-end tabular-nums font-semibold' }"
          />
          <span class="ps-1.5 text-body text-muted">{{ sale?.currency }}</span>
        </FieldRow>
        <FieldRow label="Day">
          <UInput
            v-model="edit.date"
            type="date"
            variant="none"
            class="w-full"
            :ui="{ base: 'px-0 text-end tabular-nums' }"
          />
        </FieldRow>
        <FieldRow
          label="Note"
          stacked
        >
          <UTextarea
            v-model="edit.note"
            variant="none"
            :rows="1"
            autoresize
            class="w-full"
            :ui="{ base: 'px-0' }"
          />
        </FieldRow>
      </ListSection>
    </FormSlideover>
  </AppPage>
</template>
