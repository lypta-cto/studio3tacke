<script setup lang="ts">
import type { Channel, Client, ClientKind, ClientPayload } from '~/composables/useStudio'

/**
 * A client's profile — a person or a company: how to reach them, how they
 * found the studio, what to remember about them. Nobody signs in as a
 * client — this is Milica's own card on them. Archived rather than deleted
 * once they have visits or payments.
 */
const props = defineProps<{
  client: Client | null
  /** Tags used before, offered as quick picks */
  tags?: string[]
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
const { refresh } = useLookups()

const form = reactive({
  kind: 'person' as ClientKind,
  name: '',
  tax_id: '',
  channel: 'none' as Channel | 'none',
  phone: '',
  email: '',
  instagram: '',
  birthday: '',
  tags: [] as string[],
  source: '',
  notes: '',
  archived: false
})

watch(() => [open.value, props.client] as const, ([isOpen, client]) => {
  if (!isOpen) {
    return
  }
  Object.assign(form, {
    kind: client?.kind ?? 'person',
    name: client?.name ?? '',
    tax_id: client?.tax_id ?? '',
    channel: client?.channel ?? 'none',
    phone: client?.phone ?? '',
    email: client?.email ?? '',
    instagram: client?.instagram ?? '',
    birthday: client?.birthday ?? '',
    tags: [...(client?.tags ?? [])],
    source: client?.source ?? '',
    notes: client?.notes ?? '',
    archived: client?.archived ?? false
  })
}, { immediate: true })

const suggestedTags = computed(() => (props.tags ?? []).filter(tag => !form.tags.includes(tag)).slice(0, 8))

const saving = ref(false)

async function save() {
  if (!form.name.trim()) {
    return
  }
  saving.value = true
  const body: ClientPayload = {
    kind: form.kind,
    name: form.name.trim(),
    tax_id: form.kind === 'company' ? form.tax_id.trim() || null : null,
    channel: form.channel === 'none' ? null : form.channel,
    phone: form.phone.trim() || null,
    email: form.email.trim() || null,
    instagram: form.instagram.trim() || null,
    birthday: form.kind === 'person' ? form.birthday || null : null,
    tags: form.tags,
    source: form.source.trim() || null,
    notes: form.notes.trim() || null,
    archived: form.archived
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
</script>

<template>
  <FormSlideover
    v-model:open="open"
    :title="client ? 'Edit Profile' : form.kind === 'company' ? 'New Company' : 'New Person'"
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
      <FieldRow label="Name">
        <UInput
          v-model="form.name"
          placeholder="Required"
          autocomplete="off"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
          autofocus
        />
      </FieldRow>
      <FieldRow
        v-if="form.kind === 'company'"
        label="Tax ID (PIB)"
      >
        <UInput
          v-model="form.tax_id"
          inputmode="numeric"
          placeholder="Optional"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
        />
      </FieldRow>
    </ListSection>

    <ListSection header="Contact">
      <FieldRow label="Phone">
        <UInput
          v-model="form.phone"
          type="tel"
          inputmode="tel"
          placeholder="+381…"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
        />
      </FieldRow>
      <FieldRow label="Instagram">
        <UInput
          v-model="form.instagram"
          placeholder="handle"
          autocapitalize="off"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
        />
      </FieldRow>
      <FieldRow label="E-mail">
        <UInput
          v-model="form.email"
          type="email"
          placeholder="name@mail.com"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
        />
      </FieldRow>
      <FieldRow
        v-if="form.kind === 'person'"
        label="Birthday"
      >
        <UInput
          v-model="form.birthday"
          type="date"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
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
          :ui="{ base: 'px-0 text-end' }"
        />
      </FieldRow>
    </ListSection>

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
          placeholder="Allergies, what they like making, who they came with"
        />
      </FieldRow>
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
