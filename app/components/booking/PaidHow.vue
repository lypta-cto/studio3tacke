<script setup lang="ts">
/**
 * "Paid now?" — where the money went, or not yet: one big choice per account
 * (Cash jar · Milica's card · Studio 3 tačke, each with its own glyph), then
 * "Not yet". 44px targets, two across on a phone. The model is the account's
 * id, or `null` for not yet. The parent remembers the answer
 * (`usePaidInto().remember`) once it saved.
 *
 *   <BookingPaidHow v-model="form.paidInto" />
 */
withDefaults(defineProps<{
  /** Offer "Not yet" (off where paying is the point) */
  later?: boolean
}>(), {
  later: true
})

const model = defineModel<string | null>({ required: true })

const { activeAccounts, ensure } = useLookups()
onMounted(() => ensure('accounts'))

const ORDER = ['cash', 'other', 'bank', 'wallet']

const accounts = computed(() => [...activeAccounts.value]
  .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.sort_order - b.sort_order))
</script>

<template>
  <div
    role="radiogroup"
    aria-label="Paid now?"
    class="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
  >
    <button
      v-for="account in accounts"
      :key="account.id"
      type="button"
      role="radio"
      :aria-checked="model === account.id"
      class="flex min-h-11 min-w-0 items-center gap-2 rounded-[10px] px-3 text-start text-[14px] font-medium transition-shadow duration-150 lg:min-h-10 lg:text-[13px]"
      :class="model === account.id
        ? 'bg-panel text-ink shadow-[inset_0_0_0_1.5px_var(--ax-data)]'
        : 'bg-panel text-ink-2 shadow-[inset_0_0_0_1px_var(--wb-line-strong)] hover:text-ink'"
      @click="model = account.id"
    >
      <UIcon
        :name="accountIcon(account.kind)"
        class="size-4 shrink-0"
        :class="model === account.id ? 'text-data' : 'text-ink-3'"
      />
      <span class="truncate">{{ account.name }}</span>
    </button>
    <button
      v-if="later"
      type="button"
      role="radio"
      :aria-checked="model === null"
      class="flex min-h-11 min-w-0 items-center gap-2 rounded-[10px] px-3 text-start text-[14px] font-medium transition-shadow duration-150 lg:min-h-10 lg:text-[13px]"
      :class="model === null
        ? 'bg-panel text-ink shadow-[inset_0_0_0_1.5px_var(--ax-data)]'
        : 'bg-panel text-ink-2 shadow-[inset_0_0_0_1px_var(--wb-line-strong)] hover:text-ink'"
      @click="model = null"
    >
      <UIcon
        name="i-lucide-hourglass"
        class="size-4 shrink-0"
        :class="model === null ? 'text-data' : 'text-ink-3'"
      />
      <span class="truncate">Not yet</span>
    </button>
  </div>
</template>
