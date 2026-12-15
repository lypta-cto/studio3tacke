<script setup lang="ts">
/**
 * A form row in a white card (ListSection), the label on the left in grey,
 * the control filling the rest, a hairline under it. Put the control in the
 * slot with `variant="none"` so it reads as text, not as a box:
 *
 *   <ListSection>
 *     <FieldRow label="Amount">
 *       <UInput v-model="amount" variant="none" inputmode="decimal" class="w-full" :ui="{ base: 'text-end px-0' }" />
 *     </FieldRow>
 *     <FieldRow label="Paid">
 *       <USwitch v-model="paid" />
 *     </FieldRow>
 *   </ListSection>
 *
 * `stacked` puts the label above (long text: a note, an address). Fields are
 * 16px under a finger (no zoom on iOS), 13px on a desk.
 */
withDefaults(defineProps<{
  label: string
  /** A short hint under the label */
  hint?: string
  /** The `for` of the label, when the control has an id */
  for?: string
  stacked?: boolean
}>(), {
  hint: undefined,
  for: undefined,
  stacked: false
})

defineSlots<{ default?: () => unknown }>()
</script>

<template>
  <div
    class="flex min-h-12 min-w-0 gap-3 px-4 not-last:shadow-[inset_0_-1px_0_var(--wb-line)] lg:min-h-11"
    :class="stacked ? 'flex-col items-stretch gap-1 py-2.5' : 'items-center py-1.5'"
  >
    <label
      :for="$props.for"
      class="shrink-0"
      :class="stacked ? 'text-[12px] font-medium text-ink-2' : 'min-w-24 max-w-[45%] text-body text-ink-2'"
    >
      {{ label }}
      <span
        v-if="hint"
        class="block text-[12px] text-ink-3"
      >{{ hint }}</span>
    </label>
    <div
      class="flex min-w-0 flex-1 items-center text-body text-ink"
      :class="stacked ? '' : 'justify-end'"
    >
      <slot />
    </div>
  </div>
</template>
