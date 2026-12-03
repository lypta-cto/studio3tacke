<script setup lang="ts">
import type { Participant } from '~/composables/useStudio'

/**
 * Participants — everyone who comes to the studio, as a ledger: how many
 * times they came, when they came last, whether they are a regular (three
 * visits or more), the next session they are booked on. Profiles she keeps;
 * nobody here has an account.
 *
 * Search and sort live in the URL (`?q=&sort=visits`).
 */
const route = useRoute()
const router = useRouter()
const api = useStudio()
const { can } = useAuth()
const toast = useToast()

type Sort = 'last_visit' | 'visits' | 'name'

const SORTS: { value: Sort, label: string }[] = [
  { value: 'last_visit', label: 'Last visit' },
  { value: 'visits', label: 'Most visits' },
  { value: 'name', label: 'Name' }
]

const sort = computed<Sort>(() => SORTS.some(s => s.value === route.query.sort) ? route.query.sort as Sort : 'last_visit')
const showArchived = computed(() => route.query.archived === '1')
const search = ref(String(route.query.q ?? ''))
const onlyRegulars = computed(() => route.query.regulars === '1')

function go(query: Record<string, string | undefined>) {
  const next = Object.fromEntries(
    Object.entries({ ...route.query, ...query }).filter(([, value]) => value !== undefined && value !== '')
  )
  router.replace({ query: next })
}

watch(search, value => go({ q: value.trim() || undefined }))

const people = ref<Participant[]>([])
const tags = ref<string[]>([])
const loading = ref(true)

async function load() {
  loading.value = true
  try {
    people.value = await api.participants({ sort: sort.value, include_archived: showArchived.value })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load participants'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await load()
  try {
    tags.value = await api.tags()
  } catch {
    // Only quick picks in the form
  }
})
watch([sort, showArchived], load)

// Filtered here: the whole book is a few hundred people at most
const visible = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return people.value.filter(p =>
    (!onlyRegulars.value || p.stats.regular)
    && (!needle
      || p.name.toLowerCase().includes(needle)
      || (p.phone ?? '').replace(/\s/g, '').includes(needle.replace(/\s/g, ''))
      || (p.email ?? '').toLowerCase().includes(needle)
      || (p.instagram ?? '').toLowerCase().includes(needle)
      || p.tags.some(tag => tag.includes(needle)))
  )
})

const regulars = computed(() => people.value.filter(p => p.stats.regular).length)

// Name · visits · last visit · next · regular. On a phone: name (last visit
// under it) · visits · regular icon.
const COLUMNS = 'grid items-center gap-x-3 '
  + 'grid-cols-[minmax(0,1fr)_3.25rem_1.75rem] '
  + 'sm:grid-cols-[minmax(0,1fr)_3.75rem_6.5rem_6.5rem_4.5rem]'

const HEADERS = [
  { label: 'Who' },
  { label: 'Visits', align: 'center' as const },
  { label: 'Last visit', align: 'right' as const },
  { label: 'Next', align: 'right' as const },
  { label: '', align: 'center' as const }
]

function lastVisit(p: Participant) {
  const last = p.stats.last_visit
  return last ? shortDate(dayOfIso(last)) : null
}

function lastVisitTitle(p: Participant) {
  const last = p.stats.last_visit
  if (!last) {
    return 'Has not come yet'
  }
  const days = daysSince(dayOfIso(last))
  return `${longDate(dayOfIso(last))} — ${days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`}`
}

const formOpen = ref(false)

async function saved(participant: Participant) {
  await navigateTo(`/studio/participants/${participant.id}`)
}

const emptyLine = computed(() => {
  if (loading.value) {
    return 'Loading…'
  }
  if (!people.value.length) {
    return 'Nobody yet. People are added here, or by typing their name on a session.'
  }
  return 'Nobody matches — change or clear the search.'
})
</script>

<template>
  <AppPage
    title="Participants"
    :breadcrumb="[{ icon: 'i-lucide-house', to: '/' }, { label: 'Studio' }, { label: 'Participants' }]"
  >
    <template
      v-if="can('member')"
      #actions
    >
      <UButton
        icon="i-lucide-user-plus"
        label="New"
        @click="formOpen = true"
      />
    </template>

    <!-- Search and sort — sticky, so they never scroll away -->
    <div class="sticky -top-4 z-20 -mx-4 -mt-2 flex flex-wrap items-center gap-2 bg-(--app-canvas) px-4 py-2 sm:-top-6 sm:-mx-6 sm:px-6">
      <UInput
        v-model="search"
        icon="i-lucide-search"
        placeholder="Name, phone, Instagram or tag"
        size="sm"
        class="w-full sm:w-72"
      />
      <USelect
        :model-value="sort"
        :items="SORTS"
        size="sm"
        class="min-w-0 flex-1 sm:w-40 sm:flex-none"
        aria-label="Sort"
        @update:model-value="(value: string) => go({ sort: value === 'last_visit' ? undefined : value })"
      />
      <UButton
        :label="`Regulars${regulars ? ` (${regulars})` : ''}`"
        icon="i-lucide-star"
        size="sm"
        :color="onlyRegulars ? 'primary' : 'neutral'"
        :variant="onlyRegulars ? 'soft' : 'ghost'"
        @click="go({ regulars: onlyRegulars ? undefined : '1' })"
      />
      <UButton
        label="Archived"
        icon="i-lucide-archive"
        size="sm"
        :color="showArchived ? 'primary' : 'neutral'"
        :variant="showArchived ? 'soft' : 'ghost'"
        @click="go({ archived: showArchived ? undefined : '1' })"
      />
    </div>

    <SheetCard
      title="People"
      icon="i-lucide-users"
      :count="visible.length"
      :hint="visible.length === people.length ? undefined : `of ${people.length}`"
      :columns="COLUMNS"
      :headers="HEADERS"
      :loading="loading"
      :is-empty="!visible.length"
      :empty="emptyLine"
    >
      <NuxtLink
        v-for="person in visible"
        :key="person.id"
        :to="`/studio/participants/${person.id}`"
        class="px-4 py-2 hover:bg-elevated/60 sm:px-5"
        :class="COLUMNS"
      >
        <span class="min-w-0">
          <span
            class="block truncate text-sm"
            :class="person.archived ? 'text-muted line-through decoration-dimmed' : 'text-highlighted'"
          >{{ person.name }}</span>
          <span class="flex min-w-0 items-center gap-1 truncate text-xs text-dimmed">
            <span
              v-for="tag in person.tags.slice(0, 3)"
              :key="tag"
              class="shrink-0 rounded bg-elevated px-1 text-[10px] text-muted"
            >{{ tag }}</span>
            <span class="truncate sm:hidden">{{ lastVisit(person) ? `last ${lastVisit(person)}` : 'not yet came' }}</span>
            <span class="hidden truncate sm:inline">{{ person.stats.programs.join(', ') }}</span>
          </span>
        </span>

        <span
          class="rounded-md px-1 py-1 text-center text-xs font-semibold tabular-nums"
          :class="person.stats.visits ? 'bg-elevated text-highlighted' : 'ring-1 ring-default text-dimmed'"
          :title="`${person.stats.visits} ${person.stats.visits === 1 ? 'visit' : 'visits'}${person.stats.no_shows ? `, ${person.stats.no_shows} no-show` : ''}`"
        >{{ person.stats.visits }}</span>

        <span
          class="hidden truncate text-right text-xs tabular-nums sm:block"
          :class="lastVisit(person) ? 'text-default' : 'text-dimmed'"
          :title="lastVisitTitle(person)"
        >{{ lastVisit(person) ?? '—' }}</span>

        <span
          class="hidden truncate text-right text-xs tabular-nums sm:block"
          :class="person.stats.next_session ? 'text-primary' : 'text-dimmed'"
        >{{ person.stats.next_session ? shortDate(dayOfIso(person.stats.next_session)) : '—' }}</span>

        <StatePill
          v-if="person.stats.regular"
          icon="i-lucide-star"
          label="Regular"
          tone="done"
          :title="`${person.stats.visits} visits — a regular`"
          compact
        />
        <StatePill
          v-else-if="person.stats.no_shows"
          icon="i-lucide-user-x"
          :label="person.stats.no_shows"
          tone="attention"
          :title="`${person.stats.no_shows} no-show`"
          compact
        />
        <span v-else />
      </NuxtLink>
    </SheetCard>

    <StudioParticipantForm
      v-model:open="formOpen"
      :participant="null"
      :tags="tags"
      @saved="saved"
    />
  </AppPage>
</template>
