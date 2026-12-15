<script setup lang="ts">
import type { DtColumn, DtGroup, DtTab } from '~/utils/dataTable'
import type { Program } from '~/composables/useStudio'
import type { GenerateResult, ScheduleSlot, SessionsTouched, SlotDeleted } from '~/composables/useSchedule'

/**
 * Settings → Weekly Schedule (v2-spec §4): the week set once, instead of
 * entering sessions by hand month by month.
 *
 * 1. KPI tiles: the slots that are on, the seats a week (workshops and
 *    courses apart: Σ max), the sessions already made ahead.
 * 2. The slots as one sheet, a band per weekday: label, time, what runs
 *    (workshop type or course), min–max, adult / child price, who works it,
 *    sessions ahead. A row opens the slot's sheet; only the day is needed.
 * 3. Workshop types — programs of kind workshop ("Free theme", "Wine &
 *    ceramics"): add, rename, price; the slot's dropdown picks from them.
 * 4. Generate Sessions: any range, a dry run, Create. The usual way to fill
 *    a month is the calendar's banner ("February has 21 sessions … not
 *    added yet · Add them"); this sheet is for custom ranges.
 *
 * A course slot's price is the block's ("9,000 / block"), not a class's.
 */
const api = useSchedule()
const toast = useToast()
const { can } = useAuth()
const { programs, ensure, refresh: refreshLookups } = useLookups()

const slots = ref<ScheduleSlot[]>([])
const loading = ref(true)

async function load() {
  try {
    slots.value = await api.slots()
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the schedule'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  load()
  ensure('programs', 'team')
})

const writable = computed(() => can('member'))

// --- The tiles -----------------------------------------------------------------

const active = computed(() => slots.value.filter(s => s.active))
const kindOf = (slot: ScheduleSlot) => slot.program?.kind ?? null

function seatsOf(list: ScheduleSlot[]) {
  return list.reduce((sum, s) => sum + (s.max_people ?? s.program?.capacity ?? 0), 0)
}

const workshopSlots = computed(() => active.value.filter(s => kindOf(s) === 'workshop'))
const courseSlots = computed(() => active.value.filter(s => kindOf(s) === 'course'))
const upcoming = computed(() => slots.value.reduce((sum, s) => sum + s.upcoming_sessions, 0))
const incomplete = computed(() => active.value.filter(s => !s.program_id || !s.start_time).length)

// --- The sheet -------------------------------------------------------------------

const tab = ref('all')

const tabs = computed<DtTab[]>(() => [
  { key: 'all', label: 'All', n: active.value.length },
  { key: 'workshop', label: 'Workshops', n: workshopSlots.value.length, dot: 'var(--s3t-sys-orange)' },
  { key: 'course', label: 'Courses', n: courseSlots.value.length, dot: 'var(--s3t-sys-teal)' },
  ...(slots.value.some(s => !s.active) ? [{ key: 'off', label: 'Off', n: slots.value.filter(s => !s.active).length, sep: true }] : [])
])

const visible = computed(() => {
  const list = tab.value === 'off'
    ? slots.value.filter(s => !s.active)
    : tab.value === 'all' ? active.value : active.value.filter(s => kindOf(s) === tab.value)
  return [...list].sort((a, b) => a.weekday - b.weekday || (a.start_time ?? '99').localeCompare(b.start_time ?? '99') || a.sort_order - b.sort_order)
})

const groups: DtGroup<ScheduleSlot>[] = [
  { key: 'day', label: 'Day', icon: 'i-lucide-calendar', by: s => String(s.weekday), rank: key => Number(key) }
]

function priceText(value: number | null, own: number | null, currency: string) {
  if (value === null) {
    return '—'
  }
  return `${formatNumber(value)}${own === null ? '' : ' •'}`.trim() + (currency === 'RSD' ? '' : ` ${currency}`)
}

/** A course slot's "adult" price is the whole block's */
const isCourse = (slot: ScheduleSlot) => slot.program?.kind === 'course'

const columns: DtColumn<ScheduleSlot>[] = [
  { key: 'time', label: 'Time', width: 110, locked: true, freeze: true, sort: s => s.start_time ?? '', text: s => slotTime(s) ?? '' },
  { key: 'label', label: 'Label', width: 130, sort: s => s.label ?? '', text: s => s.label ?? '' },
  { key: 'program', label: 'Runs', width: 220, flex: true, sort: s => s.program?.name ?? '', text: s => s.program?.name ?? '' },
  { key: 'people', label: 'Min–max', width: 96, align: 'right', sort: s => s.max_people ?? 0, text: s => peopleRange(s.min_people, s.max_people) ?? '' },
  { key: 'adult', label: 'Adult', width: 92, align: 'right', sort: s => s.effective_adult_price ?? 0, text: s => s.effective_adult_price === null ? '' : `${formatNumber(s.effective_adult_price)}${isCourse(s) ? ' / block' : ''}`, hint: 'A dot: the slot’s own price. A course: the block’s price' },
  { key: 'child', label: 'Child', width: 92, align: 'right', sort: s => s.effective_child_price ?? 0, text: s => s.effective_child_price === null ? '' : formatNumber(s.effective_child_price), hint: 'A dot: the slot’s own price' },
  { key: 'team', label: 'Team', width: 130, sort: s => s.team.length, text: s => s.team.map(t => t.name).join(', ') },
  { key: 'upcoming', label: 'Ahead', width: 80, align: 'right', sort: s => s.upcoming_sessions, text: s => String(s.upcoming_sessions), hint: 'Sessions already made from it, ahead' }
]

function slotSubtitle(slot: ScheduleSlot) {
  return [
    slot.program?.name ?? 'Program not set',
    peopleRange(slot.min_people, slot.max_people),
    slot.effective_adult_price !== null ? `${formatMoney(slot.effective_adult_price, slot.program?.currency ?? 'RSD')}${isCourse(slot) ? ' / block' : ''}` : null
  ].filter(Boolean).join(' · ')
}

function missing(slot: ScheduleSlot) {
  if (!slot.program_id) {
    return 'no program'
  }
  if (!slot.start_time) {
    return 'no time'
  }
  return null
}

// --- The slot sheet --------------------------------------------------------------

const slotOpen = ref(false)
const editing = ref<ScheduleSlot | null>(null)
const newDay = ref<number | undefined>(undefined)

function openSlot(slot: ScheduleSlot | null, weekday?: number) {
  if (!writable.value) {
    return
  }
  editing.value = slot
  newDay.value = weekday
  slotOpen.value = true
}

function saved(slot: ScheduleSlot, touched: SessionsTouched | null) {
  const known = slots.value.some(s => s.id === slot.id)
  slots.value = known ? slots.value.map(s => (s.id === slot.id ? slot : s)) : [...slots.value, slot]
  if (!touched) {
    toast.add({ title: 'Slot added', description: 'Add its sessions from the calendar.', color: 'success', icon: 'i-lucide-check' })
    return
  }
  const { title, description } = touchedToast(touched, 'Saved')
  toast.add({ title, description, color: 'success', icon: 'i-lucide-check' })
}

function removed(slot: ScheduleSlot, result: SlotDeleted) {
  slots.value = slots.value.filter(s => s.id !== slot.id)
  const { title, description } = touchedToast(result, 'Slot deleted')
  toast.add({ title, description, color: 'neutral', icon: 'i-lucide-trash-2' })
}

// --- Workshop types --------------------------------------------------------------

const workshopTypes = computed(() => programs.value
  .filter(p => p.kind === 'workshop')
  .sort((a, b) => Number(a.archived) - Number(b.archived) || a.sort_order - b.sort_order || a.name.localeCompare(b.name)))

const typeOpen = ref(false)
const editingType = ref<Program | null>(null)

function openType(program: Program | null) {
  if (!writable.value) {
    return
  }
  editingType.value = program
  typeOpen.value = true
}

async function typeSaved(program: Program) {
  toast.add({ title: `${program.name} saved`, color: 'success', icon: 'i-lucide-check' })
  await refreshLookups('programs')
  await load()
}

async function typeRemoved(program: Program) {
  toast.add({ title: `${program.name} deleted`, color: 'neutral', icon: 'i-lucide-trash-2' })
  await refreshLookups('programs')
}

function typeSubtitle(program: Program) {
  const used = slots.value.filter(s => s.program_id === program.id && s.active)
  return [
    program.archived ? 'Archived' : null,
    program.price !== null ? `${formatMoney(program.price, program.currency)}${program.child_price !== null ? ` · child ${formatNumber(program.child_price)}` : ''}` : 'No price',
    used.length ? used.map(s => s.label ?? WEEKDAYS[s.weekday]!.short).join(', ') : 'in no slot'
  ].filter(Boolean).join(' · ')
}

// --- Generate --------------------------------------------------------------------

const generateOpen = ref(false)

async function generated(_result: GenerateResult) {
  await load()
}
</script>

<template>
  <AppPage
    title="Weekly Schedule"
    back="Settings"
    back-to="/settings"
    description="The week as it repeats. The calendar adds its sessions month by month; a change here updates the upcoming ones."
    :add="false"
  >
    <template #actions>
      <UButton
        to="/studio/calendar"
        icon="i-lucide-calendar-range"
        color="neutral"
        variant="ghost"
        aria-label="Open the calendar"
        class="max-sm:px-1.5"
      >
        <span class="max-sm:sr-only">Calendar</span>
      </UButton>
      <UButton
        v-if="writable"
        icon="i-lucide-calendar-plus"
        color="neutral"
        variant="outline"
        aria-label="Generate Sessions for any dates"
        class="max-sm:px-1.5"
        @click="generateOpen = true"
      >
        <span class="max-sm:sr-only">Generate Sessions</span>
      </UButton>
    </template>

    <!-- 1. The week in figures -->
    <div
      class="ax-kpis ax-stagger"
      style="--ax-kpis: 4"
    >
      <KpiTile
        label="Slots a week"
        icon="i-lucide-calendar-range"
        color="red"
        :value="loading ? null : active.length"
        :alert="incomplete ? `${incomplete} incomplete` : null"
        :foot="slots.length > active.length ? `${slots.length - active.length} off` : `${new Set(active.map(s => s.weekday)).size} days`"
      />
      <KpiTile
        label="Workshop seats"
        icon="i-lucide-hand"
        color="orange"
        :value="loading ? null : seatsOf(workshopSlots)"
        :foot="`a week · ${workshopSlots.length} ${workshopSlots.length === 1 ? 'slot' : 'slots'}`"
      />
      <KpiTile
        label="Course seats"
        icon="i-lucide-graduation-cap"
        color="teal"
        :value="loading ? null : seatsOf(courseSlots)"
        :foot="`a week · ${courseSlots.length} ${courseSlots.length === 1 ? 'slot' : 'slots'}`"
      />
      <KpiTile
        label="Sessions ahead"
        icon="i-lucide-calendar-check"
        :value="loading ? null : upcoming"
        foot="made from the schedule"
        to="/studio/calendar"
      />
    </div>

    <!-- 2. The slots, a band a day -->
    <DataTable
      v-model:tab="tab"
      class="ax-rise"
      style="--ax-i: 2"
      :rows="visible"
      :columns="columns"
      :row-key="(s: ScheduleSlot) => s.id"
      :tabs="tabs"
      tabs-label="Kind of slot"
      :groups="groups"
      default-group="day"
      :loading="loading"
      :row-class="(s: ScheduleSlot) => !s.active && 'opacity-60'"
      storage-key="settings-schedule"
      export-name="weekly-schedule"
      @open="(s: ScheduleSlot) => openSlot(s)"
    >
      <template #tools>
        <UButton
          v-if="writable"
          label="Add Slot"
          icon="i-lucide-plus"
          color="primary"
          variant="soft"
          size="sm"
          class="rounded-full"
          @click="openSlot(null)"
        />
      </template>

      <template #band="{ band }">
        <span class="dt-band__title">{{ weekdayName(Number(band.key)) }}</span>
        <span class="dt-band__n">{{ band.rows.length }}</span>
        <span class="dt-band__hint">{{ seatsOf(band.rows.filter(s => s.active)) || '—' }} seats</span>
        <button
          v-if="writable"
          type="button"
          class="ax-icon-btn ms-auto size-6!"
          :aria-label="`Add a slot on ${weekdayName(Number(band.key))}`"
          :title="`Add a slot on ${weekdayName(Number(band.key))}`"
          @click.stop="openSlot(null, Number(band.key))"
        >
          <UIcon
            name="i-lucide-plus"
            class="ax-i ax-i--14"
          />
        </button>
      </template>

      <template #cell-time="{ row }">
        <span class="font-mono text-[12.5px] text-ink">{{ slotTime(row) ?? '—' }}</span>
      </template>
      <template #cell-label="{ row }">
        <span
          class="dt-c__text"
          :class="row.label ? 'font-medium text-ink' : 'text-ink-3'"
        >{{ row.label ?? weekdayName(row.weekday) }}</span>
      </template>
      <template #cell-program="{ row }">
        <span
          v-if="row.program"
          class="ax-cell"
        >
          <StatusDot
            :color="tileColorOf(row.program.color)"
            :label="row.program.name"
            bare
          />
          <span class="ax-cell__sub">{{ programKindLabel(row.program.kind) }}</span>
        </span>
        <StatusDot
          v-else
          tone="progress"
          label="Not set yet"
          bare
        />
        <StatusDot
          v-if="row.program && !row.start_time"
          tone="progress"
          label="no time"
          bare
          class="ms-2"
        />
      </template>
      <template #cell-people="{ row }">
        <span class="tabular-nums text-ink">{{ row.min_people ?? '–' }}–{{ row.max_people ?? row.program?.capacity ?? '–' }}</span>
      </template>
      <template #cell-adult="{ row }">
        <span
          class="font-mono text-[12.5px]"
          :class="row.adult_price === null ? 'text-ink-2' : 'text-ink'"
          :title="`${row.adult_price === null ? 'The program’s price' : 'The slot’s own price'}${isCourse(row) ? ' for a block of classes' : ''}`"
        >{{ priceText(row.effective_adult_price, row.adult_price, row.program?.currency ?? 'RSD') }}<span
          v-if="isCourse(row) && row.effective_adult_price !== null"
          class="font-sans text-[11.5px] text-ink-3"
        > / block</span></span>
      </template>
      <template #cell-child="{ row }">
        <span
          class="font-mono text-[12.5px]"
          :class="row.child_price === null ? 'text-ink-2' : 'text-ink'"
          :title="row.child_price === null ? 'The program’s price' : 'The slot’s own price'"
        >{{ priceText(row.effective_child_price, row.child_price, row.program?.currency ?? 'RSD') }}</span>
      </template>
      <template #cell-team="{ row }">
        <CalendarFaces
          v-if="row.team.length"
          :team="row.team"
        />
        <span
          v-else
          class="dt-c__none"
        >—</span>
      </template>
      <template #cell-upcoming="{ row }">
        <span class="tabular-nums text-ink-2">{{ row.upcoming_sessions || '—' }}</span>
      </template>

      <template #phone-row="{ row }">
        <span class="flex items-center gap-3">
          <span class="flex w-11 shrink-0 flex-col tabular-nums">
            <span class="text-[14px] font-semibold text-ink">{{ row.start_time ?? '—' }}</span>
            <span class="text-[12px] text-ink-3">{{ row.end_time ?? '' }}</span>
          </span>
          <span
            class="h-9 w-1 shrink-0 rounded-full"
            :style="{ background: row.program ? toneVar(tileColorOf(row.program.color)) : 'var(--wb-line-strong)' }"
            aria-hidden="true"
          />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[15px] font-medium text-ink">{{ row.label ?? weekdayName(row.weekday) }}<span
              v-if="!row.active"
              class="text-ink-3"
            > · off</span></span>
            <span class="block truncate text-[13px] text-ink-3">{{ slotSubtitle(row) }}</span>
          </span>
          <span class="flex shrink-0 flex-col items-end gap-1">
            <CalendarFaces :team="row.team" />
            <StatusDot
              v-if="missing(row)"
              tone="progress"
              :label="missing(row)"
              bare
            />
          </span>
        </span>
      </template>

      <template #empty>
        <EmptyState
          compact
          icon="i-lucide-calendar-range"
          :title="slots.length ? 'Nothing here' : 'No slots yet'"
          :description="slots.length ? 'Pick another tab.' : 'Add the week’s slots once: Wednesday workshop, Thursday course… Only the day is needed.'"
        >
          <UButton
            v-if="writable && !slots.length"
            label="Add Slot"
            icon="i-lucide-plus"
            color="neutral"
            variant="outline"
            @click="openSlot(null)"
          />
        </EmptyState>
      </template>

      <template #foot>
        <UIcon
          name="i-lucide-info"
          class="size-3.5"
        />
        A slot without a program or a start time is skipped when sessions are made. Prices with a dot are the slot’s own; the others are the program’s. A course’s price is per block of classes.
      </template>
    </DataTable>

    <!-- 3. Workshop types · making sessions -->
    <div class="grid gap-4 lg:grid-cols-2 lg:items-start lg:gap-5">
      <ListSection
        header="Workshop types"
        :count="workshopTypes.filter(p => !p.archived).length"
        footer="A type is a workshop program: its price and colour are where a slot and a booking start. Rename one here; it changes everywhere."
      >
        <ListRow
          v-for="program in workshopTypes"
          :key="program.id"
          :title="program.name"
          :subtitle="typeSubtitle(program)"
          :class="program.archived && 'opacity-60'"
          :chevron="writable"
          v-on="writable ? { click: () => openType(program) } : {}"
        >
          <template #leading>
            <IconTile
              icon="i-lucide-hand"
              :color="tileColorOf(program.color)"
            />
          </template>
        </ListRow>
        <ListRow
          v-if="writable"
          title="Add Workshop Type"
          subtitle="Free theme, Wine & ceramics…"
          icon="i-lucide-plus"
          tint
          @click="openType(null)"
        />
      </ListSection>

      <ListSection
        header="Making sessions"
        footer="The calendar offers each month’s sessions not added yet. Generating is safe to repeat: a day that already has its session is skipped. Changing a slot updates its upcoming sessions, except one changed on its own page."
      >
        <ListRow
          v-if="writable"
          title="Generate Sessions"
          subtitle="Any dates — a preview first. Months are filled from the calendar"
          icon="i-lucide-calendar-plus"
          tint
          @click="generateOpen = true"
        />
        <ListRow
          title="Calendar"
          subtitle="The month: who is coming, what needs people, free places"
          icon="i-lucide-calendar-range"
          icon-color="red"
          to="/studio/calendar"
        />
        <ListRow
          title="Courses"
          subtitle="Course blocks, members and make-ups"
          icon="i-lucide-graduation-cap"
          icon-color="teal"
          to="/studio/courses"
        />
      </ListSection>
    </div>

    <ScheduleSlotForm
      v-model:open="slotOpen"
      :editing="editing"
      :weekday="newDay"
      :programs="programs"
      @saved="saved"
      @removed="removed"
    />
    <StudioProgramForm
      v-model:open="typeOpen"
      :program="editingType"
      kind="workshop"
      @saved="typeSaved"
      @removed="typeRemoved"
    />
    <ScheduleGenerateSheet
      v-model:open="generateOpen"
      @created="generated"
    />
  </AppPage>
</template>
