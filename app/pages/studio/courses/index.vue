<script setup lang="ts">
import type { Enrollment, EnrollmentResult, EnrollmentStatus } from '~/composables/useStudio'

/**
 * Courses — the course blocks: who bought 4 classes (for themselves or a
 * family), how many they have used and have left, and whether the block is
 * paid. A block opens its classes, make-ups and payments.
 */
const route = useRoute()
const router = useRouter()
const api = useStudio()
const { can } = useAuth()
const toast = useToast()
const { programs, ensure } = useLookups()

const status = computed<EnrollmentStatus | 'all'>({
  get: () => (['finished', 'cancelled', 'all'].includes(String(route.query.status)) ? route.query.status as EnrollmentStatus | 'all' : 'active'),
  set: value => router.replace({ query: { ...route.query, status: value === 'active' ? undefined : value } })
})
const programFilter = computed(() => (route.query.program as string | undefined) || undefined)

const blocks = ref<Enrollment[]>([])
const loading = ref(true)

async function load() {
  loading.value = true
  try {
    const list = await api.enrollments({
      ...(status.value !== 'all' ? { status: status.value } : {}),
      ...(programFilter.value ? { program_id: programFilter.value } : {})
    })
    blocks.value = list.map(r => r.enrollment)
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the blocks'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  load()
  ensure('programs', 'accounts')
})
watch([status, programFilter], load)

/** A section per course */
const byCourse = computed(() => {
  const map = new Map<string, { name: string, color: string | null, blocks: Enrollment[] }>()
  for (const block of blocks.value) {
    const group = map.get(block.program.id) ?? { name: block.program.name, color: block.program.color, blocks: [] }
    group.blocks.push(block)
    map.set(block.program.id, group)
  }
  return [...map.entries()]
})

function who(block: Enrollment) {
  const names = block.members.map(m => m.name)
  return names.length === 1 && names[0] === block.client.name ? block.client.name : `${block.client.name} → ${names.join(', ')}`
}

function classesLine(block: Enrollment) {
  const left = block.members.reduce((sum, m) => sum + m.left, 0)
  const toSchedule = block.members.reduce((sum, m) => sum + m.to_schedule, 0)
  const per = block.members.length > 1 ? ` (${block.members.length} members)` : ''
  return [`${left} of ${block.classes_per_block * block.members.length} left${per}`, toSchedule ? `${toSchedule} to schedule` : null, `from ${shortDate(block.starts_on)}`].filter(Boolean).join(' · ')
}

/** What the shown blocks add up to: people, classes still to book, money due */
const summary = computed(() => {
  const currency = blocks.value[0]?.currency ?? 'RSD'
  const members = blocks.value.reduce((sum, b) => sum + b.members.length, 0)
  const toBook = blocks.value.reduce((sum, b) => sum + b.members.reduce((n, m) => n + m.to_schedule, 0), 0)
  const due = blocks.value
    .filter(b => b.currency === currency && b.status !== 'cancelled')
    .reduce((sum, b) => sum + Math.max(b.payment.due ?? 0, 0), 0)
  return [
    { label: 'Blocks', value: blocks.value.length, detail: `${members} ${members === 1 ? 'person' : 'people'}` },
    { label: 'To book', value: toBook, detail: toBook === 1 ? 'class' : 'classes', tone: toBook ? 'warning' as const : undefined },
    { label: 'Due', value: formatNumber(due), detail: currency, tone: due > 0 ? 'warning' as const : undefined }
  ]
})

const formOpen = ref(false)

async function saved(result: EnrollmentResult) {
  toast.add({
    title: 'Block added',
    description: result.entry ? `${formatMoney(result.entry.amount, result.entry.currency)} paid — in Money.` : `${result.enrollment.classes.length} classes booked.`,
    color: 'success',
    icon: 'i-lucide-layers'
  })
  await navigateTo(`/studio/courses/${result.enrollment.id}`)
}

useQuickActions().consumeAdd(['enrollment'] as const, () => {
  formOpen.value = true
})

const programName = computed(() => programs.value.find(p => p.id === programFilter.value)?.name)
</script>

<template>
  <AppPage
    title="Courses"
    :description="programName ? `Blocks of ${programName}` : 'Blocks of classes, paid at once.'"
  >
    <template #header>
      <SegmentedControl
        v-model="status"
        class="lg:w-80"
        label="Show"
        :items="[{ label: 'Active', value: 'active' }, { label: 'Finished', value: 'finished' }, { label: 'All', value: 'all' }]"
      />
    </template>

    <StudioSplit>
      <template #side>
        <ListSection v-if="can('member') || programFilter">
          <ListRow
            v-if="can('member')"
            title="New Block"
            subtitle="Classes of a course, paid at once"
            icon="i-lucide-plus"
            tint
            @click="formOpen = true"
          />
          <ListRow
            v-if="programFilter"
            title="Show Every Course"
            icon="i-lucide-filter-x"
            tint
            @click="router.replace({ query: { ...route.query, program: undefined } })"
          />
        </ListSection>
        <StudioSummaryTiles
          v-if="blocks.length"
          :items="summary"
          footer="Classes to book: bought, not yet on a session."
        />
      </template>

      <ListSection v-if="loading && !blocks.length">
        <div class="p-4">
          <USkeleton class="h-4 w-2/3" />
        </div>
      </ListSection>

      <EmptyState
        v-else-if="!blocks.length"
        icon="i-lucide-layers"
        :title="status === 'active' ? 'No active blocks' : 'No blocks'"
        description="A block is 4 classes of a course, bought at once — for one person or a family."
      >
        <UButton
          v-if="can('member')"
          label="New Block"
          variant="soft"
          @click="formOpen = true"
        />
      </EmptyState>

      <ListSection
        v-for="[programId, group] in byCourse"
        :key="programId"
        :header="`${group.name} · ${group.blocks.length}`"
      >
        <ListRow
          v-for="block in group.blocks"
          :key="block.id"
          :to="`/studio/courses/${block.id}`"
          :title="who(block)"
          :subtitle="classesLine(block)"
        >
          <template #leading>
            <IconTile
              icon="i-lucide-layers"
              :color="tileColorOf(group.color)"
            />
          </template>
          <template #trailing>
            <span class="w-[5.5rem] shrink-0">
              <StatePill
                v-if="block.status !== 'active'"
                :label="ENROLLMENT_STATUSES[block.status].label"
                :tone="ENROLLMENT_STATUSES[block.status].tone"
              />
              <StatePill
                v-else
                v-bind="paymentPill(block.payment, block.currency)"
              />
            </span>
          </template>
        </ListRow>
      </ListSection>
    </StudioSplit>

    <StudioEnrollmentForm
      v-model:open="formOpen"
      :program-id="programFilter"
      pay-now
      @saved="saved"
    />
  </AppPage>
</template>
