<script setup lang="ts">
import type { Client, ClientDetail, Visit } from '~/composables/useStudio'
import type { VoucherStatus } from '~/composables/useSales'
import type { SheetAction } from '~/components/ActionSheet.vue'
import type { PersonAction } from '~/components/people/QuickActions.vue'

/**
 * A client's profile, as an iOS contact card — a person or a company: the
 * monogram and the marks (regular, how they found the studio, tags), then
 * the buttons she reaches for when they are standing in front of her: sign
 * them up for a session, sell a voucher, take a payment, call, Instagram.
 * Then how often they come (visits, first and last, no-shows, what they
 * paid), how to reach them, notes; what they are booked on next, every
 * booking they paid for or came to (came, moved, cancelled, no-show), their
 * payments in Money, the vouchers they bought or received. Two columns from
 * `xl`: who they are on the left, what happened on the right.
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

const stats = computed(() => person.value?.stats ?? null)

/** "@ana.keramika" or a pasted profile link → "ana.keramika" */
function handle(value: string) {
  return value.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/^@/, '').replace(/\/.*$/, '')
}

const phoneHref = computed(() => person.value?.phone ? `tel:${person.value.phone.replace(/[^\d+]/g, '')}` : undefined)
const instagramHref = computed(() => person.value?.instagram ? `https://instagram.com/${handle(person.value.instagram)}` : undefined)

const contact = computed(() => {
  const p = person.value
  if (!p) {
    return []
  }
  return [
    p.phone ? { icon: 'i-lucide-phone', color: 'green' as const, label: 'Phone', value: p.phone, href: phoneHref.value } : null,
    p.instagram ? { icon: 'i-lucide-instagram', color: 'pink' as const, label: 'Instagram', value: `@${handle(p.instagram)}`, href: instagramHref.value } : null,
    p.email ? { icon: 'i-lucide-mail', color: 'blue' as const, label: 'E-mail', value: p.email, href: `mailto:${p.email}` } : null,
    p.birthday ? { icon: 'i-lucide-cake', color: 'orange' as const, label: 'Birthday', value: longDate(p.birthday), href: undefined } : null,
    p.tax_id ? { icon: 'i-lucide-file-badge', color: 'gray' as const, label: 'Tax ID (PIB)', value: p.tax_id, href: undefined } : null
  ].filter(item => item !== null)
})

/** "Instagram · a friend's tip" */
const foundUs = computed(() => [channelLabel(person.value?.channel), person.value?.source].filter(Boolean).join(' · '))
const channelIcon = computed(() => CHANNELS.find(c => c.value === person.value?.channel)?.icon ?? 'i-lucide-compass')

// Delete lives in the profile form (its confirm and its API call); the row
// at the bottom of the page asks the form to do it
const clientForm = useTemplateRef<{ remove: () => Promise<void> }>('clientForm')

function day(value: string | null | undefined) {
  return value ? shortDate(dayOfIso(value)) : '—'
}

function sinceHint(value: string | null | undefined) {
  if (!value) {
    return null
  }
  const days = daysSince(dayOfIso(value))
  return days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`
}

const paidText = computed(() => (stats.value?.paid ?? []).filter(p => p.amount).map(p => formatMoney(p.amount, p.currency)).join(' + ') || '—')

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

/** Everything else, newest first (as the API sends it) */
const past = computed(() => (person.value?.history ?? []).filter(visit => !isAhead(visit)))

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
  if (p?.instagram || !p?.email) {
    list.push({ label: 'Instagram', icon: 'i-lucide-instagram', href: instagramHref.value, disabled: !instagramHref.value })
  } else {
    list.push({ label: 'Mail', icon: 'i-lucide-mail', href: `mailto:${p.email}` })
  }
  return list
})

async function afterChange() {
  await load()
}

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
</script>

<template>
  <AppPage
    :title="person?.name ?? 'Profile'"
    back="People"
    back-to="/studio/clients"
  >
    <template
      v-if="person && can('member')"
      #actions
    >
      <UButton
        label="Edit"
        color="primary"
        variant="ghost"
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
        variant="soft"
      />
    </EmptyState>

    <template v-else-if="person && stats">
      <!-- The card's head: monogram and marks; the buttons under it on a phone, over the right column on a Mac -->
      <div class="-mt-2 grid gap-5 xl:grid-cols-2 xl:items-center xl:gap-8">
        <div class="flex min-w-0 items-center gap-4">
          <PeopleAvatar
            :name="person.name"
            :kind="person.kind"
            size="xl"
            :regular="stats.regular"
            :dimmed="person.archived"
          />
          <div class="flex min-w-0 flex-col gap-1.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <span
                v-if="stats.regular"
                class="flex items-center gap-1 rounded-full bg-primary/12 px-2 py-0.5 text-caption-1 font-semibold text-primary"
                :title="`${stats.visits} visits`"
              >
                <UIcon
                  name="i-lucide-star"
                  class="size-3.5"
                />
                Regular
              </span>
              <span
                v-if="person.kind === 'company'"
                class="flex items-center gap-1 rounded-full bg-elevated px-2 py-0.5 text-caption-1 font-semibold text-muted"
              >
                <UIcon
                  name="i-lucide-building-2"
                  class="size-3.5"
                />
                Company
              </span>
              <span
                v-if="person.archived"
                class="flex items-center gap-1 rounded-full bg-elevated px-2 py-0.5 text-caption-1 font-semibold text-muted"
              >
                <UIcon
                  name="i-lucide-archive"
                  class="size-3.5"
                />
                Archived
              </span>
              <span
                v-if="foundUs"
                class="flex min-w-0 items-center gap-1 rounded-full bg-elevated px-2 py-0.5 text-caption-1 text-muted"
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
                class="rounded-full bg-elevated px-2 py-0.5 text-caption-1 text-muted"
              >{{ tag }}</span>
            </div>
            <p class="text-footnote text-muted">
              In the book since {{ longDate(person.created_at.slice(0, 10)) }}
            </p>
          </div>
        </div>

        <PeopleQuickActions :actions="actions" />
      </div>

      <!-- One column on a phone; from xl: who they are · what happened.
           Below xl the columns dissolve and `order-*` keeps the phone's order -->
      <div class="grid gap-7 xl:grid-cols-2 xl:items-start xl:gap-8">
        <div class="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-8">
          <!-- How often they come -->
          <ListSection
            class="order-1 xl:order-none"
            divided
          >
            <div class="grid grid-cols-2 gap-x-3 gap-y-4 px-4 py-3.5 sm:grid-cols-4">
              <div class="min-w-0">
                <p class="text-footnote text-muted">
                  Visits
                </p>
                <p class="truncate text-title-3 font-semibold tabular-nums text-highlighted">
                  {{ stats.visits }}
                </p>
                <p
                  class="min-h-[1lh] truncate text-caption-1"
                  :class="stats.no_shows ? 'text-warning' : 'text-muted'"
                >
                  {{ stats.no_shows ? `${stats.no_shows} no-show` : stats.regular ? 'a regular' : '' }}
                </p>
              </div>
              <div class="min-w-0">
                <p class="text-footnote text-muted">
                  Total paid
                </p>
                <p
                  class="truncate text-title-3 font-semibold tabular-nums text-highlighted"
                  :title="paidText"
                >
                  {{ paidText }}
                </p>
                <p class="min-h-[1lh] truncate text-caption-1 text-muted">
                  {{ person.payments.length ? `${person.payments.length} ${person.payments.length === 1 ? 'payment' : 'payments'}` : '' }}
                </p>
              </div>
              <div class="min-w-0">
                <p class="text-footnote text-muted">
                  Last visit
                </p>
                <p class="truncate text-title-3 font-semibold tabular-nums text-highlighted">
                  {{ day(stats.last_visit) }}
                </p>
                <p class="min-h-[1lh] truncate text-caption-1 text-muted">
                  {{ sinceHint(stats.last_visit) ?? '' }}
                </p>
              </div>
              <div class="min-w-0">
                <p class="text-footnote text-muted">
                  First visit
                </p>
                <p class="truncate text-title-3 font-semibold tabular-nums text-highlighted">
                  {{ day(stats.first_visit) }}
                </p>
                <p class="min-h-[1lh] truncate text-caption-1 text-muted">
                  {{ sinceHint(stats.first_visit) ?? '' }}
                </p>
              </div>
            </div>
            <ListRow
              v-if="stats.programs.length"
              title="Came to"
              icon="i-lucide-shapes"
              icon-color="orange"
              :subtitle="stats.programs.join(', ')"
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

          <!-- How to reach them -->
          <ListSection
            class="order-2 xl:order-none"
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
              v-if="!contact.length"
              :title="can('member') ? 'Add Phone or Instagram' : 'No phone, e-mail or Instagram yet'"
              :icon="can('member') ? 'i-lucide-plus' : undefined"
              :tint="can('member')"
              v-on="can('member') ? { click: () => (formOpen = true) } : {}"
            />
          </ListSection>

          <ListSection
            v-if="person.notes"
            class="order-3 xl:order-none"
            header="Notes"
            padded
          >
            <p class="whitespace-pre-line text-body text-highlighted">
              {{ person.notes }}
            </p>
          </ListSection>

          <div class="order-8 flex flex-col gap-7 xl:order-none xl:gap-8">
            <ListSection v-if="can('member')">
              <ListRow
                title="Edit Profile"
                icon="i-lucide-pencil"
                tint
                @click="formOpen = true"
              />
            </ListSection>
            <ListSection
              v-if="can('admin')"
              footer="Only someone with no bookings, vouchers or payments can be deleted; archive them instead from Edit Profile."
            >
              <ListRow
                title="Delete Profile"
                destructive
                @click="clientForm?.remove()"
              />
            </ListSection>
          </div>
        </div>

        <div class="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-8">
          <!-- Booked and still ahead -->
          <ListSection
            v-if="ahead.length"
            class="order-4 xl:order-none"
            header="Coming Up"
          >
            <ListRow
              v-for="visit in ahead"
              :key="visit.booking_id"
              :to="`/studio/bookings/${visit.booking_id}`"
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
                  <span class="mt-0.5 text-title-3 text-highlighted">{{ leafOf(visit).day }}</span>
                </span>
              </template>
              <span class="block truncate text-body text-highlighted">{{ visit.title || visit.program_name }}</span>
              <span class="mt-0.5 block truncate text-subhead tabular-nums text-muted">
                <span
                  v-if="visit.starts_at && relativeDay(dayOfIso(visit.starts_at))"
                  class="font-semibold"
                  :class="dayOfIso(visit.starts_at) === today ? 'text-primary' : ''"
                >{{ relativeDay(dayOfIso(visit.starts_at)) }} · </span>{{ visitLine(visit) }}
              </span>
            </ListRow>
          </ListSection>

          <!-- Everything that happened, newest first -->
          <ListSection
            v-if="past.length || !ahead.length"
            class="order-5 xl:order-none"
          >
            <template #header>
              History · {{ past.length }}
            </template>
            <ListRow
              v-for="visit in past"
              :key="visit.booking_id"
              :to="`/studio/bookings/${visit.booking_id}`"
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
                  <span class="mt-0.5 text-title-3 text-highlighted">{{ leafOf(visit).day }}</span>
                </span>
              </template>

              <span
                class="block truncate text-body text-highlighted"
                :class="visit.session_status === 'cancelled' ? 'line-through decoration-dimmed' : ''"
              >{{ visit.title || visit.program_name }}</span>
              <span class="mt-0.5 block truncate text-subhead tabular-nums text-muted">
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
                  class="size-4 shrink-0 text-warning"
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
              class="flex min-h-11 items-center px-4 text-subhead text-dimmed"
            >
              Not booked on anything yet.
            </div>
          </ListSection>

          <!-- Money: what they paid, the vouchers -->
          <ListSection
            class="order-6 xl:order-none"
            header="Payments"
            :footer="person.payments.length ? `In Money, newest first.` : undefined"
          >
            <MoneyEntryRows
              :entries="person.payments"
              empty="No payment yet."
            />
          </ListSection>

          <ListSection
            v-if="person.vouchers.length"
            class="order-7 xl:order-none"
            header="Vouchers"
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
        <USkeleton class="h-4 w-40" />
      </div>
      <USkeleton class="h-14 w-full rounded-section" />
      <USkeleton class="h-32 w-full rounded-section" />
    </div>

    <StudioClientForm
      ref="clientForm"
      v-model:open="formOpen"
      :client="person"
      :tags="tags"
      @saved="saved"
      @removed="removed"
    />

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
