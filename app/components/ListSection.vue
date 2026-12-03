<script setup lang="ts">
/**
 * An inset grouped section — the building block of every screen (iOS
 * Settings): a small grey header above, the rows on a rounded white card
 * (graphite in dark), an explanation below in footnote grey.
 *
 *   <ListSection header="Accounts" footer="Archived accounts keep their lines.">
 *     <ListRow title="Cash jar" icon="i-lucide-coins" icon-color="green" value="74,000 RSD" to="/money?account=…" />
 *   </ListSection>
 *
 * Rows are ListRows (they draw their own inset separators). Anything else
 * placed inside — a grid row, a form, a chart — sets `divided` to get a
 * hairline between direct children, or `padded` for a block of content.
 */
withDefaults(defineProps<{
  /** Small heading above the card */
  header?: string
  /** Explanation under the card */
  footer?: string
  /** Hairlines between direct children that are not ListRows */
  divided?: boolean
  /** Pad the card (for a block of content rather than rows) */
  padded?: boolean
  /** Drop the card: header and footer around content that brings its own surface */
  plain?: boolean
}>(), {
  header: undefined,
  footer: undefined,
  divided: false,
  padded: false,
  plain: false
})

defineSlots<{
  default?: () => unknown
  /** Replaces the header text */
  header?: () => unknown
  /** Trailing in the header line: a "See All" link, a small button */
  actions?: () => unknown
  footer?: () => unknown
}>()
</script>

<template>
  <section class="min-w-0">
    <div
      v-if="header || $slots.header || $slots.actions"
      class="flex min-h-7 items-end gap-2 px-4 pb-1.5"
    >
      <h2 class="min-w-0 flex-1 truncate text-footnote uppercase text-muted">
        <slot name="header">
          {{ header }}
        </slot>
      </h2>
      <div
        v-if="$slots.actions"
        class="-mb-1 flex shrink-0 items-center gap-1 text-footnote normal-case"
      >
        <slot name="actions" />
      </div>
    </div>

    <div
      class="min-w-0"
      :class="[
        plain ? '' : 'overflow-hidden rounded-section bg-default',
        padded ? 'p-4' : '',
        divided ? '[&>*+*]:shadow-[inset_0_0.5px_0_var(--ui-border)]' : ''
      ]"
    >
      <slot />
    </div>

    <div
      v-if="footer || $slots.footer"
      class="px-4 pt-1.5 text-footnote text-muted"
    >
      <slot name="footer">
        {{ footer }}
      </slot>
    </div>
  </section>
</template>
