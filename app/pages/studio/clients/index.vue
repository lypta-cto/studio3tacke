<script setup lang="ts">
import type { DtColumn, DtTab, DtTotal } from '~/utils/dataTable'
import type { Channel, Client } from '~/composables/useStudio'

/**
 * People — everyone who comes to the studio or pays it (persons and
 * companies) and the members with a card. Profiles she keeps; nobody here
 * has an account. The list recipe (docs/style.md → A list page):
 *
 * - **KPI tiles**: people (new this month), companies, members (the cards
 *   still to print, in the alert colour), regulars — a tile filters;
 * - **the faces** she is most likely looking for: coming today, then the
 *   latest visits (hidden on a phone while searching, so the matches sit
 *   under the field);
 * - **one sheet** with People / Companies / Members as tabs, the search at
 *   the end of the tabs ("/" focuses it, Enter opens the first match,
 *   `?focus=1` focuses it from a link), found us and regulars as tools; on
 *   Members the rows can be picked and their cards printed.
 *
 * Built for "someone just walked in": the search is focused on a Mac, and
 * the book is filtered here (a few hundred people at most) as she types.
 * The URL carries the rest (`?tab=companies&q=&regulars=1&channel=instagram
 * &printed=0&archived=1`; the old `?who=companies` still works).
 */
const route = useRoute()
const router = useRouter()
const api = useStudio()
const { can } = useAuth()
const toast = useToast()
const phone = usePhone()
const { changed } = useQuickActions()

type Tab = 'people' | 'companies' | 'members'

function go(query: Record<string, string | undefined>) {
  const next = Object.fromEntries(
    Object.entries({ ...route.query, ...query }).filter(([, value]) => value !== undefined && value !== '')
  )
  router.replace({ query: next })
}

const tab = computed<Tab>({
  get: () => {
    const value = route.query.tab ?? (route.query.who === 'companies' ? 'companies' : undefined)
    return value === 'companies' || value === 'members' ? value : 'people'
  },
  set: value => go({ tab: value === 'people' ? undefined : value, who: undefined, printed: undefined })
})
const showArchived = computed(() => route.query.archived === '1')
const onlyRegulars = computed(() => route.query.regulars === '1')
const onlyUnprinted = computed(() => route.query.printed === '0')
const channel = computed<Channel | null>(() => CHANNELS.some(c => c.value === route.query.channel) ? route.query.channel as Channel : null)
const search = ref(String(route.query.q ?? ''))

watch(search, value => go({ q: value.trim() || undefined }))

const book = ref<Client[]>([])
const tags = ref<string[]>([])
const loading = ref(true)

async function load() {
  loading.value = true
  try {
    book.value = await api.clients({ sort: 'last_visit', include_archived: showArchived.value })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load people'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

// --- The search: where every visit to this page starts --------------------------

const searchWell = useTemplateRef<{ $el?: HTMLElement }>('searchWell')

function focusSearch() {
  searchWell.value?.$el?.querySelector?.('input')?.focus()
}

onMounted(async () => {
  // A Mac (a real pointer, a wide screen): type straight away. On a phone the
  // keyboard would cover the recent faces, so only when asked (`?focus=1`)
  const fine = window.matchMedia('(pointer: fine)').matches && !phone.value
  const asked = route.query.focus === '1'
  if (route.query.focus) {
    go({ focus: undefined })
  }
  await nextTick()
  if (fine || asked) {
    focusSearch()
  }
  await load()
  try {
    tags.value = await api.tags()
  } catch {
    // Only quick picks in the form
  }
})
watch(showArchived, load)
// A walk-in or a new person from the "+" lands in the book
watch(changed, load)

const searching = computed(() => !!search.value.trim())

function digitsOf(value: string | null | undefined) {
  return (value ?? '').replace(/[\s/+()-]/g, '')
}

function matches(p: Client, needle: string) {
  const digits = digitsOf(needle)
  const isNumber = /^\d+$/.test(digits)
  const card = needle.replace(/^(#|№|no\.?)\s*/, '')
  return p.name.toLowerCase().includes(needle)
    || (isNumber && digits.length >= 3 && (digitsOf(p.phone).includes(digits) || digitsOf(p.contact_phone).includes(digits)))
    || (/^\d{1,5}$/.test(card) && p.member_number === Number(card))
    || (p.email ?? '').toLowerCase().includes(needle)
    || (p.instagram ?? '').toLowerCase().includes(needle.replace(/^@/, ''))
    || (p.company_name ?? '').toLowerCase().includes(needle)
    || (p.contact_name ?? '').toLowerCase().includes(needle)
    || (isNumber && (p.tax_id ?? '').includes(digits))
    || p.tags.some(tag => tag.toLowerCase().includes(needle))
}

function isMember(p: Client) {
  return p.member_number !== null && p.member_number !== undefined
}

const persons = computed(() => book.value.filter(p => p.kind === 'person'))
const companies = computed(() => book.value.filter(p => p.kind === 'company'))
const members = computed(() => persons.value.filter(isMember))
const toPrint = computed(() => members.value.filter(p => !p.card_printed_at && !p.archived))
const regulars = computed(() => book.value.filter(p => p.stats.regular && !p.archived))

const ofTab = computed(() => tab.value === 'companies' ? companies.value : tab.value === 'members' ? members.value : persons.value)

const visible = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return ofTab.value.filter(p =>
    (!onlyRegulars.value || p.stats.regular)
    && (!channel.value || p.channel === channel.value)
    && (!onlyUnprinted.value || tab.value !== 'members' || !p.card_printed_at)
    && (!needle || matches(p, needle))
  )
})

/** Enter in the search: straight into the first match */
async function openFirst() {
  const first = visible.value[0]
  if (searching.value && first) {
    await navigateTo(`/studio/clients/${first.id}`)
  }
}

const filtering = computed(() => searching.value || onlyRegulars.value || !!channel.value || onlyUnprinted.value)

function clearFilters() {
  search.value = ''
  go({ q: undefined, regulars: undefined, channel: undefined, printed: undefined })
}

// --- KPI tiles --------------------------------------------------------------------

const newThisMonth = computed(() => persons.value.filter(p => p.created_at.slice(0, 7) === thisMonth()).length)
const inCompanies = computed(() => persons.value.filter(p => p.company_id).length)
const live = (list: Client[]) => list.filter(p => !p.archived).length

function showMembers() {
  go({ tab: 'members', who: undefined, printed: toPrint.value.length && !(onlyUnprinted.value && tab.value === 'members') ? '0' : undefined })
}

// --- Who she is most likely looking for ----------------------------------------

/**
 * Coming today first (by the time they are booked for), then the latest
 * visits: the faces most likely to be standing in the studio.
 */
const recent = computed(() => {
  const today = todayIso()
  const here = book.value.filter(p => !p.archived)
  const comingToday = here
    .filter(p => dayOfIso(p.stats.next_session) === today)
    .sort((a, b) => (a.stats.next_session ?? '').localeCompare(b.stats.next_session ?? ''))
  const lately = here
    .filter(p => p.stats.last_visit && !comingToday.includes(p))
    .sort((a, b) => (b.stats.last_visit ?? '').localeCompare(a.stats.last_visit ?? ''))
  return [...comingToday, ...lately].slice(0, 8)
})

const comingToday = computed(() => recent.value.some(p => dayOfIso(p.stats.next_session) === todayIso()))

// --- The sheet --------------------------------------------------------------------

const tabs = computed<DtTab[]>(() => [
  { key: 'people', label: 'People', n: persons.value.length },
  { key: 'companies', label: 'Companies', n: companies.value.length },
  { key: 'members', label: 'Members', n: members.value.length }
])

function paidText(p: Client) {
  return p.stats.paid.filter(x => x.amount).map(x => formatMoney(x.amount, x.currency)).join(' + ')
}

function paidSort(p: Client) {
  return p.stats.paid.reduce((sum, x) => sum + x.amount, 0) || null
}

function lastText(p: Client) {
  const day = dayOfIso(p.stats.last_visit)
  return day ? relativeDay(day) ?? shortDate(day) ?? '' : ''
}

function reachText(p: Client) {
  return [p.phone, p.instagram ? `@${p.instagram}` : null].filter(Boolean).join(' · ') || p.email || ''
}

function nextText(p: Client) {
  const next = p.stats.next_session
  if (!next) {
    return ''
  }
  const day = dayOfIso(next)
  return `${relativeDay(day) ?? `${weekdayOf(day)} ${shortDate(day)}`}${timeOf(next) ? `, ${timeOf(next)}` : ''}`
}

/** A company's people, counted off the book */
const peopleCount = computed(() => {
  const counts = new Map<string, number>()
  for (const p of persons.value) {
    if (p.company_id) {
      counts.set(p.company_id, (counts.get(p.company_id) ?? 0) + 1)
    }
  }
  return counts
})

function peopleOf(id: string) {
  return peopleCount.value.get(id) ?? 0
}

const columns = computed<DtColumn<Client>[]>(() => {
  const name: DtColumn<Client> = { key: 'name', label: tab.value === 'companies' ? 'Company' : 'Name', width: tab.value === 'companies' ? 200 : 250, min: 160, flex: true, locked: true, freeze: true, sort: p => p.name.toLowerCase(), text: p => p.name }
  const visits: DtColumn<Client> = { key: 'visits', label: 'Visits', width: 76, align: 'right', sort: p => p.stats.visits, first: 'desc', text: p => String(p.stats.visits) }
  const last: DtColumn<Client> = { key: 'last', label: 'Last visit', width: 110, sort: p => p.stats.last_visit, first: 'desc', text: lastText, csv: p => dayOfIso(p.stats.last_visit) }
  const paid: DtColumn<Client> = { key: 'paid', label: 'Paid', width: 130, align: 'right', sort: paidSort, first: 'desc', text: paidText }
  const reach: DtColumn<Client> = { key: 'reach', label: 'Phone · Instagram', width: 220, text: reachText }

  if (tab.value === 'companies') {
    return [
      name,
      { key: 'contact', label: 'Contact person', width: 200, sort: p => p.contact_name, text: p => [p.contact_name, p.contact_phone].filter(Boolean).join(' · ') },
      { key: 'pib', label: 'PIB', width: 100, text: p => p.tax_id ?? '' },
      { key: 'for', label: 'Comes for', width: 190, text: p => p.comes_for.map(interestLabel).join(', ') },
      { key: 'people', label: 'People', width: 70, align: 'right', sort: p => peopleOf(p.id), first: 'desc', text: p => String(peopleOf(p.id)) },
      { key: 'bookings', label: 'Bookings', width: 80, align: 'right', sort: p => p.stats.bookings, first: 'desc', text: p => String(p.stats.bookings) },
      last,
      paid
    ]
  }
  if (tab.value === 'members') {
    return [
      { key: 'member', label: 'No.', width: 76, locked: true, sort: p => p.member_number, text: p => p.member_code ?? '' },
      name,
      { key: 'since', label: 'Member since', width: 120, sort: p => p.member_since, first: 'desc', text: p => shortDate(p.member_since) ?? '', csv: p => p.member_since ?? '' },
      { key: 'card', label: 'Card', width: 110, sort: p => (p.card_printed_at ? 1 : 0), text: p => (p.card_printed_at ? 'Printed' : 'To print') },
      reach,
      visits,
      last
    ]
  }
  return [
    name,
    reach,
    { key: 'member', label: 'Member', width: 86, sort: p => p.member_number, text: p => p.member_code ?? '' },
    { key: 'found', label: 'Found us', width: 140, sort: p => channelLabel(p.channel), text: p => [channelLabel(p.channel), p.source].filter(Boolean).join(' · ') },
    visits,
    last,
    { key: 'next', label: 'Next session', width: 140, sort: p => p.stats.next_session, text: nextText, off: true },
    paid
  ]
})

const totals = computed<DtTotal[]>(() => {
  const n = visible.value.length
  const noun = tab.value === 'companies'
    ? (n === 1 ? 'company' : 'companies')
    : tab.value === 'members' ? (n === 1 ? 'member' : 'members') : (n === 1 ? 'person' : 'people')
  return [{ value: `${n} ${noun}`, strong: true }]
})

function openRow(row: Client, event: MouseEvent | KeyboardEvent) {
  const path = `/studio/clients/${row.id}`
  if (event.metaKey || event.ctrlKey) {
    window.open(path, '_blank')
    return
  }
  navigateTo(path)
}

const selected = ref<string[]>([])
watch(tab, () => {
  selected.value = []
})

function printSelected(rows: Client[]) {
  navigateTo({ path: '/studio/members/print', query: { ids: rows.map(p => p.id).join(',') } })
}

// --- The bar's menu: archived ----------------------------------------------------

const viewMenu = computed(() => [[{
  label: 'Show Archived',
  icon: 'i-lucide-archive',
  type: 'checkbox' as const,
  checked: showArchived.value,
  onUpdateChecked: (value: boolean) => go({ archived: value ? '1' : undefined })
}]])

const channelItems = [
  { label: 'Found us: anywhere', value: 'all' },
  ...CHANNELS.map(c => ({ label: c.label, value: c.value, icon: c.icon }))
]

const formOpen = ref(false)

async function saved(client: Client) {
  await navigateTo(`/studio/clients/${client.id}`)
}

const emptyLine = computed(() => {
  if (!ofTab.value.length) {
    return tab.value === 'companies' ? 'No companies yet' : tab.value === 'members' ? 'No members yet' : 'Nobody yet'
  }
  return searching.value ? `Nobody matches “${search.value.trim()}”` : 'Nobody matches these filters'
})

const emptyHint = computed(() => {
  if (ofTab.value.length) {
    return 'Change or clear the filters.'
  }
  return tab.value === 'members'
    ? 'Guests join on the tablet (Join Screen), or switch the card on in a profile.'
    : 'People are added here, on the Join Screen, or by typing their name on a session.'
})
</script>

<template>
  <AppPage
    title="People"
    :count="persons.length"
  >
    <template #actions>
      <UButton
        to="/join"
        icon="i-lucide-tablet-smartphone"
        color="neutral"
        variant="outline"
        size="sm"
        class="max-sm:hidden"
        label="Join Screen"
      />
      <UButton
        to="/join"
        icon="i-lucide-tablet-smartphone"
        color="neutral"
        variant="ghost"
        square
        class="sm:hidden"
        aria-label="Join screen"
      />
      <UDropdownMenu
        :items="viewMenu"
        :content="{ align: 'end', sideOffset: 8 }"
      >
        <UButton
          icon="i-lucide-ellipsis"
          color="neutral"
          :variant="showArchived ? 'soft' : 'ghost'"
          square
          aria-label="View options"
        />
      </UDropdownMenu>
    </template>

    <!-- What the book holds; a tile filters the sheet -->
    <div
      class="ax-kpis ax-stagger"
      style="--ax-kpis: 4"
    >
      <KpiTile
        label="People"
        icon="i-lucide-users"
        color="blue"
        :value="loading && !book.length ? '—' : live(persons)"
        :foot="newThisMonth ? `${newThisMonth} new this month` : 'None new this month'"
        @click="tab = 'people'"
      />
      <KpiTile
        label="Companies"
        icon="i-lucide-building-2"
        color="indigo"
        :value="loading && !book.length ? '—' : live(companies)"
        :foot="inCompanies ? `${inCompanies} ${inCompanies === 1 ? 'person' : 'people'} in them` : 'Nobody linked yet'"
        :active="tab === 'companies'"
        @click="tab = 'companies'"
      />
      <KpiTile
        label="Members"
        icon="i-lucide-id-card"
        color="tint"
        :value="loading && !book.length ? '—' : live(members)"
        :alert="toPrint.length ? `${toPrint.length} ${toPrint.length === 1 ? 'card' : 'cards'} to print` : null"
        :foot="toPrint.length ? null : members.length ? 'Every card printed' : 'They join on the tablet'"
        :active="tab === 'members'"
        @click="showMembers"
      />
      <KpiTile
        label="Regulars"
        icon="i-lucide-star"
        color="orange"
        :value="loading && !book.length ? '—' : regulars.length"
        foot="Three visits or more"
        :active="onlyRegulars"
        @click="go({ regulars: onlyRegulars ? undefined : '1' })"
      />
    </div>

    <!-- The faces she is most likely looking for. Hidden on a phone while
         searching, so the matches sit right under the field -->
    <ListSection
      v-if="recent.length && tab !== 'members'"
      class="ax-rise"
      style="--ax-i: 2"
      :class="filtering ? 'max-lg:hidden' : ''"
      :header="comingToday ? 'Today & Recent' : 'Recent'"
    >
      <div class="flex snap-x snap-mandatory scroll-px-3 gap-1 overflow-x-auto p-3 [scrollbar-width:none] lg:grid lg:grid-cols-8 lg:gap-2 lg:overflow-visible">
        <PeopleTile
          v-for="person in recent"
          :key="person.id"
          :person="person"
        />
      </div>
    </ListSection>

    <!-- The book: one sheet, remade per tab (its own columns and layout) -->
    <DataTable
      :key="tab"
      v-model:tab="tab"
      v-model:selected="selected"
      class="ax-rise"
      style="--ax-i: 3"
      :rows="visible"
      :columns="columns"
      :row-key="(p: Client) => p.id"
      :tabs="tabs"
      tabs-label="Who"
      :totals="totals"
      :selectable="tab === 'members' && can('member')"
      :default-sort="tab === 'members' ? { key: 'member', dir: 'asc' } : null"
      :row-class="(p: Client) => p.archived && 'opacity-55'"
      :loading="loading && !book.length"
      :page-sizes="[50, 100, 250]"
      :storage-key="`people-${tab}`"
      :export-name="tab"
      @open="openRow"
    >
      <template #tabs-end>
        <SearchWell
          ref="searchWell"
          v-model="search"
          :placeholder="tab === 'companies' ? 'Name, PIB or contact' : 'Name, phone, Instagram, No.'"
          @keydown.enter.prevent="openFirst"
        />
      </template>

      <template #tools>
        <template v-if="tab !== 'companies'">
          <button
            type="button"
            class="dt-pill"
            :class="onlyRegulars && 'dt-pill--on'"
            :aria-pressed="onlyRegulars"
            @click="go({ regulars: onlyRegulars ? undefined : '1' })"
          >
            <UIcon
              name="i-lucide-star"
              class="dt-ic"
            />
            Regulars
          </button>
          <USelectMenu
            :model-value="channel ?? 'all'"
            :items="channelItems"
            value-key="value"
            :search-input="false"
            size="sm"
            class="w-auto min-w-36 rounded-full"
            :ui="{ base: 'h-[30px] rounded-full bg-(--wb-raised) ring-1 ring-inset ring-line-strong text-[12px] font-medium text-ink-2 hover:bg-(--wb-fill) pointer-coarse:h-9', content: 'min-w-48' }"
            aria-label="Found us on"
            @update:model-value="(value: string) => go({ channel: value === 'all' ? undefined : value })"
          />
        </template>
        <template v-if="tab === 'members'">
          <span class="dt-sep" />
          <button
            type="button"
            class="dt-pill"
            :class="onlyUnprinted && 'dt-pill--on'"
            :aria-pressed="onlyUnprinted"
            @click="go({ printed: onlyUnprinted ? undefined : '0' })"
          >
            <UIcon
              name="i-lucide-printer"
              class="dt-ic"
            />
            Not printed · {{ toPrint.length }}
          </button>
          <UButton
            v-if="toPrint.length"
            to="/studio/members/print"
            icon="i-lucide-printer"
            size="sm"
            :label="`Print ${toPrint.length} ${toPrint.length === 1 ? 'Card' : 'Cards'}`"
          />
        </template>
        <button
          v-if="filtering"
          type="button"
          class="ax-clear"
          @click="clearFilters"
        >
          Clear
        </button>
      </template>

      <template #bulk="{ rows }">
        <button
          type="button"
          class="dt-bulk-btn"
          @click="printSelected(rows as Client[])"
        >
          <UIcon
            name="i-lucide-printer"
            class="dt-ic"
          />
          Print their cards
        </button>
      </template>

      <template #cell-name="{ row }">
        <span class="ax-cell">
          <PeopleAvatar
            :name="row.name"
            :kind="row.kind"
            size="sm"
            :regular="row.stats.regular"
            :dimmed="row.archived"
          />
          <span class="min-w-0">
            <span
              class="ax-cell__title block"
              :class="row.archived && 'line-through decoration-ink-3'"
            >{{ row.name }}</span>
            <span
              v-if="row.kind === 'person' && row.company_name"
              class="ax-cell__sub block"
            >{{ row.company_name }}</span>
            <span
              v-else-if="row.kind === 'company' && row.address"
              class="ax-cell__sub block"
            >{{ row.address }}</span>
          </span>
        </span>
      </template>
      <template #cell-member="{ row }">
        <span
          v-if="row.member_code"
          class="font-mono text-[12px] font-medium text-data-ink"
        >{{ row.member_code }}</span>
        <span
          v-else
          class="dt-c__none"
        >—</span>
      </template>
      <template #cell-found="{ row }">
        <span
          v-if="row.channel"
          class="flex min-w-0 items-center gap-1.5"
        >
          <UIcon
            :name="CHANNELS.find(c => c.value === row.channel)?.icon ?? 'i-lucide-compass'"
            class="size-3.5 shrink-0 text-ink-3"
          />
          <span class="dt-c__text">{{ channelLabel(row.channel) }}</span>
        </span>
        <span
          v-else
          class="dt-c__none"
        >—</span>
      </template>
      <template #cell-paid="{ row }">
        <span
          v-if="paidText(row)"
          class="font-mono text-[12px] font-medium"
        >{{ paidText(row) }}</span>
        <span
          v-else
          class="dt-c__none"
        >—</span>
      </template>
      <template #cell-last="{ row }">
        <span
          v-if="lastText(row)"
          class="dt-c__text tabular-nums"
        >{{ lastText(row) }}</span>
        <span
          v-else
          class="dt-c__none"
        >—</span>
      </template>
      <template #cell-since="{ row }">
        <span class="dt-c__text tabular-nums">{{ shortDate(row.member_since) ?? '—' }}</span>
      </template>
      <template #cell-pib="{ row }">
        <span
          v-if="row.tax_id"
          class="font-mono text-[12px]"
        >{{ row.tax_id }}</span>
        <span
          v-else
          class="dt-c__none"
        >—</span>
      </template>
      <template #cell-for="{ row }">
        <span
          v-if="row.comes_for.length"
          class="flex min-w-0 gap-1 overflow-hidden"
        >
          <span
            v-for="item in row.comes_for"
            :key="item"
            class="shrink-0 rounded-full bg-pill px-2 py-0.5 text-[11px] font-medium text-ink-2"
          >{{ interestLabel(item) }}</span>
        </span>
        <span
          v-else
          class="dt-c__none"
        >—</span>
      </template>
      <template #cell-card="{ row }">
        <StatusDot
          :tone="row.card_printed_at ? 'done' : 'data'"
          :label="row.card_printed_at ? 'Printed' : 'To print'"
          bare
        />
      </template>

      <!-- A phone: two lines a row -->
      <template #phone-row="{ row }">
        <span class="flex w-full min-w-0 items-center gap-3">
          <PeopleAvatar
            :name="row.name"
            :kind="row.kind"
            :regular="row.stats.regular"
            :dimmed="row.archived"
          />
          <span class="min-w-0 flex-1">
            <span
              class="block truncate text-[15px] font-medium text-ink"
              :class="row.archived && 'line-through decoration-ink-3'"
            >{{ row.name }}</span>
            <span class="block truncate text-[13px] text-ink-3">{{ [
              row.kind === 'company' ? row.contact_name : row.company_name,
              tab === 'members' ? (row.card_printed_at ? 'card printed' : 'card to print') : null,
              row.kind === 'company' ? row.contact_phone : reachText(row) || null,
              lastText(row) ? `last ${lastText(row)}` : null
            ].filter(Boolean).join(' · ') || channelLabel(row.channel) || 'New' }}</span>
          </span>
          <span class="shrink-0 text-end">
            <span
              v-if="row.member_code"
              class="block font-mono text-[12px] font-medium text-data-ink"
            >{{ row.member_code }}</span>
            <span class="block text-[12px] tabular-nums text-ink-3">{{ row.kind === 'company'
              ? `${row.stats.bookings} ${row.stats.bookings === 1 ? 'booking' : 'bookings'}`
              : `${row.stats.visits} ${row.stats.visits === 1 ? 'visit' : 'visits'}` }}</span>
          </span>
        </span>
      </template>

      <template #empty>
        <EmptyState
          compact
          :icon="ofTab.length ? 'i-lucide-search-x' : tab === 'members' ? 'i-lucide-id-card' : 'i-lucide-users'"
          :title="emptyLine"
          :description="emptyHint"
        >
          <button
            v-if="ofTab.length && filtering"
            type="button"
            class="ax-btn"
            @click="clearFilters"
          >
            Clear the filters
          </button>
          <UButton
            v-else-if="tab === 'members'"
            to="/join"
            label="Open the Join Screen"
            color="neutral"
            variant="outline"
          />
          <UButton
            v-else-if="can('member') && !ofTab.length"
            :label="tab === 'companies' ? 'Add Company' : 'Add Person'"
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
        <template v-if="tab === 'members'">
          By card number. Pick rows to print their cards; “Not printed” shows the cards still to make.
        </template>
        <template v-else>
          Enter in the search opens the first match.{{ showArchived ? ' Archived profiles are shown, crossed out.' : '' }}
        </template>
      </template>
    </DataTable>

    <ListSection v-if="can('member')">
      <ListRow
        :title="tab === 'companies' ? 'Add Company' : 'Add Person or Company'"
        :icon="tab === 'companies' ? 'i-lucide-building-2' : 'i-lucide-user-plus'"
        tint
        @click="formOpen = true"
      />
    </ListSection>

    <StudioClientForm
      v-model:open="formOpen"
      :client="null"
      :kind="tab === 'companies' ? 'company' : 'person'"
      :tags="tags"
      @saved="saved"
    />
  </AppPage>
</template>

<style scoped>
/* Until table.css stops overriding clean.css's list mode (`.dt-row` grid,
   `.dt-sheet` as wide as the columns): a phone's rows span the card */
:deep(.dt-scroll--list .dt-sheet) {
  width: 100%;
}

:deep(.dt-scroll--list .dt-row--list) {
  display: block;
}
</style>
