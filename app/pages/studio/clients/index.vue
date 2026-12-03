<script setup lang="ts">
import type { Channel, Client } from '~/composables/useStudio'

/**
 * People — everyone who comes to the studio or pays it (persons and
 * companies). Profiles she keeps; nobody here has an account.
 *
 * Built for "someone just walked in": the search is on top (focused on a
 * Mac, `/` focuses it, Enter opens the first match, `?focus=1` focuses it
 * from a link), and the people she is most likely looking for — coming
 * today, then the latest visits — wait above the list as big monograms.
 * Below, the whole book: on a phone the Contacts rows, on a Mac rows with
 * columns (visits, last visit, next session, paid); from `xl` the recent
 * ones and the regulars move into a column on the right.
 *
 * Search, the filters and the sort live in the URL
 * (`?q=&regulars=1&who=companies&channel=instagram&sort=visits&archived=1`).
 */
const route = useRoute()
const router = useRouter()
const api = useStudio()
const { can } = useAuth()
const toast = useToast()
const phone = usePhone()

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
const onlyCompanies = computed(() => route.query.who === 'companies')
const channel = computed<Channel | null>(() => CHANNELS.some(c => c.value === route.query.channel) ? route.query.channel as Channel : null)

function go(query: Record<string, string | undefined>) {
  const next = Object.fromEntries(
    Object.entries({ ...route.query, ...query }).filter(([, value]) => value !== undefined && value !== '')
  )
  router.replace({ query: next })
}

watch(search, value => go({ q: value.trim() || undefined }))

const people = ref<Client[]>([])
const tags = ref<string[]>([])
const loading = ref(true)

async function load() {
  loading.value = true
  try {
    people.value = await api.clients({ sort: sort.value, include_archived: showArchived.value })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load people'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

// --- The search field: where every visit to this page starts -------------------

const searchInput = useTemplateRef<{ inputRef?: HTMLInputElement | null }>('searchInput')

function focusSearch() {
  searchInput.value?.inputRef?.focus()
}

defineShortcuts({ '/': focusSearch })

onMounted(async () => {
  // A Mac (a real pointer, a wide screen): type straight away. On a phone the
  // keyboard would cover the recent faces, so only when asked (`?focus=1`)
  const fine = window.matchMedia('(pointer: fine)').matches && !phone.value
  if (fine || route.query.focus === '1') {
    focusSearch()
  }
  if (route.query.focus) {
    go({ focus: undefined })
  }
  await load()
  try {
    tags.value = await api.tags()
  } catch {
    // Only quick picks in the form
  }
})
watch([sort, showArchived], load)

const searching = computed(() => !!search.value.trim())

// Filtered here: the whole book is a few hundred people at most
const visible = computed(() => {
  const needle = search.value.trim().toLowerCase()
  const digits = needle.replace(/[\s/+-]/g, '')
  return people.value.filter(p =>
    (!onlyRegulars.value || p.stats.regular)
    && (!onlyCompanies.value || p.kind === 'company')
    && (!channel.value || p.channel === channel.value)
    && (!needle
      || p.name.toLowerCase().includes(needle)
      || (/^\d+$/.test(digits) && (p.phone ?? '').replace(/[\s/+-]/g, '').includes(digits))
      || (p.email ?? '').toLowerCase().includes(needle)
      || (p.instagram ?? '').toLowerCase().includes(needle.replace(/^@/, ''))
      || p.tags.some(tag => tag.toLowerCase().includes(needle)))
  )
})

/** Enter in the search: straight into the first match */
async function openFirst() {
  const first = visible.value[0]
  if (searching.value && first) {
    await navigateTo(`/studio/clients/${first.id}`)
  }
}

const regulars = computed(() => people.value.filter(p => p.stats.regular && !p.archived))
const companies = computed(() => people.value.filter(p => p.kind === 'company').length)

/** All / Regulars / Companies — the filter beside the search field */
const filter = computed<'all' | 'regulars' | 'companies'>({
  get: () => (onlyRegulars.value ? 'regulars' : onlyCompanies.value ? 'companies' : 'all'),
  set: value => go({ regulars: value === 'regulars' ? '1' : undefined, who: value === 'companies' ? 'companies' : undefined })
})

const filtered = computed(() => searching.value || filter.value !== 'all' || !!channel.value)

function clearFilters() {
  search.value = ''
  go({ q: undefined, regulars: undefined, who: undefined, channel: undefined })
}

// --- Who she is most likely looking for ------------------------------------------

/**
 * Coming today first (by the time they are booked for), then the latest
 * visits: the faces most likely to be standing in the studio.
 */
const recent = computed(() => {
  const today = todayIso()
  const live = people.value.filter(p => !p.archived)
  const comingToday = live
    .filter(p => dayOfIso(p.stats.next_session) === today)
    .sort((a, b) => (a.stats.next_session ?? '').localeCompare(b.stats.next_session ?? ''))
  const lately = live
    .filter(p => p.stats.last_visit && !comingToday.includes(p))
    .sort((a, b) => (b.stats.last_visit ?? '').localeCompare(a.stats.last_visit ?? ''))
  return [...comingToday, ...lately].slice(0, 8)
})

const comingToday = computed(() => recent.value.some(p => dayOfIso(p.stats.next_session) === todayIso()))

/** The regulars by visits, for the Mac's side column */
const topRegulars = computed(() => [...regulars.value].sort((a, b) => b.stats.visits - a.stats.visits).slice(0, 6))

// --- The nav bar's menu: sort, where they found us, archived ----------------------

const viewMenu = computed(() => [
  [{ label: 'Sort By', type: 'label' as const }, ...SORTS.map(option => ({
    label: option.label,
    type: 'checkbox' as const,
    checked: sort.value === option.value,
    onUpdateChecked: () => go({ sort: option.value === 'last_visit' ? undefined : option.value })
  }))],
  [{ label: 'Found Us On', type: 'label' as const }, {
    label: 'Anywhere',
    type: 'checkbox' as const,
    checked: !channel.value,
    onUpdateChecked: () => go({ channel: undefined })
  }, ...CHANNELS.map(option => ({
    label: option.label,
    icon: option.icon,
    type: 'checkbox' as const,
    checked: channel.value === option.value,
    onUpdateChecked: (value: boolean) => go({ channel: value ? option.value : undefined })
  }))],
  [{
    label: 'Show Archived',
    icon: 'i-lucide-archive',
    type: 'checkbox' as const,
    checked: showArchived.value,
    onUpdateChecked: (value: boolean) => go({ archived: value ? '1' : undefined })
  }]
])

/** The Mac's column headings sort the list (the API's three orders) */
function sortBy(value: Sort) {
  go({ sort: value === 'last_visit' ? undefined : value })
}

const countLine = computed(() => {
  const total = people.value.length
  const shown = visible.value.length
  return [
    shown === total ? `${total} ${total === 1 ? 'person' : 'people'}` : `${shown} of ${total}`,
    channel.value ? `found us on ${channelLabel(channel.value)}` : null,
    SORTS.find(s => s.value === sort.value)?.label
  ].filter(Boolean).join(' · ')
})

const formOpen = ref(false)

async function saved(client: Client) {
  await navigateTo(`/studio/clients/${client.id}`)
}

const emptyLine = computed(() => {
  if (!people.value.length) {
    return 'Nobody yet. People are added here, or by typing their name on a session.'
  }
  return searching.value ? `Nobody matches “${search.value.trim()}”.` : 'Nobody matches these filters.'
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
          icon="i-lucide-list-filter"
          color="primary"
          :variant="channel || showArchived ? 'soft' : 'ghost'"
          square
          class="p-1.5"
          aria-label="Sort and filter"
        />
      </UDropdownMenu>
    </template>

    <!-- Search, then All / Regulars / Companies -->
    <template #header>
      <div class="flex flex-col gap-3 lg:flex-row lg:items-center">
        <UInput
          ref="searchInput"
          v-model="search"
          icon="i-lucide-search"
          placeholder="Name, phone, Instagram or tag"
          class="w-full lg:max-w-sm"
          type="search"
          enterkeyhint="go"
          autocomplete="off"
          aria-label="Search people"
          @keydown.enter.prevent="openFirst"
          @keydown.esc="search = ''"
        >
          <template
            v-if="!search"
            #trailing
          >
            <UKbd
              value="/"
              class="hidden lg:inline-flex"
            />
          </template>
        </UInput>
        <SegmentedControl
          v-model="filter"
          class="lg:ms-auto lg:w-96"
          label="Who"
          :items="[
            { label: 'All', value: 'all' },
            { label: regulars.length ? `Regulars (${regulars.length})` : 'Regulars', value: 'regulars' },
            { label: companies ? `Companies (${companies})` : 'Companies', value: 'companies' }
          ]"
        />
      </div>
    </template>

    <!-- One column on a phone (recent · add · the list); from xl the list on
         the left and a column of shortcuts on the right. Below xl the side
         column dissolves (`contents`) and `order-*` keeps the phone's order -->
    <div class="grid gap-7 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start xl:gap-8 2xl:grid-cols-[minmax(0,1fr)_23rem]">
      <!-- The book -->
      <ListSection
        class="order-3 xl:order-none"
        :footer="showArchived ? 'Archived people are shown, crossed out.' : undefined"
      >
        <template #header>
          {{ countLine }}
        </template>
        <template
          v-if="filtered"
          #actions
        >
          <button
            type="button"
            class="text-footnote text-primary active:opacity-50"
            @click="clearFilters"
          >
            Clear
          </button>
        </template>

        <!-- The Mac's column headings; Name, Visits and Last visit sort -->
        <div
          v-if="visible.length"
          class="hidden h-8 items-center gap-2 ps-[3.75rem] pe-4 text-caption-1 font-medium text-muted shadow-[inset_0_-0.5px_0_var(--ui-border)] lg:flex"
        >
          <span class="flex min-w-0 flex-1 items-center gap-4">
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center gap-1 text-start hover:text-highlighted"
              :class="sort === 'name' && 'text-highlighted'"
              @click="sortBy('name')"
            >
              Name
              <UIcon
                v-if="sort === 'name'"
                name="i-lucide-chevron-up"
                class="size-3.5"
              />
            </button>
            <button
              type="button"
              class="flex w-14 shrink-0 items-center justify-end gap-1 hover:text-highlighted"
              :class="sort === 'visits' && 'text-highlighted'"
              @click="sortBy('visits')"
            >
              <UIcon
                v-if="sort === 'visits'"
                name="i-lucide-chevron-down"
                class="size-3.5"
              />
              Visits
            </button>
            <button
              type="button"
              class="flex w-20 shrink-0 items-center justify-end gap-1 hover:text-highlighted"
              :class="sort === 'last_visit' && 'text-highlighted'"
              @click="sortBy('last_visit')"
            >
              <UIcon
                v-if="sort === 'last_visit'"
                name="i-lucide-chevron-down"
                class="size-3.5"
              />
              Last visit
            </button>
            <span class="w-32 shrink-0 text-end">Next session</span>
            <span class="w-28 shrink-0 text-end xl:hidden 2xl:block">Paid</span>
          </span>
          <span class="w-3.5 shrink-0" />
        </div>

        <div v-if="loading && !people.length">
          <div
            v-for="n in 4"
            :key="n"
            class="flex items-center gap-3 px-4 py-2.5"
          >
            <USkeleton class="size-9 rounded-full lg:size-8" />
            <div class="flex flex-1 flex-col gap-1.5">
              <USkeleton class="h-3.5 w-40" />
              <USkeleton class="h-3 w-56" />
            </div>
          </div>
        </div>

        <EmptyState
          v-else-if="!visible.length"
          compact
          :icon="people.length ? 'i-lucide-search-x' : 'i-lucide-users'"
          :title="emptyLine"
        >
          <UButton
            v-if="filtered && people.length"
            :label="searching ? 'Clear Search' : 'Clear Filters'"
            color="neutral"
            variant="soft"
            @click="clearFilters"
          />
          <UButton
            v-else-if="!people.length && can('member')"
            label="Add Person"
            variant="soft"
            @click="formOpen = true"
          />
        </EmptyState>

        <template v-else>
          <PeopleRow
            v-for="person in visible"
            :key="person.id"
            :person="person"
          />
        </template>
      </ListSection>

      <div class="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-8">
        <ListSection
          v-if="can('member')"
          class="order-2 xl:order-none"
        >
          <ListRow
            title="Add Person or Company"
            icon="i-lucide-user-plus"
            tint
            @click="formOpen = true"
          />
        </ListSection>

        <!-- The faces she is most likely looking for. Hidden below xl while
             searching, so the matches sit right under the field -->
        <ListSection
          v-if="recent.length"
          class="order-1 xl:order-none"
          :class="filtered ? 'max-xl:hidden' : ''"
          :header="comingToday ? 'Today & Recent' : 'Recent'"
        >
          <div class="flex snap-x snap-mandatory scroll-px-3 gap-1 overflow-x-auto p-3 [scrollbar-width:none] lg:grid lg:grid-cols-8 lg:gap-2 lg:overflow-visible xl:grid-cols-4">
            <PeopleTile
              v-for="person in recent"
              :key="person.id"
              :person="person"
            />
          </div>
        </ListSection>

        <!-- The regulars, in a Mac's side column (on a phone: the filter) -->
        <ListSection
          v-if="topRegulars.length"
          class="hidden xl:block"
          header="Regulars"
        >
          <template
            v-if="filter !== 'regulars'"
            #actions
          >
            <button
              type="button"
              class="text-footnote text-primary active:opacity-50"
              @click="filter = 'regulars'"
            >
              See All
            </button>
          </template>
          <ListRow
            v-for="person in topRegulars"
            :key="person.id"
            :to="`/studio/clients/${person.id}`"
            :title="person.name"
            :value="`${person.stats.visits} visits`"
            numeric
          >
            <template #leading>
              <PeopleAvatar
                :name="person.name"
                :kind="person.kind"
                size="sm"
              />
            </template>
          </ListRow>
        </ListSection>
      </div>
    </div>

    <StudioClientForm
      v-model:open="formOpen"
      :client="null"
      :tags="tags"
      @saved="saved"
    />
  </AppPage>
</template>
