<script setup lang="ts">
import type { BookingCreate, EnrollmentCreate, EnrollmentResult, EntryBrief, PaymentIn, Program, SessionDetail, StudioSession } from '~/composables/useStudio'
import type { Voucher } from '~/composables/useSales'

/** What Add person made, for the screen that opened it */
export interface WalkInResult {
  client_id: string
  client_name: string
  session_id?: string
  booking_id?: string
  enrollment_id?: string
  entry?: EntryBrief | null
}

/**
 * **Add person** — the one way to put someone on a session (docs/ux-milica.md,
 * "One verb per job"). One sheet, a few taps:
 *
 * 1. **Who** — search the book, or type a new name (and a phone, if she has
 *    it): StudioClientPicker.
 * 2. **Which session** — only when it was not opened from one: the coming
 *    workshops and course classes, today first; or "Just save the person".
 * 3. **Comes for** — only when it matters. On a course class: "This class"
 *    (one class, priced as a workshop), "Course block" (a new block from
 *    this class) or "Make-up" (a member of a block makes up a missed class,
 *    paid by the block). On a workshop: "Make-up" is offered when the person
 *    picked has a course block with classes left.
 * 4. **How many** and **Price** — adults / children; the session's price,
 *    another total for a discount.
 * 5. **Paid now?** — Cash jar · Milica's card · Studio 3 tačke · Not yet,
 *    starting on her last answer (`usePaidInto`); or a voucher they bring.
 *
 * Saving books them (`POST /studio/sessions/{id}/bookings`), starts the
 * block (`POST /studio/enrollments`) or adds the make-up
 * (`POST /studio/enrollments/{id}/classes`), the payment in the same
 * request, then offers the profile, the session and the Money line.
 *
 * Opened from Today and the "+" (no session) and from a session's "Add
 * person" or a calendar's "+" (`session` chosen). The name and props are the
 * old walk-in sheet's, so every caller keeps working.
 */
const props = withDefaults(defineProps<{
  /** Already chosen: the session page's "Add person", the calendar's "+" */
  session?: StudioSession | SessionDetail | null
  /** Payers already on that session: not offered again for a single class */
  exclude?: string[]
  title?: string
}>(), {
  session: null,
  exclude: () => [],
  title: 'Add person'
})

const emit = defineEmits<{ saved: [WalkInResult] }>()

const open = defineModel<boolean>('open', { default: false })

const api = useStudio()
const sales = useSales()
const toast = useToast()
const { programs, clients, activeAccounts, ensure, refresh } = useLookups()
const paidInto = usePaidInto()

type Target = { kind: 'session', id: string } | { kind: 'profile' }
/** What they come for: one seat (a workshop, or one class priced as a workshop), a new course block, a make-up class */
type ComesFor = 'class' | 'block' | 'makeup'

const step = ref<'form' | 'done'>('form')
const who = ref(emptyClient())
const target = ref<Target | null>(null)
const pickingTarget = ref(true)
const comesFor = ref<ComesFor>('class')

const form = reactive({
  adults: 1 as number | null,
  children: 0 as number | null,
  total: '',
  /** Where the money went; null: not yet; undefined: not answered (accounts still loading) */
  paidInto: undefined as string | null | undefined,
  amount: '',
  voucher: false,
  voucher_id: null as string | null,
  /** A course class booked as this workshop type (its price) */
  as_program_id: undefined as string | undefined,
  /** The make-up's block */
  makeup_enrollment_id: null as string | null
})

// --- What is on: workshops and course classes from today ------------------------------

const sessions = ref<StudioSession[]>([])
const loadingSessions = ref(false)
const showAllSessions = ref(false)

async function loadSessions() {
  loadingSessions.value = true
  const today = todayIso()
  try {
    const [workshops, classes] = await Promise.all([
      api.sessions({ from: today, to: addDays(today, 30), kind: 'workshop' }),
      api.sessions({ from: today, to: addDays(today, 30), kind: 'course' })
    ])
    sessions.value = [...workshops, ...classes]
      .filter(s => s.starts_at && s.status !== 'cancelled')
      .sort((a, b) => (a.starts_at ?? '').localeCompare(b.starts_at ?? ''))
  } catch {
    sessions.value = []
  } finally {
    loadingSessions.value = false
  }
}

const visibleSessions = computed(() => showAllSessions.value ? sessions.value : sessions.value.slice(0, 5))

// --- Course blocks with classes left (for a make-up) --------------------------------

const blocks = ref<EnrollmentResult[]>([])

async function loadBlocks() {
  try {
    blocks.value = await api.enrollments({ status: 'active' })
  } catch {
    blocks.value = []
  }
}

// --- Opening ---------------------------------------------------------------------------

function startPaidInto() {
  return paidInto.later.value ? null : paidInto.account.value?.id
}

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
  comesFor.value = 'class'
  Object.assign(form, {
    adults: 1,
    children: 0,
    total: '',
    paidInto: startPaidInto(),
    amount: '',
    voucher: false,
    voucher_id: null,
    as_program_id: undefined,
    makeup_enrollment_id: null
  })
  target.value = props.session ? { kind: 'session', id: props.session.id } : null
  pickingTarget.value = !props.session
  ensure('programs', 'clients', 'accounts').then(() => {
    form.as_program_id ??= workshopTypes.value[0]?.id
  })
  if (!props.session) {
    loadSessions()
  }
  loadBlocks()
}, { immediate: true })

// The accounts arrive after the sheet opened: start on her last one
watch(() => paidInto.account.value, (account) => {
  if (form.paidInto === undefined && account && !paidInto.later.value) {
    form.paidInto = account.id
  }
})

// --- Who --------------------------------------------------------------------------------

const whoRef = computed(() => clientRefOf(who.value))
const whoName = computed(() => who.value.name.trim())

// --- Which session ------------------------------------------------------------------------

const chosenSession = computed<StudioSession | null>(() => {
  const t = target.value
  if (t?.kind !== 'session') {
    return null
  }
  return props.session?.id === t.id ? props.session : sessions.value.find(s => s.id === t.id) ?? null
})

const isCourse = computed(() => chosenSession.value?.program.kind === 'course')

function pick(next: Target) {
  target.value = next
  pickingTarget.value = false
  form.total = ''
  form.voucher_id = null
  form.makeup_enrollment_id = null
  comesFor.value = 'class'
}

function sessionSubtitle(s: StudioSession) {
  const day = dayOfIso(s.starts_at)
  const free = s.effective_capacity ? Math.max(0, s.effective_capacity - s.taken) : null
  return [
    `${relativeDay(day) ?? `${weekdayOf(day)} ${shortDate(day)}`}, ${timeOf(s.starts_at)}`,
    free === null ? null : free === 0 ? 'Full' : `${free} free`,
    s.program.kind === 'course' ? 'Course' : null,
    teamLabel(s)
  ].filter(Boolean).join(' · ')
}

// --- Comes for ----------------------------------------------------------------------------

/** Members of active blocks who could make up a class here: this course's on a course class, any on a workshop */
const makeupRows = computed(() => {
  const s = chosenSession.value
  if (!s) {
    return []
  }
  const needle = whoName.value.toLowerCase()
  return blocks.value
    .map(r => r.enrollment)
    .filter(e => s.program.kind !== 'course' || e.program.id === s.program_id)
    .flatMap(e => e.members.map(m => ({ enrollment: e, member: m })))
    .filter(({ member }) => !props.exclude.includes(member.client_id))
    .filter(({ member }) => who.value.client_id ? member.client_id === who.value.client_id : !needle || member.name.toLowerCase().includes(needle))
    .sort((a, b) => Number(b.member.left > 0) - Number(a.member.left > 0) || a.member.name.localeCompare(b.member.name))
})

/** A workshop: make-up is a choice only for someone picked who has a block with classes left */
const workshopMakeup = computed(() => !isCourse.value && !!who.value.client_id && makeupRows.value.some(r => r.member.left > 0))

const comesForItems = computed(() => isCourse.value
  ? [
      { label: 'This class', value: 'class' as ComesFor },
      { label: 'Course block', value: 'block' as ComesFor },
      { label: 'Make-up', value: 'makeup' as ComesFor }
    ]
  : [
      { label: 'This workshop', value: 'class' as ComesFor },
      { label: 'Make-up class', value: 'makeup' as ComesFor }
    ])

const showComesFor = computed(() => !!chosenSession.value && (isCourse.value || workshopMakeup.value))

// A workshop whose person changed and has no block: back to the workshop
watch(workshopMakeup, (can) => {
  if (!can && !isCourse.value && comesFor.value === 'makeup') {
    comesFor.value = 'class'
  }
})

// The make-up's block: theirs when there is one only
watch([makeupRows, comesFor], () => {
  if (comesFor.value !== 'makeup') {
    return
  }
  const still = makeupRows.value.find(r => r.enrollment.id === form.makeup_enrollment_id && (!who.value.client_id || r.member.client_id === who.value.client_id))
  if (!still) {
    const own = who.value.client_id ? makeupRows.value.filter(r => r.member.left > 0) : []
    form.makeup_enrollment_id = own.length === 1 ? own[0]!.enrollment.id : null
  }
})

const makeup = computed(() => makeupRows.value.find(r => r.enrollment.id === form.makeup_enrollment_id && (!who.value.client_id || r.member.client_id === who.value.client_id)) ?? null)

function pickMakeup(row: { enrollment: { id: string }, member: { client_id: string, name: string } }) {
  form.makeup_enrollment_id = row.enrollment.id
  if (who.value.client_id !== row.member.client_id) {
    who.value = { ...emptyClient(), client_id: row.member.client_id, name: row.member.name }
  }
}

const comesForFooter = computed(() => {
  switch (comesFor.value) {
    case 'block':
      return `A new course block of ${chosenCourse.value?.classes_per_block ?? 4} classes, starting with this one.`
    case 'makeup':
      return 'A course member makes up a missed class here. Their block pays for it.'
    default:
      return isCourse.value ? 'One class on a free seat, priced as a workshop.' : undefined
  }
})

// --- Price --------------------------------------------------------------------------------

const workshopTypes = computed(() => programs.value.filter(p => p.kind === 'workshop' && !p.archived))
const asProgram = computed<Program | null>(() => isCourse.value && comesFor.value === 'class' ? workshopTypes.value.find(p => p.id === form.as_program_id) ?? null : null)
const chosenCourse = computed(() => isCourse.value ? programs.value.find(p => p.id === chosenSession.value?.program_id) ?? null : null)

const currency = computed(() => asProgram.value?.currency ?? chosenSession.value?.program.currency ?? 'RSD')

/** A seat's prices: the type's for a class on a course; else the session's own (from its slot), else the program's */
const seatPrices = computed(() => {
  if (asProgram.value) {
    return { adult: asProgram.value.price, child: asProgram.value.child_price ?? asProgram.value.price }
  }
  const s = chosenSession.value
  if (!s) {
    return null
  }
  const adult = s.effective_adult_price !== undefined ? s.effective_adult_price : s.program.price
  const child = s.effective_child_price !== undefined ? s.effective_child_price : s.program.child_price
  return { adult, child: child ?? adult }
})

const fullPrice = computed<number | null>(() => {
  if (comesFor.value === 'block') {
    return chosenCourse.value?.price ?? null
  }
  if (!seatPrices.value || seatPrices.value.adult === null) {
    return null
  }
  const { adult, child } = seatPrices.value
  return (form.adults ?? 0) * adult + (form.children ?? 0) * (child ?? adult)
})

const typedTotal = computed(() => form.total.trim() ? parseAmount(form.total) : null)
const total = computed(() => form.total.trim() ? typedTotal.value : fullPrice.value)

const priceFooter = computed(() => {
  if (comesFor.value === 'block') {
    const price = chosenCourse.value?.price
    return price != null
      ? `${formatMoney(price, currency.value)} a block. Type another total for a discount.`
      : 'The course has no price — type the total, or leave it for later.'
  }
  const prices = seatPrices.value
  if (!prices || prices.adult === null) {
    return 'No price set — type the total, or leave it for later.'
  }
  const child = prices.child ?? prices.adult
  return [
    asProgram.value ? `Priced as ${asProgram.value.name}:` : null,
    `${formatMoney(prices.adult, currency.value)} an adult${child !== prices.adult && form.children ? `, ${formatMoney(child, currency.value)} a child` : ''}.`,
    'Type another total for a discount.'
  ].filter(Boolean).join(' ')
})

const asProgramItems = computed(() => workshopTypes.value.map(p => ({
  label: p.price != null ? `${p.name} · ${formatMoney(p.price, p.currency)}` : p.name,
  value: p.id
})))

// --- Paid now? ------------------------------------------------------------------------------

const vouchers = ref<Voucher[]>([])
const vouchersLoaded = ref(false)
const loadingVouchers = ref(false)
const voucherSearch = ref('')

watch(() => form.voucher, async (on) => {
  if (!on || vouchersLoaded.value) {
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

const voucher = computed(() => form.voucher ? vouchers.value.find(v => v.id === form.voucher_id) ?? null : null)
const rest = computed(() => voucher.value && total.value !== null ? Math.max(0, Math.round((total.value - voucher.value.value) * 100) / 100) : 0)

function voucherSubtitle(v: Voucher) {
  return [
    v.code,
    v.recipient_name ? `for ${v.recipient_name}` : null,
    `from ${v.buyer_name}`,
    v.payment.status !== 'paid' ? 'not paid yet' : v.program_name
  ].filter(Boolean).join(' · ')
}

/** "Paid now?" asks about money: with a voucher, about the rest */
const asksMoney = computed(() => !form.voucher || !voucher.value || rest.value > 0)

const paidFooter = computed(() => {
  if (form.voucher) {
    if (!voucher.value) {
      return 'Pick the voucher they brought.'
    }
    return rest.value > 0
      ? `The voucher covers ${formatMoney(voucher.value.value, voucher.value.currency)} — ${formatMoney(rest.value, currency.value)} is left to pay.`
      : 'The voucher covers everything.'
  }
  if (form.paidInto === null) {
    return 'Mark them paid later, from the session.'
  }
  return total.value ? `Leave the amount empty for the full ${formatMoney(total.value, currency.value)}.` : undefined
})

/** The payment sent with the booking or block */
function paymentIn(): PaymentIn | null {
  if (!form.paidInto) {
    return null
  }
  if (form.voucher) {
    return voucher.value && rest.value > 0 ? { amount: rest.value, account_id: form.paidInto } : null
  }
  const amount = form.amount.trim() ? parseQuickAmount(form.amount).amount : null
  return { ...(amount ? { amount } : {}), account_id: form.paidInto }
}

/**
 * Someone new and not paid in full now: the booking waits for the payment
 * (the server's rule) — said in the same words the session page uses
 */
const waitingHint = computed(() => {
  if (!whoRef.value || who.value.client_id || target.value?.kind !== 'session' || comesFor.value === 'makeup') {
    return null
  }
  const paidNow = form.voucher ? !!voucher.value && (rest.value === 0 || !!form.paidInto) : !!form.paidInto
  return paidNow ? null : 'Someone new: their place shows as “Waiting for payment” until they pay.'
})

// --- Saving -------------------------------------------------------------------------------

const problem = computed(() => {
  if (!whoRef.value) {
    return 'Who is it?'
  }
  const t = target.value
  if (!t) {
    return 'Which session?'
  }
  if (t.kind === 'profile') {
    return null
  }
  if (comesFor.value === 'makeup') {
    return makeup.value ? null : 'Pick their course block'
  }
  if (comesFor.value === 'class' && (form.adults ?? 0) + (form.children ?? 0) < 1) {
    return 'At least one person'
  }
  if (form.total.trim() && (typedTotal.value === null || typedTotal.value < 0)) {
    return 'The total is a number'
  }
  if (asksMoney.value && form.paidInto === undefined) {
    return 'Paid now?'
  }
  if (!form.voucher && form.paidInto) {
    if (form.amount.trim()) {
      const amount = parseQuickAmount(form.amount).amount
      if (amount === null || amount <= 0) {
        return 'The amount paid is a number above zero'
      }
    } else if (!total.value) {
      return 'Type the total, or choose Not yet'
    }
  }
  if (form.voucher) {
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

const doneLabel = computed(() => target.value?.kind === 'profile' ? 'Save' : 'Add')

const saving = ref(false)
const result = ref<WalkInResult | null>(null)
const resultLine = ref('')

function paidLine(entry: EntryBrief | null | undefined) {
  if (form.voucher && voucher.value) {
    const restPaid = entry ? ` + ${formatMoney(entry.amount, entry.currency)} into ${accountWord(entry.account_id)}` : rest.value > 0 ? ` · ${formatMoney(rest.value, currency.value)} waiting for payment` : ''
    return `Paid by voucher ${voucher.value.code}${restPaid}`
  }
  if (entry) {
    return `${formatMoney(entry.amount, entry.currency)} paid into ${accountWord(entry.account_id)}`
  }
  return total.value ? `${formatMoney(total.value, currency.value)} · waiting for payment` : 'Not paid yet'
}

function accountWord(id: string) {
  return activeAccounts.value.find(a => a.id === id)?.name ?? 'Money'
}

async function save() {
  if (problem.value || saving.value || !target.value) {
    return
  }
  saving.value = true
  const person = whoRef.value!
  const t = target.value
  const s = chosenSession.value
  const where = s ? `${sessionName(s)} · ${sessionWhen(s.starts_at)}` : null
  try {
    if (t.kind === 'profile') {
      const made = person.client_id
        ? clients.value.find(c => c.id === person.client_id) ?? { id: person.client_id, name: whoName.value }
        : await api.addClient({ name: person.name!, phone: person.phone ?? null, kind: 'person' })
      result.value = { client_id: made.id, client_name: made.name }
      resultLine.value = person.client_id ? 'Already in the book.' : 'A new profile in People.'
    } else if (comesFor.value === 'makeup') {
      const row = makeup.value!
      const added = await api.addClass(row.enrollment.id, { client_id: row.member.client_id, session_id: t.id, makeup: true })
      if (added.warning) {
        toast.add({ title: added.warning, color: 'warning', icon: 'i-lucide-users' })
      }
      const booking = added.enrollment.classes.find(c => c.session_id === t.id && c.client_id === row.member.client_id)
      result.value = { client_id: row.member.client_id, client_name: row.member.name, session_id: t.id, booking_id: booking?.booking_id, enrollment_id: row.enrollment.id }
      resultLine.value = [where, `Make-up class · paid by their ${row.enrollment.program.name} block`].filter(Boolean).join('\n')
    } else if (comesFor.value === 'block') {
      const body: EnrollmentCreate = {
        ...person,
        program_id: s!.program_id,
        first_session_id: t.id,
        ...(form.total.trim() ? { total: typedTotal.value } : {}),
        payment: paymentIn(),
        ...(voucher.value ? { voucher_ids: [voucher.value.id] } : {})
      }
      const enrolled = await api.addEnrollment(body)
      if (enrolled.warning) {
        toast.add({ title: enrolled.warning, color: 'warning', icon: 'i-lucide-calendar' })
      }
      result.value = {
        client_id: enrolled.enrollment.client.id,
        client_name: enrolled.enrollment.client.name,
        session_id: t.id,
        enrollment_id: enrolled.enrollment.id,
        entry: enrolled.entry
      }
      resultLine.value = [`${enrolled.enrollment.program.name} · ${enrolled.enrollment.classes_per_block} classes from ${s ? sessionWhen(s.starts_at) : 'this one'}`, paidLine(enrolled.entry)].join('\n')
    } else {
      const body: BookingCreate = {
        ...person,
        adults: form.adults ?? 0,
        children: form.children ?? 0,
        ...(asProgram.value ? { program_id: asProgram.value.id } : {}),
        ...(form.total.trim() ? { total: typedTotal.value } : {}),
        payment: paymentIn(),
        ...(voucher.value ? { voucher_ids: [voucher.value.id] } : {})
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
      resultLine.value = [where, seatsLabel(form.adults ?? 0, form.children ?? 0), paidLine(booked.entry)].filter(Boolean).join('\n')
    }
    if (t.kind === 'session' && comesFor.value !== 'makeup' && asksMoney.value && form.paidInto !== undefined) {
      paidInto.remember(form.paidInto)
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

// --- Afterwards ---------------------------------------------------------------------------

const doneTitle = computed(() => {
  const name = result.value?.client_name ?? ''
  const first = name.split(' ')[0] ?? name
  return result.value?.session_id ? `${first} is on the list` : `${first} is saved`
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

const showDetails = computed(() => !!target.value && target.value.kind !== 'profile' && (!pickingTarget.value || !!props.session))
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
        <p class="text-title-2 font-semibold text-ink">
          {{ doneTitle }}
        </p>
        <p class="whitespace-pre-line text-subhead text-ink-2">
          {{ resultLine }}
        </p>
      </div>

      <ListSection>
        <ListRow
          v-if="result.session_id && result.session_id !== session?.id"
          title="Open Session"
          icon="i-lucide-calendar-days"
          icon-color="red"
          chevron
          @click="goTo(`/studio/sessions/${result.session_id}`)"
        />
        <ListRow
          title="Open Profile"
          :subtitle="result.client_name"
          icon="i-lucide-user-round"
          icon-color="blue"
          chevron
          @click="goTo(`/studio/clients/${result.client_id}`)"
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
          title="Add Someone Else"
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
        placeholder="Search or type a new name"
        :exclude="comesFor === 'class' ? exclude : []"
        :instagram="false"
        autofocus
      />

      <!-- 2. Which session (not opened from one) -->
      <ListSection
        v-if="!session && (whoRef || target)"
        header="Which session"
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
            v-else
            title="Just save the person"
            subtitle="Not on a session yet"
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
            class="p-4"
          >
            <SkeletonRows :rows="2" />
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
            class="flex min-h-11 items-center px-4 text-subhead text-ink-3 shadow-[inset_0_-1px_0_var(--wb-line)]"
          >
            No sessions in the next 30 days.
          </p>
          <ListRow
            title="Just save the person"
            subtitle="Not on a session yet"
            icon="i-lucide-user-round-check"
            icon-color="blue"
            :selected="target?.kind === 'profile'"
            @click="pick({ kind: 'profile' })"
          />
        </template>
      </ListSection>

      <template v-if="showDetails">
        <!-- 3. Comes for (a course class, or a workshop for someone with a block) -->
        <ListSection
          v-if="showComesFor"
          header="Comes for"
          :footer="comesForFooter"
        >
          <div class="px-4 py-2.5">
            <SegmentedControl
              v-model="comesFor"
              label="Comes for"
              :items="comesForItems"
            />
          </div>
          <FieldRow
            v-if="isCourse && comesFor === 'class' && workshopTypes.length > 1"
            label="Priced as"
          >
            <USelect
              v-model="form.as_program_id"
              :items="asProgramItems"
              variant="none"
              class="w-full min-w-0"
              :ui="{ base: 'justify-end text-end', value: 'text-end truncate' }"
              aria-label="Priced as"
            />
          </FieldRow>
        </ListSection>

        <!-- Make-up: whose block -->
        <ListSection
          v-if="comesFor === 'makeup'"
          header="Their course block"
          :count="makeupRows.length || undefined"
        >
          <ListRow
            v-for="row in makeupRows"
            :key="`${row.enrollment.id}-${row.member.client_id}`"
            :title="row.member.name"
            :subtitle="`${row.enrollment.program.name} · ${row.member.left} of ${row.enrollment.classes_per_block} classes left`"
            :selected="form.makeup_enrollment_id === row.enrollment.id && (!who.client_id || who.client_id === row.member.client_id)"
            :class="row.member.left <= 0 && 'opacity-60'"
            @click="pickMakeup(row)"
          >
            <template #leading>
              <span
                class="ax-face"
                aria-hidden="true"
              >{{ initialsOf(row.member.name) }}</span>
            </template>
          </ListRow>
          <p
            v-if="!makeupRows.length"
            class="flex min-h-11 items-center px-4 text-subhead text-ink-3"
          >
            {{ whoName ? `No course block for “${whoName}”.` : 'No active course blocks.' }}
          </p>
        </ListSection>

        <template v-else>
          <!-- 4. How many and the price -->
          <ListSection
            v-if="comesFor === 'class'"
            header="How many"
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
                :ui="{ base: 'px-0 text-end tabular-nums font-semibold placeholder:text-ink placeholder:font-semibold' }"
                aria-label="Total"
              />
              <span class="ps-1.5 text-body text-ink-2">{{ currency }}</span>
            </FieldRow>
          </ListSection>

          <!-- 5. Paid now? -->
          <ListSection
            :header="form.voucher && voucher && rest > 0 ? 'The rest paid now?' : 'Paid now?'"
            :footer="paidFooter"
          >
            <div
              v-if="asksMoney"
              class="px-3 py-3 shadow-[inset_0_-1px_0_var(--wb-line)]"
            >
              <BookingPaidHow
                :model-value="form.paidInto === undefined ? '' : form.paidInto"
                @update:model-value="form.paidInto = $event"
              />
            </div>
            <FieldRow
              v-if="form.paidInto && !form.voucher"
              label="Amount"
            >
              <UInput
                v-model="form.amount"
                variant="none"
                inputmode="decimal"
                autocomplete="off"
                :placeholder="total ? formatNumber(total) : '0'"
                class="min-w-0 flex-1"
                :ui="{ base: 'px-0 text-end tabular-nums text-money-in placeholder:text-ink-3' }"
                aria-label="Amount paid"
              />
              <span class="ps-1.5 text-body text-ink-2">{{ currency }}</span>
            </FieldRow>
            <FieldRow label="Pays with a voucher">
              <USwitch
                v-model="form.voucher"
                aria-label="Pays with a voucher"
              />
            </FieldRow>

            <template v-if="form.voucher">
              <div
                v-if="loadingVouchers"
                class="p-4"
              >
                <SkeletonRows :rows="2" />
              </div>
              <template v-else>
                <div
                  v-if="vouchers.length > 6"
                  class="px-4 py-2 shadow-[inset_0_-1px_0_var(--wb-line)]"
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
                  class="flex min-h-11 items-center px-4 text-subhead text-ink-3"
                >
                  No voucher waiting to be used.
                </p>
              </template>
            </template>
          </ListSection>
        </template>
      </template>

      <p
        v-if="problem && whoRef && target && target.kind !== 'profile' && !pickingTarget"
        class="-mt-2 px-4 text-footnote text-amber"
      >
        {{ problem }}
      </p>
      <p
        v-else-if="waitingHint && showDetails"
        class="-mt-2 flex items-center gap-1.5 px-4 text-footnote text-ink-3"
      >
        <UIcon
          name="i-lucide-hourglass"
          class="size-3.5 shrink-0"
        />
        {{ waitingHint }}
      </p>
    </div>
  </AppSheet>
</template>
