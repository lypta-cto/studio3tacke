<script setup lang="ts">
import type { BookingCreate, EnrollmentCreate, EntryBrief, PaymentIn, StudioSession } from '~/composables/useStudio'
import type { Voucher } from '~/composables/useSales'

/** What a walk-in made, for the screen that opened it */
export interface WalkInResult {
  client_id: string
  client_name: string
  session_id?: string
  booking_id?: string
  enrollment_id?: string
  entry?: EntryBrief | null
}

/**
 * Someone walks in — one sheet, a few taps (the owner's "someone comes into
 * the studio and Milica wants to open their profile and add them to a
 * workshop"):
 *
 * 1. **Who** — type a name, phone or Instagram: someone in the book, or a
 *    new profile with just a name (StudioClientPicker).
 * 2. **Joining** — today's and the coming workshop sessions (today on top),
 *    a course (a new block from its next class), or just the profile.
 * 3. **Seats and price** — adults / children, the total (the program's price
 *    × seats unless she types another).
 * 4. **Paid** — now (cash jar · bank), by a voucher they bring (the rest
 *    paid now or later), or not yet.
 *
 * Save books them (`POST /studio/sessions/{id}/bookings`) or starts the
 * block (`POST /studio/enrollments`) with the payment line in one request,
 * then offers the profile, the session (or block) and the Money line.
 *
 * Opened from Home and the "+" (People → Walk-in), and from a session's
 * "Add Person" with that session already chosen (`session`).
 */
const props = withDefaults(defineProps<{
  /** Already chosen: the session page's "Add Person" */
  session?: StudioSession | null
  /** Payers already on that session: not offered again */
  exclude?: string[]
  title?: string
}>(), {
  session: null,
  exclude: () => [],
  title: 'Walk-in'
})

const emit = defineEmits<{ saved: [WalkInResult] }>()

const open = defineModel<boolean>('open', { default: false })

const api = useStudio()
const sales = useSales()
const toast = useToast()
const { programs, clients, activeAccounts, ensure, refresh } = useLookups()

type Target = { kind: 'session', id: string } | { kind: 'course', programId: string } | { kind: 'profile' }
type Pay = 'now' | 'voucher' | 'later'

const step = ref<'form' | 'done'>('form')
const who = ref(emptyClient())
const target = ref<Target | null>(null)
const pickingTarget = ref(true)

const form = reactive({
  adults: 1 as number | null,
  children: 0 as number | null,
  total: '',
  first_session_id: undefined as string | undefined,
  pay: 'now' as Pay,
  amount: '',
  account_id: undefined as string | undefined,
  voucher_id: null as string | null,
  restNow: true
})

// --- What is on: workshop sessions from today, courses with their next class -------

const sessions = ref<StudioSession[]>([])
const courseSessions = ref<StudioSession[]>([])
const loadingSessions = ref(false)
const showAllSessions = ref(false)

async function loadSessions() {
  loadingSessions.value = true
  const today = todayIso()
  try {
    const [workshops, classes] = await Promise.all([
      api.sessions({ from: today, to: addDays(today, 30), kind: 'workshop' }),
      api.sessions({ from: today, to: addDays(today, 120), kind: 'course' })
    ])
    const byTime = (a: StudioSession, b: StudioSession) => (a.starts_at ?? '').localeCompare(b.starts_at ?? '')
    sessions.value = workshops.filter(s => s.starts_at && s.status !== 'cancelled').sort(byTime)
    courseSessions.value = classes.filter(s => s.starts_at && s.status !== 'cancelled').sort(byTime)
  } catch {
    sessions.value = []
    courseSessions.value = []
  } finally {
    loadingSessions.value = false
  }
}

const visibleSessions = computed(() => showAllSessions.value ? sessions.value : sessions.value.slice(0, 5))

const courses = computed(() => programs.value.filter(p => p.kind === 'course' && !p.archived))
const classesOf = (programId: string) => courseSessions.value.filter(s => s.program_id === programId)

// --- Opening ------------------------------------------------------------------------

watch(open, (isOpen) => {
  if (!isOpen) {
    return
  }
  step.value = 'form'
  who.value = emptyClient()
  showAllSessions.value = false
  vouchers.value = []
  vouchersLoaded.value = false
  voucherSearch.value = ''
  Object.assign(form, {
    adults: 1,
    children: 0,
    total: '',
    first_session_id: undefined,
    pay: 'now',
    amount: '',
    account_id: undefined,
    voucher_id: null,
    restNow: true
  })
  const s = props.session
  if (s?.program.kind === 'course') {
    target.value = { kind: 'course', programId: s.program_id }
    form.first_session_id = s.id
  } else {
    target.value = s ? { kind: 'session', id: s.id } : null
  }
  pickingTarget.value = !s
  ensure('programs', 'clients', 'accounts')
  loadSessions()
}, { immediate: true })

// --- Who ----------------------------------------------------------------------------

const whoRef = computed(() => clientRefOf(who.value))
const whoName = computed(() => who.value.name.trim())

// --- Joining ------------------------------------------------------------------------

const chosenSession = computed<StudioSession | null>(() => {
  const t = target.value
  if (t?.kind !== 'session') {
    return null
  }
  return props.session?.id === t.id ? props.session : sessions.value.find(s => s.id === t.id) ?? null
})

const chosenCourse = computed(() => {
  const t = target.value
  return t?.kind === 'course' ? programs.value.find(p => p.id === t.programId) ?? null : null
})

function pick(next: Target) {
  target.value = next
  pickingTarget.value = false
  form.total = ''
  form.voucher_id = null
  if (next.kind === 'course') {
    form.first_session_id = classesOf(next.programId)[0]?.id
  }
}

function sessionSubtitle(s: StudioSession) {
  const day = dayOfIso(s.starts_at)
  return [
    `${relativeDay(day) ?? `${weekdayOf(day)} ${shortDate(day)}`}, ${timeOf(s.starts_at)}`,
    `${fillLabel(s)} places`,
    teamLabel(s)
  ].filter(Boolean).join(' · ')
}

function courseSubtitle(programId: string) {
  const next = classesOf(programId)[0]
  const program = programs.value.find(p => p.id === programId)
  return [
    next ? `Next class ${relativeDay(dayOfIso(next.starts_at))?.toLowerCase() ?? sessionWhen(next.starts_at)}` : 'No class planned yet',
    program?.price != null ? `${formatMoney(program.price, program.currency)} a block` : null
  ].filter(Boolean).join(' · ')
}

// --- Seats and price ----------------------------------------------------------------

const currency = computed(() => chosenSession.value?.program.currency ?? chosenCourse.value?.currency ?? 'RSD')

/** A seat's prices on the chosen session: its own (from its slot), else the program's */
const seatPrices = computed(() => {
  const s = chosenSession.value
  if (!s) {
    return null
  }
  const adult = s.effective_adult_price !== undefined ? s.effective_adult_price : s.program.price
  const child = s.effective_child_price !== undefined ? s.effective_child_price : s.program.child_price
  return { adult, child: child ?? adult }
})

const fullPrice = computed<number | null>(() => {
  if (seatPrices.value) {
    const { adult, child } = seatPrices.value
    if (adult === null) {
      return null
    }
    return (form.adults ?? 0) * adult + (form.children ?? 0) * (child ?? adult)
  }
  return chosenCourse.value?.price ?? null
})

const typedTotal = computed(() => form.total.trim() ? parseAmount(form.total) : null)
const total = computed(() => form.total.trim() ? typedTotal.value : fullPrice.value)

const priceFooter = computed(() => {
  const p = chosenSession.value?.program ?? chosenCourse.value
  if (!p) {
    return undefined
  }
  const adult = seatPrices.value ? seatPrices.value.adult : p.price
  if (adult === null) {
    return 'The program has no price — type the total, or leave it for later.'
  }
  if (chosenCourse.value) {
    return `${formatMoney(adult, p.currency)} a block of ${chosenCourse.value.classes_per_block ?? 4} classes. Type another total for a discount.`
  }
  const child = seatPrices.value?.child ?? adult
  return `${formatMoney(adult, p.currency)} an adult${child !== adult ? `, ${formatMoney(child, p.currency)} a child` : ''}. Type another total for a discount.`
})

/**
 * Someone not in the book yet: the booking waits for the payment
 * ("pending until paid") unless it is paid now in full (the server's rule)
 */
const pendingHint = computed(() => {
  if (!whoRef.value || who.value.client_id || !target.value || target.value.kind === 'profile') {
    return null
  }
  const paidNow = form.pay === 'now'
    || (form.pay === 'voucher' && !!voucher.value && (rest.value === 0 || form.restNow))
  if (paidNow) {
    return null
  }
  return target.value.kind === 'course'
    ? 'New guest: their classes stay pending until the block is paid.'
    : 'New guest: the booking stays pending until paid.'
})

const classItems = computed(() => chosenCourse.value ? classesOf(chosenCourse.value.id).map(s => ({ label: sessionWhen(s.starts_at), value: s.id })) : [])

// --- Paid -----------------------------------------------------------------------------

const payItems = [
  { label: 'Paid now', value: 'now' as Pay },
  { label: 'Voucher', value: 'voucher' as Pay },
  { label: 'Not yet', value: 'later' as Pay }
]

const vouchers = ref<Voucher[]>([])
const vouchersLoaded = ref(false)
const loadingVouchers = ref(false)
const voucherSearch = ref('')

watch(() => form.pay, async (pay) => {
  if (pay !== 'voucher' || vouchersLoaded.value) {
    return
  }
  loadingVouchers.value = true
  try {
    vouchers.value = await sales.vouchers({ status: 'sold' })
    vouchersLoaded.value = true
    // One voucher clearly theirs (given to them, or their name on it): already picked
    const theirs = vouchers.value.filter(v => v.payment.status === 'paid' && voucherScore(v) >= 2)
    if (theirs.length === 1 && !form.voucher_id) {
      form.voucher_id = theirs[0]!.id
    }
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the vouchers'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loadingVouchers.value = false
  }
})

/** How surely a voucher is theirs: given to them (3), their name on it (2), bought by them (1) */
function voucherScore(v: Voucher) {
  const id = who.value.client_id
  const name = whoName.value.toLowerCase()
  return (id && v.recipient_id === id ? 3 : 0)
    + (name && (v.recipient_name ?? '').toLowerCase() === name ? 2 : 0)
    + (id && v.buyer_id === id ? 1 : 0)
}

/** Theirs first */
const visibleVouchers = computed(() => {
  const needle = voucherSearch.value.trim().toLowerCase()
  return vouchers.value
    .filter(v => !needle || [v.code, v.recipient_name, v.buyer_name].some(text => (text ?? '').toLowerCase().includes(needle)))
    .sort((a, b) => voucherScore(b) - voucherScore(a) || b.sold_on.localeCompare(a.sold_on))
    .slice(0, needle ? 20 : 6)
})

const voucher = computed(() => vouchers.value.find(v => v.id === form.voucher_id) ?? null)
const rest = computed(() => voucher.value && total.value !== null ? Math.max(0, Math.round((total.value - voucher.value.value) * 100) / 100) : 0)

function voucherSubtitle(v: Voucher) {
  return [
    v.code,
    v.recipient_name ? `for ${v.recipient_name}` : null,
    `from ${v.buyer_name}`,
    v.payment.status !== 'paid' ? 'not paid yet' : v.program_name
  ].filter(Boolean).join(' · ')
}

const voucherFooter = computed(() => {
  if (!voucher.value) {
    return 'Its value pays the seats — no new money in the book.'
  }
  if (total.value === null) {
    return `It covers ${formatMoney(voucher.value.value, voucher.value.currency)}.`
  }
  if (rest.value > 0) {
    return `It covers ${formatMoney(voucher.value.value, voucher.value.currency)} — ${formatMoney(rest.value, currency.value)} still due.`
  }
  return 'It covers everything — no new money in the book.'
})

/** The payment sent with the booking or block */
function paymentIn(): PaymentIn | null {
  if (form.pay === 'now') {
    const amount = form.amount.trim() ? parseQuickAmount(form.amount).amount : null
    return { ...(amount ? { amount } : {}), ...(form.account_id ? { account_id: form.account_id } : {}) }
  }
  if (form.pay === 'voucher' && form.restNow && rest.value > 0) {
    return { amount: rest.value, ...(form.account_id ? { account_id: form.account_id } : {}) }
  }
  return null
}

// --- Saving -------------------------------------------------------------------------

const problem = computed(() => {
  if (!whoRef.value) {
    return 'Who is it?'
  }
  const t = target.value
  if (!t) {
    return 'What are they joining?'
  }
  if (t.kind === 'profile') {
    return null
  }
  if (t.kind === 'session' && (form.adults ?? 0) + (form.children ?? 0) < 1) {
    return 'At least one seat'
  }
  if (form.total.trim() && (typedTotal.value === null || typedTotal.value < 0)) {
    return 'The total is a number'
  }
  if (form.pay === 'now') {
    if (form.amount.trim()) {
      const amount = parseQuickAmount(form.amount).amount
      if (amount === null || amount <= 0) {
        return 'The amount paid is a number above zero'
      }
    } else if (!total.value) {
      return 'Type the total, or pay later'
    }
  }
  if (form.pay === 'voucher') {
    if (!voucher.value) {
      return 'Pick the voucher'
    }
    if (voucher.value.payment.status !== 'paid') {
      return 'That voucher is not paid yet'
    }
    if (voucher.value.currency !== currency.value) {
      return `The voucher is in ${voucher.value.currency}`
    }
  }
  return null
})

const doneLabel = computed(() => {
  const kind = target.value?.kind
  return kind === 'course' ? 'Enrol' : kind === 'profile' ? 'Save' : 'Book'
})

const saving = ref(false)
const result = ref<WalkInResult | null>(null)
const resultLine = ref('')

function paidLine(entry: EntryBrief | null | undefined) {
  if (form.pay === 'voucher' && voucher.value) {
    const restPaid = entry ? ` + ${formatMoney(entry.amount, entry.currency)} ${accountWord(entry.account_id)}` : rest.value > 0 ? ` · ${formatMoney(rest.value, currency.value)} due` : ''
    return `Paid by voucher ${voucher.value.code}${restPaid}`
  }
  if (entry) {
    return `${formatMoney(entry.amount, entry.currency)} paid · ${accountWord(entry.account_id)}`
  }
  return total.value ? `${formatMoney(total.value, currency.value)} to pay` : 'Not paid yet'
}

function accountWord(id: string) {
  return activeAccounts.value.find(a => a.id === id)?.name ?? 'in Money'
}

async function save() {
  if (problem.value || saving.value || !target.value) {
    return
  }
  saving.value = true
  const person = whoRef.value!
  const t = target.value
  try {
    if (t.kind === 'profile') {
      const made = person.client_id
        ? clients.value.find(c => c.id === person.client_id) ?? { id: person.client_id, name: whoName.value }
        : await api.addClient({ name: person.name!, phone: person.phone ?? null, instagram: person.instagram ?? null, kind: person.kind ?? 'person' })
      result.value = { client_id: made.id, client_name: made.name }
      resultLine.value = person.client_id ? 'Already in the book.' : 'A new profile in People.'
    } else if (t.kind === 'session') {
      const body: BookingCreate = {
        ...person,
        adults: form.adults ?? 0,
        children: form.children ?? 0,
        ...(form.total.trim() ? { total: typedTotal.value } : {}),
        payment: paymentIn(),
        ...(form.pay === 'voucher' && voucher.value ? { voucher_ids: [voucher.value.id] } : {})
      }
      const booked = await api.book(t.id, body)
      if (booked.warning) {
        toast.add({ title: booked.warning, color: 'warning', icon: 'i-lucide-users' })
      }
      result.value = {
        client_id: booked.booking.client_id,
        client_name: booked.booking.client_name,
        session_id: t.id,
        booking_id: booked.booking.id,
        entry: booked.entry
      }
      const s = chosenSession.value
      resultLine.value = [s ? `${sessionName(s)} · ${sessionWhen(s.starts_at)}` : null, seatsLabel(form.adults ?? 0, form.children ?? 0), paidLine(booked.entry), booked.booking.confirmation === 'pending' ? 'Pending until paid' : null].filter(Boolean).join('\n')
    } else {
      const body: EnrollmentCreate = {
        ...person,
        program_id: t.programId,
        ...(form.first_session_id ? { first_session_id: form.first_session_id } : {}),
        ...(form.total.trim() ? { total: typedTotal.value } : {}),
        payment: paymentIn(),
        ...(form.pay === 'voucher' && voucher.value ? { voucher_ids: [voucher.value.id] } : {})
      }
      const enrolled = await api.addEnrollment(body)
      if (enrolled.warning) {
        toast.add({ title: enrolled.warning, color: 'warning', icon: 'i-lucide-calendar' })
      }
      result.value = {
        client_id: enrolled.enrollment.client.id,
        client_name: enrolled.enrollment.client.name,
        enrollment_id: enrolled.enrollment.id,
        entry: enrolled.entry
      }
      resultLine.value = [`${enrolled.enrollment.program.name} · ${enrolled.enrollment.classes_per_block} classes`, paidLine(enrolled.entry)].join('\n')
    }
    refresh('clients')
    emit('saved', result.value)
    step.value = 'done'
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}

// --- Afterwards -----------------------------------------------------------------------

const doneTitle = computed(() => {
  const name = result.value?.client_name ?? ''
  const first = name.split(' ')[0] ?? name
  if (result.value?.booking_id) {
    return `${first} is booked`
  }
  if (result.value?.enrollment_id) {
    return `${first} is enrolled`
  }
  return `${first} is saved`
})

function goTo(path: string) {
  open.value = false
  navigateTo(path)
}

/** Close and open again, fresh: the next person in the door */
function another() {
  open.value = false
  setTimeout(() => {
    open.value = true
  }, 250)
}
</script>

<template>
  <AppSheet
    v-model:open="open"
    :title="title"
    :description="step === 'form' && session ? `${sessionName(session)} · ${sessionWhen(session.starts_at)}` : undefined"
    :done-label="step === 'done' ? 'Done' : doneLabel"
    :done-disabled="step === 'form' && !!problem"
    :loading="saving"
    :hide-cancel="step === 'done'"
    @done="step === 'done' ? (open = false) : save()"
  >
    <!-- Afterwards: where to go next -->
    <div
      v-if="step === 'done' && result"
      class="flex flex-col gap-6"
    >
      <div class="flex flex-col items-center gap-3 px-4 pt-2 text-center">
        <IconTile
          icon="i-lucide-check"
          color="green"
          size="lg"
        />
        <p class="text-title-2 font-bold text-highlighted">
          {{ doneTitle }}
        </p>
        <p class="whitespace-pre-line text-subhead text-muted">
          {{ resultLine }}
        </p>
      </div>

      <ListSection>
        <ListRow
          title="Open Profile"
          :subtitle="result.client_name"
          icon="i-lucide-user-round"
          icon-color="blue"
          chevron
          @click="goTo(`/studio/clients/${result.client_id}`)"
        />
        <ListRow
          v-if="result.session_id && result.session_id !== session?.id"
          title="Open Session"
          icon="i-lucide-calendar-days"
          icon-color="red"
          chevron
          @click="goTo(`/studio/sessions/${result.session_id}`)"
        />
        <ListRow
          v-if="result.enrollment_id"
          title="Open Course Block"
          icon="i-lucide-layers"
          icon-color="teal"
          chevron
          @click="goTo(`/studio/courses/${result.enrollment_id}`)"
        />
        <ListRow
          v-if="result.entry"
          title="See in Money"
          :subtitle="`${formatMoney(result.entry.amount, result.entry.currency)} · ${shortDate(result.entry.date)}`"
          icon="i-lucide-banknote"
          icon-color="green"
          chevron
          @click="goTo(`/money?line=${result.entry.id}`)"
        />
      </ListSection>
      <ListSection>
        <ListRow
          title="Sign Up Someone Else"
          icon="i-lucide-user-plus"
          tint
          @click="another"
        />
      </ListSection>
    </div>

    <div
      v-else
      class="flex flex-col gap-6"
    >
      <!-- 1. Who -->
      <StudioClientPicker
        v-model="who"
        header="Who"
        label="Name"
        placeholder="Name, phone or Instagram"
        :exclude="exclude"
        companies
        autofocus
      />

      <!-- 2. Joining -->
      <ListSection
        v-if="!session && (whoRef || target)"
        header="Joining"
      >
        <template v-if="!pickingTarget && target">
          <ListRow
            v-if="chosenSession"
            :title="sessionName(chosenSession)"
            :subtitle="sessionSubtitle(chosenSession)"
          >
            <template #leading>
              <StudioProgramDot
                :color="chosenSession.program.color"
                :icon="programKindIcon(chosenSession.program.kind)"
              />
            </template>
            <template #trailing>
              <UButton
                label="Change"
                color="primary"
                variant="ghost"
                size="sm"
                class="-me-2"
                @click="pickingTarget = true"
              />
            </template>
          </ListRow>
          <ListRow
            v-else-if="chosenCourse"
            :title="chosenCourse.name"
            subtitle="A new course block"
          >
            <template #leading>
              <StudioProgramDot
                :color="chosenCourse.color"
                icon="i-lucide-layers"
              />
            </template>
            <template #trailing>
              <UButton
                label="Change"
                color="primary"
                variant="ghost"
                size="sm"
                class="-me-2"
                @click="pickingTarget = true"
              />
            </template>
          </ListRow>
          <ListRow
            v-else
            title="Just the profile"
            subtitle="Book them later"
            icon="i-lucide-user-round-check"
            icon-color="blue"
          >
            <template #trailing>
              <UButton
                label="Change"
                color="primary"
                variant="ghost"
                size="sm"
                class="-me-2"
                @click="pickingTarget = true"
              />
            </template>
          </ListRow>
        </template>

        <template v-else>
          <div
            v-if="loadingSessions && !sessions.length"
            class="space-y-2 p-4"
          >
            <USkeleton class="h-4 w-2/3" />
            <USkeleton class="h-4 w-1/2" />
          </div>
          <ListRow
            v-for="s in visibleSessions"
            :key="s.id"
            :title="sessionName(s)"
            :subtitle="sessionSubtitle(s)"
            :selected="target?.kind === 'session' && target.id === s.id"
            @click="pick({ kind: 'session', id: s.id })"
          >
            <template #leading>
              <StudioProgramDot
                :color="s.program.color"
                :icon="programKindIcon(s.program.kind)"
              />
            </template>
          </ListRow>
          <ListRow
            v-if="sessions.length > visibleSessions.length"
            :title="`${sessions.length - visibleSessions.length} More Sessions`"
            icon="i-lucide-chevron-down"
            tint
            @click="showAllSessions = true"
          />
          <p
            v-if="!loadingSessions && !sessions.length"
            class="flex min-h-11 items-center px-4 text-subhead text-dimmed shadow-[inset_0_-0.5px_0_var(--ui-border)]"
          >
            No workshop in the next 30 days.
          </p>
          <ListRow
            v-for="course in courses"
            :key="course.id"
            :title="course.name"
            :subtitle="`Course block · ${courseSubtitle(course.id)}`"
            :selected="target?.kind === 'course' && target.programId === course.id"
            @click="pick({ kind: 'course', programId: course.id })"
          >
            <template #leading>
              <StudioProgramDot
                :color="course.color"
                icon="i-lucide-layers"
              />
            </template>
          </ListRow>
          <ListRow
            title="Just the profile"
            subtitle="Book them later"
            icon="i-lucide-user-round-check"
            icon-color="blue"
            :selected="target?.kind === 'profile'"
            @click="pick({ kind: 'profile' })"
          />
        </template>
      </ListSection>

      <template v-if="target && target.kind !== 'profile' && (!pickingTarget || session)">
        <!-- 3. Seats and price -->
        <ListSection
          v-if="target.kind === 'session'"
          header="Seats"
        >
          <FieldRow label="Adults">
            <UInputNumber
              v-model="form.adults"
              :min="0"
              :max="500"
              class="w-32"
              :ui="{ base: 'text-center tabular-nums' }"
              aria-label="Adults"
            />
          </FieldRow>
          <FieldRow label="Children">
            <UInputNumber
              v-model="form.children"
              :min="0"
              :max="500"
              class="w-32"
              :ui="{ base: 'text-center tabular-nums' }"
              aria-label="Children"
            />
          </FieldRow>
        </ListSection>

        <ListSection
          v-else
          header="Course block"
          :footer="classItems.length ? 'They are booked on the block’s classes from this one.' : 'No class planned yet — the classes are booked later.'"
        >
          <FieldRow label="First class">
            <USelect
              v-model="form.first_session_id"
              :items="classItems"
              variant="none"
              placeholder="None yet"
              class="w-full min-w-0"
              :ui="{ base: 'justify-end text-end', value: 'text-end truncate' }"
              aria-label="First class"
            />
          </FieldRow>
        </ListSection>

        <ListSection
          header="Price"
          :footer="priceFooter"
        >
          <FieldRow label="Total">
            <UInput
              v-model="form.total"
              variant="none"
              inputmode="decimal"
              autocomplete="off"
              :placeholder="fullPrice !== null ? formatNumber(fullPrice) : '—'"
              class="min-w-0 flex-1"
              :ui="{ base: 'px-0 text-end tabular-nums font-semibold placeholder:text-highlighted placeholder:font-semibold' }"
              aria-label="Total"
            />
            <span class="ps-1.5 text-body text-muted">{{ currency }}</span>
          </FieldRow>
        </ListSection>

        <!-- 4. Paid -->
        <ListSection
          header="Paid"
          :footer="form.pay === 'voucher' ? voucherFooter : form.pay === 'now' ? (total ? `Empty is everything: ${formatMoney(total, currency)}.` : undefined) : 'Take it later from the booking.'"
        >
          <div class="px-4 py-2.5 shadow-[inset_0_-0.5px_0_var(--ui-border)] last:shadow-none">
            <SegmentedControl
              v-model="form.pay"
              label="Paid"
              :items="payItems"
            />
          </div>

          <template v-if="form.pay === 'now'">
            <FieldRow label="Amount">
              <UInput
                v-model="form.amount"
                variant="none"
                inputmode="decimal"
                autocomplete="off"
                :placeholder="total ? formatNumber(total) : '0'"
                class="min-w-0 flex-1"
                :ui="{ base: 'px-0 text-end tabular-nums text-money-in placeholder:text-dimmed' }"
                aria-label="Amount paid"
              />
              <span class="ps-1.5 text-body text-muted">{{ currency }}</span>
            </FieldRow>
            <div class="px-4 py-2.5">
              <MoneyAccountPicker v-model="form.account_id" />
            </div>
          </template>

          <template v-else-if="form.pay === 'voucher'">
            <div
              v-if="loadingVouchers"
              class="p-4"
            >
              <USkeleton class="h-4 w-2/3" />
            </div>
            <template v-else>
              <div
                v-if="vouchers.length > 6"
                class="px-4 py-2 shadow-[inset_0_-0.5px_0_var(--ui-border)]"
              >
                <UInput
                  v-model="voucherSearch"
                  icon="i-lucide-search"
                  placeholder="Code, for whom or bought by"
                  type="search"
                  class="w-full"
                />
              </div>
              <ListRow
                v-for="v in visibleVouchers"
                :key="v.id"
                :title="v.recipient_name ? `For ${v.recipient_name}` : v.code"
                :subtitle="voucherSubtitle(v)"
                :value="formatMoney(v.value, v.currency)"
                numeric
                icon="i-lucide-gift"
                :icon-color="v.payment.status === 'paid' ? 'purple' : 'gray'"
                :selected="form.voucher_id === v.id"
                :disabled="v.payment.status !== 'paid' || v.currency !== currency"
                @click="form.voucher_id = form.voucher_id === v.id ? null : v.id"
              />
              <p
                v-if="!vouchers.length"
                class="flex min-h-11 items-center px-4 text-subhead text-dimmed shadow-[inset_0_-0.5px_0_var(--ui-border)] last:shadow-none"
              >
                No voucher waiting to be used.
              </p>
              <template v-if="voucher && rest > 0">
                <FieldRow :label="`Rest paid now · ${formatNumber(rest)}`">
                  <USwitch
                    v-model="form.restNow"
                    aria-label="The rest is paid now"
                  />
                </FieldRow>
                <div
                  v-if="form.restNow"
                  class="px-4 py-2.5"
                >
                  <MoneyAccountPicker v-model="form.account_id" />
                </div>
              </template>
            </template>
          </template>
        </ListSection>
      </template>

      <p
        v-if="problem && whoRef && target && target.kind !== 'profile' && !pickingTarget"
        class="-mt-2 px-4 text-footnote text-warning"
      >
        {{ problem }}
      </p>
      <p
        v-else-if="pendingHint && (!pickingTarget || session)"
        class="-mt-2 flex items-center gap-1.5 px-4 text-footnote text-ink-3"
      >
        <UIcon
          name="i-lucide-hourglass"
          class="size-3.5 shrink-0"
        />
        {{ pendingHint }}
      </p>
    </div>
  </AppSheet>
</template>
