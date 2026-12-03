<script setup lang="ts">
/**
 * Nothing here yet — quiet and centred, as in iOS: one SF-like glyph in
 * grey, one sentence, one action (the default slot: a button or a link).
 * No card, no illustration. Inside a ListSection pass `compact`.
 *
 *   <EmptyState icon="i-lucide-calendar" title="No sessions this week">
 *     <UButton label="New Session" @click="…" />
 *   </EmptyState>
 */
withDefaults(defineProps<{
  icon: string
  title: string
  description?: string
  compact?: boolean
}>(), {
  description: undefined,
  compact: false
})
</script>

<template>
  <div
    class="flex flex-col items-center justify-center gap-2 px-6 text-center"
    :class="compact ? 'py-8' : 'py-16'"
  >
    <UIcon
      :name="icon"
      class="text-dimmed"
      :class="compact ? 'size-9' : 'size-12'"
    />
    <p
      class="text-pretty text-highlighted"
      :class="compact ? 'text-headline' : 'text-title-3 font-semibold'"
    >
      {{ title }}
    </p>
    <p
      v-if="description"
      class="max-w-xs text-pretty text-subhead text-muted"
    >
      {{ description }}
    </p>
    <div
      v-if="$slots.default"
      class="mt-2"
    >
      <slot />
    </div>
  </div>
</template>
