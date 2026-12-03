<script setup lang="ts">
import type { StudioEvent } from '~/composables/useStudio'

/**
 * One event: the kind, the day, who ordered it, how many people, who runs
 * it; and its money — what was agreed, the advances, what is still due, the
 * costs spent on it (clay from the advance, lunch for the team) and the
 * result. "Add Cost" writes an expense pointing at the event.
 */
const route = useRoute()
const api = useStudio()
const { can } = useAuth()
const toast = useToast()

const id = computed(() => String(route.params.id))
const event = ref<StudioEvent | null>(null)
const loading = ref(true)
const missing = ref(false)

async function load() {
  try {
    event.value = await api.event(id.value)
  } catch (error) {
    if ((error as { response?: { status?: number } })?.response?.status === 404) {
      missing.value = true
    } else {
      toast.add({ title: apiErrorMessage(error, 'Could not load the event'), color: 'error', icon: 'i-lucide-circle-alert' })
    }
  } finally {
    loading.value = false
  }
}

onMounted(load)

const writable = computed(() => can('member'))
const currency = computed(() => event.value?.session.program.currency ?? 'RSD')
const s = computed(() => event.value?.session ?? null)
const booking = computed(() => event.value?.booking ?? null)

const payOpen = ref(false)
const costOpen = ref(false)
const refundOpen = ref(false)
</script>

<template>
  <AppPage
    :title="s ? sessionName(s) : 'Event'"
    :description="s ? `${eventTypeLabel(event?.event_type)} · ${sessionWhen(s.starts_at)}` : undefined"
    back="Events"
    back-to="/studio/events"
  >
    <EmptyState
      v-if="missing"
      icon="i-lucide-party-popper"
      title="No such event"
    />
    <div
      v-else-if="loading && !event"
      class="flex flex-col gap-3"
    >
      <USkeleton class="h-32 w-full rounded-section" />
    </div>

    <template v-else-if="event && s">
      <!-- The result first: what it earned -->
      <ListSection
        header="Result"
        divided
        footer="Paid (advances, less refunds) minus the costs spent on it."
      >
        <div
          v-for="m in event.money.length ? event.money : [{ currency, income: 0, costs: 0, result: 0 }]"
          :key="m.currency"
          class="grid grid-cols-3 gap-2 px-4 py-3"
        >
          <div class="min-w-0">
            <p class="text-footnote text-muted">
              Paid
            </p>
            <p class="truncate text-callout font-semibold tabular-nums text-money-in sm:text-headline">
              {{ formatNumber(m.income) }}
            </p>
          </div>
          <div class="min-w-0">
            <p class="text-footnote text-muted">
              Costs
            </p>
            <p class="truncate text-callout font-semibold tabular-nums text-money-out sm:text-headline">
              {{ formatNumber(m.costs) }}
            </p>
          </div>
          <div class="min-w-0">
            <p class="text-footnote text-muted">
              Result
            </p>
            <p
              class="truncate text-callout font-semibold tabular-nums sm:text-headline"
              :class="m.result < 0 ? 'text-money-out' : 'text-highlighted'"
            >
              {{ formatSigned(m.result) }} <span class="text-caption-1 font-normal text-muted">{{ m.currency }}</span>
            </p>
          </div>
        </div>
      </ListSection>

      <!-- The facts -->
      <ListSection>
        <ListRow
          v-if="booking"
          title="Ordered by"
          :value="booking.client_name"
          :to="`/studio/clients/${booking.client_id}`"
        />
        <ListRow
          v-if="booking"
          title="People"
          :value="seatsLabel(booking.adults, booking.children)"
        />
        <ListRow
          title="Who runs it"
          :value="teamLabel(s) || '—'"
          :to="`/studio/sessions/${s.id}`"
        />
        <ListRow
          title="Open Session"
          subtitle="Who came, edit the day and time"
          icon="i-lucide-calendar-days"
          icon-color="red"
          :to="`/studio/sessions/${s.id}`"
        />
      </ListSection>

      <!-- Agreed, advances, due -->
      <ListSection header="Advances">
        <template
          v-if="event.payment"
          #actions
        >
          <span class="w-24">
            <StatePill v-bind="paymentPill(event.payment, currency)" />
          </span>
        </template>
        <ListRow
          title="Agreed"
          :value="event.agreed === null ? 'Not set' : formatMoney(event.agreed, currency)"
          numeric
          :to="booking ? `/studio/bookings/${booking.id}` : undefined"
        />
        <MoneyEntryRows
          :entries="event.advances"
          empty="No advance yet."
        />
        <ListRow
          v-if="event.payment && event.payment.due !== null && event.payment.due > 0"
          title="Still due"
          :value="formatMoney(event.payment.due, currency)"
          numeric
        />
        <ListRow
          v-if="writable && booking && event.payment?.status !== 'paid'"
          :title="event.advances.length ? 'Take the Rest' : 'Take an Advance'"
          icon="i-lucide-banknote"
          tint
          @click="payOpen = true"
        />
        <ListRow
          v-if="writable && booking && event.payment && event.payment.paid > 0"
          title="Refund"
          icon="i-lucide-undo-2"
          tint
          @click="refundOpen = true"
        />
      </ListSection>

      <!-- Costs -->
      <ListSection
        header="Costs"
        footer="Expenses spent on this event — materials, lunch for the team."
      >
        <MoneyEntryRows
          :entries="event.costs"
          empty="No costs yet."
        />
        <ListRow
          v-if="writable"
          title="Add Cost"
          icon="i-lucide-plus"
          tint
          @click="costOpen = true"
        />
      </ListSection>
    </template>

    <StudioPayForm
      v-model:open="payOpen"
      :target="booking ? { booking_id: booking.id } : null"
      :description="s ? sessionName(s) : undefined"
      :due="event?.payment?.due"
      :currency="currency"
      @saved="load"
    />
    <StudioRefundForm
      v-model:open="refundOpen"
      :target="booking ? { booking_id: booking.id } : null"
      :paid="event?.payment?.paid ?? 0"
      :currency="currency"
      @saved="load"
    />
    <MoneyLineForm
      v-model:open="costOpen"
      kind="expense"
      lock-kind
      :session-id="s?.id"
      :description="s ? `A cost of ${sessionName(s)}` : undefined"
      @added="load"
    />
  </AppPage>
</template>
