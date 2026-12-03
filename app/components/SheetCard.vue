<script setup lang="ts">
/**
 * A card that reads like a sheet: a one-line header (title · count · hint ·
 * link), a column-heading row, then rows the page renders on the SAME grid
 * template it passes in — so every value sits in its column down the
 * whole list. This is the house style for lists (see docs/style.md).
 */
defineProps<{
  title: string
  icon?: string
  /** Shown as a small pill next to the title */
  count?: number | string | null
  /** Quiet words after the count */
  hint?: string
  /** Where the whole thing lives; renders an arrow button */
  to?: string
  toLabel?: string
  /** The grid template classes rows use, e.g. "grid-cols-[3.5rem_minmax(0,1fr)_4rem]" */
  columns: string
  /** Column headings, in column order; `align` right or center where the values are */
  headers?: { label: string, align?: 'left' | 'right' | 'center' }[]
  loading?: boolean
  /** Rendered instead of rows when there is nothing */
  empty?: string
  isEmpty?: boolean
}>()

defineSlots<{
  default?: () => unknown
  actions?: () => unknown
}>()
</script>

<template>
  <!-- Fills its grid cell: cards in one row stand equally tall, a long list scrolls inside -->
  <section class="app-card flex h-full min-h-0 flex-col overflow-hidden">
    <header class="flex items-center gap-2 px-4 py-2.5 sm:px-5">
      <UIcon
        v-if="icon"
        :name="icon"
        class="size-4 shrink-0 text-muted"
      />
      <h2 class="text-sm font-semibold text-highlighted">
        {{ title }}
      </h2>
      <span
        v-if="count !== undefined && count !== null"
        class="rounded-full bg-elevated px-2 py-0.5 text-[11px] font-semibold tabular-nums text-default"
      >{{ count }}</span>
      <span
        v-if="hint"
        class="truncate text-xs text-muted"
      >{{ hint }}</span>
      <span class="ml-auto flex items-center gap-1">
        <slot name="actions" />
        <UButton
          v-if="to"
          :to="to"
          :label="toLabel ?? 'Open'"
          icon="i-lucide-arrow-right"
          trailing
          color="neutral"
          variant="ghost"
          size="xs"
        />
      </span>
    </header>

    <div
      v-if="headers?.length && !isEmpty"
      class="hidden border-t border-default px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-dimmed sm:grid sm:px-5"
      :class="columns"
    >
      <span
        v-for="(header, index) in headers"
        :key="index"
        :class="header.align === 'right' ? 'text-right' : header.align === 'center' ? 'text-center' : ''"
      >{{ header.label }}</span>
    </div>

    <div
      v-if="loading && isEmpty"
      class="border-t border-default px-4 py-3 sm:px-5"
    >
      <USkeleton class="h-4 w-2/3" />
    </div>
    <p
      v-else-if="isEmpty"
      class="border-t border-default px-4 py-3 text-xs text-muted sm:px-5"
    >
      {{ empty ?? 'Nothing here.' }}
    </p>
    <div
      v-else
      class="min-h-0 flex-1 divide-y divide-default overflow-y-auto border-t border-default"
    >
      <slot />
    </div>
  </section>
</template>
