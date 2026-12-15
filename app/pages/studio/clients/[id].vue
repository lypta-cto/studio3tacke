<script setup lang="ts">
import type { Client, ClientDetail, Visit } from '~/composables/useStudio'
import type { VoucherStatus } from '~/composables/useSales'
import type { SheetAction } from '~/components/ActionSheet.vue'
import type { PersonAction } from '~/components/people/QuickActions.vue'

/**
 * A client's profile, in the record recipe (docs/style.md → A record page)
 * — a person or a company (docs/v2-spec.md §3):
 *
 * - **the head**: the face, the name, the marks (member with the card
 *   number, the company as a link, regular, how they found the studio,
 *   tags), and the contact card's buttons she reaches for when they stand in
 *   front of her: Sign Up, Voucher, Payment, Call, Instagram (or Mail);
 * - **KPI tiles**: visits, paid, last visit, member since (a company:
 *   bookings, paid, last visit, its people);
 * - **two columns from `xl`**: who they are on the left (contact; the
 *   membership card; a company's PIB, address, contact person, what it
 *   comes for and its people), what happened on the right (coming up, a
 *   company's events, the history, payments, vouchers).
 */
const route = useRoute()
const api = useStudio()
const { can } = useAuth()
const toast = useToast()

const id = computed(() => String(route.params.id))

const person = ref<ClientDetail | null>(null)
const tags = ref<string[]>([])
const loading = ref(true)
const missing = ref(false)

async function load() {
  try {
    person.value = await api.client(id.value)
    missing.value = false
  } catch (error) {
    if ((error as { response?: { status?: number } })?.response?.status === 404) {
      missing.value = true
    } else {
      toast.add({ title: apiErrorMessage(error, 'Could not load the profile'), color: 'error', icon: 'i-lucide-circle-alert' })
    }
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

// A company's person links to another profile on this same page
watch(id, async () => {
  loading.value = true
  person.value = null
  await load()
})

const stats = computed(() => person.value?.stats ?? null)
const isCompany = computed(() => person.value?.kind === 'company')
const isMember = computed(() => person.value?.member_number !== null && person.value?.member_number !== undefined)

/** "@ana.keramika" or a pasted profile link → "ana.keramika" */
function handle(value: string) {
  return value.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/^@/, '').replace(/\/.*$/, '')
}

function telOf(value: string | null | undefined) {
  return value ? `tel:${value.replace(/[^\d+]/g, '')}` : undefined
}

/** A company is called through its contact person first */
const callNumber = computed(() => isCompany.value ? person.value?.contact_phone || person.value?.phone : person.value?.phone)
const mailAddress = computed(() => isCompany.value ? person.value?.contact_email || person.value?.email : person.value?.email)
const phoneHref = computed(() => telOf(callNumber.value))
const instagramHref = computed(() => person.value?.instagram ? `https://instagram.com/${handle(person.value.instagram)}` : undefined)

const contact = computed(() => {
  const p = person.value
  if (!p) {
    return []
  }
  return [
    p.phone ? { icon: 'i-lucide-phone', color: 'green' as const, label: isCompany.value ? 'Office phone' : 'Phone', value: p.phone, href: telOf(p.phone) } : null,
    p.instagram ? { icon: 'i-lucide-instagram', color: 'pink' as const, label: 'Instagram', value: `@${handle(p.instagram)}`, href: instagramHref.value } : null,
    p.email ? { icon: 'i-lucide-mail', color: 'blue' as const, label: 'E-mail', value: p.email, href: `mailto:${p.email}` } : null,
    p.birthday && !isCompany.value ? { icon: 'i-lucide-cake', color: 'orange' as const, label: 'Birthday', value: longDate(p.birthday), href: undefined } : null
  ].filter(item => item !== null)
})

/** "Instagram · a friend's tip" */
const foundUs = computed(() => [channelLabel(person.value?.channel), person.value?.source].filter(Boolean).join(' · '))
const channelIcon = computed(() => CHANNELS.find(c => c.value === person.value?.channel)?.icon ?? 'i-lucide-compass')

// Delete lives in the profile form (its confirm and its API call); the row
// at the bottom of the page asks the form to do it
const clientForm = useTemplateRef<{ remove: () => Promise<void> }>('clientForm')

function day(value: string | null | undefined) {
  return value ? shortDate(dayOfIso(value)) ?? '—' : '—'
}

function sinceHint(value: string | null | undefined) {
  if (!value) {
    return null
  }
  const days = daysSince(dayOfIso(value))
  return days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`
}

const paid = computed(() => (stats.value?.paid ?? []).filter(p => p.amount))

// --- What they are booked on, what they did -------------------------------------

const today = todayIso()

function isAhead(visit: Visit) {
  return visit.status === 'booked'
    && visit.session_status !== 'cancelled'
    && (!visit.starts_at || dayOfIso(visit.starts_at) >= today)
}

/** Booked and still ahead, soonest first ("date to be set" last) */
const ahead = computed(() => (person.value?.history ?? [])
  .filter(isAhead)
  .sort((a, b) => (a.starts_at ?? '9999').localeCompare(b.starts_at ?? '9999')))

/** A company's events (birthdays, team buildings), newest first */
const events = computed(() => isCompany.value ? (person.value?.history ?? []).filter(v => v.program_kind === 'event' && !isAhead(v)) : [])

/** Everything else, newest first (as the API sends it) */
const past = computed(() => (person.value?.history ?? []).filter(visit => !isAhead(visit) && !(isCompany.value && visit.program_kind === 'event')))

function visitLink(visit: Visit) {
  return visit.program_kind === 'event' ? `/studio/events/${visit.session_id}` : `/studio/bookings/${visit.booking_id}`
}

/** "18:00 · Wheel throwing · 3 seats · 6,000 RSD · moved" */
function visitLine(visit: Visit) {
  return [
    visit.starts_at ? timeOf(visit.starts_at) : 'Date to be set',
    visit.title ? visit.program_name : null,
    visit.role === 'payer' ? (visit.seats > 1 ? `${visit.seats} seats` : null) : 'came on a booking',
    visit.role === 'payer' && visit.total !== null ? formatMoney(visit.total, visit.currency) : null,
    visit.moved ? (visit.moved === 1 ? 'moved' : `moved ${visit.moved}×`) : null,
    visit.enrollment_id ? 'course block' : null,
    visit.session_status === 'cancelled' ? 'session cancelled' : null
  ].filter(Boolean).join(' · ')
}

/** The calendar leaf: "DEC" over "3" (a dash while the date is to be set) */
function leafOf(visit: Visit) {
  const dayIso = dayOfIso(visit.starts_at)
  if (!dayIso) {
    return { month: 'TBD', day: '—', title: 'Date to be set' }
  }
  return {
    month: new Date(`${dayIso}T00:00:00`).toLocaleDateString('en-GB', { month: 'short' }),
    day: String(Number(dayIso.slice(8, 10))),
    title: `${weekdayLong(dayIso)} ${longDate(dayIso)}, ${timeOf(visit.starts_at)}`
  }
}

// --- The contact card's buttons ----------------------------------------------------

const bookingOpen = ref(false)
const voucherOpen = ref(false)
const incomeOpen = ref(false)
const paymentChoiceOpen = ref(false)

/**
 * Bookings they pay for that are not paid in full: what "Payment" offers
 * first. A course class is paid through its block, so a block shows once
 */
const unpaid = computed(() => {
  const blocks = new Set<string>()
  return (person.value?.history ?? []).filter((visit) => {
    if (visit.role !== 'payer'
      || (visit.payment_status !== 'unpaid' && visit.payment_status !== 'partly_paid')
      || visit.status === 'cancelled'
      || visit.session_status === 'cancelled') {
      return false
    }
    if (visit.enrollment_id) {
      if (blocks.has(visit.enrollment_id)) {
        return false
      }
      blocks.add(visit.enrollment_id)
    }
    return true
  })
})

const payTarget = ref<Visit | null>(null)
const payOpen = ref(false)

function payFor(visit: Visit) {
  payTarget.value = visit
  payOpen.value = true
}

const paymentChoices = computed<SheetAction[]>(() => [
  ...unpaid.value.map(visit => ({
    label: visit.enrollment_id
      ? `${visit.program_name} · course block`
      : `${visit.title || visit.program_name} · ${visit.starts_at ? shortDate(dayOfIso(visit.starts_at)) : 'date to be set'}`,
    icon: visit.enrollment_id ? 'i-lucide-layers' : 'i-lucide-hand',
    color: visit.enrollment_id ? 'teal' as const : 'red' as const,
    hint: visit.payment_status === 'partly_paid' ? 'Partly paid' : !visit.enrollment_id && visit.total !== null ? formatMoney(visit.total, visit.currency) : undefined,
    onSelect: () => payFor(visit)
  })),
  {
    label: 'Other Income',
    icon: 'i-lucide-arrow-down-left',
    color: 'green' as const,
    // Money's income line, with this person filled in as the client
    onSelect: () => (incomeOpen.value = true)
  }
])

const actions = computed<PersonAction[]>(() => {
  const p = person.value
  const list: PersonAction[] = []
  if (can('member')) {
    list.push(
      { label: 'Sign Up', icon: 'i-lucide-calendar-plus', onSelect: () => (bookingOpen.value = true) },
      { label: 'Voucher', icon: 'i-lucide-gift', onSelect: () => (voucherOpen.value = true) },
      { label: 'Payment', icon: 'i-lucide-banknote', onSelect: () => (paymentChoiceOpen.value = true) }
    )
  }
  list.push({ label: 'Call', icon: 'i-lucide-phone', href: phoneHref.value, disabled: !phoneHref.value })
  if (p?.instagram || !mailAddress.value) {
    list.push({ label: 'Instagram', icon: 'i-lucide-instagram', href: instagramHref.value, disabled: !instagramHref.value })
  } else {
    list.push({ label: 'Mail', icon: 'i-lucide-mail', href: `mailto:${mailAddress.value}` })
  }
  return list
})

async function afterChange() {
  await load()
}

// --- The profile, the card, a company's people -------------------------------------

const formOpen = ref(false)

function saved(client: Client) {
  // The form answers with the whole profile on an edit
  person.value = { ...(person.value as ClientDetail), ...client }
  toast.add({ title: 'Saved', color: 'success', icon: 'i-lucide-check' })
}

async function removed() {
  toast.add({ title: 'Deleted', color: 'neutral', icon: 'i-lucide-trash-2' })
  await navigateTo('/studio/clients')
}

const { refresh } = useLookups()
const makingMember = ref(false)

/** The card in one tap: the next number, member since today */
async function makeMember() {
  if (!person.value) {
    return
  }
  makingMember.value = true
  try {
    person.value = await api.updateClient(person.value.id, { member: true })
    refresh('clients')
    toast.add({ title: `Member ${person.value.member_code}`, description: 'The card is waiting in Members → Print cards.', color: 'success', icon: 'i-lucide-id-card' })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not make them a member'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    makingMember.value = false
  }
}

const personFormOpen = ref(false)
const linkOpen = ref(false)

async function personAdded(client: Client) {
  toast.add({ title: `${client.name} added to ${person.value?.name}`, color: 'success', icon: 'i-lucide-user-round-plus' })
  await load()
}

const membersOfCompany = computed(() => (person.value?.people ?? []).filter(p => p.member_number !== null).length)

/** A company's own facts, as rows */
const companyFacts = computed(() => {
  const p = person.value
  if (!p || !isCompany.value) {
    return []
  }
  return [
    p.tax_id ? { icon: 'i-lucide-file-badge', color: 'gray' as const, label: 'Tax ID (PIB)', value: p.tax_id, mono: true, href: undefined } : null,
    p.address ? { icon: 'i-lucide-map-pin', color: 'red' as const, label: 'Address', value: p.address, mono: false, href: `https://maps.google.com/?q=${encodeURIComponent(p.address)}` } : null
  ].filter(item => item !== null)
})

const memberSince = computed(() => person.value?.member_since ? shortDate(person.value.member_since) : null)
</script>

<template>
  <AppPage
    :title="person?.name ?? 'Profile'"
    back="People"
    back-to="/studio/clients"
    :heading="false"
  >
    <template
      v-if="person && can('member')"
      #actions
    >
      <UButton
        label="Edit"
        icon="i-lucide-pencil"
        color="neutral"
        variant="outline"
        size="sm"
        @click="formOpen = true"
      />
    </template>

    <EmptyState
      v-if="missing"
      icon="i-lucide-user-x"
      title="No such person"
      description="They may have been deleted."
    >
      <UButton
        to="/studio/clients"
        label="Back to People"
        color="neutral"
        variant="outline"
      />
    </EmptyState>

    <template v-else-if="person && stats">
      <!-- The head: face, name, marks; the card's buttons beside it on a desk -->
      <div class="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-center xl:gap-8">
        <div class="flex min-w-0 items-center gap-4">
          <PeopleAvatar
            :name="person.name"
            :kind="person.kind"
            size="xl"
            :regular="stats.regular"
            :dimmed="person.archived"
          />
          <div class="flex min-w-0 flex-col gap-1.5">
            <h1 class="text-title-2 font-semibold text-pretty text-ink">
              {{ person.name }}
            </h1>
            <div class="flex flex-wrap items-center gap-1.5">
              <span
                v-if="isMember"
                class="s3t-mark bg-data-soft text-data-ink"
                :title="memberSince ? `Member since ${memberSince}` : 'Member'"
              >
                <UIcon
                  name="i-lucide-id-card"
                  class="size-3.5"
                />
                Member
                <span class="font-mono font-semibold">{{ person.member_code }}</span>
              </span>
              <NuxtLink
                v-if="person.company_id"
                :to="`/studio/clients/${person.company_id}`"
                class="s3t-mark bg-pill text-ink hover:bg-(--wb-fill-strong)"
              >
                <UIcon
                  name="i-lucide-building-2"
                  class="size-3.5 text-sys-indigo"
                />
                {{ person.company_name }}
                <UIcon
                  name="i-lucide-chevron-right"
                  class="size-3 text-ink-3"
                />
              </NuxtLink>
              <span
                v-if="isCompany"
                class="s3t-mark bg-pill text-ink-2"
              >
                <UIcon
                  name="i-lucide-building-2"
                  class="size-3.5"
                />
                Company
              </span>
              <span
                v-if="stats.regular"
                class="s3t-mark bg-pill text-ink-2"
                :title="`${stats.visits} visits`"
              >
                <UIcon
                  name="i-lucide-star"
                  class="size-3.5 text-sys-orange"
                />
                Regular
              </span>
              <span
                v-if="person.archived"
                class="s3t-mark bg-pill text-ink-2"
              >
                <UIcon
                  name="i-lucide-archive"
                  class="size-3.5"
                />
                Archived
              </span>
              <span
                v-if="foundUs"
                class="s3t-mark min-w-0 bg-pill text-ink-2"
                title="How they found the studio"
              >
                <UIcon
                  :name="channelIcon"
                  class="size-3.5 shrink-0"
                />
                <span class="truncate">{{ foundUs }}</span>
              </span>
              <span
                v-for="tag in person.tags"
                :key="tag"
                class="s3t-mark bg-pill text-ink-3"
              >{{ tag }}</span>
            </div>
          </div>
        </div>

        <PeopleQuickActions :actions="actions" />
      </div>

      <!-- The figures -->
      <div
        class="ax-kpis ax-stagger"
        style="--ax-kpis: 4"
      >
        <KpiTile
          :label="isCompany ? 'Bookings' : 'Visits'"
          :icon="isCompany ? 'i-lucide-calendar-check' : 'i-lucide-hand'"
          color="red"
          :value="isCompany ? stats.bookings : stats.visits"
          :alert="stats.no_shows ? `${stats.no_shows} no-show` : null"
          :foot="stats.upcoming ? `${stats.upcoming} coming up` : stats.programs.length ? stats.programs.slice(0, 2).join(', ') : 'None yet'"
        />
        <KpiTile
          label="Paid"
          icon="i-lucide-banknote"
          color="green"
          :value="paid[0] ? formatMoney(paid[0].amount, paid[0].currency) : '—'"
          :count="!!paid[0]"
          :foot="paid.length > 1 ? `+ ${paid.slice(1).map(p => formatMoney(p.amount, p.currency)).join(' + ')}` : person.payments.length ? `${person.payments.length} ${person.payments.length === 1 ? 'payment' : 'payments'}` : 'Nothing yet'"
        />
        <KpiTile
          label="Last visit"
          icon="i-lucide-calendar-clock"
          color="blue"
          :value="day(stats.last_visit)"
          :count="false"
          :foot="stats.last_visit ? sinceHint(stats.last_visit) : stats.first_visit ? null : 'Has not come yet'"
        />
        <KpiTile
          v-if="isCompany"
          label="People"
          icon="i-lucide-users"
          color="indigo"
          :value="person.people.length"
          :foot="membersOfCompany ? `${membersOfCompany} ${membersOfCompany === 1 ? 'member' : 'members'}` : person.contact_name ? `Contact: ${person.contact_name}` : 'Nobody linked yet'"
        />
        <KpiTile
          v-else
          label="Member since"
          icon="i-lucide-id-card"
          color="tint"
          :value="memberSince ?? '—'"
          :count="false"
          :foot="isMember ? (person.card_printed_at ? `Card ${person.member_code} printed` : `Card ${person.member_code} to print`) : 'Not a member'"
        />
      </div>

      <!-- One column on a phone; from xl: who they are · what happened.
           Below xl the columns dissolve and `order-*` keeps the phone's order -->
      <div class="grid gap-4 lg:gap-5 xl:grid-cols-2 xl:items-start">
        <div class="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-5">
          <!-- A company: who it is, who to talk to, what for -->
          <template v-if="isCompany">
            <ListSection
              class="order-1 xl:order-none"
              header="Company"
            >
              <ListRow
                v-for="fact in companyFacts"
                :key="fact.label"
                :icon="fact.icon"
                :icon-color="fact.color"
                :href="fact.href"
                :target="fact.href ? '_blank' : undefined"
                :chevron="false"
              >
                <span
                  class="block truncate text-body font-medium text-ink"
                  :class="fact.mono && 'font-mono'"
                >{{ fact.value }}</span>
                <span class="mt-0.5 block truncate text-[12px] text-ink-3">{{ fact.label }}</span>
              </ListRow>
              <ListRow
                title="Comes for"
                icon="i-lucide-sparkles"
                icon-color="pink"
              >
                <template #value>
                  <span
                    v-if="person.comes_for.length"
                    class="flex flex-wrap justify-end gap-1"
                  >
                    <span
                      v-for="item in person.comes_for"
                      :key="item"
                      class="rounded-full bg-pill px-2 py-0.5 text-[12px] font-medium text-ink-2"
                    >{{ interestLabel(item) }}</span>
                  </span>
                  <span
                    v-else
                    class="text-ink-3"
                  >Not said</span>
                </template>
              </ListRow>
              <ListRow
                v-for="item in contact"
                :key="item.icon"
                :title="item.value"
                :subtitle="item.label"
                :icon="item.icon"
                :icon-color="item.color"
                :href="item.href"
                :target="item.href?.startsWith('http') ? '_blank' : undefined"
                :chevron="false"
              />
              <ListRow
                v-if="!companyFacts.length && !contact.length && can('member')"
                title="Add PIB and Address"
                icon="i-lucide-plus"
                tint
                @click="formOpen = true"
              />
            </ListSection>

            <ListSection
              class="order-2 xl:order-none"
              header="Contact person"
            >
              <ListRow
                v-if="person.contact_name || person.contact_phone || person.contact_email"
                :title="person.contact_name || 'Contact'"
                :subtitle="[person.contact_phone, person.contact_email].filter(Boolean).join(' · ') || undefined"
                :chevron="false"
              >
                <template #leading>
                  <PeopleAvatar
                    :name="person.contact_name || '?'"
                    size="sm"
                  />
                </template>
                <template #trailing>
                  <span class="flex shrink-0 items-center gap-1">
                    <a
                      v-if="person.contact_phone"
                      :href="telOf(person.contact_phone)"
                      class="ax-icon-btn text-data pointer-coarse:size-11"
                      :aria-label="`Call ${person.contact_name || 'the contact'}`"
                      title="Call"
                    >
                      <UIcon
                        name="i-lucide-phone"
                        class="size-4"
                      />
                    </a>
                    <a
                      v-if="person.contact_email"
                      :href="`mailto:${person.contact_email}`"
                      class="ax-icon-btn text-data pointer-coarse:size-11"
                      :aria-label="`E-mail ${person.contact_name || 'the contact'}`"
                      title="E-mail"
                    >
                      <UIcon
                        name="i-lucide-mail"
                        class="size-4"
                      />
                    </a>
                  </span>
                </template>
              </ListRow>
              <ListRow
                v-else-if="can('member')"
                title="Add Contact Person"
                icon="i-lucide-plus"
                tint
                @click="formOpen = true"
              />
              <div
                v-else
                class="flex min-h-11 items-center px-4 text-[13px] text-ink-3"
              >
                No contact person yet.
              </div>
            </ListSection>

            <!-- Its people: those who came to its team building, typically -->
            <ListSection
              class="order-3 xl:order-none"
              header="People"
              :count="person.people.length"
              :footer="person.people.length ? 'Linked to this company; a person belongs to one company.' : undefined"
            >
              <ListRow
                v-for="member in person.people"
                :key="member.id"
                :to="`/studio/clients/${member.id}`"
                :title="member.name"
                :subtitle="[member.phone, member.email].filter(Boolean).join(' · ') || undefined"
              >
                <template #leading>
                  <PeopleAvatar
                    :name="member.name"
                    size="sm"
                  />
                </template>
                <template
                  v-if="member.member_number !== null"
                  #value
                >
                  <span class="font-mono text-[12px] font-medium text-data-ink">{{ memberCode(member.member_number) }}</span>
                </template>
              </ListRow>
              <template v-if="can('member')">
                <ListRow
                  title="Add Person to Company"
                  icon="i-lucide-user-plus"
                  tint
                  @click="personFormOpen = true"
                />
                <ListRow
                  title="Link Someone in the Book"
                  icon="i-lucide-link"
                  tint
                  @click="linkOpen = true"
                />
              </template>
            </ListSection>
          </template>

          <!-- A person: how to reach them, the card -->
          <template v-else>
            <ListSection
              class="order-1 xl:order-none"
              header="Contact"
            >
              <ListRow
                v-for="item in contact"
                :key="item.icon"
                :title="item.value"
                :subtitle="item.label"
                :icon="item.icon"
                :icon-color="item.color"
                :href="item.href"
                :target="item.href?.startsWith('http') ? '_blank' : undefined"
                :chevron="false"
              />
              <ListRow
                v-if="person.company_id"
                :title="person.company_name"
                subtitle="Company"
                icon="i-lucide-building-2"
                icon-color="indigo"
                :to="`/studio/clients/${person.company_id}`"
              />
              <ListRow
                v-if="!contact.length"
                :title="can('member') ? 'Add Phone or Instagram' : 'No phone, e-mail or Instagram yet'"
                :icon="can('member') ? 'i-lucide-plus' : undefined"
                :tint="can('member')"
                v-on="can('member') ? { click: () => (formOpen = true) } : {}"
              />
            </ListSection>

            <ListSection
              class="order-2 xl:order-none"
              header="Membership card"
              :footer="isMember ? (person.card_printed_at ? `Printed ${shortDate(dayOfIso(person.card_printed_at))}.` : 'Not printed yet: Print Card, then mark it printed.') : 'A laminated card with a number. Guests can also join on the tablet.'"
            >
              <template v-if="isMember">
                <ListRow
                  title="Number"
                  icon="i-lucide-id-card"
                  icon-color="tint"
                >
                  <template #value>
                    <span class="font-mono font-semibold text-data-ink">{{ person.member_code }}</span>
                  </template>
                </ListRow>
                <ListRow
                  title="Member since"
                  icon="i-lucide-calendar-heart"
                  icon-color="orange"
                  :value="person.member_since ? longDate(person.member_since) : '—'"
                />
                <ListRow
                  title="Card"
                  icon="i-lucide-printer"
                  icon-color="gray"
                >
                  <template #value>
                    <StatusDot
                      :tone="person.card_printed_at ? 'done' : 'data'"
                      :label="person.card_printed_at ? 'Printed' : 'To print'"
                      bare
                    />
                  </template>
                </ListRow>
                <ListRow
                  title="Print Card"
                  icon="i-lucide-printer"
                  tint
                  :to="{ path: '/studio/members/print', query: { ids: person.id } }"
                />
              </template>
              <ListRow
                v-else-if="can('member')"
                title="Make a Member"
                :subtitle="makingMember ? 'Giving the next number…' : 'Gives the next card number'"
                icon="i-lucide-id-card"
                tint
                :disabled="makingMember"
                @click="makeMember"
              />
              <div
                v-else
                class="flex min-h-11 items-center px-4 text-[13px] text-ink-3"
              >
                Not a member.
              </div>
            </ListSection>
          </template>

          <ListSection
            v-if="person.notes"
            class="order-3 xl:order-none"
            header="Notes"
            padded
          >
            <p class="whitespace-pre-line text-body text-ink">
              {{ person.notes }}
            </p>
          </ListSection>

          <ListSection
            v-if="stats.programs.length || stats.cancelled || stats.moved || stats.course_blocks || stats.vouchers_bought || stats.vouchers_received"
            class="order-4 xl:order-none"
          >
            <ListRow
              v-if="stats.programs.length"
              title="Came to"
              icon="i-lucide-shapes"
              icon-color="orange"
              :subtitle="stats.programs.join(', ')"
            />
            <ListRow
              v-if="stats.first_visit"
              title="First visit"
              icon="i-lucide-flag"
              icon-color="gray"
              :value="day(stats.first_visit)"
              :subtitle="sinceHint(stats.first_visit) ?? undefined"
            />
            <ListRow
              v-if="stats.cancelled || stats.moved || stats.course_blocks || stats.vouchers_bought || stats.vouchers_received"
              title="Also"
              icon="i-lucide-list"
              icon-color="gray"
              :subtitle="[
                stats.cancelled ? `${stats.cancelled} cancelled` : null,
                stats.moved ? `${stats.moved} moved` : null,
                stats.course_blocks ? `${stats.course_blocks} course ${stats.course_blocks === 1 ? 'block' : 'blocks'}` : null,
                stats.vouchers_bought ? `${stats.vouchers_bought} ${stats.vouchers_bought === 1 ? 'voucher' : 'vouchers'} bought` : null,
                stats.vouchers_received ? `${stats.vouchers_received} received` : null
              ].filter(Boolean).join(' · ')"
            />
          </ListSection>

          <div class="order-10 flex flex-col gap-4 lg:gap-5 xl:order-none">
            <ListSection
              v-if="can('admin')"
              :footer="`Only a profile with no bookings, vouchers or payments can be deleted; archive it instead in Edit.`"
            >
              <ListRow
                title="Delete Profile"
                destructive
                @click="clientForm?.remove()"
              />
            </ListSection>
          </div>
        </div>

        <div class="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-5">
          <!-- Booked and still ahead -->
          <ListSection
            v-if="ahead.length"
            class="order-5 xl:order-none"
            header="Coming up"
            :count="ahead.length"
          >
            <ListRow
              v-for="visit in ahead"
              :key="visit.booking_id"
              :to="visitLink(visit)"
            >
              <template #leading>
                <span
                  class="flex w-10 shrink-0 flex-col items-center leading-none tabular-nums"
                  :title="leafOf(visit).title"
                >
                  <span
                    class="text-caption-2 font-semibold uppercase"
                    :class="programColor(visit.program_color).text"
                  >{{ leafOf(visit).month }}</span>
                  <span class="mt-0.5 text-title-3 text-ink">{{ leafOf(visit).day }}</span>
                </span>
              </template>
              <span class="block truncate text-body font-medium text-ink">{{ visit.title || visit.program_name }}</span>
              <span class="mt-0.5 block truncate text-[12px] tabular-nums text-ink-3">
                <span
                  v-if="visit.starts_at && relativeDay(dayOfIso(visit.starts_at))"
                  class="font-semibold"
                  :class="dayOfIso(visit.starts_at) === today ? 'text-data' : ''"
                >{{ relativeDay(dayOfIso(visit.starts_at)) }} · </span>{{ visitLine(visit) }}
              </span>
            </ListRow>
          </ListSection>

          <!-- A company's events -->
          <ListSection
            v-if="isCompany"
            class="order-6 xl:order-none"
            header="Events"
            :count="events.length"
          >
            <ListRow
              v-for="visit in events"
              :key="visit.booking_id"
              :to="visitLink(visit)"
              :subtitle="visitLine(visit)"
              :title="visit.title || visit.program_name"
            >
              <template #leading>
                <span
                  class="flex w-10 shrink-0 flex-col items-center leading-none tabular-nums"
                  :title="leafOf(visit).title"
                >
                  <span class="text-caption-2 font-semibold text-sys-pink uppercase">{{ leafOf(visit).month }}</span>
                  <span class="mt-0.5 text-title-3 text-ink">{{ leafOf(visit).day }}</span>
                </span>
              </template>
              <template #trailing>
                <StatusDot
                  v-if="visit.payment_status === 'paid'"
                  tone="done"
                  label="Paid"
                  bare
                />
                <StatusDot
                  v-else-if="visit.payment_status === 'partly_paid'"
                  tone="progress"
                  label="Partly"
                  bare
                />
              </template>
            </ListRow>
            <div
              v-if="!events.length"
              class="flex min-h-11 items-center px-4 text-[13px] text-ink-3"
            >
              No events yet.
            </div>
          </ListSection>

          <!-- Everything that happened, newest first -->
          <ListSection
            v-if="past.length || !ahead.length"
            class="order-7 xl:order-none"
            :header="isCompany ? 'Bookings' : 'History'"
            :count="past.length"
          >
            <ListRow
              v-for="visit in past"
              :key="visit.booking_id"
              :to="visitLink(visit)"
              :class="visit.status === 'cancelled' || visit.session_status === 'cancelled' ? 'opacity-60' : ''"
            >
              <template #leading>
                <!-- The day, as a small calendar leaf -->
                <span
                  class="flex w-10 shrink-0 flex-col items-center leading-none tabular-nums"
                  :title="leafOf(visit).title"
                >
                  <span
                    class="text-caption-2 font-semibold uppercase"
                    :class="programColor(visit.program_color).text"
                  >{{ leafOf(visit).month }}</span>
                  <span class="mt-0.5 text-title-3 text-ink">{{ leafOf(visit).day }}</span>
                </span>
              </template>

              <span
                class="block truncate text-body font-medium text-ink"
                :class="visit.session_status === 'cancelled' ? 'line-through decoration-ink-3' : ''"
              >{{ visit.title || visit.program_name }}</span>
              <span class="mt-0.5 block truncate text-[12px] tabular-nums text-ink-3">
                {{ visitLine(visit) }}
              </span>

              <template #trailing>
                <UIcon
                  v-if="visit.role === 'payer' && visit.payment_status === 'paid'"
                  name="i-lucide-banknote"
                  class="size-4 shrink-0 text-money-in"
                  :title="visit.enrollment_id ? 'Its course block is paid' : 'Paid'"
                />
                <UIcon
                  v-else-if="visit.role === 'payer' && visit.status === 'attended'"
                  name="i-lucide-hand-coins"
                  class="size-4 shrink-0 text-amber"
                  :title="visit.payment_status === 'partly_paid' ? 'Came, partly paid' : 'Came, not paid'"
                />
                <span class="w-8 shrink-0 sm:w-[5.25rem]">
                  <StatePill
                    compact
                    :icon="BOOKING_STATUSES[visit.status].icon"
                    :label="BOOKING_STATUSES[visit.status].short"
                    :color="BOOKING_STATUSES[visit.status].pill"
                    :title="BOOKING_STATUSES[visit.status].label"
                  />
                </span>
              </template>
            </ListRow>
            <div
              v-if="!past.length"
              class="flex min-h-11 items-center px-4 text-[13px] text-ink-3"
            >
              Not booked on anything yet.
            </div>
          </ListSection>

          <!-- Money: what they paid, the vouchers -->
          <ListSection
            class="order-8 xl:order-none"
            header="Payments"
            :count="person.payments.length || null"
            :footer="person.payments.length ? `In Money, newest first.` : undefined"
          >
            <MoneyEntryRows
              :entries="person.payments"
              empty="No payment yet."
            />
          </ListSection>

          <ListSection
            v-if="person.vouchers.length"
            class="order-9 xl:order-none"
            header="Vouchers"
            :count="person.vouchers.length"
          >
            <ListRow
              v-for="v in person.vouchers"
              :key="`${v.id}-${v.role}`"
              :to="`/studio/vouchers/${v.id}`"
              :title="v.role === 'bought' ? (v.other_name ? `Bought for ${v.other_name}` : 'Bought') : (v.other_name ? `From ${v.other_name}` : 'Received')"
              :subtitle="[v.code, shortDate(v.sold_on), VOUCHER_STATUSES[v.status as VoucherStatus]?.label ?? v.status].filter(Boolean).join(' · ')"
              icon="i-lucide-gift"
              :icon-color="v.status === 'sold' ? 'purple' : 'gray'"
              :value="formatMoney(v.value, v.currency)"
              numeric
            />
          </ListSection>
        </div>
      </div>
    </template>

    <div
      v-else-if="loading"
      class="flex flex-col gap-5"
    >
      <div class="flex items-center gap-4">
        <USkeleton class="size-20 rounded-full lg:size-18" />
        <USkeleton class="h-5 w-48" />
      </div>
      <div
        class="ax-kpis"
        style="--ax-kpis: 4"
      >
        <USkeleton
          v-for="n in 4"
          :key="n"
          class="h-24 rounded-card"
        />
      </div>
      <USkeleton class="h-32 w-full rounded-card" />
    </div>

    <StudioClientForm
      ref="clientForm"
      v-model:open="formOpen"
      :client="person"
      :tags="tags"
      @saved="saved"
      @removed="removed"
    />

    <!-- A company: a new person in it, or someone already in the book -->
    <template v-if="person && isCompany">
      <StudioClientForm
        v-model:open="personFormOpen"
        :client="null"
        :company-id="person.id"
        :tags="tags"
        @saved="personAdded"
      />
      <PeopleLinkSheet
        v-model:open="linkOpen"
        :company="{ id: person.id, name: person.name }"
        :exclude="person.people.map(p => p.id)"
        @linked="afterChange"
      />
    </template>

    <!-- The card's buttons: this person is already the payer / buyer / client -->
    <StudioBookingForm
      v-model:open="bookingOpen"
      :client="person"
      @saved="afterChange"
    />
    <StudioVoucherForm
      v-model:open="voucherOpen"
      :client="person"
      @saved="afterChange"
    />
    <MoneyLineForm
      v-model:open="incomeOpen"
      kind="income"
      lock-kind
      :client="person"
      @added="afterChange"
    />
    <ActionSheet
      v-model:open="paymentChoiceOpen"
      title="Record Payment"
      :message="unpaid.length ? 'For a booking not paid in full, or something else.' : 'Nothing of theirs is waiting to be paid.'"
      :actions="paymentChoices"
    />
    <StudioPayForm
      v-model:open="payOpen"
      :target="payTarget ? (payTarget.enrollment_id ? { enrollment_id: payTarget.enrollment_id } : { booking_id: payTarget.booking_id }) : null"
      :description="payTarget ? `${person?.name} · ${payTarget.enrollment_id ? `${payTarget.program_name} block` : payTarget.title || payTarget.program_name}` : undefined"
      :due="payTarget && !payTarget.enrollment_id && payTarget.payment_status === 'unpaid' ? payTarget.total : null"
      :currency="payTarget?.currency"
      @saved="afterChange"
    />
  </AppPage>
</template>

<style scoped>
/* A mark in the record's head: a small pill (member, company, regular, found us) */
.s3t-mark {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  border-radius: 9999px;
  padding: 0.125rem 0.5rem;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.4;
  transition: background-color 0.15s;
}
</style>
