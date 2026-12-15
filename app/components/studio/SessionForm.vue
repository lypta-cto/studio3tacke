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
  min_people: null as number | null,
  adult_price: '',
  child_price: '',
  team_ids: [] as string[],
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
      time: session.starts_at ? timeOf(session.starts_at) : '18:00',
      end: session.ends_at ? timeOf(session.ends_at) : '20:00',
      capacity: numberInput(session.capacity),
      min_people: session.min_people ?? null,
      adult_price: numberInput(session.adult_price ?? null),
      child_price: numberInput(session.child_price ?? null),
      team_ids: session.team.map(t => t.id),
      note: session.note ?? '',
      status: session.status
    })
    return
  }
  const active = props.programs.filter(p => !p.archived && p.kind !== 'service')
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
    min_people: null,
    adult_price: '',
    child_price: '',
    team_ids: [],
    note: '',
    status: 'planned',
    count: '8',
    weekdays: [weekdayIndex(day)],
    every_weeks: 1
  })
}, { immediate: true })

// The programs may arrive after the sheet opened (the "+" from another page)
watch(() => props.programs, (list) => {
  if (open.value && !props.session && !form.program_id) {
    const active = list.filter(p => !p.archived && p.kind !== 'service')
    const first = (props.series ? active.find(p => p.kind === 'course') : null) ?? active[0]
    if (first) {
      form.program_id = first.id
      form.duration = String(first.duration_minutes)
    }
  }
})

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
  .filter(p => (!p.archived && p.kind !== 'service') || p.id === props.session?.program_id)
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
  if (form.min_people !== null && form.capacity.trim() && form.min_people > capacity) {
    return 'Min is at most the places'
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

/** The steppers work in numbers; the form keeps the strings it always had */
function numberField(key: 'capacity' | 'duration' | 'count') {
  return computed<number | null>({
    get: () => (form[key].trim() ? Number(form[key]) : null),
    set: (value) => {
      form[key] = value === null || value === undefined || Number.isNaN(value) ? '' : String(value)
    }
  })
}
const capacityNumber = numberField('capacity')
const durationNumber = numberField('duration')
const countNumber = numberField('count')

const saving = ref(false)

async function save() {
  if (problem.value || !form.program_id) {
    return
  }
  saving.value = true
  const common = {
    title: form.title.trim() || null,
    capacity: form.capacity.trim() ? Number(form.capacity) : null,
    team_ids: form.team_ids,
    note: form.note.trim() || null
  }
  try {
    if (props.session) {
      const body: SessionPayload = {
        ...common,
        min_people: form.min_people,
        adult_price: form.adult_price.trim() ? parseAmount(form.adult_price) : null,
        child_price: form.child_price.trim() ? parseAmount(form.child_price) : null,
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
        ...(form.min_people !== null ? { min_people: form.min_people } : {}),
        ...(form.adult_price.trim() ? { adult_price: parseAmount(form.adult_price) } : {}),
        ...(form.child_price.trim() ? { child_price: parseAmount(form.child_price) } : {}),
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
      : session.starts_at
        ? `${sessionName(session)}, ${longDate(dayOfIso(session.starts_at))} at ${timeOf(session.starts_at)}.`
        : `${sessionName(session)}, date to be set.`,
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

const title = computed(() => props.session ? 'Edit Session' : props.series ? 'Course Schedule' : 'New Session')

// The session page's own "Delete Session" row asks the form to do it
defineExpose({ remove })
</script>

<template>
  <FormSlideover
    v-model:open="open"
    :title="title"
    :loading="saving"
    :disabled="!!problem"
    :submit-label="session ? 'Save' : series ? (seriesDays.length ? `Create ${seriesDays.length}` : 'Create') : 'Add'"
    :delete-label="session ? 'Delete Session' : undefined"
    @submit="save"
    @delete="remove"
  >
    <ListSection
      v-if="!programItems.length"
      footer="A session is one of your programs on a day and time."
    >
      <ListRow
        title="Add a program first"
        icon="i-lucide-shapes"
        icon-color="orange"
        to="/studio/programs"
      />
    </ListSection>

    <ListSection>
      <FieldRow label="Program">
        <USelect
          v-model="form.program_id"
          :items="programItems"
          variant="none"
          placeholder="Pick one"
          class="max-w-full min-w-0"
          :content="{ align: 'end' }"
          :ui="{ base: 'pe-6 ps-0 text-end', trailingIcon: 'text-ink-3', content: 'min-w-56' }"
          aria-label="Program"
        />
      </FieldRow>
      <FieldRow
        label="Name"
        hint="Instead of the program’s"
      >
        <UInput
          v-model="form.title"
          placeholder="Optional"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
        />
      </FieldRow>
    </ListSection>

    <ListSection>
      <FieldRow :label="series ? 'First session' : 'Day'">
        <UInput
          v-model="form.date"
          type="date"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
        />
      </FieldRow>
      <FieldRow label="Starts">
        <UInput
          v-model="form.time"
          type="time"
          step="300"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
        />
      </FieldRow>
      <FieldRow
        v-if="session"
        label="Ends"
      >
        <UInput
          v-model="form.end"
          type="time"
          step="300"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
        />
      </FieldRow>
      <FieldRow
        v-else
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

    <ListSection :footer="program?.capacity ? `Max empty uses the program’s ${program.capacity}. With fewer than the min, it says “Needs N more”.` : 'Max empty: no limit. With fewer than the min, it says “Needs N more”.'">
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
      <FieldRow label="Max (places)">
        <UInputNumber
          v-model="capacityNumber"
          :min="1"
          :placeholder="program?.capacity ? String(program.capacity) : '—'"
          class="w-32"
          :ui="{ base: 'text-center tabular-nums' }"
          aria-label="Places"
        />
      </FieldRow>
    </ListSection>

    <ListSection
      v-if="!series && program?.kind !== 'course'"
      :footer="program?.price != null ? `Empty: the program’s ${formatMoney(program.price, program.currency)}${program.child_price != null ? `, a child ${formatNumber(program.child_price)}` : ''}. A new booking starts from these.` : 'Empty: the program’s price. A new booking starts from these.'"
    >
      <FieldRow label="Adult price">
        <UInput
          v-model="form.adult_price"
          variant="none"
          inputmode="decimal"
          :placeholder="program?.price != null ? formatNumber(program.price) : '—'"
          class="min-w-0 flex-1"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
          aria-label="Adult price"
        />
        <span class="ps-1.5 text-body text-ink-3">{{ program?.currency ?? 'RSD' }}</span>
      </FieldRow>
      <FieldRow label="Child price">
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
      header="Who runs it"
      padded
    >
      <StudioTeamChips v-model="form.team_ids" />
    </ListSection>

    <!-- The course schedule: how many, which days, how often -->
    <ListSection
      v-if="series"
      header="Repeats"
    >
      <FieldRow label="Sessions">
        <UInputNumber
          v-model="countNumber"
          :min="1"
          :max="104"
          class="w-32"
          :ui="{ base: 'text-center tabular-nums' }"
          aria-label="How many sessions"
        />
      </FieldRow>
      <div class="px-4 py-2.5 shadow-[inset_0_-0.5px_0_var(--ui-border)]">
        <SegmentedControl
          v-model="form.every_weeks"
          label="How often"
          :items="[{ label: 'Every week', value: 1 }, { label: 'Every other week', value: 2 }]"
        />
      </div>
      <div
        class="grid grid-cols-7 gap-1.5 px-4 py-3"
        role="group"
        aria-label="On these days"
      >
        <button
          v-for="(label, index) in WEEKDAYS"
          :key="label"
          type="button"
          class="flex size-9 items-center justify-center justify-self-center rounded-full text-subhead font-medium transition-colors"
          :class="form.weekdays.includes(index) ? 'bg-ink-fill text-on-ink' : 'bg-subtle text-ink-2 ring-1 ring-inset ring-line hover:text-ink'"
          :aria-pressed="form.weekdays.includes(index)"
          @click="toggleWeekday(index)"
        >
          {{ label }}
        </button>
      </div>
      <template #footer>
        <template v-if="seriesDays.length">
          <span class="font-medium text-ink">{{ seriesDays.length }} {{ seriesDays.length === 1 ? 'session' : 'sessions' }}</span>
          at {{ form.time }}:
          {{ seriesDays.slice(0, 6).map(day => `${weekdayOf(day)} ${shortDate(day)}`).join(', ') }}<template v-if="seriesDays.length > 6">
            … last {{ weekdayOf(seriesDays.at(-1)!) }} {{ shortDate(seriesDays.at(-1)!) }}
          </template>
        </template>
        <template v-else>
          Every session at once: the first one’s day and time, how many, on which days.
        </template>
      </template>
    </ListSection>

    <SegmentedControl
      v-if="session"
      v-model="form.status"
      label="Status"
      :items="Object.entries(SESSION_STATUSES).map(([value, meta]) => ({ label: meta.label, value: value as SessionStatus, icon: meta.icon }))"
    />

    <ListSection>
      <FieldRow
        label="Note"
        stacked
      >
        <UTextarea
          v-model="form.note"
          variant="none"
          :rows="2"
          autoresize
          class="w-full"
          :ui="{ base: 'px-0' }"
        />
      </FieldRow>
    </ListSection>
  </FormSlideover>
</template>
