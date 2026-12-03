<script setup lang="ts">
import type { Participant, ParticipantPayload } from '~/composables/useStudio'

/**
 * A participant's profile: how to reach them and what to remember about
 * them. Nobody signs in as a participant — this is Milica's own card on
 * them. Archived rather than deleted once they have visits.
 */
const props = defineProps<{
  participant: Participant | null
  /** Tags used before, offered as quick picks */
  tags?: string[]
}>()

const emit = defineEmits<{
  saved: [Participant]
  removed: [Participant]
}>()

const open = defineModel<boolean>('open', { default: false })

const api = useStudio()
const { can } = useAuth()
const { confirm } = useConfirm()
const toast = useToast()

/** How people find the studio — offered, not enforced */
const SOURCES = ['Instagram', 'A friend', 'Google', 'Voucher', 'Walked by', 'Company']

const form = reactive({
  name: '',
  phone: '',
  email: '',
  instagram: '',
  birthday: '',
  tags: [] as string[],
  source: '',
  notes: '',
  archived: false
})

watch(() => [open.value, props.participant] as const, ([isOpen, participant]) => {
  if (!isOpen) {
    return
  }
  Object.assign(form, {
    name: participant?.name ?? '',
    phone: participant?.phone ?? '',
    email: participant?.email ?? '',
    instagram: participant?.instagram ?? '',
    birthday: participant?.birthday ?? '',
    tags: [...(participant?.tags ?? [])],
    source: participant?.source ?? '',
    notes: participant?.notes ?? '',
    archived: participant?.archived ?? false
  })
}, { immediate: true })

const suggestedTags = computed(() => (props.tags ?? []).filter(tag => !form.tags.includes(tag)).slice(0, 8))

const saving = ref(false)

async function save() {
  if (!form.name.trim()) {
    return
  }
  saving.value = true
  const body: ParticipantPayload = {
    name: form.name.trim(),
    phone: form.phone.trim() || null,
    email: form.email.trim() || null,
    instagram: form.instagram.trim() || null,
    birthday: form.birthday || null,
    tags: form.tags,
    source: form.source.trim() || null,
    notes: form.notes.trim() || null,
    archived: form.archived
  }
  try {
    emit('saved', props.participant ? await api.updateParticipant(props.participant.id, body) : await api.addParticipant(body))
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}

async function remove() {
  const participant = props.participant
  if (!participant) {
    return
  }
  const ok = await confirm({
    title: `Delete ${participant.name}?`,
    description: 'Only someone with no bookings can be deleted. Someone who came is archived instead.',
    confirmLabel: 'Delete',
    color: 'error',
    icon: 'i-lucide-trash-2'
  })
  if (!ok) {
    return
  }
  try {
    await api.removeParticipant(participant.id)
    emit('removed', participant)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not delete'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

const sourcesId = useId()
</script>

<template>
  <FormSlideover
    v-model:open="open"
    :title="participant ? `Edit ${participant.name}` : 'New participant'"
    description="A profile you keep — they do not get an account."
    :loading="saving"
    :disabled="!form.name.trim()"
    @submit="save"
  >
    <UFormField
      label="Name"
      required
    >
      <UInput
        v-model="form.name"
        class="w-full"
        autofocus
      />
    </UFormField>

    <div class="grid gap-3 sm:grid-cols-2">
      <UFormField label="Phone">
        <UInput
          v-model="form.phone"
          type="tel"
          inputmode="tel"
          icon="i-lucide-phone"
          class="w-full"
        />
      </UFormField>
      <UFormField label="Instagram">
        <UInput
          v-model="form.instagram"
          icon="i-lucide-at-sign"
          placeholder="handle"
          class="w-full"
        />
      </UFormField>
    </div>

    <div class="grid gap-3 sm:grid-cols-2">
      <UFormField label="E-mail">
        <UInput
          v-model="form.email"
          type="email"
          icon="i-lucide-mail"
          class="w-full"
        />
      </UFormField>
      <UFormField label="Birthday">
        <UInput
          v-model="form.birthday"
          type="date"
          class="w-full"
        />
      </UFormField>
    </div>

    <UFormField
      label="Tags"
      help="Enter after each: kids, company, friend of Lara…"
    >
      <UInputTags
        v-model="form.tags"
        class="w-full"
        placeholder="Add a tag"
      />
      <div
        v-if="suggestedTags.length"
        class="mt-1.5 flex flex-wrap gap-1"
      >
        <button
          v-for="tag in suggestedTags"
          :key="tag"
          type="button"
          class="rounded-md bg-elevated/70 px-2 py-0.5 text-xs text-muted hover:text-default"
          @click="form.tags = [...form.tags, tag]"
        >
          + {{ tag }}
        </button>
      </div>
    </UFormField>

    <UFormField label="Found the studio through">
      <UInput
        v-model="form.source"
        :list="sourcesId"
        class="w-full"
      />
      <datalist :id="sourcesId">
        <option
          v-for="source in SOURCES"
          :key="source"
          :value="source"
        />
      </datalist>
    </UFormField>

    <UFormField label="Notes">
      <UTextarea
        v-model="form.notes"
        :rows="3"
        autoresize
        class="w-full"
        placeholder="Allergies, what they like making, who they came with"
      />
    </UFormField>

    <USwitch
      v-if="participant"
      v-model="form.archived"
      label="Archived"
      description="Hidden from the list and from new bookings; their history stays."
    />

    <template
      v-if="participant && can('admin')"
      #footer
    >
      <div class="flex w-full items-center gap-2">
        <UButton
          color="error"
          variant="ghost"
          icon="i-lucide-trash-2"
          label="Delete"
          :disabled="saving"
          @click="remove"
        />
        <span class="ml-auto" />
        <UButton
          label="Cancel"
          color="neutral"
          variant="outline"
          :disabled="saving"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="form-slideover"
          label="Save"
          :loading="saving"
          :disabled="!form.name.trim()"
        />
      </div>
    </template>
  </FormSlideover>
</template>
