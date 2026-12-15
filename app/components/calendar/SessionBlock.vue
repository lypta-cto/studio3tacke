<script setup lang="ts">
import type { CalendarSession } from '~/composables/useSchedule'

/**
 * One session in a calendar cell (docs/style.md → A calendar): a soft tint
 * of its program's colour, then
 *
 *   18:00 • Free theme workshop      [+]
 *   [Subota 1] Workshop
 *   4 / 6  ▬▬▬▬──                 M T
 *   • 2 waiting for payment
 *
 * the time, the program's dot and the session's name (its own title, else
 * the program's), the slot's label as a small tag when it says more than
 * the day ("Subota 1", not "Sreda"), filled / max with a tiny bar, the
 * state — "Needs 1 more" in the alert colour only in the next 7 days
 * (further out "6 free"), full in amber, OK quiet — who works it, and the
 * bookings still waiting for payment in the data colour. The block opens the
 * session; the "+" books someone on it (`book`).
 */
const props = defineProps<{
  session: CalendarSession
  /** The "+" shows (signed in as a member, not cancelled, not past) */
  bookable?: boolean
  /** Waiting for the session's details before the booking sheet opens */
  busy?: boolean
}>()

const emit = defineEmits<{ book: [CalendarSession] }>()

const state = computed(() => stateOf(props.session))
const cancelled = computed(() => props.session.state === 'cancelled')
const tone = computed(() => toneVar(tileColorOf(props.session.program.color)))
const to = computed(() => props.session.kind === 'event' ? `/studio/events/${props.session.id}` : `/studio/sessions/${props.session.id}`)
const name = computed(() => props.session.title || props.session.program.name)
const tag = computed(() => slotTag(props.session.slot_label, props.session.starts_at))
const typeLine = computed(() => props.session.title ? props.session.program.name : programKindLabel(props.session.kind))
const shown = computed(() => shownState(props.session))
</script>

<template>
  <div
    class="group/block relative min-w-0 rounded-[8px] text-[11.5px] leading-[15px] transition-shadow duration-150 hover:shadow-[0_0_0_1px_var(--wb-line-strong)]"
    :class="cancelled ? 'opacity-55' : ''"
    :style="{ background: `color-mix(in oklab, ${tone} ${cancelled ? 4 : 11}%, var(--wb-panel))` }"
  >
    <NuxtLink
      :to="to"
      class="block min-w-0 rounded-[8px] px-1.5 pt-1 pb-1.5 outline-none focus-visible:ring-2 focus-visible:ring-(--ax-data)"
      :class="bookable ? 'pe-6' : ''"
      :title="`${name} · ${timeOf(session.starts_at)}–${timeOf(session.ends_at)} · ${state.title}${session.pending ? ` · ${session.pending} waiting for payment` : ''}`"
    >
      <span class="flex min-w-0 items-center gap-1">
        <span class="shrink-0 font-mono text-[10.5px] font-medium text-ink">{{ timeOf(session.starts_at) }}</span>
        <span
          class="ax-dot shrink-0"
          :style="{ '--tone': tone }"
          aria-hidden="true"
        />
        <span
          class="truncate font-medium text-ink"
          :class="cancelled && 'line-through decoration-(--wb-ink-3)'"
        >{{ name }}</span>
      </span>
      <span class="mt-px flex min-w-0 items-center gap-1 text-[10.5px] text-ink-3">
        <span
          v-if="tag"
          class="shrink-0 rounded-[4px] px-1 leading-[14px] text-ink-2 ring-1 ring-(--wb-line-strong) ring-inset"
        >{{ tag }}</span>
        <span class="truncate">{{ typeLine }}</span>
      </span>
      <span class="mt-1 flex items-center gap-1.5">
        <span
          class="shrink-0 text-[10.5px] font-medium tabular-nums"
          :class="shown === 'below_min' ? 'text-alert-ink' : shown === 'full' ? 'text-amber' : 'text-ink-2'"
        >{{ cancelled ? 'Cancelled' : state.short }}</span>
        <span
          v-if="session.max_people && !cancelled"
          class="min-w-4 flex-1"
        ><CalendarFillBar
          :taken="session.taken"
          :max="session.max_people"
          :pending="session.pending_seats"
          :state="shown"
        /></span>
        <span
          v-else
          class="flex-1"
        />
        <CalendarFaces
          :team="session.team"
          size="xs"
          :max="2"
        />
      </span>
      <span
        v-if="session.pending && !cancelled"
        class="mt-0.5 flex min-w-0 items-center gap-1 text-[10.5px] font-medium text-data-ink"
      >
        <span
          class="ax-dot shrink-0"
          data-tone="data"
          aria-hidden="true"
        /><span class="truncate">{{ session.pending }} waiting for payment</span>
      </span>
    </NuxtLink>
    <button
      v-if="bookable"
      type="button"
      class="absolute top-0.5 right-0.5 flex size-5 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-(--wb-panel) hover:text-ink focus-visible:outline-2 focus-visible:outline-(--ax-data) pointer-coarse:size-8"
      :aria-label="`Add a person to ${name}, ${timeOf(session.starts_at)}`"
      title="Add person"
      :disabled="busy"
      @click="emit('book', session)"
    >
      <UIcon
        :name="busy ? 'i-lucide-loader-circle' : 'i-lucide-plus'"
        class="size-3.5"
        :class="busy && 'animate-spin'"
      />
    </button>
  </div>
</template>
