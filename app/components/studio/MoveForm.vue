<script setup lang="ts">
import type { Booking, BookingResult, StudioSession } from '~/composables/useStudio'

/**
 * Move a booking to another session — "Marija and a friend paid in
 * October, moved to November". The money stays in the month it was paid;
 * the booking keeps "moved from 12 Oct" in its history. Offers the coming
 * sessions of the same kind (a course class: of the same course, or a
 * workshop as a make-up; a workshop guest on a course: courses and workshops).
 */
const props = defineProps<{
  booking: Booking | null
  /** The session it is on now */
  session: Pick<StudioSession, 'id' | 'program_id' | 'program' | 'starts_at'> | null
}>()

const emit = defineEmits<{ saved: [BookingResult] }>()

const open = defineModel<boolean>('open', { default: false })

const api = useStudio()
const toast = useToast()

const sessions = ref<StudioSession[]>([])
const loading = ref(false)
const target = ref<string | null>(null)
const note = ref('')

watch(open, async (isOpen) => {
  if (!isOpen || !props.session) {
    return
  }
  target.value = null
  note.value = ''
  loading.value = true
  try {
    const course = !!props.booking?.enrollment_id
    const range = { from: addDays(todayIso(), -7), to: addDays(todayIso(), 180) }
    // v2, mixed slots: a course class (or a workshop guest on a course) may also go to a workshop
    const mixed = course || !!props.booking?.program_id
    const [own, workshops] = await Promise.all([
      api.sessions({ ...range, ...(course ? { program_id: props.session.program_id } : { kind: props.session.program.kind }) }),
      mixed && props.session.program.kind !== 'workshop' ? api.sessions({ ...range, kind: 'workshop' }) : Promise.resolve([] as StudioSession[])
    ])
    sessions.value = [...own, ...workshops]
      .filter(s => s.id !== props.session!.id && s.status !== 'cancelled')
      .sort((x, y) => (x.starts_at ?? '').localeCompare(y.starts_at ?? ''))
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the sessions'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
})

/** By month, as a calendar list reads */
const months = computed(() => {
  const groups: { month: string, sessions: StudioSession[] }[] = []
  for (const s of sessions.value) {
    const month = dayOfIso(s.starts_at).slice(0, 7)
    const last = groups.at(-1)
    if (last?.month === month) {
      last.sessions.push(s)
    } else {
      groups.push({ month, sessions: [s] })
    }
  }
  return groups
})

const saving = ref(false)

async function save() {
  if (!props.booking || !target.value || saving.value) {
    return
  }
  saving.value = true
  try {
    const result = await api.move(props.booking.id, { session_id: target.value, note: note.value.trim() || null })
    if (result.warning) {
      toast.add({ title: result.warning, color: 'warning', icon: 'i-lucide-users' })
    }
    emit('saved', result)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not move the booking'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FormSlideover
    v-model:open="open"
    title="Move Booking"
    :description="booking ? `${booking.client_name} · ${seatsLabel(booking.adults, booking.children)}` : undefined"
    submit-label="Move"
    :loading="saving"
    :disabled="!target"
    @submit="save"
  >
    <p class="-mb-2 px-4 text-footnote text-ink-2">
      The money stays in the month it was paid. From {{ session ? sessionWhen(session.starts_at) : '' }}.
    </p>

    <ListSection v-if="loading">
      <div class="p-4">
        <USkeleton class="h-4 w-2/3" />
      </div>
    </ListSection>
    <ListSection v-else-if="!sessions.length">
      <EmptyState
        compact
        icon="i-lucide-calendar-x"
        title="No other session to move to"
        description="Add one on Sessions first."
      />
    </ListSection>

    <ListSection
      v-for="group in months"
      :key="group.month"
      :header="monthLabel(group.month)"
    >
      <ListRow
        v-for="s in group.sessions"
        :key="s.id"
        :title="sessionName(s)"
        :subtitle="`${sessionWhen(s.starts_at)} · ${fillLabel(s)}${s.effective_capacity ? ' places' : ' booked'}`"
        :selected="target === s.id"
        @click="target = s.id"
      >
        <template #leading>
          <span
            class="h-8 w-1 shrink-0 rounded-full"
            :class="programColor(s.program.color).dot"
            aria-hidden="true"
          />
        </template>
      </ListRow>
    </ListSection>

    <ListSection v-if="sessions.length">
      <FieldRow
        label="Note"
        stacked
      >
        <UTextarea
          v-model="note"
          variant="none"
          :rows="1"
          autoresize
          placeholder="Why it moved (optional)"
          class="w-full"
          :ui="{ base: 'px-0' }"
        />
      </FieldRow>
    </ListSection>
  </FormSlideover>
</template>
