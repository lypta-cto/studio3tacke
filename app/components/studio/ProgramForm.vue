<script setup lang="ts">
import type { EventType, Program, ProgramKind, ProgramPayload } from '~/composables/useStudio'

/**
 * A program: something the studio offers — a workshop, a course (sold in
 * blocks of classes), an event (a birthday, a team building) or a service
 * (kiln firing, sold like a product). Its prices, capacity and length are
 * what a new session and a new booking start from. Archived rather than
 * deleted once it has sessions.
 */
const props = defineProps<{
  program: Program | null
  /** A new program of this kind, the kind not asked (Settings → Workshop types) */
  kind?: ProgramKind
}>()

const emit = defineEmits<{
  saved: [Program]
  removed: [Program]
}>()

const open = defineModel<boolean>('open', { default: false })

const api = useStudio()
const { can } = useAuth()
const { confirm } = useConfirm()
const toast = useToast()

const COLORS = Object.keys(PROGRAM_COLORS)

const form = reactive({
  name: '',
  kind: 'workshop' as ProgramKind,
  price: '',
  child_price: '',
  event_type: 'birthday' as EventType,
  classes: 4 as number | null,
  currency: 'RSD',
  capacity: '',
  duration: '120',
  color: 'orange' as string,
  description: '',
  archived: false
})

watch(() => [open.value, props.program] as const, ([isOpen, program]) => {
  if (!isOpen) {
    return
  }
  Object.assign(form, program
    ? {
        name: program.name,
        kind: program.kind,
        price: numberInput(program.price),
        child_price: numberInput(program.child_price),
        event_type: program.event_type ?? 'other',
        classes: program.classes_per_block ?? 4,
        currency: program.currency,
        capacity: numberInput(program.capacity),
        duration: String(program.duration_minutes),
        color: program.color ?? 'stone',
        description: program.description ?? '',
        archived: program.archived
      }
    : { name: '', kind: props.kind ?? 'workshop', price: '', child_price: '', event_type: 'birthday', classes: 4, currency: 'RSD', capacity: '', duration: '120', color: 'orange', description: '', archived: false })
}, { immediate: true })

const problem = computed(() => {
  if (!form.name.trim()) {
    return 'Name it'
  }
  const price = parseAmount(form.price)
  if (form.price.trim() && (price === null || price < 0)) {
    return 'The price is a number'
  }
  const childPrice = parseAmount(form.child_price)
  if (form.child_price.trim() && (childPrice === null || childPrice < 0)) {
    return 'The child price is a number'
  }
  if (form.kind === 'course' && (!form.classes || form.classes < 1)) {
    return 'How many classes in a block?'
  }
  const capacity = Number(form.capacity)
  if (form.capacity.trim() && (!Number.isInteger(capacity) || capacity < 1)) {
    return 'Capacity is a whole number of places'
  }
  const duration = Number(form.duration)
  if (!Number.isInteger(duration) || duration < 5) {
    return 'Length is in minutes'
  }
  return null
})

/** The steppers work in numbers; the form keeps the strings it always had */
function numberField(key: 'capacity' | 'duration') {
  return computed<number | null>({
    get: () => (form[key].trim() ? Number(form[key]) : null),
    set: (value) => {
      form[key] = value === null || value === undefined || Number.isNaN(value) ? '' : String(value)
    }
  })
}
const capacityNumber = numberField('capacity')
const durationNumber = numberField('duration')

const saving = ref(false)

async function save() {
  if (problem.value) {
    return
  }
  saving.value = true
  const body: ProgramPayload = {
    name: form.name.trim(),
    kind: form.kind,
    price: form.price.trim() ? parseAmount(form.price) : null,
    child_price: form.kind === 'workshop' || form.kind === 'event' ? (form.child_price.trim() ? parseAmount(form.child_price) : null) : null,
    ...(form.kind === 'event' ? { event_type: form.event_type } : {}),
    ...(form.kind === 'course' ? { classes_per_block: form.classes ?? 4 } : {}),
    currency: form.currency,
    capacity: form.capacity.trim() ? Number(form.capacity) : null,
    duration_minutes: Number(form.duration),
    color: form.color,
    description: form.description.trim() || null,
    archived: form.archived
  }
  try {
    emit('saved', props.program ? await api.updateProgram(props.program.id, body) : await api.addProgram(body))
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save the program'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}

async function remove() {
  const program = props.program
  if (!program) {
    return
  }
  const ok = await confirm({
    title: `Delete ${program.name}?`,
    description: 'Only a program with no sessions can be deleted. One that ran is archived instead.',
    confirmLabel: 'Delete',
    color: 'error',
    icon: 'i-lucide-trash-2'
  })
  if (!ok) {
    return
  }
  try {
    await api.removeProgram(program.id)
    emit('removed', program)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not delete the program'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}
</script>

<template>
  <FormSlideover
    v-model:open="open"
    :title="kind === 'workshop' ? (program ? 'Edit Workshop Type' : 'New Workshop Type') : program ? 'Edit Program' : 'New Program'"
    :submit-label="program ? 'Save' : 'Add'"
    :loading="saving"
    :disabled="!!problem"
    :delete-label="program && can('admin') ? 'Delete Program' : undefined"
    @submit="save"
    @delete="remove"
  >
    <SegmentedControl
      v-if="!kind"
      v-model="form.kind"
      label="Kind"
      :items="PROGRAM_KINDS.map(option => ({ label: option.label, value: option.value }))"
    />

    <ListSection footer="What a new session and a new booking start from.">
      <FieldRow label="Name">
        <UInput
          v-model="form.name"
          variant="none"
          placeholder="Wheel throwing"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
          autofocus
        />
      </FieldRow>
      <FieldRow
        v-if="form.kind === 'event'"
        label="Type"
      >
        <USelect
          v-model="form.event_type"
          :items="EVENT_TYPES.map(t => ({ label: t.label, value: t.value }))"
          variant="none"
          class="w-full min-w-0"
          :ui="{ base: 'justify-end text-end', value: 'text-end' }"
          aria-label="Event type"
        />
      </FieldRow>
      <FieldRow :label="form.kind === 'course' ? 'Price a block' : form.kind === 'workshop' || form.kind === 'event' ? 'Price a person' : 'Price'">
        <UInput
          v-model="form.price"
          variant="none"
          inputmode="decimal"
          placeholder="4000"
          class="min-w-0 flex-1"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
        />
        <USelect
          v-model="form.currency"
          :items="CURRENCIES"
          variant="none"
          aria-label="Currency"
          class="shrink-0"
          :ui="{ base: 'pe-6 ps-1.5 text-ink-2', trailingIcon: 'text-ink-3' }"
        />
      </FieldRow>
      <FieldRow
        v-if="form.kind === 'workshop' || form.kind === 'event'"
        label="A child"
        :hint="form.child_price.trim() ? undefined : 'Same as adult'"
      >
        <UInput
          v-model="form.child_price"
          variant="none"
          inputmode="decimal"
          placeholder="—"
          class="min-w-0 flex-1"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
        />
        <span class="ps-1.5 text-body text-ink-2">{{ form.currency }}</span>
      </FieldRow>
      <FieldRow
        v-if="form.kind === 'course'"
        label="Classes a block"
      >
        <UInputNumber
          v-model="form.classes"
          :min="1"
          :max="52"
          class="w-32"
          :ui="{ base: 'text-center tabular-nums' }"
          aria-label="Classes a block"
        />
      </FieldRow>
    </ListSection>

    <ListSection footer="Per person; each booking starts from it and can be changed. Over the places is allowed, with a warning.">
      <FieldRow
        label="Places"
        :hint="capacityNumber === null ? 'No limit' : undefined"
      >
        <UInputNumber
          v-model="capacityNumber"
          :min="1"
          placeholder="—"
          class="w-32"
          :ui="{ base: 'text-center tabular-nums' }"
          aria-label="Places"
        />
      </FieldRow>
      <FieldRow
        label="Length"
        :hint="durationNumber && durationNumber >= 5 ? durationLabel(durationNumber) : 'Minutes'"
      >
        <UInputNumber
          v-model="durationNumber"
          :min="5"
          :step="15"
          class="w-32"
          :ui="{ base: 'text-center tabular-nums' }"
          aria-label="Length in minutes"
        />
      </FieldRow>
    </ListSection>

    <ListSection
      header="Colour"
      padded
    >
      <div class="flex flex-wrap gap-2.5">
        <button
          v-for="color in COLORS"
          :key="color"
          type="button"
          class="flex size-9 items-center justify-center rounded-full outline-none ring-offset-2 ring-offset-(--ui-bg) transition-transform active:scale-90 focus-visible:ring-2 focus-visible:ring-primary/50"
          :class="[programColor(color).dot, form.color === color ? 'ring-2 ring-highlighted/30' : '']"
          :aria-label="color"
          :aria-pressed="form.color === color"
          @click="form.color = color"
        >
          <UIcon
            v-if="form.color === color"
            name="i-lucide-check"
            class="size-5 text-white"
          />
        </button>
      </div>
    </ListSection>

    <ListSection>
      <FieldRow
        label="Description"
        stacked
      >
        <UTextarea
          v-model="form.description"
          variant="none"
          :rows="3"
          autoresize
          class="w-full"
          :ui="{ base: 'px-0' }"
          placeholder="What people make, what is included"
        />
      </FieldRow>
    </ListSection>

    <ListSection
      v-if="program"
      footer="No new sessions; the ones it had keep it."
    >
      <FieldRow label="Archived">
        <USwitch
          v-model="form.archived"
          aria-label="Archived"
        />
      </FieldRow>
    </ListSection>
  </FormSlideover>
</template>
