<script setup lang="ts">
import type { Program, ProgramKind } from '~/composables/useStudio'

/**
 * Programs — what the studio offers: one-off workshops (a wheel-throwing
 * evening), courses sold in blocks of classes, events (a kids' birthday, a
 * team building) and services (kiln firing). Each carries the prices,
 * places and length its sessions and bookings start from. Archived rather
 * than deleted once it has run.
 */
const api = useStudio()
const { can } = useAuth()
const toast = useToast()

const programs = ref<Program[]>([])
const loading = ref(true)
const showArchived = ref(false)

onMounted(async () => {
  try {
    programs.value = await api.programs()
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the programs'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
})

const archivedCount = computed(() => programs.value.filter(p => p.archived).length)

function listOf(kind: ProgramKind) {
  return programs.value
    .filter(p => p.kind === kind && (showArchived.value || !p.archived))
    .sort((a, b) => Number(a.archived) - Number(b.archived) || a.sort_order - b.sort_order || a.name.localeCompare(b.name))
}

const GROUPS = [
  { kind: 'workshop' as const, title: 'Workshops', icon: 'i-lucide-hand', empty: 'No workshops yet — a wheel-throwing evening.' },
  { kind: 'course' as const, title: 'Courses', icon: 'i-lucide-graduation-cap', empty: 'No courses yet — classes sold in blocks (4 a month).' },
  { kind: 'event' as const, title: 'Events', icon: 'i-lucide-party-popper', empty: 'No events yet — a kids’ birthday, a team building.' },
  { kind: 'service' as const, title: 'Services', icon: 'i-lucide-flame', empty: 'No services yet — kiln firing, glazing; sold like a product.' }
]

/** "4,000 RSD · child 3,000 · 8 places · 2h", "12,000 RSD / 4 classes" */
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
</script>

<template>
  <AppPage
    title="Programs"
    description="What the studio offers. A session is one of these on a day and time."
  >
    <ListSection v-if="can('member')">
      <ListRow
        title="Add Program"
        icon="i-lucide-plus"
        tint
        @click="open(null)"
      />
    </ListSection>

    <!-- The four kinds side by side on a Mac -->
    <div class="grid gap-7 xl:grid-cols-2 xl:items-start xl:gap-8">
      <ListSection
        v-for="group in GROUPS"
        :key="group.kind"
        :footer="!loading && !listOf(group.kind).length ? group.empty : undefined"
      >
        <template #header>
          {{ group.title }}<template v-if="listOf(group.kind).length">
            · {{ listOf(group.kind).filter(p => !p.archived).length }}
          </template>
        </template>

        <div
          v-if="loading"
          class="px-4 py-3.5"
        >
          <USkeleton class="h-4 w-1/2" />
        </div>

        <ListRow
          v-for="program in listOf(group.kind)"
          :key="program.id"
          v-on="can('member') ? { click: () => open(program) } : {}"
        >
          <template #leading>
            <StudioProgramDot
              :color="program.color"
              :icon="group.icon"
              :class="program.archived ? 'opacity-40' : ''"
            />
          </template>

          <span
            class="block truncate text-body"
            :class="program.archived ? 'text-muted line-through decoration-dimmed' : 'text-highlighted'"
          >{{ program.name }}</span>
          <span class="mt-0.5 block truncate text-subhead text-muted tabular-nums">{{ factsOf(program) }}</span>

          <template
            v-if="group.kind !== 'service'"
            #value
          >
            <span
              :class="program.upcoming_count ? 'text-primary' : 'text-muted'"
              :title="sessionsTitle(program)"
            >{{ program.upcoming_count ? `${program.upcoming_count} ahead` : `${program.session_count} ${program.session_count === 1 ? 'session' : 'sessions'}` }}</span>
          </template>
        </ListRow>

        <div
          v-if="!loading && !listOf(group.kind).length"
          class="flex min-h-11 items-center px-4 text-subhead text-dimmed"
        >
          No {{ group.title.toLowerCase() }} yet
        </div>
      </ListSection>
    </div>

    <ListSection
      v-if="archivedCount"
      footer="Archived programs keep their sessions; they are not offered for new ones."
    >
      <FieldRow :label="`Show Archived (${archivedCount})`">
        <USwitch
          v-model="showArchived"
          aria-label="Show archived programs"
        />
      </FieldRow>
    </ListSection>

    <StudioProgramForm
      v-model:open="formOpen"
      :program="editing"
      @saved="saved"
      @removed="removed"
    />
  </AppPage>
</template>
