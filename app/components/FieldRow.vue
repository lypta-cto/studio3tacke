<script setup lang="ts">
/**
 * A form row in an inset grouped list, as in iOS Calendar's "New Event":
 * the label on the left, the control filling the rest, separators inset like
 * a ListRow. Put the control in the slot with `variant="none"` so it reads
 * as text, not as a box:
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
 * `stacked` puts the label above (long text: a note, an address).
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
  <div class="group/row ps-4">
    <div
      class="flex min-h-11 min-w-0 gap-3 py-1.5 pe-4 shadow-[inset_0_-0.5px_0_var(--ui-border)] group-last/row:shadow-none lg:min-h-10"
      :class="stacked ? 'flex-col items-stretch gap-1 py-2.5' : 'items-center'"
    >
      <label
        :for="$props.for"
        class="shrink-0 text-body text-highlighted"
        :class="stacked ? 'text-footnote text-muted' : 'min-w-24 max-w-[45%]'"
      >
        {{ label }}
        <span
          v-if="hint"
          class="block text-footnote text-muted"
        >{{ hint }}</span>
      </label>
      <div
        class="flex min-w-0 flex-1 items-center"
        :class="stacked ? '' : 'justify-end'"
      >
        <slot />
      </div>
    </div>
  </div>
</template>
