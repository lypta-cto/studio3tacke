<script setup lang="ts">
import type { EventResult, StudioEvent } from '~/composables/useStudio'

/**
 * Events — team buildings and birthday parties: when, who ordered it, how
 * many people, what was agreed, what came in (advances) and what is still
 * due. Coming first; past ones under them.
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

const visible = computed(() => {
  const today = todayIso()
  const list = events.value.filter(e => when.value === 'coming'
    ? !e.session.starts_at || dayOfIso(e.session.starts_at) >= today
    : !!e.session.starts_at && dayOfIso(e.session.starts_at) < today)
  return when.value === 'past' ? list.reverse() : list
})

function facts(e: StudioEvent) {
  return [
    sessionWhen(e.session.starts_at),
    e.booking?.client_name,
    e.booking ? `${e.booking.seats} ${e.booking.seats === 1 ? 'person' : 'people'}` : null
  ].filter(Boolean).join(' · ')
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

    <ListSection v-if="can('member')">
      <ListRow
        title="New Event"
        icon="i-lucide-plus"
        tint
        @click="formOpen = true"
      />
    </ListSection>

    <ListSection v-if="loading && !events.length">
      <div class="p-4">
        <USkeleton class="h-4 w-2/3" />
      </div>
    </ListSection>
    <EmptyState
      v-else-if="!visible.length"
      icon="i-lucide-party-popper"
      :title="when === 'coming' ? 'No events coming' : 'No past events'"
      description="A team building or a birthday party, with its advance."
    />

    <ListSection v-else>
      <ListRow
        v-for="e in visible"
        :key="e.session.id"
        :to="`/studio/events/${e.session.id}`"
        :title="sessionName(e.session)"
        :subtitle="facts(e)"
        :class="e.session.status === 'cancelled' ? 'opacity-60' : ''"
      >
        <template #leading>
          <IconTile
            :icon="EVENT_TYPES.find(t => t.value === e.event_type)?.icon ?? 'i-lucide-party-popper'"
            :color="tileColorOf(e.session.program.color)"
          />
        </template>
        <template #trailing>
          <span class="hidden shrink-0 text-subhead tabular-nums text-muted sm:block">{{ e.agreed !== null ? formatMoney(e.agreed, e.session.program.currency) : '' }}</span>
          <span class="w-[5.5rem] shrink-0">
            <StatePill v-bind="paymentPill(e.payment, e.session.program.currency)" />
          </span>
        </template>
      </ListRow>
    </ListSection>

    <StudioEventForm
      v-model:open="formOpen"
      pay-now
      @saved="saved"
    />
  </AppPage>
</template>
