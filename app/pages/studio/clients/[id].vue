<script setup lang="ts">
import type { Client, ClientDetail, Visit } from '~/composables/useStudio'
import type { VoucherStatus } from '~/composables/useSales'

/**
 * A client's profile — a person or a company: tap to call, mail or open
 * their Instagram; how they found the studio; how often they come (visits,
 * first and last, regular or not, no-shows, what they paid); every booking
 * they paid for or came to, newest first (came, moved, cancelled, no-show);
 * their payments in Money; the vouchers they bought or received.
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

const contact = computed(() => {
  const p = person.value
  if (!p) {
    return []
  }
  return [
    p.phone ? { icon: 'i-lucide-phone', color: 'green' as const, label: 'Phone', value: p.phone, href: `tel:${p.phone.replace(/\s/g, '')}` } : null,
    p.instagram ? { icon: 'i-lucide-instagram', color: 'pink' as const, label: 'Instagram', value: `@${handle(p.instagram)}`, href: `https://instagram.com/${handle(p.instagram)}` } : null,
    p.email ? { icon: 'i-lucide-mail', color: 'blue' as const, label: 'E-mail', value: p.email, href: `mailto:${p.email}` } : null,
    p.birthday ? { icon: 'i-lucide-cake', color: 'orange' as const, label: 'Birthday', value: longDate(p.birthday), href: null } : null,
    p.tax_id ? { icon: 'i-lucide-file-badge', color: 'gray' as const, label: 'Tax ID (PIB)', value: p.tax_id, href: null } : null,
    p.channel || p.source ? { icon: 'i-lucide-compass', color: 'gray' as const, label: 'Found us on', value: [channelLabel(p.channel), p.source].filter(Boolean).join(' · '), href: null } : null
  ].filter(item => item !== null)
})

/** "@ana.keramika" or a pasted profile link → "ana.keramika" */
function handle(value: string) {
  return value.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/^@/, '').replace(/\/.*$/, '')
}

const initials = computed(() => initialsOf(person.value?.name ?? ''))

// Delete lives in the profile form (its confirm and its API call); the row
// at the bottom of the page asks the form to do it
const clientForm = useTemplateRef<{ remove: () => Promise<void> }>('clientForm')

function day(value: string | null | undefined) {
  return value ? shortDate(dayOfIso(value)) : '—'
}

const lastVisitHint = computed(() => {
  const last = stats.value?.last_visit
  if (!last) {
    return null
  }
  const days = daysSince(dayOfIso(last))
  return days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`
})

const paidText = computed(() => (stats.value?.paid ?? []).map(p => formatMoney(p.amount, p.currency)).join(' + ') || '—')

/** "18:00 · Wheel throwing · 3 seats · came with Jovana · moved" */
function visitLine(visit: Visit) {
  return [
    timeOf(visit.starts_at),
    visit.title ? visit.program_name : null,
    visit.role === 'payer' ? (visit.seats > 1 ? `${visit.seats} seats` : null) : 'came on a booking',
    visit.role === 'payer' && visit.total !== null ? formatMoney(visit.total, visit.currency) : null,
    visit.moved ? (visit.moved === 1 ? 'moved' : `moved ${visit.moved}×`) : null,
    visit.enrollment_id ? 'course block' : null,
    visit.session_status === 'cancelled' ? 'session cancelled' : null
  ].filter(Boolean).join(' · ')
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
    :description="person?.kind === 'company' ? 'Company' : undefined"
    back="People"
    back-to="/studio/clients"
  >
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
      <!-- Who they are: the monogram, the marks, the tags -->
      <div class="-mt-2 flex items-center gap-4">
        <span
          class="flex size-16 shrink-0 items-center justify-center bg-[linear-gradient(#a5abb9,#858994)] text-title-2 font-semibold text-white"
          :class="person.kind === 'company' ? 'rounded-2xl' : 'rounded-full'"
          aria-hidden="true"
        ><UIcon
          v-if="person.kind === 'company'"
          name="i-lucide-building-2"
          class="size-8"
        /><template v-else>{{ initials }}</template></span>
        <div class="flex min-w-0 flex-col gap-1.5">
          <div
            v-if="stats.regular || person.archived || person.tags.length"
            class="flex flex-wrap items-center gap-1.5"
          >
            <span
              v-if="stats.regular"
              class="flex items-center gap-1 rounded-full bg-primary/12 px-2 py-0.5 text-caption-1 font-semibold text-primary"
            >
              <UIcon
                name="i-lucide-star"
                class="size-3.5"
              />
              Regular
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

      <!-- How often they come -->
      <ListSection divided>
        <div class="grid grid-cols-2 gap-3 px-4 py-3 sm:grid-cols-4">
          <div class="min-w-0">
            <p class="text-footnote text-muted">
              Visits
            </p>
            <p class="truncate text-headline tabular-nums text-highlighted">
              {{ stats.visits }}
            </p>
            <p
              v-if="stats.no_shows"
              class="truncate text-caption-1 text-warning"
            >
              {{ stats.no_shows }} no-show
            </p>
          </div>
          <div class="min-w-0">
            <p class="text-footnote text-muted">
              Last visit
            </p>
            <p class="truncate text-headline tabular-nums text-highlighted">
              {{ day(stats.last_visit) }}
            </p>
            <p
              v-if="lastVisitHint"
              class="truncate text-caption-1 text-muted"
            >
              {{ lastVisitHint }}
            </p>
          </div>
          <div class="min-w-0">
            <p class="text-footnote text-muted">
              First visit
            </p>
            <p class="truncate text-headline tabular-nums text-highlighted">
              {{ day(stats.first_visit) }}
            </p>
          </div>
          <div class="min-w-0">
            <p class="text-footnote text-muted">
              Paid
            </p>
            <p class="truncate text-headline tabular-nums text-highlighted">
              {{ paidText }}
            </p>
          </div>
        </div>
        <ListRow
          v-if="stats.next_session"
          title="Next session"
          icon="i-lucide-calendar-clock"
          icon-color="red"
          :value="`${weekdayOf(dayOfIso(stats.next_session))} ${day(stats.next_session)}, ${timeOf(stats.next_session)}`"
          :subtitle="stats.upcoming > 1 ? `${stats.upcoming} booked ahead` : undefined"
          numeric
        />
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
      <ListSection header="Contact">
        <ListRow
          v-for="item in contact"
          :key="item.icon"
          :title="item.value"
          :subtitle="item.label"
          :icon="item.icon"
          :icon-color="item.color"
          :href="item.href ?? undefined"
          :target="item.href?.startsWith('http') ? '_blank' : undefined"
          :chevron="false"
        />
        <div
          v-if="!contact.length"
          class="flex min-h-11 items-center px-4 text-subhead text-dimmed"
        >
          No phone, e-mail or Instagram yet.
        </div>
      </ListSection>

      <ListSection
        v-if="person.notes"
        header="Notes"
        padded
      >
        <p class="whitespace-pre-line text-body text-highlighted">
          {{ person.notes }}
        </p>
      </ListSection>

      <!-- Every booking, newest first -->
      <ListSection>
        <template #header>
          History · {{ person.history.length }}
        </template>
        <ListRow
          v-for="visit in person.history"
          :key="visit.booking_id"
          :to="`/studio/bookings/${visit.booking_id}`"
          :class="visit.status === 'cancelled' || visit.session_status === 'cancelled' ? 'opacity-60' : ''"
        >
          <template #leading>
            <!-- The day, as a small calendar leaf -->
            <span
              class="flex w-10 shrink-0 flex-col items-center leading-none tabular-nums"
              :title="`${weekdayLong(dayOfIso(visit.starts_at))} ${longDate(dayOfIso(visit.starts_at))}, ${timeOf(visit.starts_at)}`"
            >
              <span
                class="text-caption-2 font-semibold uppercase"
                :class="programColor(visit.program_color).text"
              >{{ new Date(`${dayOfIso(visit.starts_at)}T00:00:00`).toLocaleDateString('en-GB', { month: 'short' }) }}</span>
              <span class="mt-0.5 text-title-3 text-highlighted">{{ Number(dayOfIso(visit.starts_at).slice(8, 10)) }}</span>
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
              v-if="visit.role === 'payer' && (visit.payment_status === 'paid' || visit.payment_status === 'in_block')"
              name="i-lucide-banknote"
              class="size-4 shrink-0 text-money-in"
              :title="visit.payment_status === 'in_block' ? 'Paid with the course block' : 'Paid'"
            />
            <UIcon
              v-else-if="visit.role === 'payer' && visit.status === 'attended'"
              name="i-lucide-hand-coins"
              class="size-4 shrink-0 text-warning"
              :title="visit.payment_status === 'partly_paid' ? 'Came, partly paid' : 'Came, not paid'"
            />
            <span class="w-[5.25rem] shrink-0">
              <StatePill
                :icon="BOOKING_STATUSES[visit.status].icon"
                :label="BOOKING_STATUSES[visit.status].short"
                :color="BOOKING_STATUSES[visit.status].pill"
                :title="BOOKING_STATUSES[visit.status].label"
              />
            </span>
          </template>
        </ListRow>
        <div
          v-if="!person.history.length"
          class="flex min-h-11 items-center px-4 text-subhead text-dimmed"
        >
          Not booked on anything yet.
        </div>
      </ListSection>

      <!-- Money: what they paid, the vouchers -->
      <ListSection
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
    </template>

    <div
      v-else-if="loading"
      class="flex flex-col gap-3"
    >
      <USkeleton class="h-16 w-2/3 rounded-section" />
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
  </AppPage>
</template>
