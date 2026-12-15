<script setup lang="ts" generic="T">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { DtBand, DtColumn, DtGroup, DtSort, DtTab, DtTotal } from '~/utils/dataTable'

/**
 * The sheet (docs/style.md → The sheet): one white card per list, ported
 * from the Lypta Clean kit (vue/DataTable.vue). The look lives in
 * assets/css/table.css (`dt-*`).
 *
 * From top to bottom:
 *   #search / #actions   the top row, on the page: search and fields · buttons
 *   #above               anything between, on the page (client pills …)
 *   — the sheet, one white card —
 *   tabs                 underline tabs with counts (v-model:tab); #tabs-end
 *                        on the right of the same row (the list's search)
 *   #tools               segmented switch, filter pills … then on the right
 *                        what the table brings: totals · Group by · Columns · Export
 *   bulk bar             while rows are picked (#bulk for the list's own moves)
 *   the table            sticky header; drag a caption to move the column,
 *                        its right edge to resize it (double-click: back),
 *                        click to sort; checkboxes; the first column stays
 *                        on the left and the buttons on the right while the
 *                        sheet scrolls sideways; group bands (#band)
 *   pages                "1–25 of 61", rows per page, pages — only when
 *                        there is more than one page's worth
 *   #foot                the sheet's last line (`.ax-foot`): where the data
 *                        comes from
 *
 * Cells: the column's `text(row)`, or a slot `#cell-<key>="{ row }"`.
 * On a phone, a `#phone-row="{ row }"` slot draws each row as a two-line
 * list row instead of the grid (no caption row, no Columns; the bands, the
 * tabs, the tools and the pages stay). Without it the grid scrolls sideways.
 * The layout — order, widths, what is on, the grouping, rows per page — is
 * kept per list in this browser (`s3t-table-v1:<storageKey>`).
 */
const props = withDefaults(defineProps<{
  rows: T[]
  columns: DtColumn<T>[]
  rowKey: (row: T) => string
  storageKey: string
  tabs?: DtTab[]
  tabsLabel?: string
  groups?: DtGroup<T>[]
  totals?: DtTotal[]
  selectable?: boolean
  exportName?: string
  loading?: boolean
  pageSizes?: number[]
  defaultSort?: DtSort | null
  /** The grouping before anyone picks one */
  defaultGroup?: string | null
  rowClass?: (row: T) => string | false | undefined
}>(), {
  tabs: () => [],
  tabsLabel: 'Which rows',
  groups: () => [],
  totals: () => [],
  selectable: false,
  exportName: undefined,
  loading: false,
  pageSizes: () => [25, 50, 100],
  defaultSort: null,
  defaultGroup: null,
  rowClass: undefined
})

const tab = defineModel<string>('tab')
const selected = defineModel<string[]>('selected', { default: () => [] })

const emit = defineEmits<{
  open: [row: T, event: MouseEvent | KeyboardEvent]
}>()

const slots = useSlots()

// --- The layout, kept per list --------------------------------------------------

interface Layout {
  /** The movable columns, in the order they were dragged to */
  order: string[]
  /** Switched on (true) or off (false) against the column's default */
  shown: Record<string, boolean>
  widths: Record<string, number>
  group: string | null
  pageSize: number
}

const STORE = `s3t-table-v1:${props.storageKey}`

function blank(): Layout {
  return { order: [], shown: {}, widths: {}, group: props.defaultGroup, pageSize: props.pageSizes[0] ?? 25 }
}

function read(): Layout {
  if (!import.meta.client) return blank()
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Partial<Layout> | null
    return saved ? { ...blank(), ...saved } : blank()
  } catch {
    return blank()
  }
}

const layout = reactive<Layout>(read())

watch(layout, () => {
  try {
    localStorage.setItem(STORE, JSON.stringify(layout))
  } catch {
    // A full or locked storage only costs the layout next time
  }
}, { deep: true })

// --- Columns ----------------------------------------------------------------------

/**
 * The saved order applied to the columns as they are declared now: the
 * places the movable columns hold are refilled in the saved order, so a
 * column added later lands where it was declared and locked ones never move
 */
const ordered = computed(() => {
  const byKey = new Map(props.columns.map(c => [c.key, c]))
  const movable = props.columns.filter(c => !c.locked).map(c => c.key)
  const known = layout.order.filter(key => movable.includes(key))
  const knownSet = new Set(known)
  let next = 0
  const arranged = movable.map(key => (knownSet.has(key) ? known[next++]! : key))
  let index = 0
  return props.columns.map(c => (c.locked ? c : byKey.get(arranged[index++]!)!))
})

function isOn(c: DtColumn<T>): boolean {
  return Boolean(c.locked) || (layout.shown[c.key] ?? !c.off)
}

const shown = computed(() => ordered.value.filter(isOn))

function widthOf(c: DtColumn<T>): number {
  return layout.widths[c.key] ?? c.width
}

const CHECK_W = 40

const sheetStyle = computed(() => {
  const cols = shown.value.map(c => (c.flex ? `minmax(${widthOf(c)}px, 1fr)` : `${widthOf(c)}px`))
  // The sheet is as wide as its columns or the card, whichever is wider — a
  // flex column then takes what is left, never the width of its longest text
  const sum = shown.value.reduce((total, c) => total + widthOf(c), props.selectable ? CHECK_W : 0)
  return {
    '--dt-cols': [props.selectable ? `${CHECK_W}px` : '', ...cols].filter(Boolean).join(' '),
    '--dt-w': `${sum}px`
  }
})

const frozenKey = computed(() => shown.value.find(c => c.freeze)?.key ?? null)
const frozenLeft = computed(() => ({ left: `${props.selectable ? CHECK_W : 0}px` }))

const layoutChanged = computed(() =>
  layout.order.length > 0 || Object.keys(layout.shown).length > 0 || Object.keys(layout.widths).length > 0
)

function setShown(key: string, on: boolean) {
  const column = props.columns.find(c => c.key === key)
  if (!column) return
  const rest = Object.fromEntries(Object.entries(layout.shown).filter(([k]) => k !== key))
  layout.shown = on === !column.off ? rest : { ...rest, [key]: on }
}

function resetColumns() {
  layout.order = []
  layout.shown = {}
  layout.widths = {}
}

const columnsMenu = computed<DropdownMenuItem[][]>(() => [
  [{ type: 'label', label: 'Columns' }],
  ordered.value.filter(c => !c.locked && c.label).map(c => ({
    label: c.label,
    type: 'checkbox' as const,
    checked: isOn(c),
    onUpdateChecked: (on: boolean) => setShown(c.key, on),
    onSelect: (event: Event) => event.preventDefault()
  })),
  [{ label: 'Reset columns', icon: 'i-lucide-rotate-ccw', disabled: !layoutChanged.value, onSelect: resetColumns }]
])

// --- Sort -------------------------------------------------------------------------

const sort = ref<DtSort | null>(props.defaultSort)

function toggleSort(c: DtColumn<T>) {
  if (!c.sort || justMoved) return
  if (sort.value?.key === c.key) {
    sort.value = { key: c.key, dir: sort.value.dir === 'asc' ? 'desc' : 'asc' }
  } else {
    sort.value = { key: c.key, dir: c.first ?? 'asc' }
  }
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

const sorted = computed(() => {
  const by = sort.value ? props.columns.find(c => c.key === sort.value!.key)?.sort : undefined
  if (!by || !sort.value) return props.rows
  const sign = sort.value.dir === 'asc' ? 1 : -1
  return props.rows
    .map((row, index) => ({ row, index, value: by(row) }))
    .sort((a, b) => {
      // Empty cells go last whichever way it sorts
      if (a.value === null || a.value === '') return b.value === null || b.value === '' ? a.index - b.index : 1
      if (b.value === null || b.value === '') return -1
      const diff = typeof a.value === 'number' && typeof b.value === 'number'
        ? a.value - b.value
        : collator.compare(String(a.value), String(b.value))
      return diff * sign || a.index - b.index
    })
    .map(entry => entry.row)
})

// --- Pages ------------------------------------------------------------------------

const page = ref(1)
const pageCount = computed(() => Math.max(1, Math.ceil(sorted.value.length / layout.pageSize)))

watch(pageCount, (count) => {
  if (page.value > count) page.value = count
})
watch(tab, () => {
  page.value = 1
})

const pageRows = computed(() => sorted.value.slice((page.value - 1) * layout.pageSize, page.value * layout.pageSize))

const range = computed(() => {
  const count = sorted.value.length
  if (!count) return '0'
  const first = (page.value - 1) * layout.pageSize + 1
  return `${first}–${Math.min(count, page.value * layout.pageSize)} of ${count}`
})

/** Page numbers with gaps: 1 … 4 5 6 … 12 */
const pageNumbers = computed<(number | null)[]>(() => {
  const count = pageCount.value
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1)
  const near = [page.value - 1, page.value, page.value + 1].filter(n => n > 1 && n < count)
  const list: (number | null)[] = [1]
  if (near[0]! > 2) list.push(null)
  list.push(...near)
  if (near[near.length - 1]! < count - 1) list.push(null)
  list.push(count)
  return list
})

function setPageSize(event: Event) {
  layout.pageSize = Number((event.target as HTMLSelectElement).value) || props.pageSizes[0]!
  page.value = 1
}

// --- Groups -----------------------------------------------------------------------

const activeGroup = computed(() => props.groups.find(g => g.key === layout.group) ?? null)

const bands = computed<DtBand<T>[]>(() => {
  const group = activeGroup.value
  if (!group) return [{ key: '', rows: pageRows.value }]
  const map = new Map<string, T[]>()
  for (const row of pageRows.value) {
    const key = group.by(row)
    const list = map.get(key)
    if (list) list.push(row)
    else map.set(key, [row])
  }
  const list = [...map].map(([key, rows]) => ({ key, rows }))
  if (group.rank) {
    const rank = group.rank
    list.sort((a, b) => {
      const ra = rank(a.key, a.rows)
      const rb = rank(b.key, b.rows)
      return typeof ra === 'number' && typeof rb === 'number' ? ra - rb : collator.compare(String(ra), String(rb))
    })
  }
  return list
})

const groupMenu = computed<DropdownMenuItem[][]>(() => [
  [{ type: 'label', label: 'Group by' }],
  [
    { label: 'No grouping', type: 'checkbox' as const, checked: !activeGroup.value, onSelect: () => { layout.group = null } },
    ...props.groups.map(g => ({
      label: g.label,
      icon: g.icon,
      type: 'checkbox' as const,
      checked: layout.group === g.key,
      onSelect: () => { layout.group = g.key }
    }))
  ]
])

// --- Selection --------------------------------------------------------------------

const selectedSet = computed(() => new Set(selected.value))
const selectedRows = computed(() => props.rows.filter(row => selectedSet.value.has(props.rowKey(row))))

// A row that left the list (another filter, a status move) leaves the selection too
watch(() => props.rows, (rows) => {
  if (!selected.value.length) return
  const present = new Set(rows.map(props.rowKey))
  const kept = selected.value.filter(key => present.has(key))
  if (kept.length !== selected.value.length) selected.value = kept
})

const allOnPage = computed(() => pageRows.value.length > 0 && pageRows.value.every(row => selectedSet.value.has(props.rowKey(row))))
const someOnPage = computed(() => !allOnPage.value && pageRows.value.some(row => selectedSet.value.has(props.rowKey(row))))

function toggleAll() {
  const keys = pageRows.value.map(props.rowKey)
  selected.value = allOnPage.value
    ? selected.value.filter(key => !keys.includes(key))
    : [...new Set([...selected.value, ...keys])]
}

function toggleRow(row: T) {
  const key = props.rowKey(row)
  selected.value = selectedSet.value.has(key) ? selected.value.filter(k => k !== key) : [...selected.value, key]
}

function clearSelection() {
  selected.value = []
}

// --- Export -----------------------------------------------------------------------

function cellText(c: DtColumn<T>, row: T): string {
  return c.text?.(row) ?? ''
}

function csvText(c: DtColumn<T>, row: T): string {
  return (c.csv ?? c.text)?.(row) ?? ''
}

function exportCsv(rows: T[]) {
  const cols = shown.value.filter(c => c.label)
  const quote = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)
  const lines = [cols.map(c => quote(c.label)), ...rows.map(row => cols.map(c => quote(csvText(c, row))))]
  // The BOM makes Excel read č, ć, š, ž, đ right
  const blob = new Blob([`\uFEFF${lines.map(line => line.join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${props.exportName ?? props.storageKey}-${new Date().toLocaleDateString('sv')}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

// --- Moving and resizing columns ----------------------------------------------------

const head = useTemplateRef<HTMLElement>('head')
const dragKey = ref<string | null>(null)
const dropHint = ref<{ key: string, side: 'before' | 'after' } | null>(null)
const resizing = ref<string | null>(null)
/** A drag ends in a click on the caption — that click must not sort */
let justMoved = false

function onHeadDown(event: PointerEvent, c: DtColumn<T>) {
  if (c.locked || event.button !== 0 || (event.target as HTMLElement).closest('[data-resize], button, input')) return
  const startX = event.clientX
  let moving = false

  const move = (e: PointerEvent) => {
    if (!moving && Math.abs(e.clientX - startX) < 5) return
    moving = true
    dragKey.value = c.key
    const cells = [...(head.value?.querySelectorAll<HTMLElement>('[data-col-move]') ?? [])]
    const over = cells.find((cell) => {
      const box = cell.getBoundingClientRect()
      return e.clientX >= box.left && e.clientX <= box.right
    })
    const key = over?.dataset.col
    if (!over || !key || key === c.key) {
      dropHint.value = null
      return
    }
    const box = over.getBoundingClientRect()
    dropHint.value = { key, side: e.clientX < box.left + box.width / 2 ? 'before' : 'after' }
  }

  const up = () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    if (moving && dropHint.value) {
      const keys = ordered.value.filter(col => !col.locked).map(col => col.key).filter(key => key !== c.key)
      const at = keys.indexOf(dropHint.value.key) + (dropHint.value.side === 'after' ? 1 : 0)
      keys.splice(at, 0, c.key)
      layout.order = keys
    }
    if (moving) {
      justMoved = true
      setTimeout(() => {
        justMoved = false
      }, 0)
    }
    dragKey.value = null
    dropHint.value = null
  }

  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}

function onResizeDown(event: PointerEvent, c: DtColumn<T>) {
  event.preventDefault()
  event.stopPropagation()
  const startX = event.clientX
  const startW = widthOf(c)
  resizing.value = c.key

  const move = (e: PointerEvent) => {
    layout.widths = { ...layout.widths, [c.key]: Math.max(c.min ?? 60, Math.round(startW + e.clientX - startX)) }
  }
  const up = () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    resizing.value = null
    justMoved = true
    setTimeout(() => {
      justMoved = false
    }, 0)
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}

function resetWidth(c: DtColumn<T>) {
  layout.widths = Object.fromEntries(Object.entries(layout.widths).filter(([key]) => key !== c.key))
}

// --- Rows ---------------------------------------------------------------------------

/** The sheet scrolled sideways: the frozen columns draw their edge */
const scrolledX = ref(false)

function onScroll(event: Event) {
  scrolledX.value = (event.target as HTMLElement).scrollLeft > 0
}

/** A click on a row opens it — unless it landed on one of the row's own controls */
function onRowClick(row: T, event: MouseEvent) {
  const target = event.target as HTMLElement
  if (target.closest('button:not([data-open]), a, input, select, textarea, [role="menuitem"], [data-no-open]')) return
  emit('open', row, event)
}

/** The rows rise in once, when the sheet first fills — not on every filter */
const risen = ref(false)
watch(() => props.rows.length, (count) => {
  if (count && !risen.value) {
    setTimeout(() => {
      risen.value = true
    }, 700)
  }
}, { immediate: true })

function riseDelay(index: number) {
  return risen.value ? undefined : { animationDelay: `${Math.min(index, 14) * 22}ms` }
}

const hasCell = (key: string) => Boolean(slots[`cell-${key}`])

/** A phone with a list-row slot: rows as two-line list rows, not the grid */
const phone = usePhone()
const listMode = computed(() => phone.value && Boolean(slots['phone-row']))
const showPages = computed(() => sorted.value.length > Math.min(...props.pageSizes))
</script>

<template>
  <div class="dt">
    <!-- The top row, on the page -->
    <div
      v-if="$slots.search || $slots.actions"
      class="dt-top"
    >
      <div class="dt-top__search">
        <slot name="search" />
      </div>
      <div
        v-if="$slots.actions"
        class="dt-top__actions"
      >
        <slot name="actions" />
      </div>
    </div>

    <slot name="above" />

    <div class="dt-card">
      <!-- Underline tabs: a filter, so a radio group -->
      <div
        v-if="tabs.length || $slots['tabs-end']"
        class="dt-tabs"
      >
        <div
          class="dt-tabs__list"
          role="radiogroup"
          :aria-label="tabsLabel"
        >
          <template
            v-for="item in tabs"
            :key="item.key"
          >
            <span
              v-if="item.sep"
              class="dt-tab-sep"
              aria-hidden="true"
            />
            <button
              type="button"
              role="radio"
              :aria-checked="tab === item.key"
              class="dt-tab"
              :class="tab === item.key && 'dt-tab--active'"
              @click="tab = item.key"
            >
              <span
                v-if="item.dot"
                class="ax-dot"
                :style="{ '--tone': item.dot }"
                aria-hidden="true"
              />
              {{ item.label }}
              <span
                v-if="item.n !== null && item.n !== undefined"
                class="dt-tab__n"
              >{{ item.n }}</span>
            </button>
          </template>
        </div>
        <div
          v-if="$slots['tabs-end']"
          class="dt-tabs__end"
        >
          <slot name="tabs-end" />
        </div>
      </div>

      <!-- Tools: the list's own on the left, the table's on the right -->
      <div
        v-if="$slots.tools || totals.length || groups.length || exportName || !listMode"
        class="dt-tools"
      >
        <slot name="tools" />
        <span class="dt-tools__spacer" />

        <div
          v-if="totals.length"
          class="dt-totals"
        >
          <span
            v-for="(item, index) in totals"
            :key="index"
            class="dt-totals__item"
            :class="item.strong && 'dt-totals__item--strong'"
            :title="item.title"
          >
            <UIcon
              v-if="item.icon"
              :name="item.icon"
              class="dt-ic"
            />{{ item.value }}
          </span>
        </div>

        <UDropdownMenu
          v-if="groups.length"
          :items="groupMenu"
          :content="{ align: 'end', sideOffset: 6 }"
          :ui="{ content: 'min-w-44', item: 'text-[13px]' }"
        >
          <button
            type="button"
            class="dt-pill"
            :class="activeGroup && 'dt-pill--on'"
          >
            <UIcon
              :name="activeGroup?.icon ?? 'i-lucide-list-tree'"
              class="dt-ic"
            />
            {{ activeGroup ? `By ${activeGroup.label.toLowerCase()}` : 'Group by' }}
          </button>
        </UDropdownMenu>

        <UDropdownMenu
          v-if="!listMode"
          :items="columnsMenu"
          :content="{ align: 'end', sideOffset: 6 }"
          :ui="{ content: 'min-w-48', item: 'text-[13px]' }"
        >
          <button
            type="button"
            class="dt-pill"
            :class="layoutChanged && 'dt-pill--on'"
          >
            <UIcon
              name="i-lucide-columns-3"
              class="dt-ic"
            />
            Columns
          </button>
        </UDropdownMenu>

        <UTooltip
          v-if="exportName"
          text="Export — the rows as a table (CSV, opens in Excel)"
        >
          <button
            type="button"
            class="dt-pill dt-pill--icon"
            :disabled="!sorted.length"
            aria-label="Export"
            @click="exportCsv(sorted)"
          >
            <UIcon
              name="i-lucide-download"
              class="dt-ic"
            />
          </button>
        </UTooltip>
      </div>

      <!-- Picked rows -->
      <div
        v-if="selectable && selected.length"
        class="dt-bulk"
        role="region"
        aria-label="Selected rows"
      >
        <span class="dt-bulk__n">Selected: {{ selected.length }}</span>
        <slot
          name="bulk"
          :rows="selectedRows"
          :clear="clearSelection"
        />
        <button
          v-if="exportName"
          type="button"
          class="dt-bulk-btn"
          @click="exportCsv(selectedRows)"
        >
          <UIcon
            name="i-lucide-download"
            class="dt-ic"
          />
          Export selected
        </button>
        <span class="dt-bulk__spacer" />
        <button
          type="button"
          class="dt-bulk-btn dt-bulk-btn--quiet"
          @click="clearSelection"
        >
          <UIcon
            name="i-lucide-x"
            class="dt-ic"
          />
          Clear selection
        </button>
      </div>

      <!-- The table -->
      <div
        v-if="loading || pageRows.length"
        class="dt-scroll"
        :class="[scrolledX && 'dt-scroll--x', listMode && 'dt-scroll--list']"
        @scroll.passive="onScroll"
      >
        <div
          class="dt-sheet"
          :class="resizing && 'dt-sheet--resizing'"
          :style="sheetStyle"
          role="table"
          :aria-rowcount="sorted.length"
        >
          <div
            v-show="!listMode"
            ref="head"
            class="dt-head"
            role="row"
          >
            <div
              v-if="selectable"
              class="dt-h dt-h--check dt-h--freeze"
              :class="!frozenKey && 'dt-h--freeze-edge'"
              style="left: 0"
              role="columnheader"
            >
              <input
                v-if="!loading"
                type="checkbox"
                class="dt-check"
                :checked="allOnPage"
                :indeterminate="someOnPage"
                aria-label="Select all on this page"
                title="Select all on this page"
                @change="toggleAll"
              >
            </div>
            <div
              v-for="c in shown"
              :key="c.key"
              :data-col="c.key"
              :data-col-move="c.locked ? undefined : ''"
              class="dt-h"
              :class="[
                c.align === 'right' && 'dt-h--num',
                !c.locked && 'dt-h--movable',
                c.sort && 'dt-h--sort',
                sort?.key === c.key && 'dt-h--sorted',
                dragKey === c.key && 'dt-h--dragging',
                dropHint?.key === c.key && `dt-h--drop-${dropHint.side}`,
                c.key === frozenKey && 'dt-h--freeze dt-h--freeze-edge',
                c.end && 'dt-h--end'
              ]"
              :style="c.key === frozenKey ? frozenLeft : undefined"
              role="columnheader"
              :aria-sort="sort?.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined"
              :tabindex="c.sort ? 0 : undefined"
              :title="c.hint ?? (c.sort ? `Sort by ${c.label.toLowerCase()}` : undefined)"
              @pointerdown="onHeadDown($event, c)"
              @click="toggleSort(c)"
              @keydown.enter.prevent="toggleSort(c)"
            >
              <UIcon
                v-if="!c.locked"
                name="i-lucide-grip-vertical"
                class="dt-h__grip"
                aria-hidden="true"
              />
              <span class="dt-h__label">{{ c.label }}</span>
              <UIcon
                v-if="c.sort"
                :name="sort?.key === c.key ? (sort.dir === 'asc' ? 'i-lucide-arrow-up' : 'i-lucide-arrow-down') : 'i-lucide-arrow-up-down'"
                class="dt-h__sort"
                :class="sort?.key !== c.key && 'dt-h__sort--idle'"
                aria-hidden="true"
              />
              <span
                v-if="!c.end"
                data-resize
                class="dt-h__resize"
                :class="resizing === c.key && 'dt-h__resize--on'"
                title="Drag to resize · double-click: back"
                @pointerdown="onResizeDown($event, c)"
                @dblclick.stop="resetWidth(c)"
              />
            </div>
          </div>

          <!-- First load: the shape of the rows -->
          <div
            v-if="loading && !pageRows.length"
            class="dt-body"
            aria-busy="true"
          >
            <div
              v-for="n in 7"
              :key="n"
              class="dt-row dt-row--skeleton"
            >
              <div
                v-if="selectable"
                class="dt-c"
              />
              <div
                v-for="(c, index) in shown"
                :key="c.key"
                class="dt-c"
              >
                <span
                  v-if="c.label"
                  class="dt-sk"
                  :style="{ width: index === 0 ? `${50 + (n * 13) % 35}%` : '60%' }"
                />
              </div>
            </div>
          </div>

          <div
            v-else
            class="dt-body"
          >
            <template
              v-for="band in bands"
              :key="band.key"
            >
              <div
                v-if="activeGroup"
                class="dt-band"
                role="row"
              >
                <div class="dt-band__in">
                  <!-- A custom band draws its own count (dt-band__n) where it reads best -->
                  <slot
                    name="band"
                    :group="activeGroup.key"
                    :band="band"
                  >
                    <span class="dt-band__title">{{ band.key }}</span>
                    <span class="dt-band__n">{{ band.rows.length }}</span>
                  </slot>
                </div>
              </div>
              <div
                v-for="(row, index) in band.rows"
                :key="rowKey(row)"
                class="dt-row group"
                :class="[
                  listMode && 'dt-row--list',
                  selectable && selectedSet.has(rowKey(row)) && 'dt-row--selected',
                  !risen && 'dt-row--animate',
                  activeGroup && 'dt-row--grouped',
                  rowClass?.(row)
                ]"
                :style="riseDelay(index)"
                role="row"
                tabindex="0"
                @click="onRowClick(row, $event)"
                @keydown.enter.self="emit('open', row, $event)"
              >
                <div
                  v-if="listMode"
                  class="dt-c dt-c--list"
                  role="cell"
                >
                  <slot
                    name="phone-row"
                    :row="row"
                  />
                </div>
                <div
                  v-if="selectable && !listMode"
                  class="dt-c dt-c--check dt-c--freeze"
                  :class="!frozenKey && 'dt-c--freeze-edge'"
                  style="left: 0"
                  role="cell"
                >
                  <input
                    type="checkbox"
                    class="dt-check"
                    :checked="selectedSet.has(rowKey(row))"
                    :aria-label="`Select row ${index + 1}`"
                    @change="toggleRow(row)"
                  >
                </div>
                <div
                  v-for="c in (listMode ? [] : shown)"
                  :key="c.key"
                  class="dt-c"
                  :class="[
                    c.align === 'right' && 'dt-c--num',
                    c.key === frozenKey && 'dt-c--freeze dt-c--freeze-edge',
                    c.end && 'dt-c--end'
                  ]"
                  :style="c.key === frozenKey ? frozenLeft : undefined"
                  role="cell"
                >
                  <slot
                    v-if="hasCell(c.key)"
                    :name="`cell-${c.key}`"
                    :row="row"
                  />
                  <span
                    v-else-if="cellText(c, row)"
                    class="dt-c__text"
                  >{{ cellText(c, row) }}</span>
                  <span
                    v-else
                    class="dt-c__none"
                  >—</span>
                </div>
              </div>
            </template>
          </div>
        </div>
      </div>

      <!-- Nothing to show -->
      <div
        v-else
        class="dt-empty"
      >
        <slot name="empty">
          <p class="dt-empty__title">
            Nothing here
          </p>
        </slot>
      </div>

      <!-- Pages: outside the scroller, so they never slide sideways -->
      <div
        v-if="showPages"
        class="dt-pag"
      >
        <span class="dt-pag__range">{{ range }}</span>
        <label class="dt-pag__size">
          <span class="sr-only">Rows per page</span>
          <select
            :value="layout.pageSize"
            class="dt-pag__select"
            @change="setPageSize"
          >
            <option
              v-for="size in pageSizes"
              :key="size"
              :value="size"
            >{{ size }} per page</option>
          </select>
          <UIcon
            name="i-lucide-chevrons-up-down"
            class="dt-ic dt-pag__chev"
            aria-hidden="true"
          />
        </label>
        <span class="dt-tools__spacer" />
        <button
          type="button"
          class="dt-pag__btn"
          :disabled="page <= 1"
          aria-label="Previous page"
          @click="page -= 1"
        >
          <UIcon
            name="i-lucide-chevron-left"
            class="dt-ic"
          />
        </button>
        <template
          v-for="(n, index) in pageNumbers"
          :key="index"
        >
          <span
            v-if="n === null"
            class="dt-pag__gap"
          >…</span>
          <button
            v-else
            type="button"
            class="dt-pag__num"
            :class="n === page && 'dt-pag__num--on'"
            :aria-current="n === page ? 'page' : undefined"
            @click="page = n"
          >
            {{ n }}
          </button>
        </template>
        <button
          type="button"
          class="dt-pag__btn"
          :disabled="page >= pageCount"
          aria-label="Next page"
          @click="page += 1"
        >
          <UIcon
            name="i-lucide-chevron-right"
            class="dt-ic"
          />
        </button>
      </div>

      <div
        v-if="$slots.foot"
        class="ax-foot"
      >
        <slot name="foot" />
      </div>
    </div>
  </div>
</template>
