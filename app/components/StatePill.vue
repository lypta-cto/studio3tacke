<script setup lang="ts">
/**
 * A state in a row (docs/style.md → Status), in Clean's manner: a white pill
 * with a hairline, a 7px dot (or a small glyph) in the tone's colour and a
 * short word ("Came", "5/8", "Paid"). One colour per answer, by `tone`:
 *
 * - `none` — nothing to say: a dimmed dash
 * - `empty` — not started: a hollow ring
 * - `neutral` / `quiet` — something there, nothing to do (grey)
 * - `done` — green
 * - `attention` — amber: due today, expiring, to reimburse, pending
 * - `overdue` — the alert colour, only when something is genuinely late
 * - `data` — the accent: new, now, today
 *
 * A status list that carries its own classes (`ENTRY_KINDS[…].pill`) passes
 * them as `color`; the pill then takes those colours. For a dot and a word
 * with no pill, or a program's own colour, use StatusDot.
 */
const props = withDefaults(defineProps<{
  icon?: string | null
  label?: string | number | null
  tone?: 'none' | 'empty' | 'neutral' | 'quiet' | 'done' | 'attention' | 'overdue' | 'data'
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

const TONE_TEXT = {
  none: 'text-ink-3',
  empty: 'text-ink-3',
  neutral: 'text-ink-2',
  quiet: 'text-ink-3',
  done: 'text-done',
  attention: 'text-amber',
  overdue: 'text-alert',
  data: 'text-data'
}

const TONE_DOT = {
  none: 'bg-transparent',
  empty: 'bg-transparent shadow-[inset_0_0_0_1.5px_var(--wb-ink-3)]',
  neutral: 'bg-ink-2',
  quiet: 'bg-ink-3',
  done: 'bg-done',
  attention: 'bg-amber',
  overdue: 'bg-alert',
  data: 'bg-data'
}

const text = computed(() =>
  props.label === null || props.label === '' ? (props.tone === 'none' && !props.icon ? '—' : null) : String(props.label)
)
</script>

<template>
  <span
    class="h-6 w-full items-center justify-center gap-1.5 rounded-full px-2 text-[11.5px] font-medium tabular-nums"
    :class="[
      smUp ? 'hidden sm:flex' : 'flex',
      color ?? (tone === 'none' ? 'text-ink-3' : 'bg-panel text-ink shadow-[inset_0_0_0_1px_var(--wb-line-strong)]')
    ]"
    :title="title"
  >
    <UIcon
      v-if="icon"
      :name="icon"
      class="size-3.5 shrink-0"
      :class="color ? '' : TONE_TEXT[tone]"
    />
    <span
      v-else-if="!color && tone !== 'none'"
      class="size-[7px] shrink-0 rounded-full"
      :class="TONE_DOT[tone]"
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
