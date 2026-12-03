<script setup lang="ts">
import type { MoneyAccount } from '~/composables/useMoney'

/**
 * Cash or bank — where the money went, as a segmented control (docs/style.md):
 * "Cash · Bank" (and a Wallet, when she has one). Starts on the cash jar when
 * the model is empty. More than four accounts fall back to a select.
 *
 *   <MoneyAccountPicker v-model="form.account_id" />
 */
const props = withDefaults(defineProps<{
  /** Leave out an account (a transfer's "from") */
  exclude?: string
  /** Offer only these kinds */
  kinds?: MoneyAccount['kind'][]
}>(), {
  exclude: undefined,
  kinds: undefined
})

const model = defineModel<string | undefined>()

const { activeAccounts, cashJar, ensure } = useLookups()
onMounted(() => ensure('accounts'))

const options = computed(() => activeAccounts.value
  .filter(a => a.id !== props.exclude && (!props.kinds || props.kinds.includes(a.kind)))
  .sort((a, b) => ['cash', 'bank', 'wallet', 'other'].indexOf(a.kind) - ['cash', 'bank', 'wallet', 'other'].indexOf(b.kind) || a.sort_order - b.sort_order))

const items = computed(() => options.value.map(a => ({
  label: accountShort(a, options.value),
  value: a.id,
  icon: accountIcon(a.kind)
})))

watch([options, model], () => {
  if (!options.value.length) {
    return
  }
  if (!model.value || !options.value.some(a => a.id === model.value)) {
    const jar = cashJar.value && options.value.some(a => a.id === cashJar.value!.id) ? cashJar.value.id : options.value[0]!.id
    model.value = jar
  }
}, { immediate: true })
</script>

<template>
  <SegmentedControl
    v-if="items.length && items.length <= 4 && model"
    :model-value="model"
    label="Account"
    :items="items"
    @update:model-value="model = $event"
  />
  <USelect
    v-else-if="items.length"
    v-model="model"
    :items="items"
    class="w-full"
    aria-label="Account"
  />
  <USkeleton
    v-else
    class="h-8 w-full rounded-[9px]"
  />
</template>
