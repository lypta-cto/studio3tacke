<script setup lang="ts">
import type { Client } from '~/composables/useStudio'

/**
 * "Link someone in the book" to a company: a sheet with a search and the
 * persons who are not in it yet (those in another company say which); a tap
 * links them (`company_id`) and the sheet stays open for the next one.
 *
 *   <PeopleLinkSheet v-model:open="linkOpen" :company="company" @linked="load" />
 */
const props = defineProps<{
  company: { id: string, name: string }
  /** Already in the company */
  exclude?: string[]
}>()

const emit = defineEmits<{
  linked: [Client]
}>()

const open = defineModel<boolean>('open', { default: false })

const api = useStudio()
const toast = useToast()
const { clients, ensure, refresh } = useLookups()

const q = ref('')
const busy = ref<string | null>(null)
const done = ref<string[]>([])

watch(open, (value) => {
  if (value) {
    q.value = ''
    done.value = []
    ensure('clients')
  }
})

const candidates = computed(() => {
  const needle = q.value.trim().toLowerCase()
  const skip = new Set([...(props.exclude ?? []), ...done.value])
  const digits = needle.replace(/[\s/+()-]/g, '')
  return clients.value
    .filter(c => c.kind === 'person' && !c.archived && !skip.has(c.id) && c.company_id !== props.company.id)
    .filter(c => !needle
      || c.name.toLowerCase().includes(needle)
      || (/^\d{3,}$/.test(digits) && (c.phone ?? '').replace(/[\s/+()-]/g, '').includes(digits))
      || (c.instagram ?? '').toLowerCase().includes(needle.replace(/^@/, '')))
    .sort((a, b) => b.stats.visits - a.stats.visits || a.name.localeCompare(b.name))
    .slice(0, 30)
})

async function link(person: Client) {
  busy.value = person.id
  try {
    const saved = await api.updateClient(person.id, { company_id: props.company.id })
    done.value = [...done.value, person.id]
    toast.add({ title: `${person.name} is in ${props.company.name}`, color: 'success', icon: 'i-lucide-link' })
    emit('linked', saved)
    refresh('clients')
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not link'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <AppSheet
    v-model:open="open"
    :title="`People of ${company.name}`"
    done-label="Done"
    hide-cancel
    @done="open = false"
  >
    <div class="flex flex-col gap-4">
      <UInput
        v-model="q"
        icon="i-lucide-search"
        placeholder="Name, phone or Instagram"
        type="search"
        autocomplete="off"
        class="w-full"
        size="lg"
        autofocus
      />
      <ListSection
        :footer="done.length ? `${done.length} linked just now.` : 'Tap someone to put them in this company.'"
      >
        <ListRow
          v-for="person in candidates"
          :key="person.id"
          :title="person.name"
          :subtitle="[person.company_name ? `now in ${person.company_name}` : null, person.phone, person.stats.visits ? `${person.stats.visits} visits` : null].filter(Boolean).join(' · ') || undefined"
          :disabled="busy !== null"
          @click="link(person)"
        >
          <template #leading>
            <PeopleAvatar
              :name="person.name"
              size="sm"
            />
          </template>
          <template #trailing>
            <UIcon
              :name="busy === person.id ? 'i-lucide-loader-circle' : 'i-lucide-plus'"
              class="size-4 shrink-0 text-data"
              :class="busy === person.id && 'animate-spin'"
            />
          </template>
        </ListRow>
        <div
          v-if="!candidates.length"
          class="flex min-h-11 items-center px-4 text-[13px] text-ink-3"
        >
          {{ q ? 'Nobody matches.' : 'Everyone is in already.' }}
        </div>
      </ListSection>
    </div>
  </AppSheet>
</template>
