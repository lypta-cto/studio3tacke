<script setup lang="ts">
import type { SessionDetail } from '~/composables/useStudio'

/**
 * The "+" on a session in a list (the calendar's month and list): the
 * session's details are read, then **Add person** opens with it chosen
 * (`StudioWalkIn`) — the same sheet as the session page's. On a course class
 * the sheet itself asks what they come for (this class, a course block, a
 * make-up).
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

const open = ref(false)

async function start(id: string) {
  if (busy.value) {
    return
  }
  busy.value = id
  try {
    session.value = await api.session(id)
    open.value = true
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not open the session'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    busy.value = null
  }
}

const onSession = computed(() => session.value?.bookings.filter(b => b.status !== 'cancelled').map(b => b.client_id) ?? [])

defineExpose({ start, busy })
</script>

<template>
  <StudioWalkIn
    v-model:open="open"
    :session="session"
    :exclude="onSession"
    @saved="emit('booked')"
  />
</template>
