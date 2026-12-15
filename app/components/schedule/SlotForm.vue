<script setup lang="ts">
import type { Program } from '~/composables/useStudio'
import type { ScheduleSlot, SessionsTouched, SlotDeleted, SlotPayload } from '~/composables/useSchedule'

/**
 * One slot of the weekly schedule (v2-spec §4): the day, a label ("Subota
 * 1"), the times, what runs (a workshop type or a course), min and max
 * people, the adult and child price (empty: the program's), who works it,
 * and whether it is on. **Only the day is needed** — Milica may not know
 * the rest yet; a slot without a program or a start time is skipped when
 * sessions are generated, and says why.
 *
 * Saving carries what changed to the sessions ahead made from it (the time
 * on each one's own day, program, min, max, prices, team — one changed by
 * hand keeps its own); switching it off or deleting it removes the ones
 * nobody booked. The page toasts the counts.
 */
const props = defineProps<{
  /** The slot to change; null: a new one */
  editing: ScheduleSlot | null
  /** A new slot on this day */
  weekday?: number
  programs: Program[]
}>()

const emit = defineEmits<{
  /** The slot, and what the change did to its sessions ahead (null: a new slot) */
  saved: [ScheduleSlot, SessionsTouched | null]
  removed: [ScheduleSlot, SlotDeleted]
}>()

const open = defineModel<boolean>('open', { default: false })

const api = useSchedule()
const { confirm } = useConfirm()
const toast = useToast()

const NONE = '__none'

const form = reactive({
  weekday: 2,
  label: '',
  start_time: '',
  end_time: '',
  program_id: NONE as string,
  min_people: null as number | null,
  max_people: null as number | null,
  adult_price: '',
  child_price: '',
  team_ids: [] as string[],
  active: true
})

watch(() => [open.value, props.editing] as const, ([isOpen, slot]) => {
  if (!isOpen) {
    return
  }
  Object.assign(form, slot
    ? {
        weekday: slot.weekday,
        label: slot.label ?? '',
        start_time: slot.start_time ?? '',
        end_time: slot.end_time ?? '',
        program_id: slot.program_id ?? NONE,
        min_people: slot.min_people,
        max_people: slot.max_people,
        adult_price: numberInput(slot.adult_price),
        child_price: numberInput(slot.child_price),
        team_ids: [...slot.team_ids],
        active: slot.active
      }
    : {
        weekday: props.weekday ?? 2,
        label: '',
        start_time: '',
        end_time: '',
        program_id: NONE,
        min_people: 2,
        max_people: null,
        adult_price: '',
        child_price: '',
        team_ids: [],
        active: true
      })
}, { immediate: true })

const program = computed(() => props.programs.find(p => p.id === form.program_id) ?? null)

const programItems = computed(() => [
  { label: 'Not set yet', value: NONE, icon: 'i-lucide-circle-dashed' },
  ...props.programs
    .filter(p => (p.kind === 'workshop' || p.kind === 'course') && (!p.archived || p.id === props.editing?.program_id))
    .sort((a, b) => a.kind.localeCompare(b.kind) || a.sort_order - b.sort_order || a.name.localeCompare(b.name))
    .map(p => ({
      label: `${p.name}${p.archived ? ' (archived)' : ''}`,
      value: p.id,
      icon: programKindIcon(p.kind)
    }))
])

// A label suggested from the day, until she types her own
const labelPlaceholder = computed(() => ['Ponedeljak', 'Utorak', 'Sreda', 'Četvrtak', 'Petak', 'Subota', 'Nedelja'][form.weekday] ?? 'Label')

// The end follows the program's length when only the start is set
watch(() => form.start_time, (start, before) => {
  if (!start || !/^\d{2}:\d{2}$/.test(start)) {
    return
  }
  const length = program.value?.duration_minutes ?? 120
  const shifted = (time: string) => {
    const [h, m] = time.split(':').map(Number) as [number, number]
    const total = h * 60 + m + length
    return total < 24 * 60 ? `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}` : ''
  }
  if (!form.end_time || (before && form.end_time === shifted(before))) {
    form.end_time = shifted(start)
  }
})

const problem = computed(() => {
  if (form.end_time && !form.start_time) {
    return 'An end needs a start'
  }
  if (form.start_time && form.end_time && form.end_time <= form.start_time) {
    return 'It ends after it starts'
  }
  if (form.min_people !== null && form.max_people !== null && form.min_people > form.max_people) {
    return 'Min is at most max'
  }
  const adult = parseAmount(form.adult_price)
  if (form.adult_price.trim() && (adult === null || adult < 0)) {
    return 'The adult price is a number'
  }
  const child = parseAmount(form.child_price)
  if (form.child_price.trim() && (child === null || child < 0)) {
    return 'The child price is a number'
  }
  return null
})

const saving = ref(false)

async function save() {
  if (problem.value || saving.value) {
    return
  }
  saving.value = true
  const body: SlotPayload = {
    weekday: form.weekday,
    label: form.label.trim() || null,
    start_time: form.start_time || null,
    end_time: form.end_time || null,
    program_id: form.program_id === NONE ? null : form.program_id,
    min_people: form.min_people,
    max_people: form.max_people,
    adult_price: form.adult_price.trim() ? parseAmount(form.adult_price) : null,
    child_price: form.child_price.trim() ? parseAmount(form.child_price) : null,
    team_ids: form.team_ids,
    active: form.active
  }
  try {
    if (props.editing) {
      const result = await api.updateSlot(props.editing.id, body)
      emit('saved', result, result)
    } else {
      emit('saved', await api.addSlot(body), null)
    }
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save the slot'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}

async function remove() {
  const slot = props.editing
  if (!slot) {
    return
  }
  const ok = await confirm({
    title: `Delete ${slot.label ?? weekdayName(slot.weekday)}?`,
    description: slot.upcoming_sessions
      ? `Its ${slot.upcoming_sessions} upcoming ${slot.upcoming_sessions === 1 ? 'session goes' : 'sessions go'} with it, except any with bookings. Past sessions stay. To stop it for a while, switch it off instead.`
      : 'Past sessions made from it stay. To stop it for a while, switch it off instead.',
    confirmLabel: 'Delete',
    color: 'error',
    icon: 'i-lucide-trash-2'
  })
  if (!ok) {
    return
  }
  try {
    emit('removed', slot, await api.removeSlot(slot.id))
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not delete the slot'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

const programPrice = computed(() => {
  const p = program.value
  if (!p || p.price === null) {
    return null
  }
  return p.kind === 'course' ? `${formatMoney(p.price, p.currency)} a block` : formatMoney(p.price, p.currency)
})
</script>

<template>
  <FormSlideover
    v-model:open="open"
    :title="editing ? 'Edit Slot' : 'New Slot'"
    :description="editing ? undefined : 'Only the day is needed — fill in the rest when you know it'"
    :submit-label="editing ? 'Save' : 'Add'"
    :loading="saving"
    :disabled="!!problem"
    :delete-label="editing ? 'Delete Slot' : undefined"
    @submit="save"
    @delete="remove"
  >
    <!-- The day: seven round chips -->
    <ListSection
      header="Day"
      padded
    >
      <div
        class="grid grid-cols-7 gap-1.5"
        role="radiogroup"
        aria-label="Day of the week"
      >
        <button
          v-for="day in WEEKDAYS"
          :key="day.value"
          type="button"
          role="radio"
          :aria-checked="form.weekday === day.value"
          :aria-label="day.label"
          class="flex h-10 items-center justify-center rounded-full text-[13px] font-medium transition-colors"
          :class="form.weekday === day.value ? 'bg-ink-fill text-on-ink' : 'bg-subtle text-ink-2 ring-1 ring-inset ring-line hover:text-ink'"
          @click="form.weekday = day.value"
        >
          {{ day.short.slice(0, 2) }}
        </button>
      </div>
    </ListSection>

    <ListSection>
      <FieldRow
        label="Label"
        hint="As you call it"
      >
        <UInput
          v-model="form.label"
          variant="none"
          :placeholder="labelPlaceholder"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
        />
      </FieldRow>
      <FieldRow label="Starts">
        <UInput
          v-model="form.start_time"
          type="time"
          step="300"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
          aria-label="Starts"
        />
      </FieldRow>
      <FieldRow label="Ends">
        <UInput
          v-model="form.end_time"
          type="time"
          step="300"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
          aria-label="Ends"
        />
      </FieldRow>
    </ListSection>

    <ListSection :footer="program?.kind === 'course' ? 'A course slot: its classes are booked from the course blocks. A free seat can still take a workshop guest.' : 'A workshop type, or a course. Add types under Workshop types.'">
      <FieldRow label="Runs">
        <USelect
          v-model="form.program_id"
          :items="programItems"
          variant="none"
          class="max-w-full min-w-0"
          :content="{ align: 'end' }"
          :ui="{ base: 'pe-6 ps-0 text-end', trailingIcon: 'text-ink-3', content: 'min-w-60' }"
          aria-label="Workshop type or course"
        />
      </FieldRow>
    </ListSection>

    <ListSection footer="With fewer people than the min, a session says “Needs N more”. Max is its places.">
      <FieldRow
        label="Min people"
        :hint="form.min_people === null ? 'Not set' : undefined"
      >
        <UInputNumber
          v-model="form.min_people"
          :min="1"
          placeholder="—"
          class="w-32"
          :ui="{ base: 'text-center tabular-nums' }"
          aria-label="Min people"
        />
      </FieldRow>
      <FieldRow
        label="Max people"
        :hint="form.max_people === null ? (program?.capacity ? `The program’s ${program.capacity}` : 'No limit') : undefined"
      >
        <UInputNumber
          v-model="form.max_people"
          :min="1"
          :placeholder="program?.capacity ? String(program.capacity) : '—'"
          class="w-32"
          :ui="{ base: 'text-center tabular-nums' }"
          aria-label="Max people"
        />
      </FieldRow>
    </ListSection>

    <ListSection :footer="programPrice ? `Empty: the program’s price (${programPrice}).` : 'Empty: the program’s price.'">
      <FieldRow :label="program?.kind === 'course' ? 'Per block' : 'Adult'">
        <UInput
          v-model="form.adult_price"
          variant="none"
          inputmode="decimal"
          :placeholder="program?.price != null ? formatNumber(program.price) : '—'"
          class="min-w-0 flex-1"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
          :aria-label="program?.kind === 'course' ? 'Price per block' : 'Adult price'"
        />
        <span class="ps-1.5 text-body text-ink-3">{{ program?.currency ?? 'RSD' }}</span>
      </FieldRow>
      <FieldRow label="Child">
        <UInput
          v-model="form.child_price"
          variant="none"
          inputmode="decimal"
          :placeholder="program?.child_price != null ? formatNumber(program.child_price) : program?.price != null ? formatNumber(program.price) : '—'"
          class="min-w-0 flex-1"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
          aria-label="Child price"
        />
        <span class="ps-1.5 text-body text-ink-3">{{ program?.currency ?? 'RSD' }}</span>
      </FieldRow>
    </ListSection>

    <ListSection
      header="Who works it"
      padded
    >
      <StudioTeamChips v-model="form.team_ids" />
    </ListSection>

    <ListSection :footer="editing?.upcoming_sessions ? `${editing.upcoming_sessions} upcoming ${editing.upcoming_sessions === 1 ? 'session follows' : 'sessions follow'} your changes. Off: those nobody booked are removed.` : 'Off: kept, but no new sessions are made from it.'">
      <FieldRow label="On">
        <USwitch
          v-model="form.active"
          aria-label="Slot is on"
        />
      </FieldRow>
    </ListSection>
  </FormSlideover>
</template>
