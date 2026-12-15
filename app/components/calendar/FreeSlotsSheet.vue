<script setup lang="ts">
import type { ProgramKind } from '~/composables/useStudio'
import type { FreeSlots } from '~/composables/useSchedule'

/**
 * "Copy free slots as a message" (v2-spec §5): the coming week's or the
 * month's sessions that still have places, as plain Serbian text for the
 * group chat or Instagram — "Sreda 17.12. 18–20h — radionica, 3 slobodna
 * mesta". The API writes it (`/studio/calendar/free-slots`); she can touch
 * it up here before copying.
 */
const props = defineProps<{
  /** The month on screen ("2027-01") */
  month: string
  /** Workshops, courses, or both (null) */
  kind?: ProgramKind | null
}>()

const open = defineModel<boolean>('open', { default: false })

const api = useSchedule()
const toast = useToast()

type Span = 'week' | 'two' | 'month'
const span = ref<Span>('week')
const result = ref<FreeSlots | null>(null)
const text = ref('')
const loading = ref(false)

const spans = computed(() => [
  { value: 'week' as Span, label: 'Next 7 days' },
  { value: 'two' as Span, label: 'Next 14 days' },
  { value: 'month' as Span, label: monthLabel(props.month).split(' ')[0]! }
])

async function load() {
  loading.value = true
  const today = todayIso()
  const query = span.value === 'month'
    ? { month: props.month }
    : { from: today, to: addDays(today, span.value === 'week' ? 6 : 13) }
  try {
    result.value = await api.freeSlots({ ...query, ...(props.kind ? { kind: props.kind } : {}) })
    text.value = result.value.text
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not read the free places'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

// A month ahead on screen: its free places are what is wanted, not this week's
watch(open, (isOpen) => {
  if (isOpen && props.month > todayIso().slice(0, 7) && span.value !== 'month') {
    span.value = 'month'
  }
})

watch([open, span, () => props.kind, () => props.month], ([isOpen]) => {
  if (isOpen) {
    load()
  }
})

async function copy() {
  if (!text.value.trim()) {
    return
  }
  const ok = await copyText(text.value.trim())
  toast.add(ok
    ? { title: 'Copied', description: 'Paste it into the group chat or a story.', icon: 'i-lucide-clipboard-check', color: 'success' }
    : { title: 'Could not copy', description: 'Select the text and copy it by hand.', icon: 'i-lucide-circle-alert', color: 'error' })
  if (ok) {
    open.value = false
  }
}
</script>

<template>
  <AppSheet
    v-model:open="open"
    title="Free Places"
    :description="result ? `${shortDate(result.start)} – ${shortDate(result.end)} · ${kind === 'workshop' ? 'workshops' : kind === 'course' ? 'courses' : 'workshops and courses'}` : undefined"
    done-label="Copy"
    :done-disabled="!text.trim() || loading"
    @done="copy"
  >
    <div class="flex flex-col gap-4">
      <SegmentedControl
        v-model="span"
        :items="spans"
        label="Which days"
      />
      <ListSection
        :footer="result && result.count
          ? `${result.count} ${result.count === 1 ? 'session' : 'sessions'} with free places, still ahead. Edit before copying if you like.`
          : 'Sessions ahead that have a max and free places.'"
      >
        <div
          v-if="loading && !result"
          class="p-4"
        >
          <SkeletonRows :rows="3" />
        </div>
        <EmptyState
          v-else-if="result && !result.count"
          compact
          icon="i-lucide-calendar-check"
          title="Nothing free"
          description="Every session ahead in this range is full — or none has a max."
        />
        <FieldRow
          v-else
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
