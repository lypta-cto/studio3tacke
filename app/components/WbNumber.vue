<script setup lang="ts">
import { figureShape, figureValues, formatFigure } from '~/utils/countUp'

/**
 * A figure that counts up to itself (docs/style.md → Motion): from
 * zero when it first appears, from where it stood when it changes, easing
 * out over ~0.9s. Pass the figure as the page formats it ("€5,842",
 * "22.2%", "€1,650 + din 40,000", 2300) — every number in it runs, the
 * currency, unit, grouping and decimals stay as written. Dates, times and a
 * year alone ("Mar 2025", "14:30", "2026") and text without a number just
 * show. Under reduced motion it just shows the figure.
 */
const props = withDefaults(defineProps<{
  value: string | number | null | undefined
  /** Milliseconds for the run */
  duration?: number
}>(), {
  duration: 900
})

const text = computed(() => (props.value === null || props.value === undefined ? '' : String(props.value)))
const shown = ref('')

let frame = 0
/** Where each number stands now, in order */
let current: number[] = []

function run(target: string) {
  cancelAnimationFrame(frame)
  const shape = figureShape(target)
  const to = shape ? figureValues(shape) : []
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const from = to.map((_, index) => current[index] ?? 0)

  if (!shape || still || from.every((value, index) => value === to[index])) {
    shown.value = target
    current = to
    return
  }

  // Time spent stalled (the page still building itself) doesn't count, so
  // the run resumes where it was instead of jumping to the end
  let elapsed = 0
  let last: number | null = null
  const step = (now: number) => {
    elapsed += last === null ? 0 : Math.min(now - last, 100)
    last = now
    const t = Math.min(1, elapsed / props.duration)
    const eased = 1 - (1 - t) ** 3
    current = from.map((start, index) => start + (to[index]! - start) * eased)
    shown.value = t < 1 ? formatFigure(shape, current) : target
    if (t < 1) frame = requestAnimationFrame(step)
    else current = to
  }
  shown.value = formatFigure(shape, from)
  frame = requestAnimationFrame(step)
}

watch(text, run, { immediate: true })
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template>
  <span class="tabular-nums">{{ shown }}</span>
</template>
