<script setup lang="ts">
/**
 * What a list adds up to, as a few numbers in one inset section: a label,
 * the number (tabular), a quiet line under it. Two to a row (three from
 * `sm` when there are three). Green / red only for money in / out, orange
 * for what is waiting.
 *
 *   <StudioSummaryTiles header="Not used yet" :items="[{ label: 'Vouchers', value: '3' }, …]" />
 */
export interface SummaryTile {
  label: string
  value: string | number
  detail?: string | null
  tone?: 'in' | 'out' | 'warning'
}

const props = defineProps<{
  items: SummaryTile[]
  header?: string
  footer?: string
}>()

const TONE = { in: 'text-money-in', out: 'text-money-out', warning: 'text-warning' } as const

const columns = computed(() => props.items.length === 3 ? 'grid-cols-3' : 'grid-cols-2')
</script>

<template>
  <ListSection
    :header="header"
    :footer="footer"
  >
    <div
      class="grid"
      :class="columns"
    >
      <div
        v-for="(item, index) in items"
        :key="item.label"
        class="flex min-w-0 flex-col px-4 py-3"
        :class="items.length === 4 && index < 2 ? 'shadow-[inset_0_-0.5px_0_var(--ui-border)]' : ''"
      >
        <span class="truncate text-footnote text-muted">{{ item.label }}</span>
        <span
          class="mt-0.5 truncate text-title-3 font-semibold tabular-nums"
          :class="item.tone ? TONE[item.tone] : 'text-highlighted'"
        >{{ item.value }}</span>
        <span
          v-if="item.detail"
          class="truncate text-subhead text-muted"
        >{{ item.detail }}</span>
      </div>
    </div>
  </ListSection>
</template>
