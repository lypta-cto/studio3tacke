<script setup lang="ts">
import type { EventResult, StudioEvent } from '~/composables/useStudio'

/**
 * Events — team buildings and birthday parties. Coming ones by month (a
 * date tile, who, how many, what is still due), those whose day is still to
 * be agreed on their own, and what the coming ones add up to: people,
 * agreed, paid in advance, still due. Past ones the other way round. On a
 * Mac the list sits next to the numbers.
 */
const route = useRoute()
const router = useRouter()
const api = useStudio()
const { can } = useAuth()
const toast = useToast()
const { ensure } = useLookups()

const when = computed<'coming' | 'past'>({
  get: () => (route.query.when === 'past' ? 'past' : 'coming'),
  set: value => router.replace({ query: { ...route.query, when: value === 'past' ? 'past' : undefined } })
})

const events = ref<StudioEvent[]>([])
const loading = ref(true)

async function load() {
  loading.value = true
  try {
    events.value = await api.events()
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the events'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  load()
  ensure('programs', 'team', 'accounts')
})

const today = todayIso()
const isPast = (e: StudioEvent) => !!e.session.starts_at && dayOfIso(e.session.starts_at) < today

const toSchedule = computed(() => events.value.filter(e => !e.session.starts_at && e.session.status !== 'cancelled'))

const dated = computed(() => {
  const list = events.value.filter(e => !!e.session.starts_at && (when.value === 'past' ? isPast(e) : !isPast(e)))
  return when.value === 'past' ? [...list].reverse() : list
})

/** By month: "December 2026" */
const months = computed(() => {
  const groups: { month: string, events: StudioEvent[] }[] = []
  for (const e of dated.value) {
    const month = dayOfIso(e.session.starts_at).slice(0, 7)
    const last = groups[groups.length - 1]
    if (last?.month === month) {
      last.events.push(e)
    } else {
      groups.push({ month, events: [e] })
    }
  }
  return groups
})

/** What the shown ones add up to (cancelled ones aside), in the studio's currency */
const totals = computed(() => {
  const shown = [...(when.value === 'coming' ? toSchedule.value : []), ...dated.value]
    .filter(e => e.session.status !== 'cancelled')
  const currency = shown[0]?.session.program.currency ?? 'RSD'
  const same = shown.filter(e => (e.booking?.currency ?? e.session.program.currency) === currency)
  return {
    count: shown.length,
    people: shown.reduce((sum, e) => sum + (e.booking?.seats ?? 0), 0),
    agreed: same.reduce((sum, e) => sum + (e.agreed ?? 0), 0),
    paid: same.reduce((sum, e) => sum + (e.payment?.paid ?? 0), 0),
    due: same.reduce((sum, e) => sum + (e.booking?.marked_paid ? 0 : Math.max(e.payment?.due ?? 0, 0)), 0),
    result: same.reduce((sum, e) => sum + (e.money.find(m => m.currency === currency)?.result ?? 0), 0),
    currency
  }
})

function nameOf(e: StudioEvent) {
  return e.session.title || e.booking?.client_name || sessionName(e.session)
}

function facts(e: StudioEvent) {
  return [
    eventTypeLabel(e.event_type),
    e.session.starts_at ? timeOf(e.session.starts_at) : null,
    e.session.title && e.booking ? e.booking.client_name : null,
    e.booking ? `${e.booking.seats} ${e.booking.seats === 1 ? 'person' : 'people'}` : null
  ].filter(Boolean).join(' · ')
}

function pill(e: StudioEvent) {
  if (e.session.status === 'cancelled') {
    return { label: 'Cancelled', icon: 'i-lucide-ban', tone: 'quiet' as const, title: 'Cancelled' }
  }
  if (e.session.status === 'done' && e.payment?.status === 'paid') {
    return { label: 'Done', icon: 'i-lucide-check', tone: 'done' as const, title: 'Done and paid' }
  }
  return paymentPill(e.payment, e.booking?.currency ?? e.session.program.currency, e.booking?.marked_paid)
}

const formOpen = ref(false)

async function saved(result: EventResult) {
  toast.add({
    title: 'Event added',
    description: result.entry ? `Advance ${formatMoney(result.entry.amount, result.entry.currency)} — in Money.` : undefined,
    color: 'success',
    icon: 'i-lucide-party-popper'
  })
  await navigateTo(`/studio/events/${result.event.session.id}`)
}

useQuickActions().consumeAdd(['event'] as const, () => {
  formOpen.value = true
})
</script>

<template>
  <AppPage
    title="Events"
    description="Team buildings and birthday parties."
  >
    <template #header>
      <SegmentedControl
        v-model="when"
        class="lg:w-80"
        label="When"
        :items="[{ label: 'Coming', value: 'coming' }, { label: 'Past', value: 'past' }]"
      />
    </template>

    <div class="grid gap-7 xl:grid-cols-2 xl:items-start xl:gap-8">
      <!-- The side: new, the numbers, the days to agree -->
      <div class="contents xl:order-last xl:flex xl:flex-col xl:gap-8">
        <ListSection
          v-if="can('member')"
          class="order-1 xl:order-none"
        >
          <ListRow
            title="New Event"
            subtitle="Team building, birthday party…"
            icon="i-lucide-plus"
            tint
            @click="formOpen = true"
          />
        </ListSection>

        <ListSection
          v-if="totals.count"
          :header="when === 'coming' ? 'Coming up' : 'Past'"
          class="order-2 xl:order-none"
        >
          <div class="grid grid-cols-2">
            <div class="flex min-w-0 flex-col px-4 py-3 shadow-[inset_0_-0.5px_0_var(--ui-border)]">
              <span class="text-footnote text-muted">Events</span>
              <span class="mt-0.5 text-title-3 font-semibold tabular-nums text-highlighted">{{ totals.count }}</span>
              <span class="text-subhead tabular-nums text-muted">{{ totals.people }} {{ totals.people === 1 ? 'person' : 'people' }}</span>
            </div>
            <div class="flex min-w-0 flex-col px-4 py-3 shadow-[inset_0_-0.5px_0_var(--ui-border)]">
              <span class="text-footnote text-muted">Agreed</span>
              <span class="mt-0.5 truncate text-title-3 font-semibold tabular-nums text-highlighted">{{ formatNumber(totals.agreed) }}</span>
              <span class="text-subhead text-muted">{{ totals.currency }}</span>
            </div>
            <div class="flex min-w-0 flex-col px-4 py-3">
              <span class="text-footnote text-muted">Paid</span>
              <span class="mt-0.5 truncate text-title-3 font-semibold tabular-nums text-money-in">{{ formatNumber(totals.paid) }}</span>
              <span class="text-subhead text-muted">{{ totals.currency }}</span>
            </div>
            <div class="flex min-w-0 flex-col px-4 py-3">
              <span class="text-footnote text-muted">{{ when === 'coming' ? 'Still due' : 'Earned' }}</span>
              <span
                class="mt-0.5 truncate text-title-3 font-semibold tabular-nums"
                :class="when === 'coming' && totals.due > 0 ? 'text-warning' : 'text-highlighted'"
              >{{ formatNumber(when === 'coming' ? totals.due : totals.result) }}</span>
              <span class="text-subhead text-muted">{{ when === 'coming' ? totals.currency : 'after costs' }}</span>
            </div>
          </div>
        </ListSection>

        <ListSection
          v-if="when === 'coming' && toSchedule.length"
          header="Date to be set"
          footer="Agreed, the day not yet. Open one to set it."
          class="order-3 xl:order-none"
        >
          <ListRow
            v-for="e in toSchedule"
            :key="e.session.id"
            :to="`/studio/events/${e.session.id}`"
            :title="nameOf(e)"
            :subtitle="facts(e)"
          >
            <template #leading>
              <IconTile
                :icon="EVENT_TYPES.find(t => t.value === e.event_type)?.icon ?? 'i-lucide-party-popper'"
                :color="tileColorOf(e.session.program.color)"
              />
            </template>
            <template #trailing>
              <span class="w-[5.5rem] shrink-0">
                <StatePill v-bind="pill(e)" />
              </span>
            </template>
          </ListRow>
        </ListSection>
      </div>

      <!-- The list, by month -->
      <div class="order-4 flex min-w-0 flex-col gap-7 xl:order-none xl:gap-8">
        <ListSection v-if="loading && !events.length">
          <div class="flex flex-col gap-3 p-4">
            <USkeleton class="h-4 w-2/3" />
            <USkeleton class="h-4 w-1/2" />
          </div>
        </ListSection>
        <EmptyState
          v-else-if="!months.length"
          icon="i-lucide-party-popper"
          :title="when === 'coming' ? (toSchedule.length ? 'Nothing with a date yet' : 'No events coming') : 'No past events'"
          description="A team building or a birthday party: who orders it, how many, the price, the advance."
        />

        <ListSection
          v-for="group in months"
          v-else
          :key="group.month"
          :header="monthLabel(group.month)"
        >
          <ListRow
            v-for="e in group.events"
            :key="e.session.id"
            :to="`/studio/events/${e.session.id}`"
            :title="nameOf(e)"
            :subtitle="facts(e)"
            :class="e.session.status === 'cancelled' ? 'opacity-60' : ''"
          >
            <template #leading>
              <span
                class="flex size-11 shrink-0 flex-col items-center justify-center rounded-[10px] bg-elevated leading-none lg:size-10"
                :aria-label="longDate(dayOfIso(e.session.starts_at)) ?? undefined"
              >
                <span class="text-caption-2 font-semibold uppercase text-primary">{{ weekdayOf(dayOfIso(e.session.starts_at)).slice(0, 3) }}</span>
                <span class="mt-0.5 text-headline tabular-nums text-highlighted">{{ dayOf(dayOfIso(e.session.starts_at)) }}</span>
              </span>
            </template>
            <template #trailing>
              <span class="hidden shrink-0 text-subhead tabular-nums text-muted sm:block">{{ e.agreed !== null ? formatMoney(e.agreed, e.booking?.currency ?? e.session.program.currency) : '' }}</span>
              <span class="w-[5.5rem] shrink-0">
                <StatePill v-bind="pill(e)" />
              </span>
            </template>
          </ListRow>
        </ListSection>
      </div>
    </div>

    <StudioEventForm
      v-model:open="formOpen"
      pay-now
      @saved="saved"
    />
  </AppPage>
</template>
