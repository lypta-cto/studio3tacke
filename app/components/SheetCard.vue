<script setup lang="ts">
/**
 * A light sheet for a small table (docs/style.md → The sheet): one white
 * card, its head inside (title · count · hint · actions · "View all →"),
 * the grey caption row with the column names, then rows the page renders on
 * the SAME grid template it passes in, hairlines between them.
 *
 * For a list with tabs, tools, sorting, bands and pages use DataTable; this
 * is for a fixed little table (the year, balances per account).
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
  <section class="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-card bg-panel shadow-card">
    <header class="flex min-h-11 items-center gap-2 px-4 pt-1">
      <UIcon
        v-if="icon"
        :name="icon"
        class="size-4 shrink-0 text-ink-2"
      />
      <h2 class="truncate text-[13px] font-semibold text-ink">
        {{ title }}
      </h2>
      <span
        v-if="count !== undefined && count !== null"
        class="ax-count"
      >{{ count }}</span>
      <span
        v-if="hint"
        class="truncate text-[12px] text-ink-3"
      >{{ hint }}</span>
      <span class="ml-auto flex shrink-0 items-center gap-1">
        <slot name="actions" />
        <NuxtLink
          v-if="to"
          :to="to"
          class="ax-link inline-flex min-h-8 items-center gap-1 text-[12px]"
        >
          {{ toLabel ?? 'View all' }}
          <UIcon
            name="i-lucide-arrow-right"
            class="size-3.5"
          />
        </NuxtLink>
      </span>
    </header>

    <div class="flex min-h-0 flex-1 flex-col">
      <div
        v-if="headers?.length && !isEmpty"
        class="hidden h-9 items-center border-y border-line bg-subtle px-4 text-[12px] font-medium text-ink-2 sm:grid"
        :class="columns"
      >
        <span
          v-for="(header, index) in headers"
          :key="index"
          class="truncate"
          :class="header.align === 'right' ? 'text-right' : header.align === 'center' ? 'text-center' : ''"
        >{{ header.label }}</span>
      </div>

      <div
        v-if="loading && isEmpty"
        class="px-4 py-3.5"
      >
        <SkeletonRows :rows="3" />
      </div>
      <p
        v-else-if="isEmpty"
        class="px-4 pt-1 pb-4 text-[13px] text-ink-3"
      >
        {{ empty ?? 'Nothing here.' }}
      </p>
      <div
        v-else
        class="s3t-scroll min-h-0 flex-1 overflow-y-auto [&>*+*]:shadow-[inset_0_1px_0_var(--wb-line)]"
      >
        <slot />
      </div>
    </div>
  </section>
</template>
