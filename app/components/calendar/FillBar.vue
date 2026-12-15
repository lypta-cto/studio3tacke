<script setup lang="ts">
import type { SessionState } from '~/composables/useSchedule'

/**
 * How full a session is, as a tiny bar: the seats taken in the state's
 * colour (below min: alert; full: amber; OK: quiet grey), the pending ones
 * (waiting for the advance) lighter at the end. No max: nothing to draw.
 */
const props = defineProps<{
  taken: number
  max: number | null
  pending?: number
  state?: SessionState
}>()

const confirmed = computed(() => Math.max(0, props.taken - (props.pending ?? 0)))
const pct = (n: number) => props.max ? `${Math.min(100, (n / props.max) * 100)}%` : '0%'
const tone = computed(() => props.state === 'below_min'
  ? 'var(--ax-alert)'
  : props.state === 'full' ? 'var(--ax-amber)' : 'var(--wb-ink-2)')
</script>

<template>
  <span
    v-if="max"
    class="relative flex h-[3px] w-full overflow-hidden rounded-full bg-(--wb-line)"
    role="meter"
    :aria-valuenow="taken"
    :aria-valuemin="0"
    :aria-valuemax="max"
    :aria-label="`${taken} of ${max} taken`"
  >
    <span
      class="h-full"
      :style="{ width: pct(confirmed), background: tone }"
    />
    <span
      v-if="pending"
      class="h-full opacity-45"
      :style="{ width: pct(Math.min(pending, Math.max(0, max - confirmed))), background: tone }"
    />
  </span>
</template>
