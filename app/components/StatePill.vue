<script setup lang="ts">
/**
 * The state pill of docs/style.md: fixed height, the full width of its grid
 * column, an icon and a short label (a word, a date, "3/5"). One colour per
 * answer, by `tone`:
 *
 * - `none` — nothing to say: a dimmed dash
 * - `empty` — not started: a ring, dimmed
 * - `neutral` / `quiet` — something there, nothing to do
 * - `done` — emerald
 * - `attention` — amber: due today, expiring, to reimburse
 * - `overdue` — red, only when something is genuinely late
 *
 * A status list that carries its own colours (`OUTREACH_STATUSES`,
 * `PERFORMANCE_STATUSES`…) passes them as `color` instead. The default slot
 * replaces the label for anything richer.
 */
const props = withDefaults(defineProps<{
  icon?: string | null
  label?: string | number | null
  tone?: 'none' | 'empty' | 'neutral' | 'quiet' | 'done' | 'attention' | 'overdue'
  /** A status list's own classes; wins over `tone` */
  color?: string
  title?: string
  /** The label only from `sm` up — on a phone the icon (and the title) carry it */
  compact?: boolean
  /** The whole pill only from `sm` up — its column drops out on a phone */
  smUp?: boolean
}>(), {
  icon: null,
  label: null,
  tone: 'neutral',
  color: undefined,
  title: undefined
})

const TONES = {
  none: 'text-dimmed',
  empty: 'ring-1 ring-default text-dimmed',
  neutral: 'bg-elevated text-default',
  quiet: 'bg-elevated text-muted',
  done: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  attention: 'bg-amber-400/15 text-warning',
  overdue: 'bg-red-500/15 text-red-400'
}

const text = computed(() =>
  props.label === null || props.label === '' ? (props.tone === 'none' && !props.icon ? '—' : null) : String(props.label)
)
</script>

<template>
  <span
    class="h-6 w-full items-center justify-center gap-1 rounded-md px-1 text-[11px] font-medium tabular-nums"
    :class="[smUp ? 'hidden sm:flex' : 'flex', color ?? TONES[tone]]"
    :title="title"
  >
    <UIcon
      v-if="icon"
      :name="icon"
      class="size-3.5 shrink-0"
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
