<script setup lang="ts">
/**
 * A group that opens in place (Clean's `.ax-fold`, docs/style.md → Fold
 * rows): a month, a stage, a week. 44px (48 on a phone), the 13px/600
 * title, a grey count, a hint or a figure on the right (`#end`), the chevron;
 * a hairline between folds, never a card. The body slides open under it.
 * Put several in one white card (a ListSection without a header, or a
 * DataTable's band area).
 *
 *   <ListSection>
 *     <FoldRow v-model:open="openDec" title="December" :count="12">
 *       <template #end><span class="font-mono text-ink-2">+84,000</span></template>
 *       <ListRow … />
 *     </FoldRow>
 *   </ListSection>
 */
withDefaults(defineProps<{
  title: string
  count?: number | string | null
  /** Grey words after the count */
  hint?: string
  /** A dot before the title in an area colour or a token (`var(--ax-data)`) */
  dot?: string
}>(), {
  count: undefined,
  hint: undefined,
  dot: undefined
})

const open = defineModel<boolean>('open', { default: false })
const bodyId = useId()

defineSlots<{
  /** The body, shown while open */
  default?: () => unknown
  /** On the right before the chevron: a total, a status */
  end?: () => unknown
}>()
</script>

<template>
  <div class="ax-fold-group">
    <button
      type="button"
      class="ax-fold outline-none focus-visible:bg-subtle"
      :aria-expanded="open"
      :aria-controls="bodyId"
      @click="open = !open"
    >
      <span
        v-if="dot"
        class="ax-dot"
        :style="{ '--tone': dot }"
        aria-hidden="true"
      />
      <span class="ax-fold__title flex min-w-0 items-center gap-2">
        <span class="truncate">{{ title }}</span>
        <span
          v-if="count !== undefined && count !== null"
          class="ax-fold__n"
        >{{ count }}</span>
        <span
          v-if="hint"
          class="truncate text-[12px] font-normal text-ink-3"
        >{{ hint }}</span>
      </span>
      <slot name="end" />
      <UIcon
        name="i-lucide-chevron-down"
        class="ax-fold__chev"
      />
    </button>
    <div
      :id="bodyId"
      class="grid transition-[grid-template-rows] duration-200 ease-clean motion-reduce:transition-none"
      :class="open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
      :inert="!open || undefined"
    >
      <div class="ax-fold__body min-h-0 overflow-hidden">
        <div class="border-t border-line">
          <slot />
        </div>
      </div>
    </div>
  </div>
</template>
