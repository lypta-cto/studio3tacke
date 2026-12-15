<script setup lang="ts">
/**
 * A white card of rows (docs/style.md → ListSection) — the Clean panel: 16px
 * corners, a hairline ring, a small 13px/600 head inside the card with its
 * actions (or a grey "View all →") on the right, rows divided by hairlines,
 * a quiet footnote at the foot.
 *
 *   <ListSection header="Accounts" footer="Archived accounts keep their lines.">
 *     <ListRow title="Cash jar" icon="i-lucide-coins" icon-color="green" value="74,000 RSD" to="/money?account=…" />
 *   </ListSection>
 *   <ListSection header="This week" to="/studio" link-label="All sessions">…</ListSection>
 *
 * Rows are ListRows (they draw their own hairlines). Anything else placed
 * inside — a grid row, a form, a chart — sets `divided` to get a hairline
 * between direct children, or `padded` for a block of content. `plain`
 * drops the card (header and footer around content with its own surface).
 */
withDefaults(defineProps<{
  /** The card's head */
  header?: string
  /** A quiet line at the card's foot */
  footer?: string
  /** Hairlines between direct children that are not ListRows */
  divided?: boolean
  /** Pad the card (for a block of content rather than rows) */
  padded?: boolean
  /** Drop the card: header and footer around content that brings its own surface */
  plain?: boolean
  /** A grey "View all →" link in the head */
  to?: string
  linkLabel?: string
  /** A quiet count after the head */
  count?: number | null
}>(), {
  header: undefined,
  footer: undefined,
  divided: false,
  padded: false,
  plain: false,
  to: undefined,
  linkLabel: 'View all',
  count: undefined
})

defineSlots<{
  default?: () => unknown
  /** Replaces the header text */
  header?: () => unknown
  /** Trailing in the head: a link, a small button */
  actions?: () => unknown
  footer?: () => unknown
}>()
</script>

<template>
  <section
    class="min-w-0"
    :class="plain ? '' : 'overflow-hidden rounded-card bg-panel shadow-card'"
  >
    <div
      v-if="header || $slots.header || $slots.actions || to"
      class="flex min-h-10 items-center gap-2"
      :class="plain ? 'px-1 pb-2' : 'px-4 pt-3 pb-1.5'"
    >
      <h2 class="flex min-w-0 flex-1 items-center gap-2 truncate text-[13px] leading-5 font-semibold text-ink">
        <slot name="header">
          {{ header }}
        </slot>
        <span
          v-if="count !== undefined && count !== null"
          class="ax-count"
        >{{ count }}</span>
      </h2>
      <div
        v-if="$slots.actions || to"
        class="flex shrink-0 items-center gap-1 text-[12px] font-normal"
      >
        <slot name="actions" />
        <NuxtLink
          v-if="to"
          :to="to"
          class="ax-link inline-flex min-h-8 items-center gap-1 text-[12px]"
        >
          {{ linkLabel }}
          <UIcon
            name="i-lucide-arrow-right"
            class="size-3.5"
          />
        </NuxtLink>
      </div>
    </div>

    <div
      class="min-w-0"
      :class="[
        padded ? 'p-4' : '',
        divided ? '[&>*+*]:shadow-[inset_0_1px_0_var(--wb-line)]' : ''
      ]"
    >
      <slot />
    </div>

    <div
      v-if="footer || $slots.footer"
      class="text-[12px] leading-4 text-ink-3"
      :class="plain ? 'px-1 pt-2' : 'border-t border-line px-4 py-2.5'"
    >
      <slot name="footer">
        {{ footer }}
      </slot>
    </div>
  </section>
</template>
