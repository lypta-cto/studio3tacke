<script setup lang="ts">
import type { IconTileColor } from '~/utils/colors'

/** What a dot can mean (docs/style.md → Status) */
export type StatusTone = 'data' | 'progress' | 'alert' | 'quiet' | 'done' | 'in' | 'out' | 'empty'

/**
 * Status is a dot and a word (Clean's `.ax-status` + `.ax-dot`). A 7px dot
 * in the tone's colour, the word in ink, on a white pill with a hairline —
 * or `bare`, the dot and the word alone in a dense row. Tones:
 *
 * - `data` — new, open, today, pending (the accent)
 * - `progress` — in progress, attention (amber)
 * - `alert` — late, overdue, below min (crimson)
 * - `quiet` — waiting, in review (grey)
 * - `done` — done, full, paid (green)
 * - `in` / `out` — money in / out
 * - `empty` — not started (a hollow ring)
 *
 * `color` instead paints the dot in an area or program colour (a workshop
 * type on the calendar). Without a label it is just the dot.
 *
 *   <StatusDot tone="alert" label="1 of min 2" />
 *   <StatusDot tone="done" label="Full" bare />
 *   <StatusDot :color="tileColorOf(program.color)" :label="program.name" bare />
 */
withDefaults(defineProps<{
  tone?: StatusTone
  color?: IconTileColor
  label?: string | number | null
  /** No pill: the dot and the word */
  bare?: boolean
}>(), {
  tone: 'quiet',
  color: undefined,
  label: undefined,
  bare: false
})
</script>

<template>
  <span
    v-if="label !== undefined && label !== null && label !== ''"
    class="ax-status min-w-0"
    :class="bare && 'ax-status--bare'"
  >
    <span
      class="ax-dot"
      :class="tone === 'empty' && !color && 'ax-dot--ring'"
      :data-tone="color ? undefined : tone"
      :style="color ? { '--tone': toneVar(color) } : undefined"
      aria-hidden="true"
    />
    <span class="truncate">{{ label }}</span>
  </span>
  <span
    v-else
    class="ax-dot"
    :class="tone === 'empty' && !color && 'ax-dot--ring'"
    :data-tone="color ? undefined : tone"
    :style="color ? { '--tone': toneVar(color) } : undefined"
  />
</template>
