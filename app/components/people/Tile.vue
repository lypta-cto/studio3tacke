<script setup lang="ts">
import type { Client } from '~/composables/useStudio'

/**
 * A person as a favourite in iOS Phone: a big monogram, the first name
 * under it and one quiet line (the time, in the tint, when they are coming
 * today; else when they last came). One tap opens the profile — the
 * way in when someone walks through the door.
 */
const props = defineProps<{
  person: Client
}>()

const today = todayIso()

const caption = computed(() => {
  const next = props.person.stats.next_session
  const nextDay = dayOfIso(next)
  if (next && nextDay === today) {
    // The tint says "today"; the time is what she needs
    return { text: timeOf(next) || 'Today', today: true, title: `Coming today${timeOf(next) ? ` at ${timeOf(next)}` : ''}` }
  }
  const last = dayOfIso(props.person.stats.last_visit)
  if (last) {
    return { text: relativeDay(last) ?? shortDate(last), today: false, title: `Last came ${longDate(last)}` }
  }
  if (next) {
    return { text: relativeDay(nextDay) ?? shortDate(nextDay), today: false, title: `Booked for ${longDate(nextDay)}` }
  }
  return { text: channelLabel(props.person.channel) ?? 'New', today: false, title: undefined }
})

/** "Jovana" — a company keeps its whole name */
const shortName = computed(() => props.person.kind === 'company' ? props.person.name : props.person.name.split(/\s+/)[0])
</script>

<template>
  <NuxtLink
    :to="`/studio/clients/${person.id}`"
    class="group flex w-[4.75rem] shrink-0 snap-start flex-col items-center gap-1.5 rounded-section py-1 text-center outline-none transition-opacity active:opacity-60 focus-visible:ring-2 focus-visible:ring-primary/40 lg:w-auto"
    :title="[person.name, caption.title].filter(Boolean).join(' — ')"
  >
    <PeopleAvatar
      :name="person.name"
      :kind="person.kind"
      size="lg"
      :regular="person.stats.regular"
    />
    <span class="w-full min-w-0">
      <span class="block truncate text-footnote font-medium text-highlighted">{{ shortName }}</span>
      <span
        class="block truncate text-caption-1 tabular-nums"
        :class="caption.today ? 'font-semibold text-primary' : 'text-muted'"
      >{{ caption.text }}</span>
    </span>
  </NuxtLink>
</template>
