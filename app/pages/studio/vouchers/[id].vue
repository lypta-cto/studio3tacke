<script setup lang="ts">
import type { Voucher } from '~/composables/useSales'

/**
 * One gift voucher: the code, who bought it and for whom, what for, the
 * value; how it was paid (income the day it was sold); and where it was
 * used. "Use It" books the person on a session or puts it on a booking or
 * a course block — no new money.
 */
const route = useRoute()
const api = useSales()
const { can } = useAuth()
const { confirm } = useConfirm()
const toast = useToast()

const id = computed(() => String(route.params.id))
const voucher = ref<Voucher | null>(null)
const loading = ref(true)
const missing = ref(false)

async function load() {
  try {
    voucher.value = await api.voucher(id.value)
  } catch (error) {
    if ((error as { response?: { status?: number } })?.response?.status === 404) {
      missing.value = true
    } else {
      toast.add({ title: apiErrorMessage(error, 'Could not load the voucher'), color: 'error', icon: 'i-lucide-circle-alert' })
    }
  } finally {
    loading.value = false
  }
}

onMounted(load)

const writable = computed(() => can('member'))
const v = computed(() => voucher.value)
const status = computed(() => (v.value ? VOUCHER_STATUSES[v.value.status] : null))
const forWhat = computed(() => v.value?.program_name ?? (v.value?.program_kind ? `Any ${v.value.program_kind}` : 'Anything'))
const usedOn = computed(() => {
  if (v.value?.redeemed_booking_id) {
    return `/studio/bookings/${v.value.redeemed_booking_id}`
  }
  return v.value?.redeemed_enrollment_id ? `/studio/courses/${v.value.redeemed_enrollment_id}` : undefined
})

const payOpen = ref(false)
const refundOpen = ref(false)
const useOpen = ref(false)

/* Edit: recipient, value, valid until, code, note */
const editOpen = ref(false)
const edit = reactive({ recipient: '', value: '', valid_until: '', code: '', note: '' })
const editSaving = ref(false)

function openEdit() {
  if (!v.value) {
    return
  }
  Object.assign(edit, {
    recipient: v.value.recipient_name ?? '',
    value: numberInput(v.value.value),
    valid_until: v.value.valid_until ?? '',
    code: v.value.code,
    note: v.value.note ?? ''
  })
  editOpen.value = true
}

async function saveEdit() {
  if (!v.value || editSaving.value) {
    return
  }
  const value = parseQuickAmount(edit.value).amount
  if (value === null || value <= 0) {
    toast.add({ title: 'What is it worth?', color: 'warning', icon: 'i-lucide-circle-alert' })
    return
  }
  editSaving.value = true
  try {
    voucher.value = await api.updateVoucher(v.value.id, {
      ...(edit.recipient.trim() !== (v.value.recipient_name ?? '') ? { recipient_name: edit.recipient.trim() || null } : {}),
      value,
      valid_until: edit.valid_until || null,
      code: edit.code.trim() || v.value.code,
      note: edit.note.trim() || null
    })
    editOpen.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    editSaving.value = false
  }
}

async function undoUse() {
  if (!v.value || !await confirm({ title: 'Undo the use?', description: 'The voucher can be used again; the booking pays again what it covered.', confirmLabel: 'Undo' })) {
    return
  }
  try {
    voucher.value = (await api.unredeem(v.value.id)).voucher
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not undo'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

async function setExpired(expired: boolean) {
  if (!v.value) {
    return
  }
  try {
    voucher.value = await api.updateVoucher(v.value.id, { status: expired ? 'expired' : 'sold' })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

async function remove() {
  if (!v.value || !await confirm({ title: `Delete ${v.value.code}?`, description: 'Only a voucher not paid and not used can go.', confirmLabel: 'Delete', color: 'error' })) {
    return
  }
  try {
    await api.removeVoucher(v.value.id)
    await navigateTo('/studio/vouchers')
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not delete'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}
</script>

<template>
  <AppPage
    :title="v ? (v.recipient_name ? `For ${v.recipient_name}` : v.code) : 'Voucher'"
    :description="v ? [v.recipient_name ? v.code : null, `from ${v.buyer_name}`, `sold ${shortDate(v.sold_on) ?? v.sold_on}`].filter(Boolean).join(' · ') : undefined"
    back="Vouchers"
    back-to="/studio/vouchers"
  >
    <EmptyState
      v-if="missing"
      icon="i-lucide-gift"
      title="No such voucher"
    />
    <div
      v-else-if="loading && !v"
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
          icon="i-lucide-gift"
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

    <template v-else-if="v">
      <!-- The fact strip: worth, paid, used, valid -->
      <div
        class="ax-kpis ax-stagger"
        style="--ax-kpis: 4"
      >
        <KpiTile
          label="Value"
          icon="i-lucide-gift"
          :color="v.status === 'sold' ? 'purple' : 'gray'"
          :value="formatMoney(v.value, v.currency)"
          :foot="forWhat"
        />
        <KpiTile
          label="Paid"
          icon="i-lucide-banknote"
          color="green"
          :value="formatMoney(v.payment.paid, v.currency)"
          :alert="v.payment.due ? `${formatNumber(v.payment.due)} due` : null"
          :foot="v.payment.due ? null : v.payment.status === 'paid' ? 'Paid in full' : 'Not paid yet'"
        />
        <KpiTile
          label="State"
          :icon="status?.icon ?? 'i-lucide-circle'"
          :color="v.status === 'redeemed' ? 'green' : v.status === 'sold' ? 'tint' : 'gray'"
          :value="status?.label ?? v.status"
          :count="false"
          :foot="v.status === 'redeemed' ? (shortDate(v.redeemed_on) ? `Used ${shortDate(v.redeemed_on)}` : 'Used') : v.status === 'sold' ? 'Still to use' : ' '"
        />
        <KpiTile
          label="Valid until"
          icon="i-lucide-calendar-clock"
          color="gray"
          :value="v.valid_until ? (shortDate(v.valid_until) ?? v.valid_until) : 'No end'"
          :count="false"
          :foot="`Sold ${shortDate(v.sold_on) ?? v.sold_on}`"
        />
      </div>

      <div class="ax-stagger grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
        <div class="flex min-w-0 flex-col gap-4 lg:gap-5">
          <ListSection header="Voucher">
            <template
              v-if="status"
              #actions
            >
              <span class="w-24">
                <StatePill
                  :label="status.label"
                  :tone="v.status === 'sold' ? (v.payment.status !== 'paid' ? 'progress' : 'data') : status.tone === 'done' ? 'done' : 'quiet'"
                />
              </span>
            </template>
            <ListRow
              title="Code"
              numeric
            >
              <template #value>
                <span class="font-mono text-ink">{{ v.code }}</span>
              </template>
            </ListRow>
            <ListRow
              title="Bought by"
              :value="v.buyer_name"
              :to="`/studio/clients/${v.buyer_id}`"
            />
            <ListRow
              title="For"
              :value="v.recipient_name ?? '—'"
              :to="v.recipient_id ? `/studio/clients/${v.recipient_id}` : undefined"
            />
            <ListRow
              title="Use on"
              :value="forWhat"
            />
            <ListRow
              title="Value"
              numeric
            >
              <template #value>
                <span class="font-mono text-ink">{{ formatNumber(v.value) }}</span>
                <span class="ms-1 text-[11px] text-ink-3">{{ v.currency }}</span>
              </template>
            </ListRow>
            <ListRow
              title="Sold"
              :value="longDate(v.sold_on) ?? v.sold_on"
            />
            <ListRow
              v-if="v.valid_until"
              title="Valid until"
              :value="longDate(v.valid_until) ?? v.valid_until"
            />
            <ListRow
              v-if="v.channel"
              title="Found us on"
              :value="channelLabel(v.channel)"
            />
          </ListSection>

          <!-- Where it was used -->
          <ListSection
            v-if="v.status === 'redeemed'"
            header="Used"
          >
            <ListRow
              :title="v.redeemed_for ?? 'A booking'"
              :subtitle="shortDate(v.redeemed_on) ?? undefined"
              icon="i-lucide-check"
              icon-color="green"
              :to="usedOn"
            />
            <ListRow
              v-if="writable"
              title="Undo Use"
              icon="i-lucide-undo-2"
              tint
              @click="undoUse"
            />
          </ListSection>
          <ListSection
            v-else-if="v.status === 'sold' && writable"
            header="Use"
            :footer="v.payment.status !== 'paid' ? 'It can be used once it is paid — take its payment.' : v.program_kind === 'course' ? 'Put it on a course block.' : 'Book the person on a session, or put it on a booking already there.'"
          >
            <ListRow
              title="Use It"
              icon="i-lucide-ticket-check"
              tint
              :disabled="v.payment.status !== 'paid'"
              @click="useOpen = true"
            />
          </ListSection>

          <ListSection
            v-if="v.note"
            header="Note"
          >
            <p class="px-4 py-3 text-body whitespace-pre-line text-ink">
              {{ v.note }}
            </p>
          </ListSection>
        </div>

        <div class="flex min-w-0 flex-col gap-4 lg:gap-5">
          <!-- Paid -->
          <ListSection
            header="Payment"
            :footer="v.status === 'refunded' ? 'Refunded in full — it cannot be used. A new payment brings it back.' : 'A voucher is income the day it is sold; using it brings no new money. Refunding all of it voids it.'"
          >
            <template #actions>
              <span class="w-24">
                <StatePill v-bind="paymentPill(v.payment, v.currency)" />
              </span>
            </template>
            <MoneyEntryRows
              :entries="v.payments"
              empty="Not paid yet."
            />
            <ListRow
              v-if="writable && v.payment.due !== null && v.payment.due > 0"
              title="Take Payment"
              icon="i-lucide-banknote"
              tint
              @click="payOpen = true"
            />
            <ListRow
              v-if="writable && v.payment.paid > 0 && v.status !== 'redeemed'"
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
            <ListRow
              v-if="v.status === 'sold'"
              title="Mark Expired"
              icon="i-lucide-clock-alert"
              tint
              @click="setExpired(true)"
            />
            <ListRow
              v-else-if="v.status === 'expired'"
              title="Make Valid Again"
              icon="i-lucide-rotate-ccw"
              tint
              @click="setExpired(false)"
            />
          </ListSection>

          <ListSection v-if="writable">
            <ListRow
              title="Delete Voucher"
              icon="i-lucide-trash-2"
              destructive
              @click="remove"
            />
          </ListSection>
        </div>
      </div>
    </template>

    <StudioVoucherUse
      v-model:open="useOpen"
      :voucher="v"
      @saved="load"
    />
    <StudioPayForm
      v-model:open="payOpen"
      :target="v ? { voucher_id: v.id } : null"
      :description="v ? `Voucher ${v.code}` : undefined"
      :due="v?.payment.due"
      :currency="v?.currency"
      @saved="load"
    />
    <StudioRefundForm
      v-model:open="refundOpen"
      :target="v ? { voucher_id: v.id } : null"
      :paid="v?.payment.paid ?? 0"
      :currency="v?.currency"
      @saved="load"
    />

    <FormSlideover
      v-model:open="editOpen"
      title="Edit Voucher"
      :loading="editSaving"
      @submit="saveEdit"
    >
      <ListSection>
        <FieldRow label="For whom">
          <UInput
            v-model="edit.recipient"
            variant="none"
            autocapitalize="words"
            class="w-full"
            :ui="{ base: 'px-0 text-end' }"
          />
        </FieldRow>
        <FieldRow label="Value">
          <UInput
            v-model="edit.value"
            variant="none"
            inputmode="decimal"
            class="min-w-0 flex-1"
            :ui="{ base: 'px-0 text-end tabular-nums font-semibold' }"
          />
          <span class="ps-1.5 text-body text-ink-2">{{ v?.currency }}</span>
        </FieldRow>
        <FieldRow label="Valid until">
          <UInput
            v-model="edit.valid_until"
            type="date"
            variant="none"
            class="w-full"
            :ui="{ base: 'px-0 text-end tabular-nums' }"
          />
        </FieldRow>
        <FieldRow label="Code">
          <UInput
            v-model="edit.code"
            variant="none"
            class="w-full"
            :ui="{ base: 'px-0 text-end' }"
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
