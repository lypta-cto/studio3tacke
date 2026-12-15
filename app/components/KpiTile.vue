<script setup lang="ts">
import type { IconTileColor } from '~/utils/colors'

/**
 * A KPI tile (Clean's `.ax-kpi`, docs/style.md → KPI tiles): a white tile
 * holding a warm grey well — a small icon tile, the label, the figure (28px,
 * counting up to itself) — and under it a line: how it moved (`trend`, up in
 * green), what is late first in the alert colour (`alert`), then `foot`.
 *
 * Lay them in `<div class="ax-kpis ax-stagger">` (2 across on a phone, 4 on
 * a desk; `style="--ax-kpis: 5"` for five), above the list they sum up.
 *
 *   <KpiTile label="Cash jar" icon="i-lucide-coins" color="green" :value="formatMoney(74000, 'RSD')">
 *     <template #foot><span class="s3t-in">+25,000</span> <span class="s3t-out">−2,500</span> this month</template>
 *   </KpiTile>
 *   <KpiTile label="Below min" icon="i-lucide-users" value="3" alert="2 this week" to="/studio?below=1" />
 *
 * `to` makes it a link; a click listener makes it a button (a filter), and
 * `active` rings it in the data colour while that filter is on. `lead`
 * draws the page's one key number larger; `hideEmpty` drops a tile whose
 * value is 0 or empty ("tiles that have nothing to say hide") — put such
 * tiles in `.ax-kpis--fit` so the row closes up.
 */
const props = withDefaults(defineProps<{
  label: string
  /** Lucide, 14px on the tile */
  icon: string
  /** The icon tile's area colour; without it the tile is white with a hairline */
  color?: IconTileColor
  value: string | number | null | undefined
  /** The line under the tile */
  foot?: string | null
  /** Said first on that line, in the alert colour: what is late, what needs care */
  alert?: string | null
  /** How it moved, in %: up in green, down in grey; null or absent = nothing to compare */
  trend?: number | null
  /** The figure in the money-out red (a negative balance) */
  negative?: boolean
  /** Count the figure up (default); off for a figure that changes as you type */
  count?: boolean
  /** Makes the whole tile a link (it lifts under the pointer) */
  to?: string
  /** A filter tile that is on */
  active?: boolean
  /** The page's one key number: a larger figure */
  lead?: boolean
  /** Hide the tile when it has nothing to say (a 0, an empty value) — lay such tiles in `.ax-kpis--fit` */
  hideEmpty?: boolean
}>(), {
  color: undefined,
  foot: undefined,
  alert: undefined,
  trend: undefined,
  negative: false,
  count: true,
  to: undefined,
  active: false,
  lead: false,
  hideEmpty: false
})

defineSlots<{
  /** Replaces the line under the tile */
  foot?: () => unknown
}>()

const attrs = useAttrs()
const NuxtLink = resolveComponent('NuxtLink')
const tag = computed(() => (props.to ? NuxtLink : attrs.onClick ? 'button' : 'div'))
const footText = computed(() => [props.alert, props.foot].filter(Boolean).join(' · ') || undefined)

/** Nothing to say: no value, or a zero (a dash while loading still shows) */
const empty = computed(() => props.value === null || props.value === undefined || /^\s*0?\s*(?:[A-Z]{3})?\s*$/.test(String(props.value)))

/** "133,100 RSD" → the figure and a quieter unit, so the figure keeps its room on a phone */
const parts = computed(() => {
  const text = props.value === null || props.value === undefined ? '—' : String(props.value)
  const match = /^(.*\d)\s([A-Z]{3})$/.exec(text)
  return match ? { figure: match[1]!, unit: match[2] } : { figure: text, unit: null }
})
</script>

<template>
  <component
    :is="tag"
    v-if="!(hideEmpty && empty && !active)"
    :to="to"
    :type="tag === 'button' ? 'button' : undefined"
    :aria-pressed="tag === 'button' ? active : undefined"
    class="ax-kpi"
    :class="[active && 'ax-kpi--on', lead && 'ax-kpi--lead']"
    :title="footText"
  >
    <span class="ax-kpi__well">
      <span class="ax-kpi__label">
        <span
          class="ax-kpi__icon"
          :class="color && 'ax-kpi__icon--tone'"
          :style="color ? { '--tone': toneVar(color) } : undefined"
        ><UIcon
          :name="icon"
          class="ax-i"
        /></span>
        <span>{{ label }}</span>
      </span>
      <span
        class="ax-kpi__value"
        :class="negative && 'ax-kpi__value--out'"
      >
        <WbNumber
          v-if="count"
          :value="parts.figure"
        />
        <template v-else>{{ parts.figure }}</template>
        <span
          v-if="parts.unit"
          class="ax-kpi__unit"
        >{{ parts.unit }}</span>
      </span>
    </span>
    <span class="ax-kpi__foot">
      <span v-if="$slots.foot"><slot name="foot" /></span>
      <template v-else>
        <span
          v-if="trend !== undefined && trend !== null"
          class="ax-kpi__trend"
          :class="trend >= 0 && 'ax-kpi__trend--up'"
        >
          <UIcon
            :name="trend >= 0 ? 'i-lucide-arrow-up-right' : 'i-lucide-arrow-down-right'"
            class="ax-i ax-i--14"
          />{{ trend >= 0 ? '+' : '−' }}{{ Math.abs(trend) }}%
        </span>
        <span><template v-if="alert"><span class="ax-hot">{{ alert }}</span><template v-if="foot"> · </template></template>{{ foot }}</span>
      </template>
    </span>
  </component>
</template>
