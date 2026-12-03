<script setup lang="ts">
import type { Client } from '~/composables/useStudio'

/**
 * One person in People. On a phone the iOS Contacts row: monogram, name,
 * one line of facts ("Today 18:00 · Instagram · 5 visits · last 3 Dec") and
 * a Regular / no-show capsule. From `lg` the same row grows columns —
 * Visits, Last visit, Next, Paid (Paid not beside the xl side column, only
 * from 2xl) — that line up under the column headings
 * on the People page (keep the `lg:w-*` widths in step with them), and the
 * line under the name turns into how to reach them.
 */
const props = defineProps<{
  person: Client
}>()

const today = todayIso()

const nextDay = computed(() => dayOfIso(props.person.stats.next_session))
const comingToday = computed(() => nextDay.value === today)

/** "Today 18:00", "Tomorrow 10:00", "Sat 6 Dec, 18:00" */
const nextLabel = computed(() => {
  const next = props.person.stats.next_session
  if (!next) {
    return null
  }
  const day = nextDay.value
  return `${relativeDay(day) ?? `${weekdayOf(day)} ${shortDate(day)}`}${timeOf(next) ? `, ${timeOf(next)}` : ''}`
})

const lastDay = computed(() => dayOfIso(props.person.stats.last_visit))

const lastTitle = computed(() => {
  if (!lastDay.value) {
    return 'Has not come yet'
  }
  const days = daysSince(lastDay.value)
  return `${longDate(lastDay.value)} — ${days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`}`
})

const visits = computed(() => {
  const n = props.person.stats.visits
  return n ? `${n} ${n === 1 ? 'visit' : 'visits'}` : null
})

/** The phone's one line, after "Today 18:00" when they are coming today */
const phoneFacts = computed(() => [
  channelLabel(props.person.channel),
  visits.value,
  lastDay.value ? `last ${shortDate(lastDay.value)}` : 'not yet came',
  !comingToday.value && nextLabel.value ? `next ${nextLabel.value}` : null
].filter(Boolean).join(' · '))

/** On a Mac the facts move into columns; the line under the name says how to reach them */
const macFacts = computed(() => [
  channelLabel(props.person.channel),
  props.person.phone,
  props.person.instagram ? `@${props.person.instagram.replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, '')}` : null,
  props.person.tags.length ? props.person.tags.join(', ') : null
].filter(Boolean).join(' · ') || `Added ${shortDate(props.person.created_at.slice(0, 10))}`)

const paid = computed(() => props.person.stats.paid.filter(p => p.amount).map(p => formatMoney(p.amount, p.currency)).join(' + '))
</script>

<template>
  <ListRow :to="`/studio/clients/${person.id}`">
    <template #leading>
      <PeopleAvatar
        :name="person.name"
        :kind="person.kind"
        :dimmed="person.archived"
      />
    </template>

    <span class="flex min-w-0 items-center gap-3 lg:gap-4">
      <!-- Name and the line under it -->
      <span class="min-w-0 flex-1">
        <span class="flex min-w-0 items-center gap-1.5">
          <span
            class="truncate text-body"
            :class="person.archived ? 'text-muted line-through decoration-dimmed' : 'text-highlighted'"
          >{{ person.name }}</span>
          <!-- On a Mac the Regular capsule shrinks to a star after the name -->
          <UIcon
            v-if="person.stats.regular"
            name="i-lucide-star"
            class="hidden size-3.5 shrink-0 text-primary lg:block"
            :title="`${person.stats.visits} visits — a regular`"
          />
        </span>
        <span
          class="mt-0.5 block truncate text-subhead tabular-nums text-muted lg:hidden"
          :title="lastTitle"
        ><span
          v-if="comingToday"
          class="font-semibold text-primary"
        >{{ nextLabel }}<template v-if="phoneFacts"> · </template></span>{{ phoneFacts }}</span>
        <span class="mt-0.5 hidden truncate text-subhead text-muted lg:block">{{ macFacts }}</span>
      </span>

      <!-- The Mac's columns (named by the headings on the People page) -->
      <span class="hidden shrink-0 text-end text-body tabular-nums lg:block lg:w-14">
        <span :class="person.stats.visits ? 'text-highlighted' : 'text-dimmed'">{{ person.stats.visits || '—' }}</span>
        <span
          v-if="person.stats.no_shows"
          class="block text-caption-1 text-warning"
        >{{ person.stats.no_shows }} no-show</span>
      </span>
      <span
        class="hidden shrink-0 truncate text-end text-body tabular-nums lg:block lg:w-20"
        :class="lastDay ? 'text-highlighted' : 'text-dimmed'"
        :title="lastTitle"
      >{{ lastDay ? shortDate(lastDay) : '—' }}</span>
      <span
        class="hidden shrink-0 truncate text-end text-body tabular-nums lg:block lg:w-32"
        :class="comingToday ? 'font-semibold text-primary' : nextLabel ? 'text-highlighted' : 'text-dimmed'"
      >{{ nextLabel ?? '—' }}</span>
      <span
        class="hidden shrink-0 truncate text-end text-body tabular-nums lg:block lg:w-28 xl:hidden 2xl:block"
        :class="paid ? 'text-highlighted' : 'text-dimmed'"
      >{{ paid || '—' }}</span>

      <!-- Regular, or how many times they did not come (a phone's; a Mac has the star and the Visits column) -->
      <span class="flex shrink-0 justify-end lg:hidden">
        <span
          v-if="person.stats.regular"
          class="flex items-center gap-1 rounded-full bg-primary/12 px-2 py-0.5 text-caption-1 font-semibold text-primary"
          :title="`${person.stats.visits} visits — a regular`"
        >
          <UIcon
            name="i-lucide-star"
            class="size-3"
          />
          Regular
        </span>
        <span
          v-else-if="person.stats.no_shows"
          class="flex items-center gap-1 rounded-full bg-sys-orange/16 px-2 py-0.5 text-caption-1 font-semibold text-warning"
          :title="`${person.stats.no_shows} no-show`"
        >
          <UIcon
            name="i-lucide-user-x"
            class="size-3.5"
          />
          {{ person.stats.no_shows }}
        </span>
      </span>
    </span>
  </ListRow>
</template>
