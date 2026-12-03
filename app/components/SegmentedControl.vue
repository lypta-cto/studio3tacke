<script setup lang="ts" generic="T extends string | number">
/**
 * The iOS segmented control: equal segments on a grey track, the chosen one
 * on a raised white thumb that slides. For two to five mutually exclusive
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
    class="relative isolate grid auto-cols-fr grid-flow-col rounded-[9px] bg-elevated p-0.5"
    :class="block ? 'w-full' : 'w-fit'"
    @keydown="onKey"
  >
    <!-- The thumb: one segment wide, slid under the chosen one -->
    <span
      aria-hidden="true"
      class="absolute inset-y-0.5 start-0.5 -z-10 rounded-[7px] bg-white shadow-[0_3px_8px_rgb(0_0_0/12%),0_3px_1px_rgb(0_0_0/4%)] transition-transform duration-200 ease-apple dark:bg-[#636366]"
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
      class="flex min-w-0 items-center justify-center gap-1.5 rounded-[7px] px-3 font-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary/50"
      :class="[
        size === 'sm' ? 'h-7 text-[13px]' : 'h-8 text-[13px] pointer-coarse:h-9 pointer-coarse:text-[14px]',
        item.value === model ? (item.class ?? 'text-highlighted') : 'text-highlighted/80'
      ]"
      @click="model = item.value"
    >
      <UIcon
        v-if="item.icon"
        :name="item.icon"
        class="size-4 shrink-0"
      />
      <span class="truncate">{{ item.label }}</span>
    </button>
  </div>
</template>
