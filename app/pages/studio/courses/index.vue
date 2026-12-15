<script setup lang="ts">
import type { DtColumn, DtGroup, DtTab, DtTotal } from '~/utils/dataTable'
import type { Enrollment, EnrollmentResult, EnrollmentStatus } from '~/composables/useStudio'

/**
 * Courses — the course blocks, in the Clean list recipe (docs/style.md → A
 * list page): who bought 4 classes (for themselves or a family), how many
 * they have used and have left, and whether the block is paid.
 *
 * - the bar: Studio › Courses with the count; "New Block" on the right;
 * - **KPI tiles** over what the tab shows: blocks, classes left, classes
 *   still to book, money due;
 * - **one sheet**: the states as tabs (Active · Finished · Cancelled · All,
 *   `?status=`), the courses as pills (`?program=`), the search well, a
 *   band per course; a row opens the block.
 */
const route = useRoute()
const router = useRouter()
const api = useStudio()
const { can } = useAuth()
const toast = useToast()
const { programs, ensure } = useLookups()

const STATUS_TABS: { key: EnrollmentStatus | 'all', label: string }[] = [
  { key: 'active', label: 'Active' },
  { key: 'finished', label: 'Finished' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'all', label: 'All' }
]

const status = computed<string>({
  get: () => (['finished', 'cancelled', 'all'].includes(String(route.query.status)) ? String(route.query.status) : 'active'),
  set: value => router.replace({ query: { ...route.query, status: value === 'active' ? undefined : value } })
})
const programFilter = computed(() => (route.query.program as string | undefined) || undefined)
const search = ref('')

/** Every block (the tabs count them all); the state and the course are filtered here */
const blocks = ref<Enrollment[]>([])
const loading = ref(true)

async function load() {
  loading.value = true
  try {
    const list = await api.enrollments({})
    blocks.value = list.map(r => r.enrollment)
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the blocks'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  load()
  ensure('programs', 'accounts')
})

function setProgram(id: string | undefined) {
  router.replace({ query: { ...route.query, program: id } })
}

/** The blocks the course pill and the search let through, before the state tab */
const narrowed = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return blocks.value.filter(block =>
    (!programFilter.value || block.program.id === programFilter.value)
    && (!needle || [block.client.name, block.program.name, ...block.members.map(m => m.name)].some(t => t.toLowerCase().includes(needle)))
  )
})

const visible = computed(() => narrowed.value.filter(b => status.value === 'all' || b.status === status.value))

const tabs = computed<DtTab[]>(() => STATUS_TABS
  .map(t => ({
    key: t.key,
    label: t.label,
    n: t.key === 'all' ? narrowed.value.length : narrowed.value.filter(b => b.status === t.key).length,
    sep: t.key === 'all'
  }))
  .filter(t => t.key !== 'cancelled' || t.n || status.value === 'cancelled'))

/** The courses that have blocks, as pills */
const courses = computed(() => {
  const map = new Map<string, { id: string, name: string, color: string | null }>()
  for (const block of blocks.value) {
    map.set(block.program.id, { id: block.program.id, name: block.program.name, color: block.program.color })
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name))
})

function who(block: Enrollment) {
  const names = block.members.map(m => m.name)
  return names.length === 1 && names[0] === block.client.name ? block.client.name : `${block.client.name} → ${names.join(', ')}`
}

const classesLeft = (block: Enrollment) => block.members.reduce((sum, m) => sum + m.left, 0)
const classesAll = (block: Enrollment) => block.classes_per_block * block.members.length
const toSchedule = (block: Enrollment) => block.members.reduce((sum, m) => sum + m.to_schedule, 0)

function classesLine(block: Enrollment) {
  const per = block.members.length > 1 ? ` (${block.members.length} members)` : ''
  return [`${classesLeft(block)} of ${classesAll(block)} left${per}`, toSchedule(block) ? `${toSchedule(block)} to schedule` : null, `from ${shortDate(block.starts_on)}`].filter(Boolean).join(' · ')
}

function statePill(block: Enrollment) {
  return block.status !== 'active'
    ? { label: ENROLLMENT_STATUSES[block.status].label, tone: ENROLLMENT_STATUSES[block.status].tone }
    : paymentPill(block.payment, block.currency)
}

/** What the shown blocks add up to: people, classes left and still to book, money due */
const kpis = computed(() => {
  const shown = visible.value
  const currency = shown[0]?.currency ?? 'RSD'
  const open = shown.filter(b => b.status !== 'cancelled')
  return {
    blocks: shown.length,
    people: shown.reduce((sum, b) => sum + b.members.length, 0),
    left: open.reduce((sum, b) => sum + classesLeft(b), 0),
    toBook: open.reduce((sum, b) => sum + toSchedule(b), 0),
    due: open.filter(b => b.currency === currency).reduce((sum, b) => sum + Math.max(b.payment.due ?? 0, 0), 0),
    unpaid: open.filter(b => (b.payment.due ?? 0) > 0).length,
    currency
  }
})

const columns = computed<DtColumn<Enrollment>[]>(() => [
  { key: 'who', label: 'Who', width: 280, min: 180, flex: true, locked: true, freeze: true, sort: b => who(b).toLowerCase(), text: who },
  { key: 'course', label: 'Course', width: 180, sort: b => b.program.name, text: b => b.program.name },
  { key: 'left', label: 'Left', width: 90, align: 'right', sort: classesLeft, text: b => `${classesLeft(b)} / ${classesAll(b)}` },
  { key: 'schedule', label: 'To book', width: 90, align: 'right', sort: toSchedule, text: b => String(toSchedule(b) || '') },
  { key: 'from', label: 'From', width: 110, sort: b => b.starts_on, first: 'desc', text: b => shortDate(b.starts_on) ?? b.starts_on },
  { key: 'total', label: 'Price', width: 130, align: 'right', sort: b => b.total ?? 0, first: 'desc', text: b => (b.total !== null ? `${formatNumber(b.total)} ${b.currency}` : ''), csv: b => (b.total !== null ? String(b.total) : ''), off: true },
  { key: 'state', label: 'Payment', width: 124, locked: true, end: true, text: b => statePill(b).label }
])

const groups: DtGroup<Enrollment>[] = [
  { key: 'course', label: 'Course', icon: 'i-lucide-graduation-cap', by: b => b.program.name },
  { key: 'state', label: 'State', icon: 'i-lucide-circle-dot', by: b => ENROLLMENT_STATUSES[b.status].label }
]

const totals = computed<DtTotal[]>(() => [
  { value: `${visible.value.length} ${visible.value.length === 1 ? 'block' : 'blocks'}`, strong: true },
  ...(kpis.value.due ? [{ value: `${formatNumber(kpis.value.due)} due`, icon: 'i-lucide-hand-coins', title: `Due, ${kpis.value.currency}` }] : [])
])

const colorOfCourse = (name: string) => courses.value.find(c => c.name === name)?.color ?? null

const formOpen = ref(false)

async function saved(result: EnrollmentResult) {
  toast.add({
    title: 'Block added',
    description: result.entry ? `${formatMoney(result.entry.amount, result.entry.currency)} paid — in Money.` : `${result.enrollment.classes.length} classes booked.`,
    color: 'success',
    icon: 'i-lucide-layers'
  })
  await navigateTo(`/studio/courses/${result.enrollment.id}`)
}

useQuickActions().consumeAdd(['enrollment'] as const, () => {
  formOpen.value = true
})

const programName = computed(() => programs.value.find(p => p.id === programFilter.value)?.name)
</script>

<template>
  <AppPage
    title="Courses"
    :count="loading ? null : visible.length"
    :description="programName ? `Blocks of ${programName}` : undefined"
  >
    <template
      v-if="can('member')"
      #actions
    >
      <UButton
        label="New Block"
        aria-label="New Block"
        icon="i-lucide-layers"
        color="neutral"
        variant="outline"
        size="sm"
        :ui="{ label: 'max-sm:hidden' }"
        @click="formOpen = true"
      />
    </template>

    <!-- What the tab shows adds up to -->
    <div
      class="ax-kpis ax-stagger"
      style="--ax-kpis: 4"
    >
      <KpiTile
        label="Blocks"
        icon="i-lucide-layers"
        color="teal"
        :value="loading ? null : kpis.blocks"
        :foot="`${kpis.people} ${kpis.people === 1 ? 'person' : 'people'}`"
      />
      <KpiTile
        label="Classes left"
        icon="i-lucide-graduation-cap"
        color="teal"
        :value="loading ? null : kpis.left"
        foot="Bought, not yet used"
      />
      <KpiTile
        label="To book"
        icon="i-lucide-calendar-plus"
        color="red"
        :value="loading ? null : kpis.toBook"
        :alert="kpis.toBook ? 'Not booked yet' : null"
        :foot="kpis.toBook ? null : 'All on a session'"
      />
      <KpiTile
        label="Due"
        icon="i-lucide-hand-coins"
        color="green"
        :value="loading ? null : formatMoney(kpis.due, kpis.currency)"
        :foot="kpis.unpaid ? `${kpis.unpaid} ${kpis.unpaid === 1 ? 'block' : 'blocks'} not paid` : 'Every block paid'"
      />
    </div>

    <!-- The blocks: states as tabs, courses as pills, a band per course -->
    <DataTable
      v-model:tab="status"
      class="ax-rise"
      style="--ax-i: 4"
      :rows="visible"
      :columns="columns"
      :row-key="(b: Enrollment) => b.id"
      :tabs="tabs"
      tabs-label="State of the block"
      :groups="groups"
      default-group="course"
      :totals="totals"
      :loading="loading"
      storage-key="courses"
      export-name="course-blocks"
      @open="(b: Enrollment) => navigateTo(`/studio/courses/${b.id}`)"
    >
      <template #tabs-end>
        <SearchWell
          v-model="search"
          placeholder="Search people or course"
        />
      </template>

      <template #tools>
        <template v-if="courses.length > 1 || programFilter">
          <button
            v-for="c in courses"
            :key="c.id"
            type="button"
            class="dt-pill"
            :class="programFilter === c.id && 'dt-pill--on'"
            :aria-pressed="programFilter === c.id"
            @click="setProgram(programFilter === c.id ? undefined : c.id)"
          >
            <span
              class="ax-dot"
              :style="{ '--tone': toneVar(tileColorOf(c.color)) }"
              aria-hidden="true"
            />
            {{ c.name }}
            <UIcon
              v-if="programFilter === c.id"
              name="i-lucide-x"
              class="dt-ic dt-pill__x"
            />
          </button>
        </template>
      </template>

      <template #band="{ group, band }">
        <span
          v-if="group === 'course'"
          class="ax-dot"
          :style="{ '--tone': toneVar(tileColorOf(colorOfCourse(band.key))) }"
          aria-hidden="true"
        />
        <span class="dt-band__title">{{ band.key }}</span>
        <span class="dt-band__n">{{ band.rows.length }}</span>
      </template>

      <template #cell-who="{ row }">
        <span class="ax-cell">
          <IconTile
            icon="i-lucide-layers"
            :color="tileColorOf(row.program.color)"
            size="sm"
          />
          <span class="min-w-0">
            <span class="ax-cell__title block">{{ who(row) }}</span>
            <span
              v-if="row.note"
              class="ax-cell__sub block"
            >{{ row.note }}</span>
          </span>
        </span>
      </template>
      <template #cell-course="{ row }">
        <StatusDot
          :color="tileColorOf(row.program.color)"
          :label="row.program.name"
          bare
        />
      </template>
      <template #cell-left="{ row }">
        <span class="tabular-nums text-ink">{{ classesLeft(row) }}</span>
        <span class="tabular-nums text-ink-3">&nbsp;/ {{ classesAll(row) }}</span>
      </template>
      <template #cell-schedule="{ row }">
        <span
          v-if="toSchedule(row)"
          class="font-medium tabular-nums text-amber"
        >{{ toSchedule(row) }}</span>
        <span
          v-else
          class="dt-c__none"
        >—</span>
      </template>
      <template #cell-total="{ row }">
        <template v-if="row.total !== null">
          <span class="font-mono">{{ formatNumber(row.total) }}</span>
          <span class="ms-1 text-[11px] text-ink-3">{{ row.currency }}</span>
        </template>
        <span
          v-else
          class="dt-c__none"
        >—</span>
      </template>
      <template #cell-state="{ row }">
        <StatePill v-bind="statePill(row)" />
      </template>

      <!-- A phone: two lines a row -->
      <template #phone-row="{ row }">
        <span class="flex items-center gap-3">
          <IconTile
            icon="i-lucide-layers"
            :color="tileColorOf(row.program.color)"
          />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[15px] font-medium text-ink">{{ who(row) }}</span>
            <span class="block truncate text-[13px] text-ink-3">{{ classesLine(row) }}</span>
          </span>
          <span class="shrink-0">
            <StatePill v-bind="statePill(row)" />
          </span>
        </span>
      </template>

      <template #empty>
        <EmptyState
          compact
          icon="i-lucide-layers"
          :title="search || programFilter ? 'Nothing matches' : status === 'active' ? 'No active blocks' : 'No blocks'"
          description="A block is 4 classes of a course, bought at once — for one person or a family."
        >
          <UButton
            v-if="programFilter"
            label="Show Every Course"
            color="neutral"
            variant="outline"
            @click="setProgram(undefined)"
          />
          <UButton
            v-else-if="can('member') && !search"
            label="New Block"
            color="neutral"
            variant="outline"
            @click="formOpen = true"
          />
        </EmptyState>
      </template>

      <template #foot>
        <UIcon
          name="i-lucide-info"
          class="size-3.5"
        />
        To book: classes bought, not yet on a session. A row opens the block.
      </template>
    </DataTable>

    <StudioEnrollmentForm
      v-model:open="formOpen"
      :program-id="programFilter"
      pay-now
      @saved="saved"
    />
  </AppPage>
</template>
