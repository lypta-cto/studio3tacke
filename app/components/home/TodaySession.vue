<script setup lang="ts">
import type { TodayPerson, TodaySession } from '~/composables/useToday'

/**
 * One of today's sessions on Today (docs/ux-milica.md: "who is coming
 * today, and who still owes?"):
 *
 *   18:00   Free theme workshop              Needs 1 more
 *   21:00   Milica · 3 of 6
 *   ─────────────────────────────────────────────────────
 *   (JN) Jelena Novi Gost                    4,000 to pay
 *   (MI) Marko Ilić                                ✓ Paid
 *   (ZR) Zorana Revtest         ● Waiting for payment
 *
 * The time is the card's anchor, large. Colour only where it means
 * something: the alert for "needs you" (waiting for payment and needs more
 * people in its colour; still to pay as an alert dot beside the amount in
 * ink), green for paid. The head and every person open the session,
 * where paying and attendance happen.
 */
const props = defineProps<{
  item: TodaySession
}>()

const to = computed(() => `/studio/sessions/${props.item.session.id}`)
const session = computed(() => props.item.session)

/** "Milica, Tijana · 3 of 6" */
const facts = computed(() => {
  const s = session.value
  const fill = s.effective_capacity ? `${s.taken} of ${s.effective_capacity}` : (s.taken ? `${s.taken} booked` : null)
  return [teamLabel(s), fill].filter(Boolean).join(' · ')
})

/** "Full" said quietly when it is; the alert when it needs people */
const headState = computed(() => {
  if (props.item.short > 0) {
    return { tone: 'alert' as const, label: needsLabel(props.item.short) }
  }
  const s = session.value
  if (s.effective_capacity && s.taken >= s.effective_capacity) {
    return { tone: 'quiet' as const, label: 'Full' }
  }
  return null
})

function payWord(person: TodayPerson) {
  switch (person.state) {
    case 'paid':
      return 'Paid'
    case 'waiting':
      return 'Waiting for payment'
    case 'owes':
      return person.due ? `${formatMoney(person.due, person.currency)} to pay` : 'To pay'
    case 'block':
      return 'Course'
    default:
      return null
  }
}
</script>

<template>
  <article
    class="overflow-hidden rounded-card bg-panel shadow-card"
    :class="item.over && 'opacity-70'"
  >
    <!-- The head: the time large, the name, who runs it and the fill -->
    <NuxtLink
      :to="to"
      class="s3t-pressable flex items-start gap-4 px-4 pt-4 pb-3.5 outline-none focus-visible:bg-subtle sm:px-5"
    >
      <span class="flex w-14 shrink-0 flex-col leading-none tabular-nums">
        <span class="text-[22px] font-semibold tracking-[-0.02em] text-ink">{{ timeOf(session.starts_at) }}</span>
        <span
          v-if="session.ends_at"
          class="mt-1.5 text-[12px] font-medium text-ink-3"
        >{{ timeOf(session.ends_at) }}</span>
      </span>
      <span class="min-w-0 flex-1 pt-0.5">
        <span class="flex min-w-0 items-center gap-2">
          <span
            class="ax-dot shrink-0"
            :style="{ '--tone': toneVar(tileColorOf(session.program.color)) }"
            aria-hidden="true"
          />
          <span class="truncate text-[15px] font-semibold text-ink">{{ sessionName(session) }}</span>
        </span>
        <span
          v-if="facts || headState"
          class="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-ink-3"
        >
          <span
            v-if="facts"
            class="truncate"
          >{{ facts }}</span>
          <!-- A phone says the state here, so the name keeps the head's width -->
          <span
            v-if="headState"
            class="flex shrink-0 items-center gap-1.5 font-medium sm:hidden"
            :class="headState.tone === 'alert' ? 'text-alert-ink' : 'text-ink-2'"
          >
            <span
              v-if="headState.tone === 'alert'"
              class="ax-dot"
              data-tone="alert"
              aria-hidden="true"
            />
            {{ headState.label }}
          </span>
        </span>
      </span>
      <span
        v-if="headState"
        class="mt-1 flex shrink-0 items-center gap-1.5 text-[13px] font-medium max-sm:hidden"
        :class="headState.tone === 'alert' ? 'text-alert-ink' : 'text-ink-2'"
      >
        <span
          v-if="headState.tone === 'alert'"
          class="ax-dot"
          data-tone="alert"
          aria-hidden="true"
        />
        {{ headState.label }}
      </span>
    </NuxtLink>

    <!-- The people, each opens the session -->
    <ul
      v-if="item.people.length"
      class="border-t border-line"
    >
      <li
        v-for="person in item.people"
        :key="person.id"
      >
        <NuxtLink
          :to="to"
          class="s3t-pressable flex min-h-12 items-center gap-3 px-4 py-2 outline-none not-last:shadow-[inset_0_-1px_0_var(--wb-line)] focus-visible:bg-subtle sm:px-5 lg:min-h-11"
        >
          <span
            class="ax-face"
            aria-hidden="true"
          >{{ initialsOf(person.name) }}</span>
          <span class="min-w-0 flex-1 truncate text-body font-medium text-ink">
            {{ person.name }}<span
              v-if="person.extra"
              class="ms-1.5 font-normal text-ink-3"
            >{{ person.extra }}</span>
          </span>
          <span
            v-if="payWord(person)"
            class="flex shrink-0 items-center gap-1.5 text-[13px]"
            :class="{
              'font-medium text-money-in': person.state === 'paid',
              'font-medium text-alert-ink': person.state === 'waiting',
              'font-medium text-ink': person.state === 'owes',
              'text-ink-3': person.state === 'block'
            }"
          >
            <UIcon
              v-if="person.state === 'paid'"
              name="i-lucide-check"
              class="size-4"
            />
            <span
              v-else-if="person.state !== 'block'"
              class="ax-dot"
              data-tone="alert"
              aria-hidden="true"
            />
            <span :class="person.state === 'owes' && 'tabular-nums'">{{ payWord(person) }}</span>
          </span>
        </NuxtLink>
      </li>
    </ul>
    <NuxtLink
      v-else
      :to="to"
      class="s3t-pressable flex min-h-12 items-center border-t border-line px-4 text-[13px] text-ink-3 outline-none focus-visible:bg-subtle sm:px-5 lg:min-h-11"
    >
      Nobody booked yet
    </NuxtLink>
  </article>
</template>
