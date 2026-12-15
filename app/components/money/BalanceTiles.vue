<script setup lang="ts">
import type { AccountBalance, Balance, BalanceTotals } from '~/composables/useMoney'

/**
 * The balance as KPI tiles (v2-spec §1, "how much is on my card at any
 * moment"), shared by Home and Money: **one tile per account**, in the
 * accounts' sort order (Studio 3 tačke · Milica's card · Cash jar), then the
 * **Total**. Each shows the balance now and, under it, the month's signed
 * +/− (`month_change` from `/money/balance`: every book, transfers and count
 * differences included).
 *
 * One currency leads (RSD when there is any): an account's other currencies
 * (a few EUR in the jar) and the other totals go on one quiet line under the
 * tiles, so three accounts stay four tiles.
 *
 * - `to` (Home): a tile links to Money filtered to its account; Total to Money.
 * - `filter` (Money): a tile toggles the ledger's account filter (`active`
 *   rings it); Total clears it.
 */
const props = withDefaults(defineProps<{
  balance: Balance | null
  /** The month `month_change` covers (YYYY-MM) — for the words under the figure */
  month?: string
  /** Tiles filter in place (Money) instead of linking (Home) */
  filter?: boolean
  /** The account the ledger is filtered to */
  active?: string | null
}>(), {
  month: undefined,
  filter: false,
  active: null
})

const NuxtLink = resolveComponent('NuxtLink')

const emit = defineEmits<{
  account: [id: string | null]
}>()

const shownMonth = computed(() => props.month ?? props.balance?.month ?? thisMonth())
/** "this month", or "in Nov" for a month gone by */
const when = computed(() => (shownMonth.value === thisMonth() ? 'this month' : `in ${monthLabel(shownMonth.value, 'short')}`))

/** The currency that gets tiles: RSD when the book has any, else the first */
const lead = computed(() => {
  const totals = props.balance?.totals ?? []
  return totals.find(t => t.currency === 'RSD')?.currency ?? totals[0]?.currency ?? 'RSD'
})

/** Something to show: a balance or a movement (an archived, empty account drops out) */
const live = (row: AccountBalance) => !row.archived || row.balance !== 0 || (row.month_change ?? 0) !== 0

/** A tile with nothing to say (nothing in it, nothing moved) hides, as long as another account has a tile */
const quiet = (row: AccountBalance) => row.balance === 0 && (row.month_change ?? 0) === 0

/** One row per account: its lead-currency row, else its first */
const tiles = computed(() => {
  const rows = (props.balance?.accounts ?? []).filter(live)
  const seen = new Set<string>()
  const out: AccountBalance[] = []
  for (const row of rows) {
    if (seen.has(row.account_id)) {
      continue
    }
    seen.add(row.account_id)
    out.push(rows.find(r => r.account_id === row.account_id && r.currency === lead.value) ?? row)
  }
  const said = out.filter(row => !quiet(row) || (props.filter && props.active === row.account_id))
  return said.length ? said : out
})

const total = computed<BalanceTotals | null>(() => (props.balance?.totals ?? []).find(t => t.currency === lead.value) ?? null)

/** The rest, said once under the tiles: "Cash jar 10 EUR · Total 10 EUR" */
const extras = computed(() => {
  const picked = new Set(tiles.value.map(t => `${t.account_id}-${t.currency}`))
  const rows = (props.balance?.accounts ?? [])
    .filter(live)
    .filter(r => !picked.has(`${r.account_id}-${r.currency}`) && (r.balance !== 0 || (r.month_change ?? 0) !== 0))
    .map(r => ({ key: `${r.account_id}-${r.currency}`, id: r.account_id as string | null, label: r.name, amount: r.balance, change: r.month_change ?? 0, currency: r.currency }))
  const totals = (props.balance?.totals ?? [])
    .filter(t => t.currency !== lead.value && (t.total !== 0 || (t.month_change ?? 0) !== 0))
    .map(t => ({ key: `total-${t.currency}`, id: null, label: 'Total', amount: t.total, change: t.month_change ?? 0, currency: t.currency }))
  // A single foreign row and its own total say the same thing: keep the account
  return rows.length === 1 && totals.length === 1 && rows[0]!.currency === totals[0]!.currency && rows[0]!.amount === totals[0]!.amount
    ? rows
    : [...rows, ...totals]
})

/** Tiles across on a desk: all of them up to five, then even rows (6 → 3 + 3, 7–8 → 4 + 4) */
const across = computed(() => {
  const n = tiles.value.length + (total.value ? 1 : 0)
  return n <= 5 ? Math.max(2, n) : n === 6 ? 3 : 4
})

function linkOf(id: string | null) {
  return props.filter ? undefined : id ? `/money?account=${id}` : '/money'
}

function pick(id: string | null) {
  emit('account', id && props.active === id ? null : id)
}
</script>

<template>
  <section aria-label="Balance">
    <div
      v-if="!balance"
      class="ax-kpis"
      style="--ax-kpis: 4"
    >
      <KpiTile
        v-for="n in 4"
        :key="n"
        :label="n === 4 ? 'Total' : 'Account'"
        icon="i-lucide-wallet"
        value="—"
        :count="false"
        foot=" "
      />
    </div>

    <template v-else>
      <div
        class="ax-kpis ax-stagger"
        :style="{ '--ax-kpis': across }"
      >
        <KpiTile
          v-for="row in tiles"
          :key="`${row.account_id}-${row.currency}`"
          :label="row.name"
          :icon="accountIcon(row.kind)"
          :color="row.archived ? 'gray' : ACCOUNT_TILE[row.kind]"
          :value="formatMoney(row.balance, row.currency)"
          :negative="row.balance < 0"
          :to="linkOf(row.account_id)"
          :active="filter && active === row.account_id"
          v-on="filter ? { click: () => pick(row.account_id) } : {}"
        >
          <template #foot>
            <MoneyChange
              :value="row.month_change ?? 0"
              :when="when"
            />
          </template>
        </KpiTile>
        <KpiTile
          v-if="total"
          :label="tiles.length > 1 ? 'Total' : `Total · ${total.currency}`"
          icon="i-lucide-sigma"
          color="tint"
          :value="formatMoney(total.total, total.currency)"
          lead
          :negative="total.total < 0"
          :to="linkOf(null)"
          v-on="filter ? { click: () => pick(null) } : {}"
        >
          <template #foot>
            <MoneyChange
              :value="total.month_change ?? 0"
              :when="when"
            />
          </template>
        </KpiTile>
      </div>

      <p
        v-if="extras.length"
        class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[12px] text-ink-3"
      >
        <span>Also</span>
        <component
          :is="filter || !x.id ? 'span' : NuxtLink"
          v-for="x in extras"
          :key="x.key"
          :to="filter || !x.id ? undefined : `/money?account=${x.id}`"
          class="inline-flex items-baseline gap-1.5"
          :class="!filter && x.id && 'hover:text-ink-2'"
        >
          <span>{{ x.label }}</span>
          <span
            class="font-mono font-medium"
            :class="x.amount < 0 ? 'text-money-out' : 'text-ink-2'"
          >{{ formatNumber(x.amount) }}</span>
          <span class="text-[11px]">{{ x.currency }}</span>
          <span
            v-if="x.change"
            class="font-mono"
            :class="x.change > 0 ? 'text-money-in' : 'text-money-out'"
          >{{ formatSigned(x.change) }}</span>
        </component>
      </p>
    </template>
  </section>
</template>
