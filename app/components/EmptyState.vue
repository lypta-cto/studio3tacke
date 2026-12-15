<script setup lang="ts">
/**
 * Nothing here yet (Clean's `.ax-empty`, docs/style.md → Empty states): a
 * small grey glyph on a quiet well, one short bold line, one grey sentence,
 * at most one action (the default slot). No card of its own — it sits in
 * the sheet or the card that is empty; `compact` inside a ListSection.
 *
 *   <EmptyState icon="i-lucide-calendar" title="No sessions this week" description="Plan one from the schedule.">
 *     <UButton label="New session" color="neutral" variant="outline" @click="…" />
 *   </EmptyState>
 */
withDefaults(defineProps<{
  icon?: string
  title: string
  description?: string
  compact?: boolean
}>(), {
  icon: undefined,
  description: undefined,
  compact: false
})
</script>

<template>
  <div
    class="flex flex-col items-center justify-center gap-1.5 px-6 text-center"
    :class="compact ? 'py-8' : 'py-14'"
  >
    <span
      v-if="icon"
      class="mb-1.5 inline-flex size-9 items-center justify-center rounded-xl bg-(--wb-fill) text-ink-3"
      aria-hidden="true"
    >
      <UIcon
        :name="icon"
        class="size-[18px]"
      />
    </span>
    <p class="text-[13px] font-semibold text-pretty text-ink">
      {{ title }}
    </p>
    <p
      v-if="description"
      class="max-w-xs text-[13px] text-pretty text-ink-3"
    >
      {{ description }}
    </p>
    <div
      v-if="$slots.default"
      class="mt-2.5"
    >
      <slot />
    </div>
  </div>
</template>
