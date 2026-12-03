<script setup lang="ts">
import type { Program } from '~/composables/useStudio'

/**
 * Programs — what the studio offers: one-off workshops (a wheel-throwing
 * evening, a kids' birthday, a team building) and courses that run for
 * weeks. Each carries the price, places and length its sessions and
 * bookings start from. Archived rather than deleted once it has run.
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

function listOf(kind: 'workshop' | 'course') {
  return programs.value
    .filter(p => p.kind === kind && (showArchived.value || !p.archived))
    .sort((a, b) => Number(a.archived) - Number(b.archived) || a.sort_order - b.sort_order || a.name.localeCompare(b.name))
}

const GROUPS = [
  { kind: 'workshop' as const, title: 'Workshops', icon: 'i-lucide-hand', empty: 'No workshops yet — a wheel-throwing evening, a kids’ birthday, a team building.' },
  { kind: 'course' as const, title: 'Courses', icon: 'i-lucide-graduation-cap', empty: 'No courses yet — a program that meets every week for a month or more.' }
]

// Name · price · places · length · sessions. On a phone: name (places and
// length under it) · price · sessions.
const COLUMNS = 'grid items-center gap-x-3 '
  + 'grid-cols-[minmax(0,1fr)_5.5rem_3.25rem] '
  + 'sm:grid-cols-[minmax(0,1fr)_7.5rem_4rem_4.5rem_5.5rem]'

const HEADERS = [
  { label: 'Program' },
  { label: 'Price', align: 'right' as const },
  { label: 'Places', align: 'center' as const },
  { label: 'Length', align: 'center' as const },
  { label: 'Sessions', align: 'center' as const }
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
    :breadcrumb="[{ icon: 'i-lucide-house', to: '/' }, { label: 'Studio' }, { label: 'Programs' }]"
  >
    <template #actions>
      <USwitch
        v-if="archivedCount"
        v-model="showArchived"
        :label="`Archived (${archivedCount})`"
        size="sm"
      />
      <UButton
        v-if="can('member')"
        icon="i-lucide-plus"
        label="New program"
        @click="open(null)"
      />
    </template>

    <SheetCard
      v-for="group in GROUPS"
      :key="group.kind"
      :title="group.title"
      :icon="group.icon"
      :count="listOf(group.kind).filter(p => !p.archived).length"
      :columns="COLUMNS"
      :headers="HEADERS"
      :loading="loading"
      :is-empty="!listOf(group.kind).length"
      :empty="group.empty"
    >
      <div
        v-for="program in listOf(group.kind)"
        :key="program.id"
        class="px-4 py-2 sm:px-5"
        :class="[COLUMNS, can('member') ? 'cursor-pointer hover:bg-elevated/60' : '']"
        :role="can('member') ? 'button' : undefined"
        :tabindex="can('member') ? 0 : undefined"
        @click="open(program)"
        @keydown.enter="open(program)"
      >
        <span class="flex min-w-0 items-center gap-2">
          <StudioProgramDot :color="program.color" />
          <span class="min-w-0">
            <span
              class="block truncate text-sm"
              :class="program.archived ? 'text-muted line-through decoration-dimmed' : 'text-highlighted'"
            >{{ program.name }}</span>
            <span
              v-if="program.description"
              class="hidden truncate text-xs text-muted sm:block"
            >{{ program.description }}</span>
            <span class="block truncate text-xs text-dimmed sm:hidden">
              {{ [program.capacity ? `${program.capacity} places` : null, durationLabel(program.duration_minutes)].filter(Boolean).join(' · ') }}
            </span>
          </span>
        </span>

        <span
          class="truncate text-right text-sm tabular-nums"
          :class="program.price === null ? 'text-dimmed' : 'text-default'"
        >
          {{ program.price === null ? '—' : formatMoney(program.price, program.currency) }}<span
            v-if="program.kind === 'course' && program.price !== null"
            class="text-xs text-dimmed"
          >/mo</span>
        </span>

        <StatePill
          :label="program.capacity ?? '—'"
          :tone="program.capacity ? 'quiet' : 'none'"
          icon="i-lucide-users"
          :title="program.capacity ? `${program.capacity} places` : 'No limit'"
          sm-up
        />

        <span class="hidden text-center text-xs tabular-nums text-muted sm:block">{{ durationLabel(program.duration_minutes) }}</span>

        <StatePill
          :icon="program.upcoming_count ? 'i-lucide-calendar-clock' : 'i-lucide-calendar'"
          :label="program.upcoming_count ? `${program.upcoming_count} ahead` : program.session_count"
          :tone="program.upcoming_count ? 'neutral' : program.session_count ? 'quiet' : 'empty'"
          :title="sessionsTitle(program)"
          compact
        />
      </div>
    </SheetCard>

    <StudioProgramForm
      v-model:open="formOpen"
      :program="editing"
      @saved="saved"
      @removed="removed"
    />
  </AppPage>
</template>
