<script setup lang="ts">
import type { ClientRef, EnrollmentCreate, EnrollmentResult, StudioSession } from '~/composables/useStudio'
import type { ClientDraft } from '~/utils/client-draft'

/**
 * A course block — 4 classes paid at once, for one person or a family
 * ("Ljiljana and her two daughters: 25 000 instead of 27 000"): the course,
 * who pays, who takes the classes, the first class (each member is booked
 * on the next N sessions from it), the price per member or one family
 * total, and whether it was paid now.
 */
const props = withDefaults(defineProps<{
  /** Start on this course */
  programId?: string
  payNow?: boolean
}>(), {
  programId: undefined,
  payNow: false
})

const emit = defineEmits<{ saved: [EnrollmentResult] }>()

const open = defineModel<boolean>('open', { default: false })

const api = useStudio()
const toast = useToast()
const { programs, ensure, refresh } = useLookups()

const courses = computed(() => programs.value.filter(p => p.kind === 'course' && !p.archived))

const form = reactive({
  program_id: undefined as string | undefined,
  payer: emptyClient(),
  payerTakes: true,
  others: [] as ClientDraft[],
  first_session_id: undefined as string | undefined,
  classes: null as number | null,
  price: '',
  total: '',
  note: '',
  payment: emptyPayment()
})

const sessions = ref<StudioSession[]>([])

watch(open, async (isOpen) => {
  if (!isOpen) {
    return
  }
  await ensure('programs')
  Object.assign(form, {
    program_id: props.programId ?? courses.value[0]?.id,
    payer: emptyClient(),
    payerTakes: true,
    others: [],
    first_session_id: undefined,
    classes: null,
    price: '',
    total: '',
    note: '',
    payment: emptyPayment(props.payNow)
  })
  loadSessions()
}, { immediate: true })

const program = computed(() => programs.value.find(p => p.id === form.program_id) ?? null)

async function loadSessions() {
  if (!form.program_id) {
    sessions.value = []
    return
  }
  try {
    const list = await api.sessions({ program_id: form.program_id, from: addDays(todayIso(), -21), to: addDays(todayIso(), 240) })
    sessions.value = list.filter(s => s.status !== 'cancelled')
    const next = sessions.value.find(s => dayOfIso(s.starts_at) >= todayIso()) ?? sessions.value[0]
    form.first_session_id = next?.id
  } catch {
    sessions.value = []
  }
}

watch(() => form.program_id, (value, before) => {
  if (open.value && before !== undefined) {
    loadSessions()
  }
})

const sessionItems = computed(() => sessions.value.map(s => ({ label: sessionWhen(s.starts_at), value: s.id })))

const perBlock = computed(() => form.classes ?? program.value?.classes_per_block ?? 4)
const memberCount = computed(() => (form.payerTakes ? 1 : 0) + form.others.filter(o => clientRefOf(o)).length)
const price = computed(() => form.price.trim() ? parseAmount(form.price) : program.value?.price ?? null)
const fullPrice = computed(() => price.value === null ? null : price.value * Math.max(1, memberCount.value))
const total = computed(() => form.total.trim() ? parseAmount(form.total) : fullPrice.value)
const currency = computed(() => program.value?.currency ?? 'RSD')

/** Classes the chosen sessions give: the next N from the first */
const classDays = computed(() => {
  const start = sessions.value.findIndex(s => s.id === form.first_session_id)
  return start < 0 ? [] : sessions.value.slice(start, start + perBlock.value)
})

const problem = computed(() => {
  if (!form.program_id) {
    return 'Pick a course'
  }
  if (!clientRefOf(form.payer)) {
    return 'Who pays?'
  }
  if (memberCount.value < 1) {
    return 'Who takes the classes?'
  }
  if (form.price.trim() && (price.value === null || price.value < 0)) {
    return 'The price is a number'
  }
  if (form.total.trim() && (total.value === null || total.value < 0)) {
    return 'The total is a number'
  }
  return paymentProblem(form.payment)
})

const saving = ref(false)

async function save() {
  if (problem.value || saving.value) {
    return
  }
  saving.value = true
  try {
    let payer = clientRefOf(form.payer)!
    const others = form.others.map(clientRefOf).filter((r): r is ClientRef => !!r)
    // A new payer who also takes classes is made once, then named twice
    if (!payer.client_id && form.payerTakes && others.length) {
      const made = await api.addClient({ name: payer.name!, phone: payer.phone ?? null, instagram: payer.instagram ?? null, kind: payer.kind })
      payer = { client_id: made.id }
    }
    const members = form.payerTakes ? (others.length ? [payer, ...others] : []) : others
    const body: EnrollmentCreate = {
      ...payer,
      program_id: form.program_id!,
      members,
      ...(form.classes ? { classes_per_block: form.classes } : {}),
      ...(form.price.trim() ? { price: price.value } : {}),
      ...(form.total.trim() ? { total: total.value } : {}),
      ...(form.first_session_id ? { first_session_id: form.first_session_id } : {}),
      note: form.note.trim() || null,
      payment: paymentOf(form.payment)
    }
    const result = await api.addEnrollment(body)
    if (result.warning) {
      toast.add({ title: result.warning, color: 'warning', icon: 'i-lucide-calendar' })
    }
    refresh('clients')
    emit('saved', result)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not enrol'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FormSlideover
    v-model:open="open"
    title="New Course Block"
    submit-label="Enrol"
    :loading="saving"
    :disabled="!!problem"
    @submit="save"
  >
    <ListSection :footer="courses.length ? undefined : 'No course yet — add one in Programs.'">
      <FieldRow label="Course">
        <USelect
          v-model="form.program_id"
          :items="courses.map(c => ({ label: c.name, value: c.id }))"
          variant="none"
          placeholder="Pick one"
          class="w-full min-w-0"
          :ui="{ base: 'justify-end text-end', value: 'text-end truncate' }"
          aria-label="Course"
        />
      </FieldRow>
    </ListSection>

    <StudioClientPicker
      v-model="form.payer"
      label="Payer"
      header="Who pays"
    />

    <ListSection
      header="Who takes the classes"
      :footer="form.others.length ? 'Each member gets their own classes from the block.' : 'A family block: add the others.'"
    >
      <FieldRow label="The payer">
        <USwitch
          v-model="form.payerTakes"
          aria-label="The payer takes the classes"
        />
      </FieldRow>
      <ListRow
        title="Add Member"
        icon="i-lucide-user-plus"
        tint
        @click="form.others.push(emptyClient())"
      />
    </ListSection>

    <div
      v-for="(member, index) in form.others"
      :key="index"
      class="relative"
    >
      <StudioClientPicker
        v-model="form.others[index]!"
        :header="`Member ${index + (form.payerTakes ? 2 : 1)}`"
        :contacts="false"
      />
      <UButton
        icon="i-lucide-x"
        color="neutral"
        variant="ghost"
        size="xs"
        class="absolute end-2 top-0"
        :aria-label="`Remove member ${index + 1}`"
        @click="form.others.splice(index, 1)"
      />
    </div>

    <ListSection
      header="Classes"
      :footer="classDays.length ? `${classDays.length} ${classDays.length === 1 ? 'class' : 'classes'}: ${classDays.map(s => shortDate(dayOfIso(s.starts_at))).join(', ')}${classDays.length < perBlock ? ` — ${perBlock - classDays.length} to schedule later` : ''}.` : 'No sessions planned yet — the classes are booked later.'"
    >
      <FieldRow label="First class">
        <USelect
          v-model="form.first_session_id"
          :items="sessionItems"
          variant="none"
          placeholder="None yet"
          class="w-full min-w-0"
          :ui="{ base: 'justify-end text-end', value: 'text-end truncate' }"
          aria-label="First class"
        />
      </FieldRow>
      <FieldRow label="Classes in the block">
        <UInputNumber
          v-model="form.classes"
          :min="1"
          :max="52"
          :placeholder="String(program?.classes_per_block ?? 4)"
          class="w-32"
          :ui="{ base: 'text-center tabular-nums' }"
          aria-label="Classes in the block"
        />
      </FieldRow>
    </ListSection>

    <ListSection
      header="Price"
      footer="A family price: type the total — the discount is what it takes."
    >
      <FieldRow label="Per member">
        <UInput
          v-model="form.price"
          variant="none"
          inputmode="decimal"
          :placeholder="program?.price != null ? formatNumber(program.price) : '—'"
          class="min-w-0 flex-1"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
          aria-label="Price per member"
        />
        <span class="ps-1.5 text-body text-muted">{{ currency }}</span>
      </FieldRow>
      <FieldRow label="Total">
        <UInput
          v-model="form.total"
          variant="none"
          inputmode="decimal"
          :placeholder="fullPrice != null ? formatNumber(fullPrice) : '—'"
          class="min-w-0 flex-1"
          :ui="{ base: 'px-0 text-end tabular-nums font-semibold' }"
          aria-label="Total for the block"
        />
        <span class="ps-1.5 text-body text-muted">{{ currency }}</span>
      </FieldRow>
    </ListSection>

    <MoneyPaymentFields
      v-model="form.payment"
      :due="total"
      :currency="currency"
    />

    <ListSection>
      <FieldRow
        label="Note"
        stacked
      >
        <UTextarea
          v-model="form.note"
          variant="none"
          :rows="1"
          autoresize
          placeholder="Optional"
          class="w-full"
          :ui="{ base: 'px-0' }"
        />
      </FieldRow>
    </ListSection>
  </FormSlideover>
</template>
