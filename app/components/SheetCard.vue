<script setup lang="ts">
/**
 * A dense table in the Apple manner (Numbers / Finder list view): a section
 * header above (title · count · hint · link), then on the rounded card a
 * column-heading row and rows the page renders on the SAME grid template it
 * passes in, so every value sits in its column down the whole list.
 *
 * Only for lists that need columns on a wide screen (the Money ledger, the
 * year). Everything else is a ListSection of ListRows (docs/style.md).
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
  <section class="flex min-h-0 min-w-0 flex-col">
    <header class="flex min-h-7 items-end gap-2 px-4 pb-1.5">
      <h2 class="truncate text-footnote uppercase text-muted">
        {{ title }}
      </h2>
      <span
        v-if="count !== undefined && count !== null"
        class="text-footnote tabular-nums text-dimmed"
      >{{ count }}</span>
      <span
        v-if="hint"
        class="truncate text-footnote text-dimmed"
      >{{ hint }}</span>
      <span class="-mb-1 ml-auto flex shrink-0 items-center gap-1">
        <slot name="actions" />
        <UButton
          v-if="to"
          :to="to"
          :label="toLabel ?? 'See All'"
          color="primary"
          variant="link"
          size="sm"
          class="px-0 font-normal"
        />
      </span>
    </header>

    <div class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-section bg-default">
      <div
        v-if="headers?.length && !isEmpty"
        class="hidden px-4 py-1.5 text-caption-1 font-medium text-muted shadow-[inset_0_-0.5px_0_var(--ui-border)] sm:grid"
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
        class="px-4 py-3.5"
      >
        <USkeleton class="h-4 w-2/3" />
      </div>
      <p
        v-else-if="isEmpty"
        class="px-4 py-3 text-subhead text-muted"
      >
        {{ empty ?? 'Nothing here.' }}
      </p>
      <div
        v-else
        class="s3t-scroll min-h-0 flex-1 overflow-y-auto [&>*+*]:shadow-[inset_0_0.5px_0_var(--ui-border)]"
      >
        <slot />
      </div>
    </div>
  </section>
</template>
