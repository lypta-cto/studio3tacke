<script setup lang="ts">
import type { Booking, StudioSession } from '~/composables/useStudio'

/**
 * "Copy payment instructions" for a pending booking (v2-spec, Booking and
 * confirmation): the text from Settings with the booking's figures filled
 * in — the amount still due (else the total), the guest's name, the
 * session ("Sreda 17.12. u 18h"). Shown to check or touch up, then copied
 * for Instagram or WhatsApp. Without instructions in Settings it says
 * where to write them.
 */
const props = defineProps<{
  booking: Booking | null
  session: Pick<StudioSession, 'starts_at' | 'title' | 'program'> | null
}>()

const open = defineModel<boolean>('open', { default: false })

const api = useSchedule()
const toast = useToast()
const { can } = useAuth()

const instructions = useState<string | null | undefined>('s3t-payment-instructions', () => undefined)
const text = ref('')
const loading = ref(false)

const amount = computed(() => {
  const b = props.booking
  if (!b) {
    return null
  }
  return b.payment.due ?? b.total
})

function fill() {
  const b = props.booking
  if (!b || !instructions.value) {
    text.value = ''
    return
  }
  text.value = paymentMessage(instructions.value, {
    amount: amount.value,
    currency: b.currency,
    name: b.client_name.split(' ')[0] ?? b.client_name,
    session: props.session ? sessionForMessage(props.session.starts_at) : ''
  })
}

watch(open, async (isOpen) => {
  if (!isOpen) {
    return
  }
  // Read every time: she may have just written them in Settings
  loading.value = true
  try {
    instructions.value = (await api.settings()).payment_instructions
  } catch {
    // Shown as "no instructions yet"
  } finally {
    loading.value = false
  }
  fill()
})

async function copy() {
  const ok = await copyText(text.value.trim())
  toast.add(ok
    ? { title: 'Copied', description: 'Paste it into the message to the guest.', icon: 'i-lucide-clipboard-check', color: 'success' }
    : { title: 'Could not copy', description: 'Select the text and copy it by hand.', icon: 'i-lucide-circle-alert', color: 'error' })
  if (ok) {
    open.value = false
  }
}
</script>

<template>
  <AppSheet
    v-model:open="open"
    title="Payment Instructions"
    :description="booking ? `${booking.client_name}${amount !== null ? ` · ${formatMoney(amount, booking.currency)}` : ''}` : undefined"
    done-label="Copy"
    :done-disabled="!text.trim() || loading"
    @done="copy"
  >
    <div class="flex flex-col gap-4">
      <div
        v-if="loading"
        class="rounded-card bg-panel p-4 shadow-card"
      >
        <SkeletonRows :rows="3" />
      </div>
      <ListSection
        v-else-if="!instructions"
        footer="Write the account number, the reference and what to say once; every pending booking can copy them."
      >
        <ListRow
          :title="can('admin') ? 'Write Them in Settings' : 'Not written yet'"
          :subtitle="can('admin') ? 'Settings → Payment instructions' : 'An admin writes them in Settings'"
          icon="i-lucide-settings"
          icon-color="gray"
          :to="can('admin') ? '/settings' : undefined"
        />
      </ListSection>
      <ListSection
        v-else
        footer="From Settings, with the amount due, the first name and the session filled in. Change anything before copying."
      >
        <FieldRow
          label="Message"
          stacked
        >
          <UTextarea
            v-model="text"
            variant="none"
            :rows="6"
            autoresize
            class="w-full"
            :ui="{ base: 'px-0 text-[14px] leading-6' }"
            aria-label="The message"
          />
        </FieldRow>
      </ListSection>
    </div>
  </AppSheet>
</template>
