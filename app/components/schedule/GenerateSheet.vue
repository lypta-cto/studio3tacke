<script setup lang="ts">
import type { GenerateItem, GenerateResult } from '~/composables/useSchedule'

/**
 * Generate sessions from the weekly schedule (v2-spec §4) for a range of
 * days: the rest of this month, next month, both (the "rest of December
 * and January" she and Luka enter together), or any two dates.
 *
 * Every change of range runs a **dry run** first and lists what would be
 * made and what is skipped, and why ("already there", "no program"). Create
 * makes them. It is idempotent: running it again skips what is there, so a
 * slot added later fills in by running it once more.
 */
const open = defineModel<boolean>('open', { default: false })

const emit = defineEmits<{ created: [GenerateResult] }>()

const api = useSchedule()
const toast = useToast()
const { programs, ensure } = useLookups()

type RangePick = 'rest' | 'next' | 'both' | 'custom'

const today = todayIso()
const month = thisMonth()
const next = shiftMonth(month, 1)
const lastDayOf = (m: string) => addDays(`${shiftMonth(m, 1)}-01`, -1)

const pick = ref<RangePick>('both')
const custom = reactive({ from: today, to: lastDayOf(next) })

const monthName = (m: string) => monthLabel(m).split(' ')[0]

const picks = computed(() => [
  { value: 'rest' as RangePick, label: `Rest of ${monthName(month)}` },
  { value: 'next' as RangePick, label: monthName(next)! },
  { value: 'both' as RangePick, label: 'Both' },
  { value: 'custom' as RangePick, label: 'Custom' }
])

const range = computed(() => {
  switch (pick.value) {
    case 'rest':
      return { from: today, to: lastDayOf(month) }
    case 'next':
      return { from: `${next}-01`, to: lastDayOf(next) }
    case 'both':
      return { from: today, to: lastDayOf(next) }
    default:
      return { from: custom.from, to: custom.to }
  }
})

const rangeProblem = computed(() => {
  const { from, to } = range.value
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    return 'Pick both days'
  }
  if (to < from) {
    return 'The last day is after the first'
  }
  if (to > addDays(from, 366)) {
    return 'At most a year at once'
  }
  return null
})

// --- The dry run ----------------------------------------------------------------

const preview = ref<GenerateResult | null>(null)
const previewing = ref(false)
let ticket = 0

async function runPreview() {
  if (!open.value || rangeProblem.value) {
    preview.value = null
    return
  }
  const mine = ++ticket
  previewing.value = true
  try {
    const result = await api.generate({ ...range.value, dry_run: true })
    if (mine === ticket) {
      preview.value = result
    }
  } catch (error) {
    if (mine === ticket) {
      preview.value = null
      toast.add({ title: apiErrorMessage(error, 'Could not read the schedule'), color: 'error', icon: 'i-lucide-circle-alert' })
    }
  } finally {
    if (mine === ticket) {
      previewing.value = false
    }
  }
}

let timer: ReturnType<typeof setTimeout> | undefined
watch(() => [open.value, range.value.from, range.value.to], () => {
  clearTimeout(timer)
  timer = setTimeout(runPreview, 200)
})

watch(open, (isOpen) => {
  if (isOpen) {
    preview.value = null
    ensure('programs')
  }
})

const toCreate = computed(() => (preview.value?.items ?? []).filter(i => i.outcome === 'would_create'))
const skipped = computed(() => (preview.value?.items ?? []).filter(i => i.outcome === 'skipped'))
const skippedOpen = ref(false)

/** Why they were skipped, counted: "5 already there · 2 no program" */
const skipReasons = computed(() => {
  const counts = new Map<string, number>()
  for (const item of skipped.value) {
    const reason = item.reason ?? 'skipped'
    counts.set(reason, (counts.get(reason) ?? 0) + 1)
  }
  return [...counts.entries()].map(([reason, n]) => `${n} ${reason}`).join(' · ')
})

const programName = (id: string | null) => programs.value.find(p => p.id === id)?.name ?? null

function itemTitle(item: GenerateItem) {
  return [item.slot_label, programName(item.program_id)].filter(Boolean).join(' · ') || 'Slot'
}

function itemTime(item: GenerateItem) {
  if (!item.starts_at) {
    return null
  }
  return item.ends_at ? `${timeOf(item.starts_at)}–${timeOf(item.ends_at)}` : timeOf(item.starts_at)
}

// --- Create -----------------------------------------------------------------------

const creating = ref(false)

async function create() {
  if (rangeProblem.value || !toCreate.value.length || creating.value) {
    return
  }
  creating.value = true
  try {
    const result = await api.generate({ ...range.value, dry_run: false })
    emit('created', result)
    const first = range.value.from.slice(0, 7)
    toast.add({
      title: result.created_count === 1 ? '1 session created' : `${result.created_count} sessions created`,
      description: result.skipped_count ? `${result.skipped_count} skipped (already there or incomplete).` : `${shortDate(range.value.from)} – ${shortDate(range.value.to)}`,
      color: 'success',
      icon: 'i-lucide-calendar-check',
      actions: [{ label: 'Open Calendar', to: `/studio/calendar${first === thisMonth() ? '' : `?month=${first}`}`, color: 'neutral', variant: 'outline' }]
    })
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not create the sessions'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    creating.value = false
  }
}
</script>

<template>
  <AppSheet
    v-model:open="open"
    title="Generate Sessions"
    :description="rangeProblem ? undefined : `${shortDate(range.from)} – ${shortDate(range.to)}`"
    :done-label="toCreate.length ? `Create ${toCreate.length}` : 'Create'"
    :done-disabled="!!rangeProblem || previewing || !toCreate.length"
    :loading="creating"
    size="lg"
    @done="create"
  >
    <div class="flex flex-col gap-4">
      <SegmentedControl
        v-model="pick"
        :items="picks"
        label="Which days"
      />

      <ListSection
        v-if="pick === 'custom'"
        :footer="rangeProblem ?? undefined"
      >
        <FieldRow label="From">
          <UInput
            v-model="custom.from"
            type="date"
            variant="none"
            class="w-full"
            :ui="{ base: 'px-0 text-end tabular-nums' }"
            aria-label="From"
          />
        </FieldRow>
        <FieldRow label="To">
          <UInput
            v-model="custom.to"
            type="date"
            variant="none"
            class="w-full"
            :ui="{ base: 'px-0 text-end tabular-nums' }"
            aria-label="To"
          />
        </FieldRow>
      </ListSection>

      <!-- What a run would do -->
      <div
        v-if="previewing && !preview"
        class="rounded-card bg-panel p-4 shadow-card"
      >
        <SkeletonRows :rows="4" />
      </div>

      <template v-else-if="preview">
        <div
          class="ax-kpis"
          style="--ax-kpis: 2"
        >
          <KpiTile
            label="Will be created"
            icon="i-lucide-calendar-plus"
            color="tint"
            :value="toCreate.length"
            :foot="toCreate.length ? `${new Set(toCreate.map(i => i.date)).size} days` : 'Nothing new in this range'"
          />
          <KpiTile
            label="Skipped"
            icon="i-lucide-skip-forward"
            :value="skipped.length"
            :foot="skipReasons || 'None'"
          />
        </div>

        <ListSection
          v-if="toCreate.length"
          header="Will be created"
          :count="toCreate.length"
          :class="previewing && 'opacity-60'"
        >
          <ListRow
            v-for="item in toCreate"
            :key="`${item.slot_id}-${item.date}`"
            :title="itemTitle(item)"
            :subtitle="itemTime(item) ?? undefined"
          >
            <template #leading>
              <span class="flex w-10 shrink-0 flex-col items-center leading-tight">
                <span class="text-[11px] font-medium text-ink-3 uppercase">{{ weekdayOf(item.date) }}</span>
                <span class="text-[15px] font-semibold tabular-nums text-ink">{{ dayOf(item.date) }}</span>
              </span>
            </template>
            <template #trailing>
              <span class="text-[12px] text-ink-3 tabular-nums">{{ shortDate(item.date) }}</span>
            </template>
          </ListRow>
        </ListSection>

        <ListSection v-if="skipped.length">
          <FoldRow
            v-model:open="skippedOpen"
            title="Skipped"
            :count="skipped.length"
            hint="already there, or the slot is missing something"
          >
            <ListRow
              v-for="item in skipped"
              :key="`${item.slot_id}-${item.date}`"
              :title="itemTitle(item)"
              :subtitle="[`${weekdayOf(item.date)} ${shortDate(item.date)}`, itemTime(item)].filter(Boolean).join(' · ')"
            >
              <template #trailing>
                <StatusDot
                  :tone="item.reason === 'already there' ? 'quiet' : 'progress'"
                  :label="item.reason ?? 'Skipped'"
                  bare
                />
              </template>
            </ListRow>
          </FoldRow>
        </ListSection>

        <p class="px-1 text-[12px] text-ink-3">
          Safe to run again: what is already there is skipped. For a holiday, cancel that session rather than delete it — a deleted one is made again.
        </p>
      </template>
    </div>
  </AppSheet>
</template>
