<script setup lang="ts">
import type { Enrollment, EnrollmentResult, EnrollmentStatus, StudioSession } from '~/composables/useStudio'

/**
 * A course block, in the Clean record recipe (docs/style.md → A record
 * page): the payer's name and one line of facts, a KPI strip (classes left,
 * to book, the total, paid / due), then two columns of sections — each
 * member's classes used / left / to schedule, every class (came, no-show,
 * cancelled, make-up), a make-up booked on another session of the same
 * course; and the block's money, its edit and, last and alone, delete.
 */
const route = useRoute()
const api = useStudio()
const { can } = useAuth()
const { confirm } = useConfirm()
const toast = useToast()

const id = computed(() => String(route.params.id))
const block = ref<Enrollment | null>(null)
const loading = ref(true)
const missing = ref(false)

async function load() {
  try {
    block.value = (await api.enrollment(id.value)).enrollment
  } catch (error) {
    if ((error as { response?: { status?: number } })?.response?.status === 404) {
      missing.value = true
    } else {
      toast.add({ title: apiErrorMessage(error, 'Could not load the block'), color: 'error', icon: 'i-lucide-circle-alert' })
    }
  } finally {
    loading.value = false
  }
}

onMounted(load)

const writable = computed(() => can('member'))
const memberName = (clientId: string) => block.value?.members.find(m => m.client_id === clientId)?.name ?? ''

const classes = computed(() => [...(block.value?.classes ?? [])].sort((a, b) => (a.starts_at ?? '').localeCompare(b.starts_at ?? '')))

/** The strip: classes left of all, still to book, the total and what came in */
const strip = computed(() => {
  const b = block.value
  if (!b) {
    return null
  }
  return {
    left: b.members.reduce((sum, m) => sum + m.left, 0),
    all: b.classes_per_block * b.members.length,
    toBook: b.members.reduce((sum, m) => sum + m.to_schedule, 0),
    used: b.members.reduce((sum, m) => sum + m.used, 0)
  }
})

// --- Make-up --------------------------------------------------------------------------

const makeupOpen = ref(false)
const makeup = reactive({ client_id: undefined as string | undefined, session_id: null as string | null })
const sessions = ref<StudioSession[]>([])
const savingMakeup = ref(false)

async function openMakeup(clientId?: string) {
  if (!block.value) {
    return
  }
  makeup.client_id = clientId ?? block.value.members.find(m => m.to_schedule > 0)?.client_id ?? block.value.members[0]?.client_id
  makeup.session_id = null
  makeupOpen.value = true
  try {
    const list = await api.sessions({ program_id: block.value.program.id, from: addDays(todayIso(), -14), to: addDays(todayIso(), 240) })
    sessions.value = list.filter(s => s.status !== 'cancelled')
  } catch {
    sessions.value = []
  }
}

const bookedSessions = computed(() => new Set((block.value?.classes ?? []).filter(c => c.client_id === makeup.client_id && c.status !== 'cancelled').map(c => c.session_id)))
const makeupMember = computed(() => block.value?.members.find(m => m.client_id === makeup.client_id) ?? null)

async function saveMakeup() {
  if (!block.value || !makeup.client_id || !makeup.session_id) {
    return
  }
  savingMakeup.value = true
  try {
    const result = await api.addClass(block.value.id, { client_id: makeup.client_id, session_id: makeup.session_id, makeup: true })
    block.value = result.enrollment
    toast.add({ title: 'Make-up booked', description: result.warning ?? undefined, color: result.warning ? 'warning' : 'success', icon: 'i-lucide-calendar-plus' })
    makeupOpen.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not book the make-up'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    savingMakeup.value = false
  }
}

// --- A new member (a sibling joins) ----------------------------------------------------

const memberOpen = ref(false)
const newMember = ref(emptyClient())
const savingMember = ref(false)
const { refresh: refreshLookups } = useLookups()

function openMember() {
  newMember.value = emptyClient()
  memberOpen.value = true
}

async function saveMember() {
  const who = clientRefOf(newMember.value)
  if (!block.value || !who || savingMember.value) {
    return
  }
  savingMember.value = true
  try {
    const result = await api.addMembers(block.value.id, { members: [who] })
    block.value = result.enrollment
    refreshLookups('clients')
    toast.add({ title: 'Added to the block', description: result.warning ?? 'Booked on its classes still to come; the total grew by the price per member.', color: result.warning ? 'warning' : 'success', icon: 'i-lucide-user-plus' })
    memberOpen.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not add them'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    savingMember.value = false
  }
}

// --- Money and changes ------------------------------------------------------------------

const payOpen = ref(false)
const refundOpen = ref(false)
const redeemOpen = ref(false)

const editOpen = ref(false)
const edit = reactive({ total: '', classes: null as number | null, status: 'active' as EnrollmentStatus, note: '' })
const savingEdit = ref(false)

function openEdit() {
  if (!block.value) {
    return
  }
  Object.assign(edit, {
    total: numberInput(block.value.total),
    classes: block.value.classes_per_block,
    status: block.value.status,
    note: block.value.note ?? ''
  })
  editOpen.value = true
}

async function saveEdit() {
  if (!block.value) {
    return
  }
  savingEdit.value = true
  try {
    const total = parseAmount(edit.total)
    const result: EnrollmentResult = await api.updateEnrollment(block.value.id, {
      ...(total !== null && total !== block.value.total ? { total } : {}),
      ...(edit.classes ? { classes_per_block: edit.classes } : {}),
      status: edit.status,
      note: edit.note.trim() || null
    })
    block.value = result.enrollment
    editOpen.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save the block'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    savingEdit.value = false
  }
}

async function remove() {
  if (!block.value) {
    return
  }
  const ok = await confirm({
    title: 'Delete this block?',
    description: 'For a mistake only — refused once money, a voucher or a class that happened hangs off it. Finish or cancel it instead.',
    confirmLabel: 'Delete',
    color: 'error'
  })
  if (!ok) {
    return
  }
  try {
    await api.removeEnrollment(block.value.id)
    toast.add({ title: 'Block deleted', color: 'neutral', icon: 'i-lucide-trash-2' })
    await navigateTo('/studio/courses')
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not delete the block'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}
</script>

<template>
  <AppPage
    :title="block?.client.name ?? 'Course Block'"
    :description="block ? [block.program.name, `from ${longDate(block.starts_on)}`, `${block.members.length} ${block.members.length === 1 ? 'member' : 'members'}`, block.status !== 'active' ? ENROLLMENT_STATUSES[block.status].label : null].filter(Boolean).join(' · ') : undefined"
    back="Courses"
    back-to="/studio/courses"
  >
    <EmptyState
      v-if="missing"
      icon="i-lucide-layers"
      title="No such block"
    />
    <div
      v-else-if="loading && !block"
      class="flex flex-col gap-3"
    >
      <USkeleton class="h-24 w-full rounded-card" />
      <USkeleton class="h-48 w-full rounded-card" />
    </div>

    <template v-else-if="block && strip">
      <!-- The strip: classes, the total, the money -->
      <div
        class="ax-kpis ax-stagger"
        style="--ax-kpis: 4"
      >
        <KpiTile
          label="Classes left"
          icon="i-lucide-layers"
          :color="tileColorOf(block.program.color)"
          :value="strip.left"
          :foot="`of ${strip.all} · ${strip.used} used`"
        />
        <KpiTile
          label="To book"
          icon="i-lucide-calendar-plus"
          color="red"
          :value="strip.toBook"
          :alert="strip.toBook ? 'Not booked yet' : null"
          :foot="strip.toBook ? null : 'All on a session'"
        />
        <KpiTile
          label="Total"
          icon="i-lucide-receipt"
          color="teal"
          :value="block.total === null ? 'No price' : formatMoney(block.total, block.currency)"
          :foot="block.price !== null ? `${formatNumber(block.price)} × ${block.members.length}${block.discount_amount ? ` − ${formatNumber(block.discount_amount)}` : ''}` : 'Not agreed yet'"
        />
        <KpiTile
          label="Paid"
          icon="i-lucide-banknote"
          color="green"
          :value="formatMoney(block.payment.paid + block.payment.vouchers, block.currency)"
          :foot="block.payment.status === 'paid' ? 'Paid in full' : block.payment.due ? `${formatMoney(block.payment.due, block.currency)} due` : 'Nothing yet'"
        />
      </div>

      <div class="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
        <div class="flex min-w-0 flex-col gap-4 lg:gap-5">
          <!-- Each member: used, left, to schedule -->
          <ListSection
            header="Classes per member"
            :footer="`A block is ${block.classes_per_block} classes. Used = came or no-show; a class cancelled in time can be made up.`"
          >
            <ListRow
              v-for="member in block.members"
              :key="member.client_id"
              :title="member.name"
              :subtitle="[`${member.used} used`, `${member.booked} booked`, member.cancelled ? `${member.cancelled} cancelled` : null, member.no_shows ? `${member.no_shows} no-show` : null].filter(Boolean).join(' · ')"
              :to="`/studio/clients/${member.client_id}`"
            >
              <template #trailing>
                <span class="w-24 shrink-0">
                  <StatePill
                    :label="member.to_schedule ? `${member.to_schedule} to book` : `${member.left} left`"
                    :icon="member.to_schedule ? 'i-lucide-calendar-plus' : 'i-lucide-layers'"
                    :tone="member.to_schedule ? 'progress' : member.left ? 'quiet' : 'empty'"
                  />
                </span>
              </template>
            </ListRow>
            <ListRow
              v-if="writable && block.status === 'active'"
              title="Book a Make-up"
              icon="i-lucide-calendar-plus"
              tint
              @click="openMakeup()"
            />
            <ListRow
              v-if="writable && block.status === 'active'"
              title="Add a Member"
              subtitle="A brother or sister joins the block"
              icon="i-lucide-user-plus"
              tint
              @click="openMember"
            />
          </ListSection>

          <!-- Every class -->
          <ListSection :header="`Classes · ${classes.length}`">
            <ListRow
              v-for="c in classes"
              :key="c.booking_id"
              :title="sessionWhen(c.starts_at)"
              :subtitle="[block.members.length > 1 ? memberName(c.client_id) : null, c.is_makeup ? 'Make-up' : null].filter(Boolean).join(' · ') || undefined"
              :to="`/studio/bookings/${c.booking_id}`"
              :class="c.status === 'cancelled' ? 'opacity-60' : ''"
            >
              <template #trailing>
                <span class="w-24 shrink-0">
                  <StatePill
                    :icon="BOOKING_STATUSES[c.status].icon"
                    :label="BOOKING_STATUSES[c.status].short"
                    :tone="BOOKING_STATUSES[c.status].tone"
                  />
                </span>
              </template>
            </ListRow>
            <p
              v-if="!classes.length"
              class="flex min-h-11 items-center px-4 text-[13px] text-ink-3"
            >
              No class booked yet.
            </p>
          </ListSection>
        </div>
        <div class="flex min-w-0 flex-col gap-4 lg:gap-5">
          <!-- Money -->
          <ListSection header="Payment">
            <template #actions>
              <span class="w-24">
                <StatePill v-bind="paymentPill(block.payment, block.currency)" />
              </span>
            </template>
            <ListRow
              title="Total"
              :subtitle="block.price !== null ? `${formatMoney(block.price, block.currency)} × ${block.members.length}${block.discount_amount ? ` − ${formatMoney(block.discount_amount, block.currency)}` : ''}` : undefined"
              :value="block.total === null ? 'No price' : formatMoney(block.total, block.currency)"
              numeric
            />
            <ListRow
              v-if="block.payment.due !== null"
              title="Due"
              :value="formatMoney(block.payment.due, block.currency)"
              numeric
            />
            <MoneyEntryRows :entries="block.payments" />
            <ListRow
              v-for="voucher in block.vouchers"
              :key="voucher.id"
              :title="`Voucher ${voucher.code}`"
              icon="i-lucide-gift"
              icon-color="purple"
              :to="`/studio/vouchers/${voucher.id}`"
              :value="formatMoney(voucher.value, voucher.currency)"
              numeric
            />
            <template v-if="writable">
              <ListRow
                v-if="block.payment.status !== 'paid'"
                title="Take Payment"
                icon="i-lucide-banknote"
                tint
                @click="payOpen = true"
              />
              <ListRow
                title="Redeem Voucher"
                icon="i-lucide-gift"
                tint
                @click="redeemOpen = true"
              />
              <ListRow
                v-if="block.payment.paid > 0"
                title="Refund"
                icon="i-lucide-undo-2"
                tint
                @click="refundOpen = true"
              />
            </template>
          </ListSection>

          <ListSection
            v-if="block.note"
            header="Note"
            padded
          >
            <p class="whitespace-pre-line text-body text-ink">
              {{ block.note }}
            </p>
          </ListSection>

          <ListSection v-if="writable">
            <ListRow
              title="Edit Block"
              icon="i-lucide-pencil"
              tint
              @click="openEdit"
            />
            <ListRow
              title="Who pays"
              :value="block.client.name"
              :to="`/studio/clients/${block.client.id}`"
            />
          </ListSection>
          <ListSection v-if="writable">
            <ListRow
              title="Delete Block"
              destructive
              @click="remove"
            />
          </ListSection>
        </div>
      </div>
    </template>

    <FormSlideover
      v-model:open="makeupOpen"
      title="Book a Make-up"
      submit-label="Book"
      :loading="savingMakeup"
      :disabled="!makeup.client_id || !makeup.session_id"
      @submit="saveMakeup"
    >
      <ListSection
        v-if="block && block.members.length > 1"
        header="For"
      >
        <ListRow
          v-for="member in block.members"
          :key="member.client_id"
          :title="member.name"
          :subtitle="`${member.to_schedule} to book · ${member.left} left`"
          :selected="makeup.client_id === member.client_id"
          @click="makeup.client_id = member.client_id"
        />
      </ListSection>
      <ListSection
        :header="`Session of ${block?.program.name ?? 'the course'}`"
        :footer="makeupMember && !makeupMember.to_schedule ? 'Nothing left to schedule — cancel a class first, then make it up.' : undefined"
      >
        <ListRow
          v-for="s in sessions"
          :key="s.id"
          :title="sessionWhen(s.starts_at)"
          :subtitle="`${fillLabel(s)} places${bookedSessions.has(s.id) ? ' · already booked' : ''}`"
          :disabled="bookedSessions.has(s.id)"
          :selected="makeup.session_id === s.id"
          @click="makeup.session_id = s.id"
        />
        <p
          v-if="!sessions.length"
          class="flex min-h-11 items-center px-4 text-[13px] text-ink-3"
        >
          No session of this course coming up.
        </p>
      </ListSection>
    </FormSlideover>

    <FormSlideover
      v-model:open="memberOpen"
      title="Add a Member"
      submit-label="Add"
      :loading="savingMember"
      :disabled="!clientRefOf(newMember)"
      @submit="saveMember"
    >
      <StudioClientPicker
        v-model="newMember"
        label="Name"
        :exclude="block?.members.map(m => m.client_id)"
        footer="Booked on the block's classes still to come; the total grows by the price per member."
      />
    </FormSlideover>

    <FormSlideover
      v-model:open="editOpen"
      title="Edit Block"
      :loading="savingEdit"
      @submit="saveEdit"
    >
      <ListSection footer="A family price: the total, and the discount follows.">
        <FieldRow label="Total">
          <UInput
            v-model="edit.total"
            variant="none"
            inputmode="decimal"
            class="min-w-0 flex-1"
            :ui="{ base: 'px-0 text-end tabular-nums' }"
          />
          <span class="ps-1.5 text-body text-ink-2">{{ block?.currency }}</span>
        </FieldRow>
        <FieldRow label="Classes">
          <UInputNumber
            v-model="edit.classes"
            :min="1"
            :max="52"
            class="w-32"
            :ui="{ base: 'text-center tabular-nums' }"
          />
        </FieldRow>
      </ListSection>
      <SegmentedControl
        v-model="edit.status"
        label="Status"
        :items="[{ label: 'Active', value: 'active' }, { label: 'Finished', value: 'finished' }, { label: 'Cancelled', value: 'cancelled' }]"
      />
      <ListSection>
        <FieldRow
          label="Note"
          stacked
        >
          <UTextarea
            v-model="edit.note"
            variant="none"
            :rows="1"
            autoresize
            class="w-full"
            :ui="{ base: 'px-0' }"
          />
        </FieldRow>
      </ListSection>
    </FormSlideover>

    <StudioPayForm
      v-model:open="payOpen"
      :target="block ? { enrollment_id: block.id } : null"
      :description="block ? `${block.client.name} · ${block.program.name}` : undefined"
      :due="block?.payment.due"
      :currency="block?.currency"
      @saved="load"
    />
    <StudioRefundForm
      v-model:open="refundOpen"
      :target="block ? { enrollment_id: block.id } : null"
      :paid="block?.payment.paid ?? 0"
      :currency="block?.currency"
      @saved="load"
    />
    <StudioRedeemForm
      v-model:open="redeemOpen"
      :target="block ? { enrollment_id: block.id } : null"
      :name="block?.client.name"
      @saved="load"
    />
  </AppPage>
</template>
