<script setup lang="ts">
import type { Program, ProgramKind, ProgramPayload } from '~/composables/useStudio'

/**
 * A program: something the studio offers. Its price, capacity and length
 * are what a new session and a new booking start from. Archived rather than
 * deleted once it has sessions.
 */
const props = defineProps<{
  program: Program | null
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
        currency: program.currency,
        capacity: numberInput(program.capacity),
        duration: String(program.duration_minutes),
        color: program.color ?? 'stone',
        description: program.description ?? '',
        archived: program.archived
      }
    : { name: '', kind: 'workshop', price: '', currency: 'RSD', capacity: '', duration: '120', color: 'orange', description: '', archived: false })
}, { immediate: true })

const problem = computed(() => {
  if (!form.name.trim()) {
    return 'Name it'
  }
  const price = parseAmount(form.price)
  if (form.price.trim() && (price === null || price < 0)) {
    return 'The price is a number'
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
    :title="program ? `Edit ${program.name}` : 'New program'"
    description="What a new session and a new booking start from."
    :loading="saving"
    :disabled="!!problem"
    @submit="save"
  >
    <UFormField
      label="Name"
      required
    >
      <UInput
        v-model="form.name"
        placeholder="Wheel throwing"
        class="w-full"
        autofocus
      />
    </UFormField>

    <UFormField label="Kind">
      <div class="grid grid-cols-2 gap-0.5 rounded-lg bg-elevated/70 p-0.5">
        <button
          v-for="option in PROGRAM_KINDS"
          :key="option.value"
          type="button"
          class="flex h-7 items-center justify-center gap-1 rounded-md text-xs font-medium transition-colors"
          :class="form.kind === option.value ? 'bg-default text-highlighted shadow-sm' : 'text-muted hover:text-default'"
          @click="form.kind = option.value"
        >
          <UIcon
            :name="option.icon"
            class="size-3.5"
          />
          {{ option.label }}
        </button>
      </div>
    </UFormField>

    <div class="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
      <UFormField
        :label="form.kind === 'course' ? 'Price per person, a month' : 'Price per person'"
        help="Each booking starts from it; change it per person."
      >
        <UInput
          v-model="form.price"
          inputmode="decimal"
          placeholder="4000"
          class="w-full"
          :ui="{ base: 'text-right tabular-nums' }"
        />
      </UFormField>
      <UFormField label="Currency">
        <USelect
          v-model="form.currency"
          :items="CURRENCIES"
          class="w-full"
        />
      </UFormField>
    </div>

    <div class="grid grid-cols-2 gap-3">
      <UFormField
        label="Places"
        help="Over it is allowed, with a warning."
      >
        <UInput
          v-model="form.capacity"
          inputmode="numeric"
          placeholder="8"
          class="w-full"
        />
      </UFormField>
      <UFormField
        label="Length (minutes)"
        :help="Number(form.duration) >= 5 ? durationLabel(Number(form.duration)) : undefined"
      >
        <UInput
          v-model="form.duration"
          inputmode="numeric"
          class="w-full"
        />
      </UFormField>
    </div>

    <UFormField label="Colour">
      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="color in COLORS"
          :key="color"
          type="button"
          class="flex size-8 items-center justify-center rounded-md transition-colors"
          :class="form.color === color ? 'bg-primary/15 ring-1 ring-primary/40' : 'bg-elevated/60 hover:bg-elevated'"
          :aria-label="color"
          :aria-pressed="form.color === color"
          @click="form.color = color"
        >
          <StudioProgramDot
            :color="color"
            class="size-3.5"
          />
        </button>
      </div>
    </UFormField>

    <UFormField label="Description">
      <UTextarea
        v-model="form.description"
        :rows="3"
        autoresize
        class="w-full"
        placeholder="What people make, what is included"
      />
    </UFormField>

    <USwitch
      v-if="program"
      v-model="form.archived"
      label="Archived"
      description="No new sessions; the ones it had keep it."
    />

    <template
      v-if="program && can('admin')"
      #footer
    >
      <div class="flex w-full items-center gap-2">
        <UButton
          color="error"
          variant="ghost"
          icon="i-lucide-trash-2"
          label="Delete"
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
