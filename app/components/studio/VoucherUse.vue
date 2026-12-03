<script setup lang="ts">
import type { Booking, Enrollment, SessionDetail, StudioSession } from '~/composables/useStudio'
import type { Voucher } from '~/composables/useSales'

/**
 * Use a voucher from the voucher's side: the person who got it comes to a
 * workshop. Pick the session, then their booking — or book them on it with
 * the voucher in one step. A course voucher goes on a course block instead.
 * No new money: the voucher pays.
 */
const props = defineProps<{ voucher: Voucher | null }>()

const emit = defineEmits<{ saved: [] }>()

const open = defineModel<boolean>('open', { default: false })

const studio = useStudio()
const sales = useSales()
const toast = useToast()

const isCourse = computed(() => props.voucher?.program_kind === 'course')

const sessions = ref<StudioSession[]>([])
const blocks = ref<Enrollment[]>([])
const detail = ref<SessionDetail | null>(null)
const loading = ref(false)
const saving = ref(false)

watch(open, async (isOpen) => {
  if (!isOpen || !props.voucher) {
    return
  }
  detail.value = null
  loading.value = true
  try {
    if (isCourse.value) {
      blocks.value = (await studio.enrollments({ status: 'active', ...(props.voucher.program_id ? { program_id: props.voucher.program_id } : {}) })).map(r => r.enrollment)
    } else {
      const today = todayIso()
      const list = await studio.sessions({ from: addDays(today, -30), to: addDays(today, 120), kind: props.voucher.program_kind ?? 'workshop' })
      sessions.value = list
        .filter(s => s.starts_at && s.status !== 'cancelled' && (!props.voucher?.program_id || s.program_id === props.voucher.program_id))
        .sort((a, b) => Math.abs(Date.parse(a.starts_at!) - Date.now()) - Math.abs(Date.parse(b.starts_at!) - Date.now()))
    }
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the list'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
})

async function pickSession(session: StudioSession) {
  loading.value = true
  try {
    detail.value = await studio.session(session.id)
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the session'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

const bookings = computed(() => (detail.value?.bookings ?? []).filter(b => b.status !== 'cancelled'))
const recipient = computed(() => props.voucher?.recipient_name ?? props.voucher?.buyer_name ?? '')

async function done(warning?: string | null) {
  toast.add({
    title: `${props.voucher?.code} used`,
    description: warning ?? 'The voucher pays — no new money.',
    color: warning ? 'warning' : 'success',
    icon: 'i-lucide-gift'
  })
  emit('saved')
  open.value = false
}

async function redeemOn(target: { booking_id: string } | { enrollment_id: string }) {
  if (!props.voucher || saving.value) {
    return
  }
  saving.value = true
  try {
    const result = await sales.redeem(props.voucher.id, target)
    await done(result.warning)
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not use the voucher'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}

/** Books the person the voucher is for on the chosen session, paid by it */
async function bookHere() {
  const v = props.voucher
  if (!v || !detail.value || saving.value) {
    return
  }
  saving.value = true
  try {
    const who = v.recipient_id ? { client_id: v.recipient_id } : v.recipient_name ? { name: v.recipient_name } : { client_id: v.buyer_id }
    const result = await studio.book(detail.value.id, { ...who, adults: 1, voucher_ids: [v.id] })
    await done(result.warning)
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not book'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}

function bookingSubtitle(b: Booking) {
  return [seatsLabel(b.adults, b.children), b.payment ? paymentPill(b.payment, b.currency, b.marked_paid).label : null].filter(Boolean).join(' · ')
}
</script>

<template>
  <AppSheet
    v-model:open="open"
    :title="detail ? sessionName(detail) : 'Use Voucher'"
    :description="detail ? sessionWhen(detail.starts_at) : voucher ? `${voucher.code} · ${formatMoney(voucher.value, voucher.currency)}` : undefined"
  >
    <div class="flex flex-col gap-6">
      <div
        v-if="loading"
        class="flex flex-col gap-2"
      >
        <USkeleton class="h-11 w-full rounded-section" />
        <USkeleton class="h-11 w-full rounded-section" />
      </div>

      <!-- Course: pick the block -->
      <template v-else-if="isCourse">
        <EmptyState
          v-if="!blocks.length"
          icon="i-lucide-graduation-cap"
          title="No active course block"
          description="Start the block first, then use the voucher on it."
        />
        <ListSection
          v-else
          header="Course block"
        >
          <ListRow
            v-for="b in blocks"
            :key="b.id"
            :title="b.client.name"
            :subtitle="`${b.program.name} · ${b.payment ? paymentPill(b.payment, b.currency).label : ''}`"
            :disabled="saving"
            @click="redeemOn({ enrollment_id: b.id })"
          />
        </ListSection>
      </template>

      <!-- Workshop: session, then booking -->
      <template v-else-if="!detail">
        <EmptyState
          v-if="!sessions.length"
          icon="i-lucide-calendar-days"
          title="No session to use it on"
          description="Add a session in Studio first."
        />
        <ListSection
          v-else
          header="Which session"
        >
          <ListRow
            v-for="s in sessions"
            :key="s.id"
            :title="sessionName(s)"
            :subtitle="`${sessionWhen(s.starts_at)} · ${fillLabel(s)}`"
            @click="pickSession(s)"
          />
        </ListSection>
      </template>

      <template v-else>
        <ListSection>
          <ListRow
            :title="`Book ${recipient} Here`"
            subtitle="One seat, paid by the voucher"
            icon="i-lucide-user-plus"
            tint
            :disabled="saving"
            @click="bookHere"
          />
        </ListSection>
        <ListSection
          v-if="bookings.length"
          header="Or on a booking already there"
        >
          <ListRow
            v-for="b in bookings"
            :key="b.id"
            :title="b.client_name"
            :subtitle="bookingSubtitle(b)"
            :disabled="saving"
            @click="redeemOn({ booking_id: b.id })"
          />
        </ListSection>
        <ListSection>
          <ListRow
            title="Another Session"
            icon="i-lucide-chevron-left"
            tint
            :chevron="false"
            @click="detail = null"
          />
        </ListSection>
      </template>
    </div>
  </AppSheet>
</template>
