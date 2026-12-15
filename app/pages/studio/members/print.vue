<script setup lang="ts">
import type { Member } from '~/composables/useMembers'

/**
 * Print membership cards (docs/v2-spec.md §3, "Print cards"): A4 sheets of
 * credit-card-size cards, ten to a sheet, with crop marks; cut, laminate.
 *
 * Which cards: `?ids=a,b,c` (the members picked in People → Members, or
 * one profile's "Print Card"), else the cards not printed yet; "All
 * members" reprints any. A card can be left out of this run with its
 * switch. On screen the sheets are a scaled preview; Print sends exactly
 * them to the printer (`@page s3t-cards`: A4, no margins — the sheet
 * carries its own), and afterwards "Mark as Printed" stamps them
 * (`POST /studio/members/cards-printed`) so they leave "to print".
 */
const route = useRoute()
const router = useRouter()
const { members: fetchMembers, cardsPrinted } = useMembers()
const { can } = useAuth()
const toast = useToast()
const { name: studioName } = useWorkspace()
const { refresh } = useLookups()

const PER_SHEET = 10

type Source = 'picked' | 'unprinted' | 'all'

const ids = computed(() => String(route.query.ids ?? '').split(',').map(s => s.trim()).filter(Boolean))
const source = computed<Source>({
  get: () => (route.query.show === 'all' ? 'all' : ids.value.length && route.query.show !== 'unprinted' ? 'picked' : 'unprinted'),
  set: (value) => {
    const { show: _show, ...rest } = route.query
    router.replace({ query: value === 'picked' ? rest : { ...rest, show: value } })
  }
})

const list = ref<Member[]>([])
const loading = ref(true)
/** Left out of this run */
const skipped = ref<Set<string>>(new Set())

async function load() {
  loading.value = true
  try {
    if (source.value === 'unprinted') {
      list.value = await fetchMembers({ card_printed: false })
    } else {
      const all = await fetchMembers({ include_archived: source.value === 'picked' })
      list.value = source.value === 'picked' ? all.filter(m => ids.value.includes(m.id)) : all
    }
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the members'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(source, () => {
  skipped.value = new Set()
  load()
})

const cards = computed(() => list.value.filter(m => !skipped.value.has(m.id)))
const sheets = computed(() => {
  const out: Member[][] = []
  for (let i = 0; i < cards.value.length; i += PER_SHEET) {
    out.push(cards.value.slice(i, i + PER_SHEET))
  }
  return out
})

function toggle(id: string, on: boolean) {
  const next = new Set(skipped.value)
  if (on) {
    next.delete(id)
  } else {
    next.add(id)
  }
  skipped.value = next
}

const sourceItems = computed(() => [
  ...(ids.value.length ? [{ label: `Picked · ${ids.value.length}`, value: 'picked' as const }] : []),
  { label: 'Not printed', value: 'unprinted' as const },
  { label: 'All members', value: 'all' as const }
])

// --- The preview: the sheets in millimetres, scaled to the column ---------------

const previewBox = useTemplateRef<HTMLElement>('previewBox')
const scale = ref(1)
/** 210 mm in CSS pixels */
const SHEET_PX = 210 * 96 / 25.4

let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    const width = entry?.contentRect.width ?? SHEET_PX
    scale.value = Math.min(1, width / SHEET_PX)
  })
  if (previewBox.value) {
    observer.observe(previewBox.value)
  }
})
onBeforeUnmount(() => observer?.disconnect())

// --- Print, then mark ------------------------------------------------------------

const marking = ref(false)
const markedNow = ref(false)

async function markPrinted() {
  const chosen = cards.value.filter(m => !m.card_printed_at)
  const target = chosen.length ? chosen : cards.value
  if (!target.length) {
    return
  }
  marking.value = true
  try {
    const updated = await cardsPrinted(target.map(m => m.id))
    const byId = new Map(updated.map(m => [m.id, m]))
    list.value = list.value.map(m => byId.get(m.id) ?? m)
    markedNow.value = true
    refresh('clients')
    toast.add({
      title: `${updated.length} ${updated.length === 1 ? 'card' : 'cards'} marked printed`,
      color: 'success',
      icon: 'i-lucide-check'
    })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not mark them printed'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    marking.value = false
  }
}

const unprintedShown = computed(() => cards.value.filter(m => !m.card_printed_at).length)

function print() {
  window.print()
}

// After the print dialog: offer the stamp, once
function afterPrint() {
  if (!unprintedShown.value || !can('member')) {
    return
  }
  toast.add({
    title: 'Did they print well?',
    description: `Mark ${unprintedShown.value} ${unprintedShown.value === 1 ? 'card' : 'cards'} printed, so they leave "to print".`,
    icon: 'i-lucide-printer',
    color: 'neutral',
    duration: 12000,
    actions: [{ label: 'Mark as Printed', color: 'primary', variant: 'solid', onClick: () => { markPrinted() } }]
  })
}

onMounted(() => window.addEventListener('afterprint', afterPrint))
onBeforeUnmount(() => window.removeEventListener('afterprint', afterPrint))

const summary = computed(() => {
  const n = cards.value.length
  if (!n) {
    return null
  }
  return `${n} ${n === 1 ? 'card' : 'cards'} · ${sheets.value.length} A4 ${sheets.value.length === 1 ? 'sheet' : 'sheets'} · 85.6 × 54 mm, ten to a sheet`
})
</script>

<template>
  <AppPage
    title="Print Cards"
    :count="cards.length"
    :add="false"
    back="Members"
    back-to="/studio/clients?tab=members"
    :heading="false"
    :crumbs="[
      { label: 'People', to: '/studio/clients', icon: 'i-ph-users-three-fill', color: 'blue' },
      { label: 'Members', to: '/studio/clients?tab=members' },
      { label: 'Print Cards', count: cards.length }
    ]"
  >
    <template #actions>
      <UButton
        v-if="can('member')"
        :label="markedNow && !unprintedShown ? 'Marked' : 'Mark as Printed'"
        :icon="markedNow && !unprintedShown ? 'i-lucide-check' : 'i-lucide-check-check'"
        color="neutral"
        variant="outline"
        size="sm"
        :loading="marking"
        :disabled="!unprintedShown"
        class="max-sm:hidden"
        @click="markPrinted"
      />
      <InkButton
        label="Print"
        icon="i-lucide-printer"
        compact
        :disabled="!cards.length"
        @click="print"
      />
    </template>

    <template #header>
      <div class="flex flex-col gap-3 lg:flex-row lg:items-center">
        <SegmentedControl
          v-model="source"
          label="Which cards"
          size="sm"
          :block="false"
          :items="sourceItems"
        />
        <p
          v-if="summary"
          class="text-[13px] text-ink-3 lg:ms-auto"
        >
          {{ summary }}
        </p>
      </div>
    </template>

    <div class="grid items-start gap-4 lg:gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <!-- The preview: what the printer gets -->
      <section
        ref="previewBox"
        class="order-2 min-w-0 xl:order-none"
        aria-label="Preview"
      >
        <div
          v-if="loading"
          class="aspect-[210/297] w-full max-w-[210mm] animate-pulse rounded-card bg-panel shadow-card"
        />
        <EmptyState
          v-else-if="!cards.length"
          icon="i-lucide-id-card"
          :title="list.length ? 'Every card is left out' : source === 'unprinted' ? 'Every card is printed' : 'No members here'"
          :description="list.length ? 'Switch a card on to print it.' : 'New members join on the Join Screen, or get a number in their profile.'"
        >
          <UButton
            v-if="source === 'unprinted' && !list.length"
            label="All Members"
            color="neutral"
            variant="outline"
            @click="source = 'all'"
          />
        </EmptyState>
        <div
          v-else
          class="flex flex-col items-center gap-5"
        >
          <div
            v-for="(sheet, index) in sheets"
            :key="index"
            class="overflow-hidden rounded-[6px] shadow-float"
            :style="{ zoom: scale }"
          >
            <MembersCardSheet
              :members="sheet"
              :studio="studioName"
            />
          </div>
        </div>
      </section>

      <!-- Who is on the sheets -->
      <div class="order-1 flex flex-col gap-4 xl:sticky xl:top-16 xl:order-none">
        <ListSection
          header="On the sheets"
          :count="cards.length"
          :footer="list.length ? 'Switch one off to leave it out of this run.' : undefined"
        >
          <div
            v-if="loading"
            class="p-3"
          >
            <SkeletonRows :rows="3" />
          </div>
          <div class="max-h-[24rem] overflow-y-auto xl:max-h-[calc(100svh-22rem)]">
            <ListRow
              v-for="m in list"
              :key="m.id"
              :title="m.name"
              :subtitle="[m.member_since ? `since ${shortDate(m.member_since)}` : null, m.card_printed_at ? `printed ${shortDate(m.card_printed_at.slice(0, 10))}` : 'to print'].filter(Boolean).join(' · ')"
              :class="skipped.has(m.id) && 'opacity-55'"
            >
              <template #leading>
                <span class="w-10 shrink-0 font-mono text-[12px] font-medium text-data-ink">{{ m.member_code }}</span>
              </template>
              <template #trailing>
                <USwitch
                  :model-value="!skipped.has(m.id)"
                  size="sm"
                  :aria-label="`Print ${m.name}'s card`"
                  @update:model-value="(on: boolean) => toggle(m.id, on)"
                />
              </template>
            </ListRow>
          </div>
        </ListSection>

        <ListSection
          v-if="can('member') && cards.length"
          :footer="markedNow ? 'Marked: they left “to print” in Members.' : 'After printing, mark them so they leave “to print”.'"
        >
          <ListRow
            title="Print"
            subtitle="A4, no margins, colour on, scale 100 %"
            icon="i-lucide-printer"
            tint
            @click="print"
          />
          <ListRow
            :title="unprintedShown ? `Mark ${unprintedShown} as Printed` : 'All marked printed'"
            icon="i-lucide-check-check"
            :tint="!!unprintedShown"
            :disabled="!unprintedShown || marking"
            @click="markPrinted"
          />
        </ListSection>
      </div>
    </div>

    <!-- What the printer gets: the sheets at their true size, alone on the page -->
    <Teleport to="body">
      <div
        class="s3t-cards-print"
        aria-hidden="true"
      >
        <MembersCardSheet
          v-for="(sheet, index) in sheets"
          :key="index"
          :members="sheet"
          :studio="studioName"
        />
      </div>
    </Teleport>
  </AppPage>
</template>

<style>
/* Not scoped: printing this page prints only the card sheets, A4, no margins */
.s3t-cards-print {
  display: none;
}

@page s3t-cards {
  size: A4 portrait;
  margin: 0;
}

@media print {
  body:has(> .s3t-cards-print) > :not(.s3t-cards-print) {
    display: none !important;
  }

  body:has(> .s3t-cards-print) {
    margin: 0;
    background: #fff !important;
  }

  .s3t-cards-print {
    display: block;
  }
}
</style>
