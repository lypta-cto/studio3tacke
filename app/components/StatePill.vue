<script setup lang="ts">
import type { StatusTone } from '~/components/StatusDot.vue'

/**
 * A state in a row (docs/style.md → Status): a white capsule with a
 * hairline, a 7px dot (or a small glyph) in the tone's colour and a short
 * word ("Came", "5/8", "Paid"). The dot follows StatusDot's tones, so a
 * state reads the same in a pill and bare in a dense row:
 *
 * - `data` — new, now, today (the accent)
 * - `progress` — due, expiring, waiting for payment, to reimburse (amber)
 * - `alert` — genuinely late, needs N more people, cancelled (crimson)
 * - `quiet` — something there, nothing to do (grey)
 * - `done` — paid, came, full (green)
 * - `in` / `out` — money in / out
 * - `empty` — not started: a hollow ring
 * - `none` — nothing to say: a dimmed dash, no capsule
 *
 * Older names still work: `attention` = progress, `overdue` = alert,
 * `neutral` = quiet. A status list that still hands over its old pill
 * classes as `color` (`BOOKING_STATUSES[…].pill`) gets the matching tone —
 * the capsule stays white either way; colour is only ever the dot.
 */
type LegacyTone = 'attention' | 'overdue' | 'neutral'

const props = withDefaults(defineProps<{
  icon?: string | null
  label?: string | number | null
  tone?: StatusTone | LegacyTone | 'none'
  /** Legacy: a status list's old pill classes, read for their tone */
  color?: string
  title?: string
  /** The label only from `sm` up — on a phone the icon (and the title) carry it */
  compact?: boolean
  /** The whole pill only from `sm` up — its column drops out on a phone */
  smUp?: boolean
}>(), {
  icon: null,
  label: null,
  tone: 'quiet',
  color: undefined,
  title: undefined
})

/** The tone an old pill class string meant (money-in green → done, …) */
function toneOfClasses(classes: string): StatusTone {
  if (/money-in|sys-green|success/.test(classes)) {
    return 'done'
  }
  if (/money-out|sys-red|error|alert/.test(classes)) {
    return 'alert'
  }
  if (/orange|amber|yellow|warning/.test(classes)) {
    return 'progress'
  }
  if (/tint|data|primary/.test(classes)) {
    return 'data'
  }
  return 'quiet'
}

const LEGACY: Record<LegacyTone, StatusTone> = { attention: 'progress', overdue: 'alert', neutral: 'quiet' }

const dotTone = computed<StatusTone | 'none'>(() => {
  if (props.color) {
    return toneOfClasses(props.color)
  }
  return props.tone in LEGACY ? LEGACY[props.tone as LegacyTone] : props.tone as StatusTone | 'none'
})

/** A glyph in the tone's colour, when the pill carries an icon */
const ICON_TEXT: Record<StatusTone, string> = {
  data: 'text-data',
  progress: 'text-amber',
  alert: 'text-alert',
  quiet: 'text-ink-3',
  done: 'text-done',
  in: 'text-money-in',
  out: 'text-money-out',
  empty: 'text-ink-3'
}

const text = computed(() =>
  props.label === null || props.label === '' ? (dotTone.value === 'none' && !props.icon ? '—' : null) : String(props.label)
)
</script>

<template>
  <span
    class="h-6 w-full items-center justify-center gap-1.5 rounded-full px-2 text-[11.5px] font-medium tabular-nums"
    :class="[
      smUp ? 'hidden sm:flex' : 'flex',
      dotTone === 'none' ? 'text-ink-3' : 'bg-panel text-ink shadow-[inset_0_0_0_1px_var(--wb-line-strong)]'
    ]"
    :title="title"
  >
    <UIcon
      v-if="icon"
      :name="icon"
      class="size-3.5 shrink-0"
      :class="dotTone === 'none' ? 'text-ink-3' : ICON_TEXT[dotTone]"
    />
    <span
      v-else-if="dotTone !== 'none'"
      class="ax-dot shrink-0"
      :class="dotTone === 'empty' && 'ax-dot--ring'"
      :data-tone="dotTone"
      aria-hidden="true"
    />
    <slot>
      <span
        v-if="text !== null"
        class="truncate"
        :class="compact && icon ? 'hidden sm:inline' : ''"
      >{{ text }}</span>
    </slot>
  </span>
</template>
