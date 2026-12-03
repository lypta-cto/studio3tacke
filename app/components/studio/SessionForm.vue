<script setup lang="ts">
import type { Program, SessionDetail, SessionPayload, SessionStatus, StudioSession } from '~/composables/useStudio'

/**
 * A session: one occurrence of a program. Three ways in —
 *
 * - a new one (a workshop on Saturday at 11);
 * - a course schedule (`series`): the first session's day and time, how many,
 *   on which weekdays, every week or every other week;
 * - an existing one (`session`), to move it, change who leads it, mark it
 *   done or cancelled, or delete it while nobody is booked.
 *
 * Times are Belgrade's: sent without an offset, the API reads them so.
 */
const props = defineProps<{
  session: StudioSession | null
  programs: Program[]
  leaders: string[]
  /** A course schedule rather than one session */
  series?: boolean
  /** The day a new one starts on */
  day?: string
}>()

const emit = defineEmits<{
  created: [StudioSession[]]
  saved: [SessionDetail]
  removed: [StudioSession]
}>()

const open = defineModel<boolean>('open', { default: false })

const api = useStudio()
const { confirm } = useConfirm()
const toast = useToast()

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']

const form = reactive({
  program_id: undefined as string | undefined,
  title: '',
  date: '',
  time: '18:00',
  end: '20:00',
  duration: '120',
  capacity: '',
  led_by: '',
  note: '',
  status: 'planned' as SessionStatus,
  count: '8',
  weekdays: [] as number[],
  every_weeks: 1
})

const program = computed(() => props.programs.find(p => p.id === form.program_id) ?? null)

watch(() => [open.value, props.session] as const, ([isOpen, session]) => {
  if (!isOpen) {
    return
  }
  if (session) {
    Object.assign(form, {
      program_id: session.program_id,
      title: session.title ?? '',
      date: dayOfIso(session.starts_at),
      time: timeOf(session.starts_at),
      end: timeOf(session.ends_at),
      capacity: numberInput(session.capacity),
      led_by: session.led_by ?? '',
      note: session.note ?? '',
      status: session.status
    })
    return
  }
  const active = props.programs.filter(p => !p.archived)
  // A course schedule starts from a course, if there is one
  const first = (props.series ? active.find(p => p.kind === 'course') : null) ?? active[0]
  const day = props.day ?? todayIso()
  Object.assign(form, {
    program_id: first?.id,
    title: '',
    date: day,
    time: '18:00',
    duration: String(first?.duration_minutes ?? 120),
    capacity: '',
    led_by: '',
    note: '',
    status: 'planned',
    count: '8',
    weekdays: [weekdayIndex(day)],
    every_weeks: 1
  })
}, { immediate: true })

// A new session's length follows the program picked
watch(() => form.program_id, () => {
  if (!props.session && program.value) {
    form.duration = String(program.value.duration_minutes)
  }
})

// The first session's weekday is always one of the series' days
watch(() => form.date, (day) => {
  if (props.series && day && !form.weekdays.includes(weekdayIndex(day))) {
    form.weekdays = [...form.weekdays, weekdayIndex(day)].sort()
  }
})

function toggleWeekday(index: number) {
  if (form.date && index === weekdayIndex(form.date)) {
    return
  }
  form.weekdays = form.weekdays.includes(index)
    ? form.weekdays.filter(d => d !== index)
    : [...form.weekdays, index].sort()
}

const programItems = computed(() => props.programs
  .filter(p => !p.archived || p.id === props.session?.program_id)
  .map(p => ({ label: p.archived ? `${p.name} (archived)` : p.name, value: p.id, icon: programKindIcon(p.kind) }))
)

/** The days a series lands on — the API's own rule, for the preview */
const seriesDays = computed(() => {
  const count = Number(form.count)
  if (!props.series || !form.date || !Number.isInteger(count) || count < 1 || count > 104) {
    return []
  }
  const days = form.weekdays.length ? form.weekdays : [weekdayIndex(form.date)]
  const monday = weekStart(form.date)
  const out: string[] = []
  for (let week = 0; out.length < count; week += form.every_weeks) {
    for (const weekday of days) {
      const day = addDays(monday, week * 7 + weekday)
      if (day >= form.date && out.length < count) {
        out.push(day)
      }
    }
  }
  return out
})

const problem = computed(() => {
  if (!form.program_id) {
    return 'Pick a program'
  }
  if (!form.date || !/^\d{2}:\d{2}$/.test(form.time)) {
    return 'Pick a day and a time'
  }
  if (props.session) {
    if (!/^\d{2}:\d{2}$/.test(form.end) || form.end <= form.time) {
      return 'It ends after it starts'
    }
  } else if (!(Number(form.duration) >= 5)) {
    return 'Length is in minutes'
  }
  const capacity = Number(form.capacity)
  if (form.capacity.trim() && (!Number.isInteger(capacity) || capacity < 1)) {
    return 'Places is a whole number'
  }
  if (props.series && !seriesDays.value.length) {
    return 'How many sessions?'
  }
  return null
})

const saving = ref(false)

async function save() {
  if (problem.value || !form.program_id) {
    return
  }
  saving.value = true
  const common = {
    title: form.title.trim() || null,
    capacity: form.capacity.trim() ? Number(form.capacity) : null,
    led_by: form.led_by.trim() || null,
    note: form.note.trim() || null
  }
  try {
    if (props.session) {
      const body: SessionPayload = {
        ...common,
        program_id: form.program_id,
        starts_at: localDateTime(form.date, form.time),
        ends_at: localDateTime(form.date, form.end),
        status: form.status
      }
      emit('saved', await api.updateSession(props.session.id, body))
    } else if (props.series) {
      emit('created', await api.addSeries({
        ...common,
        program_id: form.program_id,
        starts_at: localDateTime(form.date, form.time),
        count: Number(form.count),
        weekdays: form.weekdays,
        every_weeks: form.every_weeks,
        duration_minutes: Number(form.duration)
      }))
    } else {
      emit('created', [await api.addSession({
        ...common,
        program_id: form.program_id,
        starts_at: localDateTime(form.date, form.time),
        duration_minutes: Number(form.duration)
      })])
    }
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save the session'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}

async function remove() {
  const session = props.session
  if (!session) {
    return
  }
  const ok = await confirm({
    title: 'Delete this session?',
    description: session.taken
      ? 'People are booked on it — cancel it instead, or take them off first.'
      : `${sessionName(session)}, ${longDate(dayOfIso(session.starts_at))} at ${timeOf(session.starts_at)}.`,
    confirmLabel: 'Delete',
    color: 'error',
    icon: 'i-lucide-trash-2'
  })
  if (!ok) {
    return
  }
  try {
    await api.removeSession(session.id)
    emit('removed', session)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not delete the session'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

const title = computed(() => props.session ? 'Edit session' : props.series ? 'New course schedule' : 'New session')
const leadersId = useId()
</script>

<template>
  <FormSlideover
    v-model:open="open"
    :title="title"
    :description="series ? 'Every session at once: the first one’s day and time, how many, on which days.' : undefined"
    :loading="saving"
    :disabled="!!problem"
    :submit-label="series ? `Create ${seriesDays.length || ''} sessions`.replace('  ', ' ') : 'Save'"
    @submit="save"
  >
    <p
      v-if="!programItems.length"
      class="text-sm text-muted"
    >
      Add a program first — <NuxtLink
        to="/studio/programs"
        class="text-primary underline"
      >Programs</NuxtLink>.
    </p>

    <UFormField
      label="Program"
      required
    >
      <USelect
        v-model="form.program_id"
        :items="programItems"
        class="w-full"
        placeholder="Pick a program"
      />
    </UFormField>

    <UFormField
      label="Name for this one"
      help="Optional — shown instead of the program’s name."
    >
      <UInput
        v-model="form.title"
        placeholder="Lena’s 7th birthday"
        class="w-full"
      />
    </UFormField>

    <div class="grid grid-cols-2 gap-3">
      <UFormField :label="series ? 'First session' : 'Day'">
        <UInput
          v-model="form.date"
          type="date"
          class="w-full"
        />
      </UFormField>
      <UFormField label="Starts">
        <UInput
          v-model="form.time"
          type="time"
          step="300"
          class="w-full"
        />
      </UFormField>
    </div>

    <div class="grid grid-cols-2 gap-3">
      <UFormField
        v-if="session"
        label="Ends"
      >
        <UInput
          v-model="form.end"
          type="time"
          step="300"
          class="w-full"
        />
      </UFormField>
      <UFormField
        v-else
        label="Length (minutes)"
        :help="Number(form.duration) >= 5 ? durationLabel(Number(form.duration)) : undefined"
      >
        <UInput
          v-model="form.duration"
          inputmode="numeric"
          class="w-full"
        />
      </UFormField>
      <UFormField
        label="Places"
        :help="program?.capacity ? `The program’s: ${program.capacity}` : 'Empty: no limit'"
      >
        <UInput
          v-model="form.capacity"
          inputmode="numeric"
          :placeholder="program?.capacity ? String(program.capacity) : '—'"
          class="w-full"
        />
      </UFormField>
    </div>

    <template v-if="series">
      <div class="grid grid-cols-[6rem_minmax(0,1fr)] gap-3">
        <UFormField label="Sessions">
          <UInput
            v-model="form.count"
            inputmode="numeric"
            class="w-full"
          />
        </UFormField>
        <UFormField label="Repeats">
          <USelect
            v-model="form.every_weeks"
            :items="[{ label: 'Every week', value: 1 }, { label: 'Every other week', value: 2 }]"
            class="w-full"
          />
        </UFormField>
      </div>

      <UFormField label="On">
        <div class="grid grid-cols-7 gap-0.5 rounded-lg bg-elevated/70 p-0.5">
          <button
            v-for="(label, index) in WEEKDAYS"
            :key="label"
            type="button"
            class="h-7 rounded-md text-xs font-medium transition-colors"
            :class="form.weekdays.includes(index) ? 'bg-default text-highlighted shadow-sm' : 'text-muted hover:text-default'"
            :aria-pressed="form.weekdays.includes(index)"
            @click="toggleWeekday(index)"
          >
            {{ label }}
          </button>
        </div>
      </UFormField>

      <p
        v-if="seriesDays.length"
        class="rounded-md bg-elevated/60 px-3 py-2 text-xs text-muted"
      >
        <span class="font-medium text-default">{{ seriesDays.length }} {{ seriesDays.length === 1 ? 'session' : 'sessions' }}</span>
        at {{ form.time }}:
        {{ seriesDays.slice(0, 6).map(day => `${weekdayOf(day)} ${shortDate(day)}`).join(', ') }}<template v-if="seriesDays.length > 6">
          … last {{ weekdayOf(seriesDays.at(-1)!) }} {{ shortDate(seriesDays.at(-1)!) }}
        </template>
      </p>
    </template>

    <UFormField label="Led by">
      <UInput
        v-model="form.led_by"
        :list="leadersId"
        placeholder="Milica"
        class="w-full"
      />
      <datalist :id="leadersId">
        <option
          v-for="name in leaders"
          :key="name"
          :value="name"
        />
      </datalist>
      <div class="mt-1.5 flex flex-wrap gap-1">
        <button
          v-for="name in leaders.slice(0, 5)"
          :key="name"
          type="button"
          class="rounded-md px-2 py-0.5 text-xs transition-colors"
          :class="form.led_by === name ? 'bg-primary/15 text-primary' : 'bg-elevated/70 text-muted hover:text-default'"
          @click="form.led_by = form.led_by === name ? '' : name"
        >
          {{ name }}
        </button>
      </div>
    </UFormField>

    <UFormField
      v-if="session"
      label="Status"
    >
      <div class="grid grid-cols-3 gap-0.5 rounded-lg bg-elevated/70 p-0.5">
        <button
          v-for="(meta, value) in SESSION_STATUSES"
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

    <UFormField label="Note">
      <UTextarea
        v-model="form.note"
        :rows="2"
        autoresize
        class="w-full"
      />
    </UFormField>

    <template
      v-if="session"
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
