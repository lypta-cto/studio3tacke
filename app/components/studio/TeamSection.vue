<script setup lang="ts">
import type { TeamMember } from '~/composables/useTeam'

/**
 * The team, in Settings — Milica, Tijana, Stefan: profiles, not users. Who
 * ran a session and who a payout went to. Add someone, rename, or archive
 * someone who left (their sessions and payouts stay theirs).
 */
const api = useTeam()
const { can } = useAuth()
const { confirm } = useConfirm()
const toast = useToast()
const { team, refresh } = useLookups()

const month = thisMonth()
const stats = ref<TeamMember[]>([])
const loading = ref(true)

onMounted(async () => {
  await refresh('team')
  try {
    stats.value = await api.list({ month })
  } catch {
    // Only the month's numbers under each name
  }
  loading.value = false
})

const showArchived = ref(false)
const visible = computed(() => [...team.value]
  .filter(t => showArchived.value || t.active)
  .sort((a, b) => Number(b.active) - Number(a.active) || a.sort_order - b.sort_order || a.name.localeCompare(b.name)))
const archivedCount = computed(() => team.value.filter(t => !t.active).length)

/** "4 sessions · paid 12,000 RSD in December" */
function factsOf(member: TeamMember) {
  const s = stats.value.find(t => t.id === member.id)
  if (!s) {
    return member.active ? undefined : 'Archived'
  }
  const paid = (s.payouts ?? []).filter(p => p.amount).map(p => formatMoney(p.amount, p.currency)).join(' + ')
  const parts = [
    s.sessions ? `${s.sessions} ${s.sessions === 1 ? 'session' : 'sessions'}` : null,
    paid ? `paid ${paid}` : null
  ].filter(Boolean)
  return parts.length ? `${parts.join(' · ')} in ${monthLabel(month, 'short')}` : `Nothing in ${monthLabel(month, 'short')}`
}

const sheet = reactive({ open: false, id: null as string | null, name: '', active: true })
const saving = ref(false)

function openMember(member: TeamMember | null) {
  if (!can('member')) {
    return
  }
  Object.assign(sheet, { open: true, id: member?.id ?? null, name: member?.name ?? '', active: member?.active ?? true })
}

async function save() {
  const name = sheet.name.trim()
  if (!name || saving.value) {
    return
  }
  saving.value = true
  try {
    await (sheet.id ? api.update(sheet.id, { name, active: sheet.active }) : api.add({ name }))
    await refresh('team')
    sheet.open = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}

async function remove() {
  if (!sheet.id || !await confirm({ title: `Delete ${sheet.name}?`, description: 'Only someone who never ran a session or was paid out can go; archive them otherwise.', confirmLabel: 'Delete', color: 'error' })) {
    return
  }
  try {
    await api.remove(sheet.id)
    await refresh('team')
    sheet.open = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not delete'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}
</script>

<template>
  <ListSection
    header="Team"
    footer="Who runs sessions and who is paid out. Not sign-ins — profiles."
  >
    <div
      v-if="loading && !team.length"
      class="flex items-center gap-3 px-4 py-3"
    >
      <USkeleton class="size-[29px] rounded-full lg:size-6" />
      <USkeleton class="h-4 w-1/2" />
    </div>
    <ListRow
      v-for="member in visible"
      :key="member.id"
      :title="member.name"
      :subtitle="factsOf(member)"
      :class="member.active ? '' : 'opacity-60'"
      :chevron="can('member')"
      v-on="can('member') ? { click: () => openMember(member) } : {}"
    >
      <!-- The size of an icon tile, so the names line up with the rows around them -->
      <template #leading>
        <span
          class="flex size-[29px] shrink-0 items-center justify-center rounded-full text-[12px] font-semibold text-white lg:size-6 lg:text-[10px]"
          :class="ICON_TILE_BG[member.color ? tileColorOf(member.color) : 'teal']"
          aria-hidden="true"
        >{{ initialsOf(member.name) }}</span>
      </template>
    </ListRow>
    <ListRow
      v-if="can('member')"
      title="Add Team Member"
      icon="i-lucide-user-plus"
      tint
      @click="openMember(null)"
    />
    <ListRow
      v-if="archivedCount"
      :title="showArchived ? 'Hide Archived' : `Show Archived (${archivedCount})`"
      icon="i-lucide-archive"
      tint
      @click="showArchived = !showArchived"
    />
  </ListSection>

  <FormSlideover
    v-model:open="sheet.open"
    :title="sheet.id ? 'Edit Team Member' : 'New Team Member'"
    :submit-label="sheet.id ? 'Save' : 'Add'"
    :loading="saving"
    :disabled="!sheet.name.trim()"
    :delete-label="sheet.id && can('admin') ? 'Delete' : undefined"
    @submit="save"
    @delete="remove"
  >
    <ListSection>
      <FieldRow label="Name">
        <UInput
          v-model="sheet.name"
          variant="none"
          autocapitalize="words"
          placeholder="Required"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
          autofocus
        />
      </FieldRow>
    </ListSection>
    <ListSection
      v-if="sheet.id"
      footer="Archived: not offered for new sessions or payouts; what they ran stays theirs."
    >
      <FieldRow label="Active">
        <USwitch v-model="sheet.active" />
      </FieldRow>
    </ListSection>
  </FormSlideover>
</template>
