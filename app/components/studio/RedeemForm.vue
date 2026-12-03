<script setup lang="ts">
import type { Voucher } from '~/composables/useSales'

/**
 * Redeem a gift voucher on a booking or a course block: the seat is paid by
 * the voucher, no new money. Lists the vouchers still to use, the
 * recipient's first when the name matches.
 */
const props = defineProps<{
  target: { booking_id: string } | { enrollment_id: string } | null
  /** The payer's name: their vouchers go first */
  name?: string
}>()

const emit = defineEmits<{ saved: [] }>()

const open = defineModel<boolean>('open', { default: false })

const api = useSales()
const toast = useToast()

const vouchers = ref<Voucher[]>([])
const loading = ref(false)
const picked = ref<string | null>(null)
const search = ref('')

watch(open, async (isOpen) => {
  if (!isOpen) {
    return
  }
  picked.value = null
  search.value = ''
  loading.value = true
  try {
    vouchers.value = await api.vouchers({ status: 'sold' })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the vouchers'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
})

const visible = computed(() => {
  const needle = search.value.trim().toLowerCase()
  const mine = (props.name ?? '').trim().toLowerCase()
  return vouchers.value
    .filter(v => !needle || [v.code, v.recipient_name, v.buyer_name].some(text => (text ?? '').toLowerCase().includes(needle)))
    .sort((a, b) => Number((b.recipient_name ?? '').toLowerCase() === mine) - Number((a.recipient_name ?? '').toLowerCase() === mine))
})

const saving = ref(false)

async function save() {
  if (!props.target || !picked.value || saving.value) {
    return
  }
  saving.value = true
  try {
    const result = await api.redeem(picked.value, props.target)
    toast.add({
      title: `${result.voucher.code} redeemed`,
      description: result.warning ?? `${formatMoney(result.voucher.value, result.voucher.currency)} covered — no new money.`,
      color: result.warning ? 'warning' : 'success',
      icon: 'i-lucide-gift'
    })
    emit('saved')
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not redeem the voucher'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FormSlideover
    v-model:open="open"
    title="Redeem Voucher"
    submit-label="Redeem"
    :loading="saving"
    :disabled="!picked"
    @submit="save"
  >
    <UInput
      v-model="search"
      icon="i-lucide-search"
      placeholder="Code, for whom or bought by"
      type="search"
      class="w-full"
      :ui="{ base: 'bg-default' }"
    />
    <ListSection
      header="Not used yet"
      footer="Its value covers the seats — no new money in the book."
    >
      <div
        v-if="loading"
        class="p-4"
      >
        <USkeleton class="h-4 w-2/3" />
      </div>
      <EmptyState
        v-else-if="!visible.length"
        compact
        icon="i-lucide-gift"
        title="No voucher to redeem"
        description="Sell one with the “+” → Voucher."
      />
      <ListRow
        v-for="voucher in visible"
        :key="voucher.id"
        :title="voucher.recipient_name ? `For ${voucher.recipient_name}` : voucher.code"
        :subtitle="[voucher.code, `from ${voucher.buyer_name}`, voucher.payment.status !== 'paid' ? 'not paid yet — take its payment first' : voucher.program_name ?? (voucher.program_kind ? programKindLabel(voucher.program_kind) : null)].filter(Boolean).join(' · ')"
        :value="formatMoney(voucher.value, voucher.currency)"
        numeric
        :selected="picked === voucher.id"
        :disabled="voucher.payment.status !== 'paid'"
        icon="i-lucide-gift"
        :icon-color="voucher.payment.status === 'paid' ? 'purple' : 'gray'"
        @click="picked = voucher.id"
      />
    </ListSection>
  </FormSlideover>
</template>
