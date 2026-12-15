<script setup lang="ts">
import type { Channel, Client, ClientKind, ClientPayload } from '~/composables/useStudio'
import type { CompanyInterest } from '~/composables/useMembers'

/**
 * A client's profile — a person or a company: how to reach them, how they
 * found the studio, what to remember about them. Nobody signs in as a
 * client — this is Milica's own card on them. Archived rather than deleted
 * once they have visits or payments.
 *
 * The Person / Company switch drives the fields (docs/v2-spec.md §3):
 *
 * - **a person**: phone, Instagram, e-mail; the company they belong to;
 *   how they found us; the membership card (the switch gives the next
 *   number, shown once given); the birthday only under More;
 * - **a company**: PIB, address, the contact person (name, phone, e-mail),
 *   what it comes for (team building, products, other); its own phone and
 *   e-mail under More.
 *
 * `companyId` starts a new person inside a company (the company page's
 * "Add Person to Company"); `kind` starts a new profile as a company.
 */
const props = defineProps<{
  client: Client | null
  /** Tags used before, offered as quick picks */
  tags?: string[]
  /** A new profile: start as this kind */
  kind?: ClientKind
  /** A new person: already in this company */
  companyId?: string | null
}>()

const emit = defineEmits<{
  saved: [Client]
  removed: [Client]
}>()

const open = defineModel<boolean>('open', { default: false })

const api = useStudio()
const { can } = useAuth()
const { confirm } = useConfirm()
const toast = useToast()
const { clients, ensure, refresh } = useLookups()

const form = reactive({
  kind: 'person' as ClientKind,
  name: '',
  tax_id: '',
  address: '',
  contact_name: '',
  contact_phone: '',
  contact_email: '',
  comes_for: [] as CompanyInterest[],
  company_id: 'none' as string,
  channel: 'none' as Channel | 'none',
  phone: '',
  email: '',
  instagram: '',
  birthday: '',
  member: false,
  tags: [] as string[],
  source: '',
  notes: '',
  archived: false
})

/** "More" opens by itself when something in it is filled in */
const moreOpen = ref(false)

watch(() => [open.value, props.client] as const, ([isOpen, client]) => {
  if (!isOpen) {
    return
  }
  ensure('clients')
  Object.assign(form, {
    kind: client?.kind ?? (props.companyId ? 'person' : props.kind ?? 'person'),
    name: client?.name ?? '',
    tax_id: client?.tax_id ?? '',
    address: client?.address ?? '',
    contact_name: client?.contact_name ?? '',
    contact_phone: client?.contact_phone ?? '',
    contact_email: client?.contact_email ?? '',
    comes_for: [...(client?.comes_for ?? [])],
    company_id: client ? client.company_id ?? 'none' : props.companyId ?? 'none',
    channel: client?.channel ?? 'none',
    phone: client?.phone ?? '',
    email: client?.email ?? '',
    instagram: client?.instagram ?? '',
    birthday: client?.birthday ?? '',
    member: client ? client.member_number !== null && client.member_number !== undefined : false,
    tags: [...(client?.tags ?? [])],
    source: client?.source ?? '',
    notes: client?.notes ?? '',
    archived: client?.archived ?? false
  })
  moreOpen.value = client?.kind === 'company' ? !!(client.phone || client.email) : !!client?.birthday
}, { immediate: true })

const isCompany = computed(() => form.kind === 'company')

const suggestedTags = computed(() => (props.tags ?? []).filter(tag => !form.tags.includes(tag)).slice(0, 8))

/** The companies a person can belong to, A–Z */
const companyItems = computed(() => [
  { label: 'No company', value: 'none' },
  ...clients.value
    .filter(c => c.kind === 'company' && c.id !== props.client?.id && (!c.archived || c.id === form.company_id))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(c => ({ label: c.name, value: c.id }))
])

function toggleInterest(value: CompanyInterest) {
  form.comes_for = form.comes_for.includes(value) ? form.comes_for.filter(v => v !== value) : [...form.comes_for, value]
}

// --- The membership card ---------------------------------------------------------

const hasNumber = computed(() => props.client?.member_number !== null && props.client?.member_number !== undefined)
const cardPrinted = computed(() => !!props.client?.card_printed_at)

const memberFooter = computed(() => {
  if (hasNumber.value && props.client) {
    const since = props.client.member_since ? ` · member since ${longDate(props.client.member_since)}` : ''
    if (!form.member) {
      return `Saving takes number ${props.client.member_code} back.`
    }
    return `Card ${props.client.member_code}${since}${cardPrinted.value ? ' · printed, so the number stays' : ' · not printed yet'}.`
  }
  return form.member ? 'Saving gives the next card number.' : 'A laminated card with a number, printed from Members.'
})

const saving = ref(false)

const trimmed = (value: string) => value.trim() || null

async function save() {
  if (!form.name.trim()) {
    return
  }
  saving.value = true
  const company = isCompany.value
  const body: ClientPayload = {
    kind: form.kind,
    name: form.name.trim(),
    tax_id: company ? trimmed(form.tax_id) : null,
    channel: form.channel === 'none' ? null : form.channel,
    phone: trimmed(form.phone),
    email: trimmed(form.email),
    instagram: trimmed(form.instagram),
    birthday: company ? null : form.birthday || null,
    tags: form.tags,
    source: trimmed(form.source),
    notes: trimmed(form.notes),
    archived: form.archived,
    // A company: where, who to talk to, what for
    address: company ? trimmed(form.address) : null,
    contact_name: company ? trimmed(form.contact_name) : null,
    contact_phone: company ? trimmed(form.contact_phone) : null,
    contact_email: company ? trimmed(form.contact_email) : null,
    comes_for: company ? form.comes_for : [],
    // A person: their company
    company_id: company || form.company_id === 'none' ? null : form.company_id
  }
  // The card: only when it changes (a company has none)
  const member = !company && form.member
  if (member !== hasNumber.value) {
    body.member = member
  }
  try {
    emit('saved', props.client ? await api.updateClient(props.client.id, body) : await api.addClient(body))
    refresh('clients')
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}

async function remove() {
  const client = props.client
  if (!client) {
    return
  }
  const ok = await confirm({
    title: `Delete ${client.name}?`,
    description: 'Only someone with no bookings, vouchers, sales or payments can be deleted. Archive them instead.',
    confirmLabel: 'Delete',
    color: 'error',
    icon: 'i-lucide-trash-2'
  })
  if (!ok) {
    return
  }
  try {
    await api.removeClient(client.id)
    refresh('clients')
    emit('removed', client)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not delete'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

// The profile page's own "Delete" row asks the form to do it
defineExpose({ remove })

const field = { base: 'px-0 text-end' }
</script>

<template>
  <FormSlideover
    v-model:open="open"
    :title="client ? 'Edit Profile' : isCompany ? 'New Company' : 'New Person'"
    :submit-label="client ? 'Save' : 'Add'"
    :loading="saving"
    :disabled="!form.name.trim()"
    :delete-label="client && can('admin') ? 'Delete Profile' : undefined"
    @submit="save"
    @delete="remove"
  >
    <div class="px-1">
      <SegmentedControl
        v-model="form.kind"
        label="Kind"
        :items="[{ label: 'Person', value: 'person' }, { label: 'Company', value: 'company' }]"
      />
    </div>

    <ListSection footer="A profile you keep — they do not get an account.">
      <FieldRow :label="isCompany ? 'Company' : 'Name'">
        <UInput
          v-model="form.name"
          placeholder="Required"
          autocomplete="off"
          variant="none"
          class="w-full"
          :ui="field"
          autofocus
        />
      </FieldRow>
      <template v-if="isCompany">
        <FieldRow label="Tax ID (PIB)">
          <UInput
            v-model="form.tax_id"
            inputmode="numeric"
            placeholder="Optional"
            variant="none"
            class="w-full"
            :ui="{ base: 'px-0 text-end font-mono' }"
          />
        </FieldRow>
        <FieldRow label="Address">
          <UInput
            v-model="form.address"
            placeholder="Street, city"
            autocomplete="off"
            variant="none"
            class="w-full"
            :ui="field"
          />
        </FieldRow>
      </template>
    </ListSection>

    <!-- A company: who to talk to, what they come for -->
    <template v-if="isCompany">
      <ListSection header="Contact person">
        <FieldRow label="Name">
          <UInput
            v-model="form.contact_name"
            placeholder="Who you talk to"
            autocomplete="off"
            variant="none"
            class="w-full"
            :ui="field"
          />
        </FieldRow>
        <FieldRow label="Phone">
          <UInput
            v-model="form.contact_phone"
            type="tel"
            inputmode="tel"
            placeholder="+381…"
            variant="none"
            class="w-full"
            :ui="field"
          />
        </FieldRow>
        <FieldRow label="E-mail">
          <UInput
            v-model="form.contact_email"
            type="email"
            placeholder="name@company.rs"
            autocapitalize="off"
            variant="none"
            class="w-full"
            :ui="field"
          />
        </FieldRow>
      </ListSection>

      <ListSection header="Comes for">
        <div class="flex flex-wrap gap-1.5 px-4 py-3">
          <button
            v-for="item in COMPANY_INTERESTS"
            :key="item.value"
            type="button"
            class="ax-chip ps-2.5 pointer-coarse:h-10"
            :class="form.comes_for.includes(item.value) && 'ax-chip--on'"
            :aria-pressed="form.comes_for.includes(item.value)"
            @click="toggleInterest(item.value)"
          >
            <UIcon
              :name="item.icon"
              class="ax-i ax-i--14 opacity-80"
            />
            <span>{{ item.label }}</span>
          </button>
        </div>
      </ListSection>
    </template>

    <!-- A person: how to reach them, their company, how they found us, the card -->
    <template v-else>
      <ListSection header="Contact">
        <FieldRow label="Phone">
          <UInput
            v-model="form.phone"
            type="tel"
            inputmode="tel"
            placeholder="+381…"
            variant="none"
            class="w-full"
            :ui="field"
          />
        </FieldRow>
        <FieldRow label="Instagram">
          <UInput
            v-model="form.instagram"
            placeholder="handle"
            autocapitalize="off"
            variant="none"
            class="w-full"
            :ui="field"
          />
        </FieldRow>
        <FieldRow label="E-mail">
          <UInput
            v-model="form.email"
            type="email"
            placeholder="name@mail.com"
            autocapitalize="off"
            variant="none"
            class="w-full"
            :ui="field"
          />
        </FieldRow>
        <FieldRow label="Company">
          <USelectMenu
            v-model="form.company_id"
            :items="companyItems"
            value-key="value"
            :search-input="{ placeholder: 'Company…' }"
            variant="none"
            class="w-full min-w-0"
            :ui="{ base: 'justify-end text-end', value: 'text-end' }"
            aria-label="Company"
          />
        </FieldRow>
      </ListSection>

      <ListSection>
        <FieldRow label="Found us on">
          <USelect
            v-model="form.channel"
            :items="[...CHANNELS.map(c => ({ label: c.label, value: c.value, icon: c.icon })), { label: 'Not known', value: 'none' }]"
            variant="none"
            class="w-full min-w-0"
            :ui="{ base: 'justify-end text-end', value: 'text-end' }"
            aria-label="Channel"
          />
        </FieldRow>
        <FieldRow label="Who or where">
          <UInput
            v-model="form.source"
            placeholder="Lara, a Google search…"
            variant="none"
            class="w-full"
            :ui="field"
          />
        </FieldRow>
      </ListSection>

      <ListSection :footer="memberFooter">
        <FieldRow label="Membership card">
          <div class="flex w-full items-center justify-end gap-2.5">
            <span
              v-if="client?.member_code && form.member"
              class="font-mono text-[13px] font-medium text-data-ink"
            >№ {{ client.member_code }}</span>
            <USwitch
              v-model="form.member"
              :disabled="hasNumber && cardPrinted"
              aria-label="Member"
            />
          </div>
        </FieldRow>
      </ListSection>
    </template>

    <ListSection
      header="Tags"
      footer="Return after each: kids, company, friend of Lara…"
    >
      <FieldRow
        label="Tags"
        stacked
      >
        <div class="w-full">
          <UInputTags
            v-model="form.tags"
            variant="none"
            class="w-full"
            :ui="{ root: 'px-0' }"
            placeholder="Add a tag"
          />
          <div
            v-if="suggestedTags.length"
            class="mt-2 flex flex-wrap gap-1.5"
          >
            <button
              v-for="tag in suggestedTags"
              :key="tag"
              type="button"
              class="rounded-full bg-elevated px-2.5 py-1 text-subhead text-primary transition-colors active:bg-accented"
              @click="form.tags = [...form.tags, tag]"
            >
              + {{ tag }}
            </button>
          </div>
        </div>
      </FieldRow>
    </ListSection>

    <ListSection>
      <FieldRow
        label="Notes"
        stacked
      >
        <UTextarea
          v-model="form.notes"
          variant="none"
          :rows="3"
          autoresize
          class="w-full"
          :ui="{ base: 'px-0' }"
          :placeholder="isCompany ? 'What they ordered, how they like to pay' : 'Allergies, what they like making, who they came with'"
        />
      </FieldRow>
    </ListSection>

    <!-- More: what is rarely filled in -->
    <ListSection>
      <FoldRow
        v-model:open="moreOpen"
        title="More"
        :hint="isCompany ? 'Office phone, e-mail' : 'Birthday'"
      >
        <template v-if="isCompany">
          <FieldRow label="Phone">
            <UInput
              v-model="form.phone"
              type="tel"
              inputmode="tel"
              placeholder="The office"
              variant="none"
              class="w-full"
              :ui="field"
            />
          </FieldRow>
          <FieldRow label="E-mail">
            <UInput
              v-model="form.email"
              type="email"
              placeholder="office@company.rs"
              autocapitalize="off"
              variant="none"
              class="w-full"
              :ui="field"
            />
          </FieldRow>
        </template>
        <FieldRow
          v-else
          label="Birthday"
          hint="Optional"
        >
          <UInput
            v-model="form.birthday"
            type="date"
            variant="none"
            class="w-full"
            :ui="field"
          />
        </FieldRow>
      </FoldRow>
    </ListSection>

    <ListSection
      v-if="client"
      footer="Hidden from the list and from new bookings; their history stays."
    >
      <FieldRow label="Archived">
        <USwitch
          v-model="form.archived"
          aria-label="Archived"
        />
      </FieldRow>
    </ListSection>
  </FormSlideover>
</template>
