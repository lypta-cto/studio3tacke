<script setup lang="ts">
import type { CalendarSession } from '~/composables/useSchedule'

/**
 * One session as a row of the agenda (the phone's calendar, and the week
 * on a desk): start over end, the program's colour as a thin capsule, the
 * name (its own title, else the program's) with the slot's label as a
 * small tag when it says more than the day, the type and who works it, then
 * filled / max with its state ("Needs 1 more" in the alert colour only in
 * the next 7 days, full in amber), how many wait for payment, and "+" to
 * add a person.
 * 48px under a finger; the "+" is a 44px target.
 */
const props = defineProps<{
  session: CalendarSession
  bookable?: boolean
  busy?: boolean
}>()

const emit = defineEmits<{ book: [CalendarSession] }>()

const state = computed(() => stateOf(props.session))
const cancelled = computed(() => props.session.state === 'cancelled')
const tone = computed(() => toneVar(tileColorOf(props.session.program.color)))
const to = computed(() => props.session.kind === 'event' ? `/studio/events/${props.session.id}` : `/studio/sessions/${props.session.id}`)
const name = computed(() => props.session.title || props.session.program.name)
const tag = computed(() => slotTag(props.session.slot_label, props.session.starts_at))
const shown = computed(() => shownState(props.session))
const sub = computed(() => [
  props.session.title ? props.session.program.name : programKindLabel(props.session.kind),
  props.session.team.map(t => t.name).join(', ') || null
].filter(Boolean).join(' · '))
</script>

<template>
  <div
    class="flex min-h-12 items-center gap-2 pe-2 not-last:shadow-[inset_0_-1px_0_var(--wb-line)] lg:min-h-11"
    :class="cancelled && 'opacity-60'"
  >
    <NuxtLink
      :to="to"
      class="s3t-pressable flex min-w-0 flex-1 items-center gap-3 py-2 ps-4 outline-none focus-visible:bg-subtle"
    >
      <span class="flex w-11 shrink-0 flex-col tabular-nums leading-tight">
        <span class="text-[14px] font-semibold text-ink lg:text-[13px]">{{ timeOf(session.starts_at) }}</span>
        <span class="text-[12px] text-ink-3">{{ timeOf(session.ends_at) }}</span>
      </span>
      <span
        class="h-9 w-1 shrink-0 rounded-full"
        :style="{ background: tone }"
        aria-hidden="true"
      />
      <span class="min-w-0 flex-1">
        <span
          class="block truncate text-body font-medium text-ink"
          :class="cancelled && 'line-through decoration-(--wb-ink-3)'"
        >{{ name }}</span>
        <span class="flex min-w-0 items-center gap-1.5 text-subhead text-ink-3">
          <span
            v-if="tag"
            class="shrink-0 rounded-[5px] px-1.5 text-[11px] leading-[17px] text-ink-2 ring-1 ring-(--wb-line-strong) ring-inset"
          >{{ tag }}</span>
          <span class="truncate">{{ sub }}</span>
        </span>
      </span>
      <span class="flex shrink-0 flex-col items-end gap-1">
        <StatusDot
          :tone="state.tone"
          :label="cancelled ? 'Cancelled' : state.short"
          bare
          :title="state.title"
        />
        <span
          v-if="session.pending && !cancelled"
          class="text-[11.5px] font-medium text-data-ink"
        >{{ session.pending }} waiting for payment</span>
        <span
          v-else-if="session.max_people && !cancelled"
          class="w-14"
        ><CalendarFillBar
          :taken="session.taken"
          :max="session.max_people"
          :pending="session.pending_seats"
          :state="shown"
        /></span>
      </span>
    </NuxtLink>
    <button
      v-if="bookable"
      type="button"
      class="ax-icon-btn shrink-0 pointer-coarse:size-11"
      :aria-label="`Add a person to ${name}, ${timeOf(session.starts_at)}`"
      title="Add person"
      :disabled="busy"
      @click="emit('book', session)"
    >
      <UIcon
        :name="busy ? 'i-lucide-loader-circle' : 'i-lucide-user-plus'"
        class="ax-i"
        :class="busy && 'animate-spin'"
      />
    </button>
    <span
      v-else
      class="w-2 shrink-0"
    />
  </div>
</template>
