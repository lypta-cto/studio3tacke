<script setup lang="ts">
import type { Booking, BookingResult, BookingStatus, Participant, Program, SessionDetail } from '~/composables/useStudio'

/**
 * One session and its roster — the screen she has open in the studio,
 * often on her phone: who is coming, tick who came (or everyone at once),
 * tap "paid" as the money comes in (that writes the line in Money's cash
 * jar), and add someone by typing their name — picked from the people
 * already in the book, or added as someone new.
 */
const route = useRoute()
const api = useStudio()
const { can } = useAuth()
const { confirm } = useConfirm()
const toast = useToast()

const id = computed(() => String(route.params.id))

const session = ref<SessionDetail | null>(null)
const participants = ref<Participant[]>([])
const programs = ref<Program[]>([])
const leaders = ref<string[]>([])
const loading = ref(true)
const missing = ref(false)

async function load() {
  try {
    session.value = await api.session(id.value)
  } catch (error) {
    if ((error as { response?: { status?: number } })?.response?.status === 404) {
      missing.value = true
    } else {
      toast.add({ title: apiErrorMessage(error, 'Could not load the session'), color: 'error', icon: 'i-lucide-circle-alert' })
    }
  } finally {
    loading.value = false
  }
}

async function loadPeople() {
  try {
    participants.value = await api.participants()
  } catch {
    // Adding someone new by name still works
  }
}

async function loadHelpers() {
  try {
    const [p, l] = await Promise.all([api.programs(), api.leaders()])
    programs.value = p
    leaders.value = l
  } catch {
    // Only the edit form needs them
  }
}

onMounted(() => Promise.all([load(), loadPeople(), loadHelpers()]))

const day = computed(() => session.value ? dayOfIso(session.value.starts_at) : '')
const title = computed(() => session.value ? sessionName(session.value) : 'Session')
const subtitle = computed(() => {
  const s = session.value
  if (!s) {
    return undefined
  }
  return [
    `${weekdayLong(day.value)} ${longDate(day.value)}`,
    `${timeOf(s.starts_at)}–${timeOf(s.ends_at)}`,
    s.title ? s.program.name : null,
    s.led_by ? `led by ${s.led_by}` : null
  ].filter(Boolean).join(' · ')
})

const roster = computed(() => [...(session.value?.bookings ?? [])].sort((a, b) =>
  Number(a.status === 'cancelled') - Number(b.status === 'cancelled')
  || a.participant_name.localeCompare(b.participant_name)
))

const stillBooked = computed(() => roster.value.filter(b => b.status === 'booked').length)
const cancelled = computed(() => session.value?.status === 'cancelled')
const writable = computed(() => can('member'))

/** Re-read the counts after a change; the roster row is already updated */
async function refresh() {
  try {
    session.value = await api.session(id.value)
  } catch {
    // The change saved; stale counts are not worth a toast
  }
}

function replace(booking: Booking) {
  if (session.value) {
    session.value.bookings = session.value.bookings.map(b => (b.id === booking.id ? booking : b))
  }
}

function warn(result: BookingResult) {
  if (result.warning) {
    toast.add({ title: result.warning, color: 'warning', icon: 'i-lucide-users' })
  }
}

// --- Adding someone ----------------------------------------------------------------

const adding = ref(false)

async function add(who: { participant_id?: string, name?: string }) {
  adding.value = true
  try {
    const result = await api.book(id.value, who)
    warn(result)
    if (who.name) {
      toast.add({ title: `${result.booking.participant_name} added`, description: 'A new profile — fill in a phone number from Participants.', color: 'success', icon: 'i-lucide-user-plus' })
      await loadPeople()
    }
    await refresh()
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not add them'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    adding.value = false
  }
}

// --- Who came ------------------------------------------------------------------------

const STATUS_ORDER: BookingStatus[] = ['booked', 'attended', 'no_show', 'cancelled']

async function setStatus(booking: Booking, status: BookingStatus) {
  if (booking.status === status || !writable.value) {
    return
  }
  const before = booking.status
  replace({ ...booking, status })
  try {
    const result = await api.updateBooking(booking.id, { status })
    replace(result.booking)
    warn(result)
    await refresh()
  } catch (error) {
    replace({ ...booking, status: before })
    toast.add({ title: apiErrorMessage(error, 'Could not change that'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

const markingAll = ref(false)

async function everyoneCame() {
  markingAll.value = true
  try {
    const result = await api.markAllAttended(id.value)
    session.value = result.session
    toast.add({
      title: result.changed === 1 ? '1 more marked as came' : `${result.changed} marked as came`,
      description: 'The session is done.',
      color: 'success',
      icon: 'i-lucide-check-check'
    })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not mark them'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    markingAll.value = false
  }
}

// --- Paid → Money ------------------------------------------------------------------------

const paying = ref<string | null>(null)

async function togglePaid(booking: Booking) {
  if (!writable.value || paying.value) {
    return
  }
  if (booking.paid) {
    const ok = await confirm({
      title: `Unmark ${booking.participant_name}’s payment?`,
      description: booking.money_entry_id
        ? `Its line in Money (${formatMoney(booking.price ?? 0, booking.currency)}) is deleted with it.`
        : 'There is no line in Money for it.',
      confirmLabel: 'Unmark paid',
      color: 'warning',
      icon: 'i-lucide-banknote'
    })
    if (!ok) {
      return
    }
  }
  paying.value = booking.id
  try {
    const result = booking.paid ? await api.unpay(booking.id) : await api.pay(booking.id)
    replace(result.booking)
    toast.add(booking.paid
      ? { title: 'Unmarked', description: result.message ?? undefined, color: 'neutral', icon: 'i-lucide-undo-2' }
      : {
          title: `${result.booking.participant_name} paid`,
          description: `${formatMoney(result.booking.price ?? 0, result.booking.currency)} — added to Money`,
          color: 'success',
          icon: 'i-lucide-banknote',
          actions: [{ label: 'Money', to: `/money?month=${day.value.slice(0, 7)}`, color: 'neutral', variant: 'outline' }]
        })
    await refresh()
  } catch (error) {
    const message = apiErrorMessage(error, 'Could not record the payment')
    toast.add({ title: message, color: 'error', icon: 'i-lucide-circle-alert' })
    // No price yet: open the booking so it can be set
    if (message.includes('price')) {
      openBooking(booking)
    }
  } finally {
    paying.value = null
  }
}

// --- Forms ------------------------------------------------------------------------------

const bookingOpen = ref(false)
const editingBooking = ref<Booking | null>(null)

function openBooking(booking: Booking) {
  if (!writable.value) {
    return
  }
  editingBooking.value = booking
  bookingOpen.value = true
}

async function bookingSaved(result: BookingResult) {
  replace(result.booking)
  warn(result)
  await refresh()
}

async function bookingRemoved(booking: Booking) {
  toast.add({ title: `${booking.participant_name} taken off`, color: 'neutral', icon: 'i-lucide-user-minus' })
  await refresh()
}

const sessionOpen = ref(false)

function sessionSaved(detail: SessionDetail) {
  session.value = detail
  toast.add({ title: 'Session saved', color: 'success', icon: 'i-lucide-check' })
}

async function sessionRemoved() {
  toast.add({ title: 'Session deleted', color: 'neutral', icon: 'i-lucide-trash-2' })
  await navigateTo(`/studio?week=${weekStart(day.value)}`)
}

async function setSessionStatus(status: 'done' | 'cancelled' | 'planned') {
  if (status === 'cancelled') {
    const ok = await confirm({
      title: 'Cancel this session?',
      description: 'It stays on the agenda, crossed out; the people booked stay on it.',
      confirmLabel: 'Cancel session',
      cancelLabel: 'Keep it',
      color: 'warning',
      icon: 'i-lucide-ban'
    })
    if (!ok) {
      return
    }
  }
  try {
    session.value = await api.updateSession(id.value, { status })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not change the session'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

// The status, changed from the action sheet under the header row
const statusOpen = ref(false)

const statusActions = computed(() => {
  const s = session.value
  if (!s) {
    return []
  }
  return [
    ...(s.status !== 'done' ? [{ label: 'Mark Done', icon: 'i-lucide-check', color: 'green' as const, onSelect: () => setSessionStatus('done') }] : []),
    ...(s.status !== 'planned' ? [{ label: 'Back to Planned', icon: 'i-lucide-calendar-clock', color: 'gray' as const, onSelect: () => setSessionStatus('planned') }] : []),
    ...(s.status !== 'cancelled' ? [{ label: 'Cancel Session', icon: 'i-lucide-ban', destructive: true, onSelect: () => setSessionStatus('cancelled') }] : [])
  ]
})

// Delete lives in the session form (its confirm and its API call); the row
// at the bottom of the page asks the form to do it
const sessionForm = useTemplateRef<{ remove: () => Promise<void> }>('sessionForm')

function priceText(booking: Booking) {
  return booking.price === null ? null : formatMoney(booking.price, booking.currency)
}

/** "JB" for Jovana Bokić — the roster's monogram */
function initialsOf(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]!.toUpperCase()).join('')
}

const STATUS_TEXT: Record<BookingStatus, string> = {
  booked: 'text-muted',
  attended: 'text-money-in',
  no_show: 'text-warning',
  cancelled: 'text-money-out'
}
</script>

<template>
  <AppPage
    :title="title"
    :description="subtitle"
    back="Sessions"
    :back-to="day ? `/studio?week=${weekStart(day)}` : '/studio'"
  >
    <EmptyState
      v-if="missing"
      icon="i-lucide-calendar-x"
      title="No such session"
      description="It may have been deleted."
    >
      <UButton
        to="/studio"
        label="Back to Sessions"
        variant="soft"
      />
    </EmptyState>

    <div
      v-else-if="loading && !session"
      class="flex flex-col gap-3"
    >
      <USkeleton class="h-14 w-full rounded-section" />
      <USkeleton class="h-32 w-full rounded-section" />
    </div>

    <template v-else-if="session">
      <UAlert
        v-if="cancelled"
        icon="i-lucide-ban"
        color="error"
        variant="subtle"
        title="This session is cancelled"
        description="Nobody new can be added; the people booked stay on it."
      />

      <!-- The program, the status (tap to change it) and the numbers -->
      <ListSection divided>
        <ListRow
          :title="session.program.name"
          :subtitle="[PROGRAM_KINDS.find(k => k.value === session!.program.kind)?.label, durationLabel(Math.round((new Date(session.ends_at).getTime() - new Date(session.starts_at).getTime()) / 60000))].filter(Boolean).join(' · ')"
          :chevron="writable"
          v-on="writable ? { click: () => { statusOpen = true } } : {}"
        >
          <template #leading>
            <StudioProgramDot
              :color="session.program.color"
              :icon="programKindIcon(session.program.kind)"
            />
          </template>
          <template #trailing>
            <span class="w-24 shrink-0">
              <StatePill
                :icon="SESSION_STATUSES[session.status].icon"
                :label="SESSION_STATUSES[session.status].label"
                :color="SESSION_STATUSES[session.status].pill"
              />
            </span>
          </template>
        </ListRow>

        <div class="grid grid-cols-4 gap-2 px-4 py-3">
          <div class="min-w-0">
            <p class="text-footnote text-muted">
              Places
            </p>
            <p
              class="truncate text-headline tabular-nums"
              :class="fillTone(session) === 'overdue' ? 'text-money-out' : 'text-highlighted'"
            >
              {{ fillLabel(session) }}
            </p>
          </div>
          <div
            class="min-w-0"
            :title="session.no_show ? `${session.no_show} no-show` : undefined"
          >
            <p class="text-footnote text-muted">
              Came
            </p>
            <p class="truncate text-headline tabular-nums text-highlighted">
              {{ session.attended }}
            </p>
            <p
              v-if="session.no_show"
              class="truncate text-caption-1 text-warning"
            >
              {{ session.no_show }} no-show
            </p>
          </div>
          <div class="min-w-0">
            <p class="text-footnote text-muted">
              Paid
            </p>
            <p class="truncate text-headline tabular-nums text-highlighted">
              {{ session.paid }}
            </p>
          </div>
          <div
            class="min-w-0"
            title="Came and have not paid"
          >
            <p class="text-footnote text-muted">
              To pay
            </p>
            <p
              class="truncate text-headline tabular-nums"
              :class="session.unpaid ? 'text-warning' : 'text-highlighted'"
            >
              {{ session.unpaid }}
            </p>
          </div>
        </div>

        <p
          v-if="session.note"
          class="flex items-start gap-2 px-4 py-3 text-subhead text-muted"
        >
          <UIcon
            name="i-lucide-sticky-note"
            class="mt-0.5 size-4 shrink-0"
          />
          <span class="whitespace-pre-line">{{ session.note }}</span>
        </p>
      </ListSection>

      <!-- The roster -->
      <ListSection :footer="writable && !cancelled ? 'Tap Pay as the money comes in — it adds the line to Money’s cash jar.' : undefined">
        <template #header>
          People · {{ fillLabel(session) }}
        </template>
        <template
          v-if="writable && stillBooked && !cancelled"
          #actions
        >
          <UButton
            label="Everyone Came"
            icon="i-lucide-check-check"
            color="primary"
            variant="link"
            size="sm"
            class="px-0 font-normal"
            :loading="markingAll"
            :title="`Mark the ${stillBooked} still booked as came, and the session done`"
            @click="everyoneCame"
          />
        </template>

        <div
          v-for="booking in roster"
          :key="booking.id"
          class="group/row flex items-start gap-3 ps-4"
          :class="booking.status === 'cancelled' ? 'opacity-60' : ''"
        >
          <!-- Monogram, as in Contacts -->
          <span
            class="mt-2.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(#a5abb9,#858994)] text-[13px] font-semibold text-white lg:size-8"
            aria-hidden="true"
          >{{ initialsOf(booking.participant_name) }}</span>

          <div class="flex min-w-0 flex-1 flex-col gap-2 py-2.5 pe-4 shadow-[inset_0_-0.5px_0_var(--ui-border)] group-last/row:shadow-none sm:flex-row sm:items-center sm:gap-3">
            <div class="min-w-0 flex-1">
              <div class="flex min-w-0 items-center gap-1.5">
                <NuxtLink
                  :to="`/studio/participants/${booking.participant_id}`"
                  class="truncate text-body text-highlighted outline-none focus-visible:underline"
                  :class="booking.status === 'cancelled' ? 'line-through decoration-dimmed' : ''"
                >{{ booking.participant_name }}</NuxtLink>
                <span
                  v-if="booking.participant_regular"
                  class="shrink-0 rounded-full bg-primary/12 px-1.5 text-caption-2 font-semibold text-primary"
                  :title="`${booking.participant_visits} visits`"
                >Regular</span>
                <span
                  v-else-if="booking.participant_visits === 0 && booking.status !== 'attended'"
                  class="shrink-0 rounded-full bg-sys-blue/12 px-1.5 text-caption-2 font-semibold text-sys-blue"
                  title="Has not come before"
                >New</span>
              </div>
              <p
                v-if="priceText(booking) || booking.note"
                class="truncate text-subhead text-muted"
              >
                <span
                  v-if="priceText(booking)"
                  class="tabular-nums"
                >{{ priceText(booking) }}</span><template v-if="priceText(booking) && booking.note">
                  ·
                </template>{{ booking.note }}
              </p>
            </div>

            <div class="flex shrink-0 items-center gap-2">
              <!-- Came? — one tap per answer, a segmented control of glyphs -->
              <span
                class="grid flex-1 grid-cols-4 rounded-[9px] bg-elevated p-0.5 sm:w-40 sm:flex-none"
                role="radiogroup"
                :aria-label="`${booking.participant_name}: came?`"
              >
                <button
                  v-for="status in STATUS_ORDER"
                  :key="status"
                  type="button"
                  role="radio"
                  :aria-checked="booking.status === status"
                  :aria-label="BOOKING_STATUSES[status].label"
                  :title="BOOKING_STATUSES[status].label"
                  :disabled="!writable"
                  class="flex h-8 items-center justify-center rounded-[7px] transition-colors duration-150 disabled:cursor-default lg:h-7"
                  :class="booking.status === status
                    ? ['bg-white shadow-[0_3px_8px_rgb(0_0_0/12%),0_3px_1px_rgb(0_0_0/4%)] dark:bg-[#636366]', STATUS_TEXT[status]]
                    : 'text-dimmed'"
                  @click="setStatus(booking, status)"
                >
                  <UIcon
                    :name="BOOKING_STATUSES[status].icon"
                    class="size-4"
                  />
                </button>
              </span>

              <!-- Paid — writes (or takes back) the line in Money -->
              <button
                type="button"
                class="flex h-8 w-[4.25rem] shrink-0 items-center justify-center gap-1 rounded-full text-[13px] font-semibold transition-colors disabled:cursor-default lg:h-7"
                :class="booking.paid
                  ? 'bg-money-in/14 text-money-in'
                  : booking.status === 'attended'
                    ? 'bg-sys-orange/16 text-warning'
                    : 'text-dimmed ring-1 ring-inset ring-default'"
                :disabled="!writable || paying === booking.id || booking.status === 'cancelled'"
                :title="booking.paid ? (booking.money_entry_id ? 'Paid — in Money. Tap to unmark.' : 'Paid (no line in Money). Tap to unmark.') : 'Mark paid — adds the line to Money'"
                :aria-label="booking.paid ? 'Paid' : 'Mark paid'"
                @click="togglePaid(booking)"
              >
                <UIcon
                  :name="paying === booking.id ? 'i-lucide-loader-circle' : booking.paid ? 'i-lucide-check' : 'i-lucide-banknote'"
                  class="size-4 shrink-0"
                  :class="paying === booking.id ? 'animate-spin' : ''"
                />
                {{ booking.paid ? 'Paid' : 'Pay' }}
              </button>

              <UButton
                v-if="writable"
                icon="i-lucide-ellipsis"
                color="neutral"
                variant="soft"
                size="sm"
                square
                class="shrink-0"
                :aria-label="`${booking.participant_name}: price, note, take off`"
                @click="openBooking(booking)"
              />
            </div>
          </div>
        </div>

        <p
          v-if="!roster.length"
          class="flex min-h-11 items-center px-4 text-subhead text-dimmed shadow-[inset_0_-0.5px_0_var(--ui-border)] last:shadow-none"
        >
          Nobody yet{{ writable && !cancelled ? ' — type a name below.' : '.' }}
        </p>

        <StudioAddParticipant
          v-if="writable && !cancelled"
          :participants="participants"
          :booked="session.bookings.map(b => b.participant_id)"
          :busy="adding"
          @add="add"
        />
      </ListSection>

      <!-- Changing the session itself -->
      <ListSection v-if="writable">
        <ListRow
          title="Edit Session"
          icon="i-lucide-pencil"
          tint
          @click="sessionOpen = true"
        />
        <ListRow
          title="Change Status"
          icon="i-lucide-circle-dot"
          tint
          @click="statusOpen = true"
        />
      </ListSection>
      <ListSection v-if="writable">
        <ListRow
          title="Delete Session"
          destructive
          @click="sessionForm?.remove()"
        />
      </ListSection>
    </template>

    <ActionSheet
      v-model:open="statusOpen"
      :title="session ? `${SESSION_STATUSES[session.status].label} — change to` : undefined"
      :actions="statusActions"
    />
    <StudioBookingForm
      v-model:open="bookingOpen"
      :booking="editingBooking"
      @saved="bookingSaved"
      @removed="bookingRemoved"
    />
    <StudioSessionForm
      ref="sessionForm"
      v-model:open="sessionOpen"
      :session="session"
      :programs="programs"
      :leaders="leaders"
      @saved="sessionSaved"
      @removed="sessionRemoved"
    />
  </AppPage>
</template>
