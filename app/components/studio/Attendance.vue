<script setup lang="ts">
import type { BookingStatus } from '~/composables/useStudio'

/**
 * Came? — one tap per answer: a small segmented control of glyphs (booked ·
 * came · no-show · cancelled), as iOS draws a segmented control of symbols.
 * Used for a whole booking on the session's roster and for one named person
 * on a booking.
 */
const props = withDefaults(defineProps<{
  label: string
  disabled?: boolean
  /** Leave out "cancelled" (cancelling has its own sheet, with the refund) */
  noCancel?: boolean
}>(), {
  disabled: false,
  noCancel: false
})

const model = defineModel<BookingStatus>({ required: true })

/** Came green, no-show amber, cancelled the alert colour (docs/style.md → colour jobs) */
const ATTENDANCE_TEXT: Record<BookingStatus, string> = {
  booked: 'text-ink-2',
  attended: 'text-done',
  no_show: 'text-amber',
  cancelled: 'text-alert'
}

const statuses = computed<BookingStatus[]>(() => props.noCancel ? ['booked', 'attended', 'no_show'] : ['booked', 'attended', 'no_show', 'cancelled'])
</script>

<template>
  <span
    class="grid rounded-[9px] bg-(--ax-seg) p-0.5"
    :class="statuses.length === 3 ? 'w-[7.5rem] grid-cols-3' : 'w-40 grid-cols-4'"
    role="radiogroup"
    :aria-label="label"
  >
    <button
      v-for="status in statuses"
      :key="status"
      type="button"
      role="radio"
      :aria-checked="model === status"
      :aria-label="BOOKING_STATUSES[status].label"
      :title="BOOKING_STATUSES[status].label"
      :disabled="disabled"
      class="flex h-8 items-center justify-center rounded-[7px] transition-colors duration-150 disabled:cursor-default lg:h-7"
      :class="model === status
        ? ['bg-(--wb-raised) shadow-[0_1px_2px_rgb(0_0_0/8%),0_0_0_0.5px_rgb(0_0_0/6%)] dark:bg-(--wb-line-strong)', ATTENDANCE_TEXT[status]]
        : 'text-ink-3 hover:text-ink-2'"
      @click="model = status"
    >
      <UIcon
        :name="BOOKING_STATUSES[status].icon"
        class="size-4"
      />
    </button>
  </span>
</template>
