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

/** All / Regulars — the filter under the search field */
const filter = computed<'all' | 'regulars'>({
  get: () => (onlyRegulars.value ? 'regulars' : 'all'),
  set: value => go({ regulars: value === 'regulars' ? '1' : undefined })
})

/** Sort and archived, in the nav bar's menu (as iOS Mail / Files do) */
const viewMenu = computed(() => [
  SORTS.map(option => ({
    label: option.label,
    type: 'checkbox' as const,
    checked: sort.value === option.value,
    onUpdateChecked: () => go({ sort: option.value === 'last_visit' ? undefined : option.value })
  })),
  [{
    label: 'Show Archived',
    icon: 'i-lucide-archive',
    type: 'checkbox' as const,
    checked: showArchived.value,
    onUpdateChecked: (value: boolean) => go({ archived: value ? '1' : undefined })
  }]
])

/** "JB" for Jovana Bokić — the monogram */
function initialsOf(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]!.toUpperCase()).join('')
}

/** "5 visits · last 3 Dec · next Sat 6 Dec" */
function factsOf(p: Participant) {
  const visits = p.stats.visits ? `${p.stats.visits} ${p.stats.visits === 1 ? 'visit' : 'visits'}` : null
  const last = lastVisit(p)
  return [
    visits,
    last ? `last ${last}` : 'not yet came',
    p.stats.next_session ? `next ${shortDate(dayOfIso(p.stats.next_session))}` : null
  ].filter(Boolean).join(' · ')
}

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
  <AppPage title="People">
    <template #actions>
      <UDropdownMenu
        :items="viewMenu"
        :content="{ align: 'end', sideOffset: 8 }"
      >
        <UButton
          icon="i-lucide-arrow-down-up"
          color="primary"
          variant="ghost"
          square
          aria-label="Sort and show archived"
        />
      </UDropdownMenu>
    </template>

    <!-- Search, then All / Regulars -->
    <template #header>
      <div class="flex flex-col gap-3">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Name, phone, Instagram or tag"
          class="w-full"
          type="search"
          enterkeyhint="search"
          aria-label="Search people"
        />
        <SegmentedControl
          v-model="filter"
          label="Who"
          :items="[{ label: 'All', value: 'all' }, { label: regulars ? `Regulars (${regulars})` : 'Regulars', value: 'regulars' }]"
        />
      </div>
    </template>

    <ListSection v-if="can('member')">
      <ListRow
        title="Add Participant"
        icon="i-lucide-user-plus"
        tint
        @click="formOpen = true"
      />
    </ListSection>

    <ListSection
      :footer="showArchived ? 'Archived people are shown, crossed out.' : undefined"
    >
      <template #header>
        {{ visible.length === people.length ? `${people.length} ${people.length === 1 ? 'person' : 'people'}` : `${visible.length} of ${people.length}` }}
        · {{ SORTS.find(s => s.value === sort)?.label }}
      </template>

      <div
        v-if="loading && !people.length"
        class="px-4 py-3.5"
      >
        <USkeleton class="h-4 w-1/2" />
      </div>

      <EmptyState
        v-else-if="!visible.length"
        compact
        :icon="people.length ? 'i-lucide-search-x' : 'i-lucide-users'"
        :title="emptyLine"
      />

      <template v-else>
        <ListRow
          v-for="person in visible"
          :key="person.id"
          :to="`/studio/participants/${person.id}`"
        >
          <template #leading>
            <span
              class="flex size-9 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(#a5abb9,#858994)] text-[13px] font-semibold text-white lg:size-8"
              :class="person.archived ? 'opacity-50' : ''"
              aria-hidden="true"
            >{{ initialsOf(person.name) }}</span>
          </template>

          <span
            class="block truncate text-body"
            :class="person.archived ? 'text-muted line-through decoration-dimmed' : 'text-highlighted'"
          >{{ person.name }}</span>
          <span
            class="mt-0.5 block truncate text-subhead tabular-nums text-muted"
            :title="lastVisitTitle(person)"
          >{{ factsOf(person) }}</span>

          <template #trailing>
            <span
              v-if="person.stats.regular"
              class="shrink-0 rounded-full bg-primary/12 px-2 py-0.5 text-caption-1 font-semibold text-primary"
              :title="`${person.stats.visits} visits — a regular`"
            >Regular</span>
            <span
              v-else-if="person.stats.no_shows"
              class="flex shrink-0 items-center gap-1 rounded-full bg-sys-orange/16 px-2 py-0.5 text-caption-1 font-semibold text-warning"
              :title="`${person.stats.no_shows} no-show`"
            >
              <UIcon
                name="i-lucide-user-x"
                class="size-3.5"
              />
              {{ person.stats.no_shows }}
            </span>
          </template>
        </ListRow>
      </template>
    </ListSection>

    <StudioParticipantForm
      v-model:open="formOpen"
      :participant="null"
      :tags="tags"
      @saved="saved"
    />
  </AppPage>
</template>
