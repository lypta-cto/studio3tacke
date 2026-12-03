<script setup lang="ts">
import type { Booking, BookingResult, BookingStatus } from '~/composables/useStudio'

/**
 * One person on one session: what they pay (a friend's discount, a
 * birthday's own price), a note, and taking them off the roster — for a
 * mistake; someone who cancelled is a status, and stays in their history.
 */
const props = defineProps<{
  booking: Booking | null
}>()

const emit = defineEmits<{
  saved: [BookingResult]
  removed: [Booking]
}>()

const open = defineModel<boolean>('open', { default: false })

const api = useStudio()
const { confirm } = useConfirm()
const toast = useToast()

const form = reactive({
  status: 'booked' as BookingStatus,
  price: '',
  note: ''
})

watch(() => [open.value, props.booking] as const, ([isOpen, booking]) => {
  if (isOpen && booking) {
    Object.assign(form, { status: booking.status, price: numberInput(booking.price), note: booking.note ?? '' })
  }
}, { immediate: true })

// A payment that became a Money line fixes the price until it is unmarked
const locked = computed(() => !!props.booking?.paid && !!props.booking.money_entry_id)

const problem = computed(() => {
  const price = parseAmount(form.price)
  return form.price.trim() && (price === null || price < 0) ? 'The price is a number' : null
})

const saving = ref(false)

async function save() {
  const booking = props.booking
  if (!booking || problem.value) {
    return
  }
  saving.value = true
  try {
    emit('saved', await api.updateBooking(booking.id, {
      status: form.status,
      ...(locked.value ? {} : { price: form.price.trim() ? parseAmount(form.price) : null }),
      note: form.note.trim() || null
    }))
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}

async function remove() {
  const booking = props.booking
  if (!booking) {
    return
  }
  const ok = await confirm({
    title: `Take ${booking.participant_name} off this session?`,
    description: 'For a mistake. If they cancelled, mark them Cancelled instead — it stays in their history.',
    confirmLabel: 'Take off',
    color: 'error',
    icon: 'i-lucide-user-minus'
  })
  if (!ok) {
    return
  }
  try {
    await api.removeBooking(booking.id)
    emit('removed', booking)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not take them off'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}
</script>

<template>
  <FormSlideover
    v-model:open="open"
    :title="booking?.participant_name ?? 'Booking'"
    :loading="saving"
    :disabled="!!problem"
    @submit="save"
  >
    <UFormField label="Status">
      <div class="grid grid-cols-2 gap-0.5 rounded-lg bg-elevated/70 p-0.5 sm:grid-cols-4">
        <button
          v-for="(meta, value) in BOOKING_STATUSES"
          :key="value"
          type="button"
          class="flex h-7 items-center justify-center gap-1 rounded-md text-xs font-medium transition-colors"
          :class="form.status === value ? 'bg-default text-highlighted shadow-sm' : 'text-muted hover:text-default'"
          @click="form.status = value"
        >
          <UIcon
            :name="meta.icon"
            class="size-3.5"
          />
          {{ meta.label }}
        </button>
      </div>
    </UFormField>

    <UFormField
      label="Price"
      :help="locked ? 'Paid, with a line in Money — unmark paid to change it.' : 'What this person pays for this session.'"
    >
      <UInput
        v-model="form.price"
        inputmode="decimal"
        :disabled="locked"
        class="w-full"
        :ui="{ base: 'text-right tabular-nums', trailing: 'pointer-events-none' }"
      >
        <template #trailing>
          <span class="text-xs text-dimmed">{{ booking?.currency }}</span>
        </template>
      </UInput>
    </UFormField>

    <UFormField label="Note">
      <UTextarea
        v-model="form.note"
        :rows="2"
        autoresize
        class="w-full"
        placeholder="Paid with a voucher, brings a friend…"
      />
    </UFormField>

    <template #footer>
      <div class="flex w-full items-center gap-2">
        <UButton
          color="error"
          variant="ghost"
          icon="i-lucide-user-minus"
          label="Take off"
          :disabled="saving"
          @click="remove"
        />
        <span class="ml-auto" />
        <UButton
          label="Cancel"
          color="neutral"
          variant="outline"
          :disabled="saving"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="form-slideover"
          label="Save"
          :loading="saving"
          :disabled="!!problem"
        />
      </div>
    </template>
  </FormSlideover>
</template>
