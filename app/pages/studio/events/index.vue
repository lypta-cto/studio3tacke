<script setup lang="ts">
import type { DtColumn, DtGroup, DtTab, DtTotal } from '~/utils/dataTable'
import type { EventResult, StudioEvent } from '~/composables/useStudio'

/**
 * Events — team buildings and birthday parties, in the Clean list recipe
 * (docs/style.md → A list page):
 *
 * - the bar: Studio › Events with the count; "New Event" on the right;
 * - **KPI tiles** over what the tab shows: events (people), agreed, paid
 *   in advance, still due (coming) or earned after costs (past);
 * - **one sheet**: Coming · Past as tabs (`?when=past`), the event types
 *   as pills, the search well; a band per month, the ones whose day is
 *   still to be agreed first ("Date to be set"). A row opens the event.
 */
const route = useRoute()
const router = useRouter()
const api = useStudio()
const { can } = useAuth()
const toast = useToast()
const { ensure } = useLookups()

const when = computed<string>({
  get: () => (route.query.when === 'past' ? 'past' : 'coming'),
  set: value => router.replace({ query: { ...route.query, when: value === 'past' ? 'past' : undefined } })
})
const typeFilter = ref<string | null>(null)
const search = ref('')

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

function nameOf(e: StudioEvent) {
  return e.session.title || e.booking?.client_name || sessionName(e.session)
}

/** The events the type pill and the search let through, before the tab */
const narrowed = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return events.value.filter(e =>
    (!typeFilter.value || e.event_type === typeFilter.value)
    && (!needle || [nameOf(e), e.booking?.client_name ?? '', e.session.note ?? ''].some(t => t.toLowerCase().includes(needle)))
  )
})

/** Coming: the days to agree first, then by date; past: newest first */
const coming = computed(() => [
  ...narrowed.value.filter(e => !e.session.starts_at && e.session.status !== 'cancelled'),
  ...narrowed.value.filter(e => !!e.session.starts_at && !isPast(e))
])
const past = computed(() => [...narrowed.value.filter(isPast)].reverse())
const visible = computed(() => (when.value === 'past' ? past.value : coming.value))
const toSchedule = computed(() => coming.value.filter(e => !e.session.starts_at).length)

const tabs = computed<DtTab[]>(() => [
  { key: 'coming', label: 'Coming', n: coming.value.length },
  { key: 'past', label: 'Past', n: past.value.length }
])

/** The event types that occur, as pills */
const types = computed(() => EVENT_TYPES.filter(t => events.value.some(e => e.event_type === t.value)))

/** What the shown ones add up to (cancelled ones aside), in the studio's currency */
const totals = computed(() => {
  const shown = visible.value.filter(e => e.session.status !== 'cancelled')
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

const currencyOf = (e: StudioEvent) => e.booking?.currency ?? e.session.program.currency

function whenOf(e: StudioEvent) {
  if (!e.session.starts_at) {
    return 'Date to be set'
  }
  const day = dayOfIso(e.session.starts_at)
  return `${weekdayOf(day).slice(0, 3)} ${shortDate(day)} · ${timeOf(e.session.starts_at)}`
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
  return paymentPill(e.payment, currencyOf(e), e.booking?.marked_paid)
}

const typeIcon = (e: StudioEvent) => EVENT_TYPES.find(t => t.value === e.event_type)?.icon ?? 'i-lucide-party-popper'

const columns = computed<DtColumn<StudioEvent>[]>(() => [
  { key: 'what', label: 'Event', width: 280, min: 180, flex: true, locked: true, freeze: true, sort: e => nameOf(e).toLowerCase(), text: nameOf },
  { key: 'when', label: 'When', width: 170, sort: e => e.session.starts_at ?? '0', text: whenOf },
  { key: 'type', label: 'Type', width: 140, sort: e => eventTypeLabel(e.event_type), text: e => eventTypeLabel(e.event_type) },
  { key: 'people', label: 'People', width: 84, align: 'right', sort: e => e.booking?.seats ?? 0, first: 'desc', text: e => (e.booking ? String(e.booking.seats) : '') },
  { key: 'agreed', label: 'Agreed', width: 130, align: 'right', sort: e => e.agreed ?? 0, first: 'desc', text: e => (e.agreed !== null ? `${formatNumber(e.agreed)} ${currencyOf(e)}` : ''), csv: e => (e.agreed !== null ? String(e.agreed) : '') },
  { key: 'state', label: 'Payment', width: 124, locked: true, end: true, text: e => pill(e).label }
])

const groups: DtGroup<StudioEvent>[] = [
  { key: 'month', label: 'Month', icon: 'i-lucide-calendar', by: e => (e.session.starts_at ? dayOfIso(e.session.starts_at).slice(0, 7) : 'unset') },
  { key: 'type', label: 'Type', icon: 'i-lucide-party-popper', by: e => eventTypeLabel(e.event_type) }
]

const sheetTotals = computed<DtTotal[]>(() => [
  { value: `${visible.value.length} ${visible.value.length === 1 ? 'event' : 'events'}`, strong: true },
  ...(totals.value.agreed ? [{ value: formatNumber(totals.value.agreed), icon: 'i-lucide-handshake', title: `Agreed, ${totals.value.currency}` }] : [])
])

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
    :count="loading ? null : visible.length"
  >
    <template
      v-if="can('member')"
      #actions
    >
      <UButton
        label="New Event"
        aria-label="New Event"
        icon="i-lucide-party-popper"
        color="neutral"
        variant="outline"
        size="sm"
        :ui="{ label: 'max-sm:hidden' }"
        @click="formOpen = true"
      />
    </template>

    <!-- What the tab shows adds up to -->
    <div
      class="ax-kpis ax-stagger"
      style="--ax-kpis: 4"
    >
      <KpiTile
        :label="when === 'coming' ? 'Coming' : 'Past'"
        icon="i-lucide-party-popper"
        color="pink"
        :value="loading ? null : totals.count"
        :alert="when === 'coming' && toSchedule ? `${toSchedule} no date` : null"
        :foot="`${totals.people} ${totals.people === 1 ? 'person' : 'people'}`"
      />
      <KpiTile
        label="Agreed"
        icon="i-lucide-handshake"
        color="pink"
        :value="loading ? null : formatMoney(totals.agreed, totals.currency)"
        foot="The price agreed"
      />
      <KpiTile
        label="Paid"
        icon="i-lucide-banknote"
        color="green"
        :value="loading ? null : formatMoney(totals.paid, totals.currency)"
        foot="Advances, the rest"
      />
      <KpiTile
        v-if="when === 'coming'"
        label="Still due"
        icon="i-lucide-hand-coins"
        color="green"
        :value="loading ? null : formatMoney(totals.due, totals.currency)"
        :foot="totals.due ? 'Not paid yet' : 'Nothing owed'"
      />
      <KpiTile
        v-else
        label="Earned"
        icon="i-lucide-equal"
        color="tint"
        :value="loading ? null : formatMoney(totals.result, totals.currency)"
        :negative="totals.result < 0"
        foot="Paid, after costs"
      />
    </div>

    <!-- The events: coming or past, a band per month -->
    <DataTable
      v-model:tab="when"
      class="ax-rise"
      style="--ax-i: 4"
      :rows="visible"
      :columns="columns"
      :row-key="(e: StudioEvent) => e.session.id"
      :tabs="tabs"
      tabs-label="When"
      :groups="groups"
      default-group="month"
      :totals="sheetTotals"
      :loading="loading"
      :row-class="(e: StudioEvent) => e.session.status === 'cancelled' && 'opacity-60'"
      storage-key="events"
      export-name="events"
      @open="(e: StudioEvent) => navigateTo(`/studio/events/${e.session.id}`)"
    >
      <template #tabs-end>
        <SearchWell
          v-model="search"
          placeholder="Search events or who orders"
        />
      </template>

      <template #tools>
        <template v-if="types.length > 1 || typeFilter">
          <button
            v-for="t in types"
            :key="t.value"
            type="button"
            class="dt-pill"
            :class="typeFilter === t.value && 'dt-pill--on'"
            :aria-pressed="typeFilter === t.value"
            @click="typeFilter = typeFilter === t.value ? null : t.value"
          >
            <UIcon
              :name="t.icon"
              class="dt-ic"
            />
            {{ t.label }}
            <UIcon
              v-if="typeFilter === t.value"
              name="i-lucide-x"
              class="dt-ic dt-pill__x"
            />
          </button>
        </template>
      </template>

      <template #band="{ group, band }">
        <template v-if="group === 'month'">
          <span
            v-if="band.key === 'unset'"
            class="ax-dot"
            data-tone="progress"
            aria-hidden="true"
          />
          <span class="dt-band__title">{{ band.key === 'unset' ? 'Date to be set' : monthLabel(band.key) }}</span>
          <span class="dt-band__n">{{ band.rows.length }}</span>
          <span
            v-if="band.key === 'unset'"
            class="dt-band__hint"
          >Agreed, the day not yet</span>
        </template>
        <template v-else>
          <span class="dt-band__title">{{ band.key }}</span>
          <span class="dt-band__n">{{ band.rows.length }}</span>
        </template>
      </template>

      <template #cell-what="{ row }">
        <span class="ax-cell">
          <IconTile
            :icon="typeIcon(row)"
            :color="tileColorOf(row.session.program.color)"
            size="sm"
          />
          <span class="min-w-0">
            <span class="ax-cell__title block">{{ nameOf(row) }}</span>
            <span
              v-if="row.session.title && row.booking"
              class="ax-cell__sub block"
            >{{ row.booking.client_name }}</span>
          </span>
        </span>
      </template>
      <template #cell-when="{ row }">
        <span
          v-if="row.session.starts_at"
          class="dt-c__text tabular-nums text-ink"
        >{{ whenOf(row) }}</span>
        <StatusDot
          v-else
          tone="progress"
          label="To be set"
          bare
        />
      </template>
      <template #cell-agreed="{ row }">
        <template v-if="row.agreed !== null">
          <span class="font-mono">{{ formatNumber(row.agreed) }}</span>
          <span class="ms-1 text-[11px] text-ink-3">{{ currencyOf(row) }}</span>
        </template>
        <span
          v-else
          class="dt-c__none"
        >—</span>
      </template>
      <template #cell-state="{ row }">
        <StatePill v-bind="pill(row)" />
      </template>

      <!-- A phone: a date tile and two lines -->
      <template #phone-row="{ row }">
        <span class="flex items-center gap-3">
          <span
            v-if="row.session.starts_at"
            class="flex size-10 shrink-0 flex-col items-center justify-center rounded-[9px] bg-well leading-none"
            :aria-label="longDate(dayOfIso(row.session.starts_at)) ?? undefined"
          >
            <span class="text-[10px] font-semibold uppercase text-data">{{ weekdayOf(dayOfIso(row.session.starts_at)).slice(0, 3) }}</span>
            <span class="mt-0.5 text-[15px] font-semibold tabular-nums text-ink">{{ dayOf(dayOfIso(row.session.starts_at)) }}</span>
          </span>
          <IconTile
            v-else
            :icon="typeIcon(row)"
            :color="tileColorOf(row.session.program.color)"
          />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[15px] font-medium text-ink">{{ nameOf(row) }}</span>
            <span class="block truncate text-[13px] text-ink-3">{{ facts(row) }}</span>
          </span>
          <span class="shrink-0">
            <StatePill v-bind="pill(row)" />
          </span>
        </span>
      </template>

      <template #empty>
        <EmptyState
          compact
          icon="i-lucide-party-popper"
          :title="search || typeFilter ? 'Nothing matches' : when === 'coming' ? 'No events coming' : 'No past events'"
          description="A team building or a birthday party: who orders it, how many, the price, the advance."
        >
          <UButton
            v-if="can('member') && when === 'coming' && !search && !typeFilter"
            label="New Event"
            color="neutral"
            variant="outline"
            @click="formOpen = true"
          />
        </EmptyState>
      </template>

      <template #foot>
        <UIcon
          name="i-lucide-info"
          class="size-3.5"
        />
        Cancelled events stay in the list, greyed; the figures above leave them out.
      </template>
    </DataTable>

    <StudioEventForm
      v-model:open="formOpen"
      pay-now
      @saved="saved"
    />
  </AppPage>
</template>
