<script setup lang="ts">
import type { NeedsItem } from '~/composables/useToday'

/**
 * "Needs you" on Today: a short list of what she can act on, built from the
 * data the app already reads (useToday → `needs`). Each line says it like a
 * person ("2 bookings waiting for payment") with the figure in a small
 * alert badge — the one place the alert colour sits on Today besides the
 * sessions — and opens the page where it is done. The page hides the whole
 * card when there is nothing.
 */
const props = defineProps<{
  items: NeedsItem[]
}>()

/** A short list: five lines, the rest behind "Show all" */
const LIMIT = 5
const all = ref(false)
const shown = computed(() => (all.value || props.items.length <= LIMIT + 1 ? props.items : props.items.slice(0, LIMIT)))
const hidden = computed(() => props.items.length - shown.value.length)
</script>

<template>
  <ListSection header="Needs you">
    <ListRow
      v-for="item in shown"
      :key="item.id"
      :to="item.to"
      :title="item.title"
      :subtitle="item.subtitle"
    >
      <template #leading>
        <span
          class="inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-alert-soft px-2 text-[13px] font-semibold text-alert-ink tabular-nums"
          aria-hidden="true"
        >{{ item.count }}</span>
      </template>
    </ListRow>
    <button
      v-if="hidden > 0"
      type="button"
      class="flex min-h-11 w-full items-center gap-1.5 border-t border-line px-4 text-[13px] font-medium text-ink-2 outline-none transition-colors hover:bg-subtle focus-visible:bg-subtle"
      @click="all = true"
    >
      Show {{ hidden }} more
      <UIcon
        name="i-lucide-chevron-down"
        class="size-3.5"
      />
    </button>
  </ListSection>
</template>
