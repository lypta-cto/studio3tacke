<script setup lang="ts">
import type { DtColumn, DtGroup, DtTab } from '~/utils/dataTable'
import type { Program, ProgramKind } from '~/composables/useStudio'

/**
 * Programs — what the studio offers: one-off workshops (a wheel-throwing
 * evening), courses sold in blocks of classes, events (a kids' birthday, a
 * team building) and services (kiln firing). Each carries the prices,
 * places and length its sessions and bookings start from. Archived rather
 * than deleted once it has run.
 *
 * The Clean list recipe: a KPI tile per kind (it filters), then one sheet
 * with the kinds as tabs (`?kind=`), the search well, an "Archived" pill,
 * a band per kind on "All"; a program's own colour on its tile and dot.
 */
const route = useRoute()
const router = useRouter()
const api = useStudio()
const { can } = useAuth()
const toast = useToast()

const programs = ref<Program[]>([])
const loading = ref(true)
const showArchived = ref(false)
const search = ref('')

onMounted(async () => {
  try {
    programs.value = await api.programs()
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the programs'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
})

const KINDS = ['workshop', 'course', 'event', 'service'] as const

const kind = computed<ProgramKind | 'all'>({
  get: () => (KINDS as readonly string[]).includes(String(route.query.kind)) ? route.query.kind as ProgramKind : 'all',
  set: value => router.replace({ query: { ...route.query, kind: value === 'all' ? undefined : value } })
})

const archivedCount = computed(() => programs.value.filter(p => p.archived).length)

const GROUPS: { kind: ProgramKind, title: string, icon: string, color: 'red' | 'teal' | 'pink' | 'orange', empty: string }[] = [
  { kind: 'workshop', title: 'Workshops', icon: 'i-lucide-hand', color: 'red', empty: 'A wheel-throwing evening.' },
  { kind: 'course', title: 'Courses', icon: 'i-lucide-graduation-cap', color: 'teal', empty: 'Classes sold in blocks (4 a month).' },
  { kind: 'event', title: 'Events', icon: 'i-lucide-party-popper', color: 'pink', empty: 'A kids’ birthday, a team building.' },
  { kind: 'service', title: 'Services', icon: 'i-lucide-flame', color: 'orange', empty: 'Kiln firing, glazing; sold like a product.' }
]

const groupOf = (k: ProgramKind) => GROUPS.find(g => g.kind === k) ?? GROUPS[0]!

/** Archived and search applied, before the tab */
const narrowed = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return programs.value
    .filter(p => (showArchived.value || !p.archived) && (!needle || p.name.toLowerCase().includes(needle)))
    .sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || Number(a.archived) - Number(b.archived) || a.sort_order - b.sort_order || a.name.localeCompare(b.name))
})

const visible = computed(() => narrowed.value.filter(p => kind.value === 'all' || p.kind === kind.value))

const tabs = computed<DtTab[]>(() => [
  { key: 'all', label: 'All', n: narrowed.value.length },
  ...GROUPS.map(g => ({ key: g.kind, label: g.title, n: narrowed.value.filter(p => p.kind === g.kind).length }))
])

const activeOf = (k: ProgramKind) => programs.value.filter(p => p.kind === k && !p.archived)
const aheadOf = (k: ProgramKind) => activeOf(k).reduce((sum, p) => sum + p.upcoming_count, 0)

function toggleKind(k: ProgramKind) {
  kind.value = kind.value === k ? 'all' : k
}

/** "4,000 RSD / 4 classes · child 3,000" */
function priceOf(program: Program) {
  if (program.price === null) {
    return null
  }
  return `${formatNumber(program.price)}${program.kind === 'course' ? ` / ${program.classes_per_block ?? 4} classes` : ''}`
}

/** "Team building · 8 places · 2h" — the phone's second line */
function factsOf(program: Program) {
  if (program.kind === 'service') {
    return program.price === null ? 'No price' : formatMoney(program.price, program.currency)
  }
  return [
    program.kind === 'event' ? eventTypeLabel(program.event_type) : null,
    program.price === null ? null : `${formatMoney(program.price, program.currency)}${program.kind === 'course' ? ` / ${program.classes_per_block ?? 4} classes` : ''}`,
    program.child_price === null ? null : `child ${formatNumber(program.child_price)}`,
    program.capacity ? `${program.capacity} places` : null,
    durationLabel(program.duration_minutes)
  ].filter(Boolean).join(' · ')
}

function sessionsTitle(program: Program) {
  const parts = [`${program.session_count} ${program.session_count === 1 ? 'session' : 'sessions'}`]
  if (program.upcoming_count) {
    parts.push(`${program.upcoming_count} ahead`)
  }
  if (program.last_session) {
    parts.push(`last ${longDate(dayOfIso(program.last_session))}`)
  }
  return parts.join(' · ')
}

const sessionsLabel = (p: Program) => (p.upcoming_count ? `${p.upcoming_count} ahead` : `${p.session_count} ${p.session_count === 1 ? 'session' : 'sessions'}`)

const columns: DtColumn<Program>[] = [
  { key: 'name', label: 'Program', width: 260, min: 160, flex: true, locked: true, freeze: true, sort: p => p.name.toLowerCase(), text: p => p.name },
  { key: 'kind', label: 'Kind', width: 120, sort: p => KINDS.indexOf(p.kind), text: p => (p.kind === 'event' && p.event_type ? eventTypeLabel(p.event_type) : programKindLabel(p.kind)) },
  { key: 'price', label: 'Price', width: 150, align: 'right', sort: p => p.price, text: p => priceOf(p) ?? '', csv: p => (p.price === null ? '' : String(p.price)) },
  { key: 'child', label: 'Child', width: 90, align: 'right', sort: p => p.child_price, text: p => (p.child_price === null ? '' : formatNumber(p.child_price)), off: true },
  { key: 'places', label: 'Places', width: 80, align: 'right', sort: p => p.capacity, text: p => (p.capacity ? String(p.capacity) : '') },
  { key: 'length', label: 'Length', width: 90, sort: p => p.duration_minutes, text: p => (p.kind === 'service' ? '' : durationLabel(p.duration_minutes)) },
  { key: 'sessions', label: 'Sessions', width: 120, align: 'right', sort: p => p.upcoming_count * 1000 + p.session_count, first: 'desc', text: p => (p.kind === 'service' ? '' : sessionsLabel(p)) }
]

const groups: DtGroup<Program>[] = [
  { key: 'kind', label: 'Kind', icon: 'i-lucide-layers', by: p => p.kind, rank: key => KINDS.indexOf(key as ProgramKind) }
]

const formOpen = ref(false)
const editing = ref<Program | null>(null)

function open(program: Program | null) {
  if (!can('member')) {
    return
  }
  editing.value = program
  formOpen.value = true
}

function saved(program: Program) {
  programs.value = programs.value.some(p => p.id === program.id)
    ? programs.value.map(p => (p.id === program.id ? program : p))
    : [...programs.value, program]
}

function removed(program: Program) {
  programs.value = programs.value.filter(p => p.id !== program.id)
}
</script>

<template>
  <AppPage
    title="Programs"
    back="Settings"
    back-to="/settings"
    :heading="false"
    :count="loading ? null : programs.filter(p => !p.archived).length"
  >
    <template
      v-if="can('member')"
      #actions
    >
      <UButton
        icon="i-lucide-layers"
        color="neutral"
        variant="outline"
        size="sm"
        aria-label="Add Program"
        @click="open(null)"
      >
        <span class="hidden sm:inline">Add Program</span>
      </UButton>
    </template>

    <!-- A tile per kind: how many, how many sessions ahead; it filters -->
    <div
      class="ax-kpis ax-stagger"
      style="--ax-kpis: 4"
    >
      <KpiTile
        v-for="g in GROUPS"
        :key="g.kind"
        :label="g.title"
        :icon="g.icon"
        :color="g.color"
        :value="loading ? null : activeOf(g.kind).length"
        :foot="loading ? ' ' : g.kind === 'service' ? 'Sold like a product' : aheadOf(g.kind) ? `${aheadOf(g.kind)} ${aheadOf(g.kind) === 1 ? 'session' : 'sessions'} ahead` : 'Nothing ahead'"
        :active="kind === g.kind"
        @click="toggleKind(g.kind)"
      />
    </div>

    <DataTable
      v-model:tab="kind"
      class="ax-rise"
      style="--ax-i: 4"
      :rows="visible"
      :columns="columns"
      :row-key="(p: Program) => p.id"
      :tabs="tabs"
      tabs-label="Kind of program"
      :groups="groups"
      default-group="kind"
      :loading="loading"
      storage-key="programs"
      export-name="programs"
      :row-class="(p: Program) => p.archived && 'opacity-60'"
      @open="(p: Program) => open(p)"
    >
      <template #tabs-end>
        <SearchWell
          v-model="search"
          placeholder="Search programs"
        />
      </template>

      <template
        v-if="archivedCount"
        #tools
      >
        <button
          type="button"
          class="dt-pill"
          :class="showArchived && 'dt-pill--on'"
          :aria-pressed="showArchived"
          @click="showArchived = !showArchived"
        >
          <UIcon
            name="i-lucide-archive"
            class="dt-ic"
          />
          Archived · {{ archivedCount }}
          <UIcon
            v-if="showArchived"
            name="i-lucide-x"
            class="dt-ic dt-pill__x"
          />
        </button>
      </template>

      <template #band="{ band }">
        <span
          class="ax-dot"
          :style="{ '--tone': toneVar(groupOf(band.key as ProgramKind).color) }"
        />
        <span class="dt-band__title">{{ groupOf(band.key as ProgramKind).title }}</span>
        <span class="dt-band__n">{{ band.rows.length }}</span>
      </template>

      <template #cell-name="{ row }">
        <span class="ax-cell">
          <IconTile
            :icon="groupOf(row.kind).icon"
            :color="row.archived ? 'gray' : tileColorOf(row.color)"
            size="sm"
          />
          <span class="min-w-0">
            <span
              class="ax-cell__title block"
              :class="row.archived && 'line-through decoration-ink-3'"
            >{{ row.name }}</span>
            <span
              v-if="row.archived || row.description"
              class="ax-cell__sub block"
            >{{ row.archived ? 'Archived' : row.description }}</span>
          </span>
        </span>
      </template>
      <template #cell-kind="{ row }">
        <StatusDot
          :color="row.archived ? 'gray' : tileColorOf(row.color)"
          :label="row.kind === 'event' && row.event_type ? eventTypeLabel(row.event_type) : programKindLabel(row.kind)"
          bare
        />
      </template>
      <template #cell-price="{ row }">
        <template v-if="row.price !== null">
          <span class="font-mono text-ink">{{ priceOf(row) }}</span>
          <span class="ms-1 text-[11px] text-ink-3">{{ row.currency }}</span>
        </template>
        <span
          v-else
          class="dt-c__none"
        >—</span>
      </template>
      <template #cell-sessions="{ row }">
        <span
          v-if="row.kind !== 'service'"
          class="tabular-nums"
          :class="row.upcoming_count ? 'font-medium text-data' : 'text-ink-3'"
          :title="sessionsTitle(row)"
        >{{ sessionsLabel(row) }}</span>
      </template>

      <!-- A phone: two lines a row -->
      <template #phone-row="{ row }">
        <span class="flex w-full min-w-0 items-center gap-3">
          <IconTile
            :icon="groupOf(row.kind).icon"
            :color="row.archived ? 'gray' : tileColorOf(row.color)"
          />
          <span class="min-w-0 flex-1">
            <span
              class="block truncate text-[15px] font-medium"
              :class="row.archived ? 'text-ink-2 line-through decoration-ink-3' : 'text-ink'"
            >{{ row.name }}</span>
            <span class="block truncate text-[13px] text-ink-3 tabular-nums">{{ factsOf(row) }}</span>
          </span>
          <span
            v-if="row.kind !== 'service'"
            class="shrink-0 text-[12px] tabular-nums"
            :class="row.upcoming_count ? 'font-medium text-data' : 'text-ink-3'"
          >{{ sessionsLabel(row) }}</span>
        </span>
      </template>

      <template #empty>
        <EmptyState
          compact
          :icon="kind === 'all' ? 'i-lucide-layers' : groupOf(kind).icon"
          :title="search.trim() ? 'Nothing matches' : kind === 'all' ? 'No programs yet' : `No ${groupOf(kind).title.toLowerCase()} yet`"
          :description="search.trim() ? undefined : kind === 'all' ? 'What the studio offers: workshops, courses, events, services.' : groupOf(kind).empty"
        >
          <UButton
            v-if="can('member') && !search.trim()"
            label="Add Program"
            icon="i-lucide-layers"
            color="neutral"
            variant="outline"
            @click="open(null)"
          />
        </EmptyState>
      </template>

      <template #foot>
        <UIcon
          name="i-lucide-info"
          class="size-3.5"
        />
        A session is one of these on a day and time. Archived programs keep their sessions; they are not offered for new ones.
      </template>
    </DataTable>

    <StudioProgramForm
      v-model:open="formOpen"
      :program="editing"
      @saved="saved"
      @removed="removed"
    />
  </AppPage>
</template>
