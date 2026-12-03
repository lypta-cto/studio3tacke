<script setup lang="ts">
import type { Voucher, VoucherResult, VoucherStatus } from '~/composables/useSales'

/**
 * Vouchers — gift vouchers sold and still to use, and those redeemed: the
 * code, who it is for, who bought it, the value. A voucher is income the day
 * it is sold; redeeming it brings no new money.
 */
const route = useRoute()
const router = useRouter()
const api = useSales()
const { can } = useAuth()
const toast = useToast()

const status = computed<VoucherStatus | 'all'>({
  get: () => (['redeemed', 'all'].includes(String(route.query.status)) ? route.query.status as 'redeemed' | 'all' : 'sold'),
  set: value => router.replace({ query: { ...route.query, status: value === 'sold' ? undefined : value } })
})
const search = ref('')

const vouchers = ref<Voucher[]>([])
const loading = ref(true)

async function load() {
  loading.value = true
  try {
    vouchers.value = await api.vouchers(status.value === 'all' ? {} : { status: status.value })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the vouchers'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(status, load)

const visible = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return vouchers.value.filter(v => !needle || [v.code, v.recipient_name, v.buyer_name].some(t => (t ?? '').toLowerCase().includes(needle)))
})

/** "12,000 RSD in 3 vouchers" — what is out there, not used yet */
const outstanding = computed(() => {
  const sold = vouchers.value.filter(v => v.status === 'sold')
  const sum = sold.reduce((total, v) => total + v.value, 0)
  return sold.length ? `${formatMoney(sum, sold[0]!.currency)} in ${sold.length} ${sold.length === 1 ? 'voucher' : 'vouchers'} not used yet` : undefined
})

/** What the shown vouchers add up to */
const summary = computed(() => {
  const currency = visible.value[0]?.currency ?? 'RSD'
  const value = visible.value.filter(v => v.currency === currency).reduce((sum, v) => sum + v.value, 0)
  const unpaid = visible.value.filter(v => v.payment.status !== 'paid' && v.status !== 'refunded').length
  return [
    { label: 'Vouchers', value: visible.value.length },
    { label: 'Value', value: formatNumber(value), detail: currency },
    { label: 'Not paid', value: unpaid, tone: unpaid ? 'warning' as const : undefined }
  ]
})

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
  <AppPage title="Vouchers">
    <template #header>
      <div class="flex flex-col gap-3 lg:flex-row lg:items-center">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Code, for whom or bought by"
          type="search"
          class="w-full lg:max-w-sm"
        />
        <SegmentedControl
          v-model="status"
          class="lg:ms-auto lg:w-96"
          label="Show"
          :items="[{ label: 'To use', value: 'sold' }, { label: 'Redeemed', value: 'redeemed' }, { label: 'All', value: 'all' }]"
        />
      </div>
    </template>

    <StudioSplit>
      <template #side>
        <ListSection v-if="can('member')">
          <ListRow
            title="Sell Voucher"
            subtitle="Income the day it is sold"
            icon="i-lucide-plus"
            tint
            @click="formOpen = true"
          />
        </ListSection>
        <StudioSummaryTiles
          v-if="visible.length"
          :header="status === 'sold' ? 'Not used yet' : status === 'redeemed' ? 'Redeemed' : 'All vouchers'"
          :items="summary"
          :footer="status === 'sold' ? 'Sold and still to be used — the studio owes these sessions.' : undefined"
        />
      </template>

      <ListSection v-if="loading && !vouchers.length">
        <div class="p-4">
          <USkeleton class="h-4 w-2/3" />
        </div>
      </ListSection>
      <EmptyState
        v-else-if="!visible.length"
        icon="i-lucide-gift"
        :title="status === 'sold' ? 'No voucher waiting to be used' : 'No vouchers'"
      />
      <ListSection
        v-else
        :footer="status === 'sold' ? outstanding : undefined"
      >
        <ListRow
          v-for="v in visible"
          :key="v.id"
          :to="`/studio/vouchers/${v.id}`"
          :title="v.recipient_name ? `For ${v.recipient_name}` : v.code"
          :subtitle="[v.code, `from ${v.buyer_name}`, shortDate(v.sold_on), v.program_name ?? (v.program_kind ? programKindLabel(v.program_kind) : null)].filter(Boolean).join(' · ')"
          icon="i-lucide-gift"
          :icon-color="v.status === 'sold' ? 'purple' : 'gray'"
          numeric
        >
          <template #value>
            <span class="text-highlighted">{{ formatMoney(v.value, v.currency) }}</span>
          </template>
          <template #trailing>
            <span class="hidden w-24 shrink-0 sm:block">
              <StatePill
                :icon="VOUCHER_STATUSES[v.status]?.icon"
                :label="VOUCHER_STATUSES[v.status]?.label ?? v.status"
                :tone="v.status === 'sold' && v.payment.status !== 'paid' ? 'attention' : VOUCHER_STATUSES[v.status]?.tone ?? 'quiet'"
                :title="v.payment.status !== 'paid' ? 'Not paid yet' : undefined"
              />
            </span>
          </template>
        </ListRow>
      </ListSection>
    </StudioSplit>

    <StudioVoucherForm
      v-model:open="formOpen"
      @saved="saved"
    />
  </AppPage>
</template>
