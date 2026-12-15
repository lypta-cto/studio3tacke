<script setup lang="ts">
import type { EnrollmentResult, StudioSession } from '~/composables/useStudio'

/**
 * Add a make-up class (v2-spec §4, mixed slots): a course member who missed
 * their slot makes it up on this session — a workshop (Wednesday,
 * Saturday) or another class of their course. Pick the member from the
 * active course blocks (those with classes left first); the class is paid
 * by their block and takes a seat here
 * (`POST /studio/enrollments/{id}/classes {makeup: true}`).
 */
const props = defineProps<{
  session: StudioSession | null
  /** Already on this session: not offered */
  exclude?: string[]
}>()

const emit = defineEmits<{ saved: [EnrollmentResult] }>()

const open = defineModel<boolean>('open', { default: false })

const api = useStudio()
const toast = useToast()

const blocks = ref<EnrollmentResult[]>([])
const loading = ref(false)
const search = ref('')
const picked = ref<{ enrollmentId: string, clientId: string } | null>(null)

watch(open, async (isOpen) => {
  if (!isOpen) {
    return
  }
  picked.value = null
  search.value = ''
  loading.value = true
  try {
    blocks.value = await api.enrollments({ status: 'active' })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the course blocks'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
})

/** One row per member of a block — a course session only takes its own course's members */
const members = computed(() => {
  const s = props.session
  const needle = search.value.trim().toLowerCase()
  return blocks.value
    .map(r => r.enrollment)
    .filter(e => !s || s.program.kind !== 'course' || e.program.id === s.program_id)
    .flatMap(e => e.members.map(m => ({ enrollment: e, member: m })))
    .filter(({ member }) => !(props.exclude ?? []).includes(member.client_id))
    .filter(({ member, enrollment }) => !needle || member.name.toLowerCase().includes(needle) || enrollment.program.name.toLowerCase().includes(needle))
    .sort((a, b) => Number(b.member.left > 0) - Number(a.member.left > 0) || a.member.name.localeCompare(b.member.name))
})

const chosen = computed(() => members.value.find(m => m.enrollment.id === picked.value?.enrollmentId && m.member.client_id === picked.value?.clientId) ?? null)

const saving = ref(false)

async function save() {
  if (!props.session || !chosen.value || saving.value) {
    return
  }
  saving.value = true
  try {
    const result = await api.addClass(chosen.value.enrollment.id, {
      client_id: chosen.value.member.client_id,
      session_id: props.session.id,
      makeup: true
    })
    if (result.warning) {
      toast.add({ title: result.warning, color: 'warning', icon: 'i-lucide-users' })
    }
    toast.add({ title: `${chosen.value.member.name} makes up a class here`, description: `Paid by their ${chosen.value.enrollment.program.name} block.`, color: 'success', icon: 'i-lucide-calendar-sync' })
    emit('saved', result)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not add the make-up class'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppSheet
    v-model:open="open"
    title="Add Make-up Class"
    :description="session ? `${sessionName(session)} · ${sessionWhen(session.starts_at)}` : undefined"
    done-label="Add"
    :done-disabled="!chosen"
    :loading="saving"
    @done="save"
  >
    <div class="flex flex-col gap-4">
      <SearchWell
        v-model="search"
        placeholder="Search a member or course"
      />
      <ListSection
        header="Course members"
        :count="members.length"
        :footer="session?.program.kind === 'course' ? 'Members of this course’s blocks. The class is paid by their block.' : 'Any course block’s member can make up a class on a workshop. It is paid by their block.'"
      >
        <div
          v-if="loading"
          class="p-4"
        >
          <SkeletonRows :rows="3" />
        </div>
        <template v-else>
          <ListRow
            v-for="{ enrollment, member } in members"
            :key="`${enrollment.id}-${member.client_id}`"
            :title="member.name"
            :subtitle="`${enrollment.program.name} · ${member.left} of ${enrollment.classes_per_block} left${member.to_schedule ? ` · ${member.to_schedule} to schedule` : ''}`"
            :selected="picked?.enrollmentId === enrollment.id && picked?.clientId === member.client_id"
            :class="member.left <= 0 && 'opacity-60'"
            @click="picked = { enrollmentId: enrollment.id, clientId: member.client_id }"
          >
            <template #leading>
              <span
                class="ax-face"
                aria-hidden="true"
              >{{ initialsOf(member.name) }}</span>
            </template>
          </ListRow>
          <p
            v-if="!members.length"
            class="flex min-h-11 items-center px-4 text-subhead text-ink-3"
          >
            No active course blocks{{ search ? ' match' : '' }}.
          </p>
        </template>
      </ListSection>
    </div>
  </AppSheet>
</template>
