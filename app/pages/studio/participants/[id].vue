<script setup lang="ts">
import type { Participant, ParticipantDetail } from '~/composables/useStudio'

/**
 * A participant's profile: how to reach them, what to remember about them,
 * how often they come (visits, first and last, regular or not, no-shows,
 * what they paid) and every session they were booked on, newest first.
 */
const route = useRoute()
const api = useStudio()
const { can } = useAuth()
const toast = useToast()

const id = computed(() => String(route.params.id))

const person = ref<ParticipantDetail | null>(null)
const tags = ref<string[]>([])
const loading = ref(true)
const missing = ref(false)

async function load() {
  try {
    person.value = await api.participant(id.value)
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
    p.phone ? { icon: 'i-lucide-phone', label: p.phone, to: `tel:${p.phone.replace(/\s/g, '')}` } : null,
    p.instagram ? { icon: 'i-lucide-instagram', label: `@${p.instagram}`, to: `https://instagram.com/${p.instagram}` } : null,
    p.email ? { icon: 'i-lucide-mail', label: p.email, to: `mailto:${p.email}` } : null,
    p.birthday ? { icon: 'i-lucide-cake', label: longDate(p.birthday), to: null } : null,
    p.source ? { icon: 'i-lucide-compass', label: `Found us through ${p.source}`, to: null } : null
  ].filter(item => item !== null)
})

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

// Day · session · came? · price · paid. On a phone: day · session · came? · paid icon.
const COLUMNS = 'grid items-center gap-x-3 '
  + 'grid-cols-[3rem_minmax(0,1fr)_1.75rem_1.5rem] '
  + 'sm:grid-cols-[3.5rem_minmax(0,1fr)_5.5rem_7rem_2rem]'

const HEADERS = [
  { label: 'Day', align: 'center' as const },
  { label: 'Session' },
  { label: 'Came?', align: 'center' as const },
  { label: 'Price', align: 'right' as const },
  { label: 'Paid', align: 'center' as const }
]

const formOpen = ref(false)

function saved(participant: Participant) {
  // The form answers with the whole profile on an edit
  person.value = { ...(person.value as ParticipantDetail), ...participant }
  toast.add({ title: 'Saved', color: 'success', icon: 'i-lucide-check' })
}

async function removed() {
  toast.add({ title: 'Deleted', color: 'neutral', icon: 'i-lucide-trash-2' })
  await navigateTo('/studio/participants')
}
</script>

<template>
  <AppPage
    :title="person?.name ?? 'Participant'"
    :breadcrumb="[{ icon: 'i-lucide-house', to: '/' }, { label: 'Participants', to: '/studio/participants' }, { label: person?.name ?? '…' }]"
    back
  >
    <template
      v-if="person && can('member')"
      #actions
    >
      <UButton
        icon="i-lucide-pencil"
        label="Edit"
        color="neutral"
        variant="outline"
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
        to="/studio/participants"
        label="Back to Participants"
        color="neutral"
        variant="outline"
      />
    </EmptyState>

    <template v-else-if="person && stats">
      <!-- Who they are -->
      <div
        v-if="stats.regular || person.archived || person.tags.length"
        class="flex flex-wrap items-center gap-1.5"
      >
        <StatePill
          v-if="stats.regular"
          icon="i-lucide-star"
          label="Regular"
          tone="done"
          class="w-auto! px-2"
        />
        <StatePill
          v-if="person.archived"
          icon="i-lucide-archive"
          label="Archived"
          tone="quiet"
          class="w-auto! px-2"
        />
        <span
          v-for="tag in person.tags"
          :key="tag"
          class="rounded-md bg-elevated px-2 py-0.5 text-xs text-muted"
        >{{ tag }}</span>
      </div>

      <!-- How often they come -->
      <div class="app-card grid grid-cols-2 gap-3 px-4 py-3 sm:grid-cols-4 sm:px-5">
        <div>
          <p class="text-[10px] font-semibold uppercase tracking-wide text-dimmed">
            Visits
          </p>
          <p class="text-lg font-semibold tabular-nums text-highlighted">
            {{ stats.visits }}
            <span
              v-if="stats.no_shows"
              class="text-xs font-normal text-warning"
            >· {{ stats.no_shows }} no-show</span>
          </p>
        </div>
        <div>
          <p class="text-[10px] font-semibold uppercase tracking-wide text-dimmed">
            Last visit
          </p>
          <p class="text-lg font-semibold tabular-nums text-highlighted">
            {{ day(stats.last_visit) }}
            <span
              v-if="lastVisitHint"
              class="text-xs font-normal text-muted"
            >· {{ lastVisitHint }}</span>
          </p>
        </div>
        <div>
          <p class="text-[10px] font-semibold uppercase tracking-wide text-dimmed">
            First visit
          </p>
          <p class="text-lg font-semibold tabular-nums text-highlighted">
            {{ day(stats.first_visit) }}
          </p>
        </div>
        <div>
          <p class="text-[10px] font-semibold uppercase tracking-wide text-dimmed">
            Paid
          </p>
          <p class="truncate text-lg font-semibold tabular-nums text-highlighted">
            {{ paidText }}
          </p>
        </div>
        <p
          v-if="stats.next_session || stats.programs.length"
          class="col-span-2 text-xs text-muted sm:col-span-4"
        >
          <span v-if="stats.next_session">
            <UIcon
              name="i-lucide-calendar-clock"
              class="size-3.5 align-[-2px] text-primary"
            />
            Next: {{ weekdayOf(dayOfIso(stats.next_session)) }} {{ day(stats.next_session) }} at {{ timeOf(stats.next_session) }}<span v-if="stats.upcoming > 1"> ({{ stats.upcoming }} booked ahead)</span>
          </span>
          <span v-if="stats.next_session && stats.programs.length"> · </span>
          <span v-if="stats.programs.length">Came to {{ stats.programs.join(', ') }}</span>
        </p>
      </div>

      <div class="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <!-- Contact and notes -->
        <section class="app-card flex flex-col gap-3 px-4 py-3 sm:px-5">
          <h2 class="text-sm font-semibold text-highlighted">
            Contact
          </h2>
          <p
            v-if="!contact.length"
            class="text-xs text-muted"
          >
            No phone, e-mail or Instagram yet.
          </p>
          <ul
            v-else
            class="flex flex-col gap-1.5"
          >
            <li
              v-for="item in contact"
              :key="item.icon"
              class="flex min-w-0 items-center gap-2 text-sm"
            >
              <UIcon
                :name="item.icon"
                class="size-4 shrink-0 text-muted"
              />
              <a
                v-if="item.to"
                :href="item.to"
                class="truncate text-default hover:text-primary hover:underline"
                :target="item.to.startsWith('http') ? '_blank' : undefined"
                rel="noopener"
              >{{ item.label }}</a>
              <span
                v-else
                class="truncate text-default"
              >{{ item.label }}</span>
            </li>
          </ul>
          <template v-if="person.notes">
            <h2 class="mt-1 text-sm font-semibold text-highlighted">
              Notes
            </h2>
            <p class="whitespace-pre-line text-sm text-default">
              {{ person.notes }}
            </p>
          </template>
          <p class="mt-auto text-[11px] text-dimmed">
            In the book since {{ longDate(person.created_at.slice(0, 10)) }}
          </p>
        </section>

        <!-- Every booking -->
        <SheetCard
          title="Visits"
          icon="i-lucide-history"
          :count="person.history.length"
          :columns="COLUMNS"
          :headers="HEADERS"
          :is-empty="!person.history.length"
          empty="Not booked on anything yet."
        >
          <NuxtLink
            v-for="visit in person.history"
            :key="visit.booking_id"
            :to="`/studio/sessions/${visit.session_id}`"
            class="px-4 py-2 hover:bg-elevated/60 sm:px-5"
            :class="[COLUMNS, visit.status === 'cancelled' || visit.session_status === 'cancelled' ? 'opacity-60' : '']"
          >
            <span
              class="rounded-md bg-elevated px-1 py-1 text-center text-xs font-semibold tabular-nums text-highlighted"
              :title="`${weekdayLong(dayOfIso(visit.starts_at))} ${longDate(dayOfIso(visit.starts_at))}, ${timeOf(visit.starts_at)}`"
            >{{ day(visit.starts_at) }}</span>

            <span class="flex min-w-0 items-center gap-2">
              <StudioProgramDot :color="visit.program_color" />
              <span class="min-w-0">
                <span
                  class="block truncate text-sm text-highlighted"
                  :class="visit.session_status === 'cancelled' ? 'line-through decoration-dimmed' : ''"
                >{{ visit.title || visit.program_name }}</span>
                <span class="block truncate text-xs text-dimmed">{{ timeOf(visit.starts_at) }}<span v-if="visit.title"> · {{ visit.program_name }}</span><span v-if="visit.session_status === 'cancelled'"> · session cancelled</span></span>
              </span>
            </span>

            <StatePill
              :icon="BOOKING_STATUSES[visit.status].icon"
              :label="BOOKING_STATUSES[visit.status].short"
              :color="BOOKING_STATUSES[visit.status].pill"
              :title="BOOKING_STATUSES[visit.status].label"
              compact
            />

            <span
              class="hidden truncate text-right text-sm tabular-nums sm:block"
              :class="visit.price === null ? 'text-dimmed' : 'text-default'"
            >{{ visit.price === null ? '—' : formatMoney(visit.price, visit.currency) }}</span>

            <span class="flex justify-center">
              <UIcon
                v-if="visit.paid"
                name="i-lucide-check"
                class="size-4 text-emerald-600 dark:text-emerald-400"
                :title="visit.money_entry_id ? 'Paid — in Money' : 'Paid'"
              />
              <UIcon
                v-else-if="visit.status === 'attended'"
                name="i-lucide-hand-coins"
                class="size-4 text-warning"
                title="Came, not paid"
              />
              <span
                v-else
                class="text-xs text-dimmed"
              >—</span>
            </span>
          </NuxtLink>
        </SheetCard>
      </div>
    </template>

    <div
      v-else-if="loading"
      class="app-card px-4 py-3"
    >
      <USkeleton class="h-4 w-1/2" />
    </div>

    <StudioParticipantForm
      v-model:open="formOpen"
      :participant="person"
      :tags="tags"
      @saved="saved"
      @removed="removed"
    />
  </AppPage>
</template>
