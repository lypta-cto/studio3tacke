<script setup lang="ts" generic="T extends string | number">
/**
 * The segmented control (Clean's `.dt-seg`): equal segments on a grey
 * track, the chosen one on a raised white thumb that slides (0.2s). For two to five mutually exclusive
 * choices that switch a view or set a value (In / Out / Transfer, Month /
 * Year). More choices, or choices that are not peers → a Select.
 *
 *   <SegmentedControl v-model="tab" :items="[{ label: 'Month', value: 'month' }, { label: 'Year', value: 'year' }]" />
 *
 * `item.class` colours a segment's label while it is chosen (In green, Out red).
 */
const props = withDefaults(defineProps<{
  items: { label: string, value: T, icon?: string, class?: string, title?: string }[]
  /** Accessible name of the group */
  label?: string
  size?: 'sm' | 'md'
  /** Stretch to the container's width (default) or hug the labels */
  block?: boolean
}>(), {
  label: undefined,
  size: 'md',
  block: true
})

const model = defineModel<T>({ required: true })

const index = computed(() => Math.max(0, props.items.findIndex(item => item.value === model.value)))

function onKey(event: KeyboardEvent) {
  const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
  if (!step) {
    return
  }
  event.preventDefault()
  const next = props.items[(index.value + step + props.items.length) % props.items.length]
  if (next) {
    model.value = next.value
  }
}
</script>

<template>
  <div
    role="radiogroup"
    :aria-label="label"
    class="relative isolate grid auto-cols-fr grid-flow-col rounded-[9px] bg-(--ax-seg) p-0.5"
    :class="block ? 'w-full' : 'w-fit'"
    @keydown="onKey"
  >
    <!-- The thumb: one segment wide, slid under the chosen one -->
    <span
      aria-hidden="true"
      class="absolute inset-y-0.5 start-0.5 -z-10 rounded-[7px] bg-(--wb-raised) shadow-[0_1px_2px_rgb(0_0_0/8%),0_0_0_0.5px_rgb(0_0_0/6%)] transition-transform duration-200 ease-clean motion-reduce:transition-none dark:bg-(--wb-line-strong)"
      :style="{
        width: `calc((100% - 4px) / ${items.length})`,
        transform: `translateX(${index * 100}%)`
      }"
    />
    <button
      v-for="item in items"
      :key="String(item.value)"
      type="button"
      role="radio"
      :aria-checked="item.value === model"
      :tabindex="item.value === model ? 0 : -1"
      :title="item.title"
      class="flex min-w-0 items-center justify-center gap-1.5 rounded-[7px] px-2.5 font-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-data/40"
      :class="[
        size === 'sm' ? 'h-[26px] text-[12px]' : 'h-8 text-[13px] pointer-coarse:h-10 pointer-coarse:text-[14px]',
        item.value === model ? (item.class ?? 'text-ink') : 'text-ink-2 hover:text-ink'
      ]"
      @click="model = item.value"
    >
      <UIcon
        v-if="item.icon"
        :name="item.icon"
        class="size-3.5 shrink-0"
      />
      <span class="truncate">{{ item.label }}</span>
    </button>
  </div>
</template>
