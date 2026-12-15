<script setup lang="ts">
import type { SessionDetail } from '~/composables/useStudio'

/**
 * "+ Book" on a session from a list (the calendar, the sessions list): the
 * session's details are read, then the existing booking flow opens with it
 * chosen — the walk-in sheet (`StudioWalkIn`), as the session page's "Add
 * Person" does. A course session asks first: a new block from this class,
 * a workshop guest on a free seat, or a make-up class.
 *
 *   <CalendarBookFlow ref="book" @booked="reload" />
 *   book.value?.start(session.id)
 */
const emit = defineEmits<{ booked: [] }>()

const api = useStudio()
const toast = useToast()

const session = ref<SessionDetail | null>(null)
/** The session being read, for a spinner on its "+" */
const busy = ref<string | null>(null)

const walkInOpen = ref(false)
const guestOpen = ref(false)
const makeupOpen = ref(false)
const chooseOpen = ref(false)

async function start(id: string) {
  if (busy.value) {
    return
  }
  busy.value = id
  try {
    session.value = await api.session(id)
    if (session.value.program.kind === 'course') {
      chooseOpen.value = true
    } else {
      walkInOpen.value = true
    }
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not open the session'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    busy.value = null
  }
}

const booked = computed(() => session.value?.bookings.filter(b => b.status !== 'cancelled').map(b => b.client_id) ?? [])

const choices = computed(() => [
  { label: 'New Course Block', hint: 'starts with this class', icon: 'i-lucide-layers', color: 'teal' as const, onSelect: () => { walkInOpen.value = true } },
  { label: 'Workshop Guest', hint: 'a free seat', icon: 'i-lucide-hand', color: 'orange' as const, onSelect: () => { guestOpen.value = true } },
  { label: 'Make-up Class', hint: 'a course member', icon: 'i-lucide-calendar-sync', color: 'blue' as const, onSelect: () => { makeupOpen.value = true } }
])

function done() {
  emit('booked')
}

defineExpose({ start, busy })
</script>

<template>
  <ActionSheet
    v-model:open="chooseOpen"
    :title="session ? `${sessionName(session)} · ${sessionWhen(session.starts_at)}` : 'Book'"
    :actions="choices"
  />
  <StudioWalkIn
    v-model:open="walkInOpen"
    title="Book"
    :session="session"
    :exclude="session?.program.kind === 'course' ? [] : booked"
    @saved="done"
  />
  <StudioBookingForm
    v-model:open="guestOpen"
    :session="session"
    :exclude="booked"
    as-workshop
    @saved="done"
  />
  <ScheduleMakeupSheet
    v-model:open="makeupOpen"
    :session="session"
    :exclude="booked"
    @saved="done"
  />
</template>
