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
    :description="sale ? [longDate(sale.date), sale.kind === 'service' ? 'Service' : sale.sales_point_name ?? 'Studio', sale.client_name].filter(Boolean).join(' · ') : undefined"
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
      class="flex flex-col gap-4"
    >
      <div
        class="ax-kpis"
        style="--ax-kpis: 4"
      >
        <KpiTile
          v-for="n in 4"
          :key="n"
          label=" "
          icon="i-lucide-shopping-bag"
          value="—"
          :count="false"
          foot=" "
        />
      </div>
      <SkeletonRows
        :rows="4"
        lined
        class="app-card"
      />
    </div>

    <template v-else-if="sale">
      <!-- The fact strip -->
      <div
        class="ax-kpis ax-stagger"
        style="--ax-kpis: 4"
      >
        <KpiTile
          label="Total"
          :icon="sale.kind === 'service' ? 'i-lucide-flame' : 'i-lucide-shopping-bag'"
          :color="sale.kind === 'service' ? 'orange' : 'indigo'"
          :value="formatMoney(sale.total, sale.currency)"
          :foot="`${sale.quantity} × ${formatNumber(sale.unit_price)}`"
        />
        <KpiTile
          label="Paid"
          icon="i-lucide-banknote"
          color="green"
          :value="formatMoney(sale.payment.paid, sale.currency)"
          :alert="sale.payment.due ? `${formatNumber(sale.payment.due)} due` : null"
          :foot="sale.payment.due ? null : sale.payment.status === 'paid' ? 'Paid in full' : 'Not paid yet'"
        />
        <KpiTile
          label="Sold at"
          :icon="sale.kind === 'service' ? 'i-lucide-flame' : sale.sales_point_name ? 'i-lucide-store' : 'i-lucide-house'"
          color="gray"
          :value="sale.kind === 'service' ? 'Service' : sale.sales_point_name ?? 'Studio'"
          :count="false"
          :foot="sale.client_name ?? ' '"
        />
        <KpiTile
          label="Day"
          icon="i-lucide-calendar"
          color="gray"
          :value="shortDate(sale.date) ?? sale.date"
          :count="false"
          :foot="weekdayLong(sale.date)"
        />
      </div>

      <div class="ax-stagger grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
        <div class="flex min-w-0 flex-col gap-4 lg:gap-5">
          <ListSection header="Sale">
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
              numeric
            >
              <template #value>
                <span class="font-mono text-ink">{{ formatNumber(sale.unit_price) }}</span>
                <span class="ms-1 text-[11px] text-ink-3">{{ sale.currency }}</span>
              </template>
            </ListRow>
            <ListRow
              title="Total"
              numeric
            >
              <template #value>
                <span class="font-mono font-medium text-ink">{{ formatNumber(sale.total) }}</span>
                <span class="ms-1 text-[11px] text-ink-3">{{ sale.currency }}</span>
              </template>
            </ListRow>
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

          <ListSection
            v-if="sale.note"
            header="Note"
          >
            <p class="px-4 py-3 text-body whitespace-pre-line text-ink">
              {{ sale.note }}
            </p>
          </ListSection>
        </div>

        <div class="flex min-w-0 flex-col gap-4 lg:gap-5">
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
            v-if="writable"
            header="Actions"
          >
            <ListRow
              title="Edit"
              icon="i-lucide-pencil"
              tint
              @click="openEdit"
            />
          </ListSection>

          <ListSection v-if="writable">
            <ListRow
              title="Delete Sale"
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
          <span class="ps-1.5 text-body text-ink-2">{{ sale?.currency }}</span>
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
