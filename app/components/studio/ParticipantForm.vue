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

// The profile page's own "Delete" row asks the form to do it
defineExpose({ remove })
</script>

<template>
  <FormSlideover
    v-model:open="open"
    :title="participant ? 'Edit Profile' : 'New Participant'"
    :submit-label="participant ? 'Save' : 'Add'"
    :loading="saving"
    :disabled="!form.name.trim()"
    :delete-label="participant && can('admin') ? 'Delete Participant' : undefined"
    @submit="save"
    @delete="remove"
  >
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
      <FieldRow label="Birthday">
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
      <FieldRow label="Found us through">
        <UInput
          v-model="form.source"
          :list="sourcesId"
          placeholder="Instagram, a friend…"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
        />
        <datalist :id="sourcesId">
          <option
            v-for="source in SOURCES"
            :key="source"
            :value="source"
          />
        </datalist>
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
      v-if="participant"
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
