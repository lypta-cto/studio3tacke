<script setup lang="ts">
import type { MonthSummary } from '~/composables/useMoney'

/**
 * The month at a glance: what came in (net of refunds), went out and what
 * is left over, a row per currency; under it the refunds given back, the
 * jar-count differences (kept apart: not real income or expense — the API
 * leaves them out of In, Out and Net), the result before payouts to the
 * team, and what is owed an invoice.
 */
const props = defineProps<{
  summary: MonthSummary | null
  loading?: boolean
}>()

// A currency only carried over (euros sitting in the jar) has no row of its own
const totals = computed(() => {
  const all = props.summary?.totals ?? []
  const moved = all.filter(t => t.income || t.expense || t.refunds || t.adjustments)
  return moved.length ? moved : all.slice(0, 1)
})
const toInvoice = computed(() => props.summary?.to_invoice ?? [])

/** The lines under the strip, when they say something */
const notes = computed(() => totals.value.flatMap((t) => {
  const lines: { icon: string, text: string, tone: string }[] = []
  if (t.refunds) {
    lines.push({ icon: 'i-lucide-undo-2', text: `Refunds given back: ${formatMoney(t.refunds, t.currency)} (already out of In)`, tone: 'text-muted' })
  }
  // Count lines live in the studio's book; the radnja's month shows them only as balance movement
  if (t.adjustments && props.summary?.book !== 'radnja') {
    lines.push({ icon: 'i-lucide-hand-coins', text: `Count differences: ${formatSigned(t.adjustments, t.currency)} (not in In or Out)`, tone: 'text-muted' })
  }
  if (t.payouts && t.net_before_payouts !== undefined && t.net_before_payouts !== null) {
    lines.push({ icon: 'i-lucide-users', text: `Before payouts to the team (${formatMoney(t.payouts, t.currency)}): ${formatSigned(t.net_before_payouts, t.currency)}`, tone: 'text-muted' })
  }
  return lines
}))
</script>

<template>
  <div>
    <!-- In / out / net, a row per currency -->
    <ListSection
      header="This Month"
      divided
    >
      <div
        v-if="!totals.length"
        class="px-4 py-3.5"
      >
        <USkeleton
          v-if="loading"
          class="h-8 w-2/3"
        />
        <p
          v-else
          class="text-subhead text-muted"
        >
          Nothing this month yet.
        </p>
      </div>
      <div
        v-for="total in totals"
        :key="total.currency"
        class="grid grid-cols-3 gap-2 px-4 py-3"
      >
        <div class="min-w-0">
          <p class="text-footnote text-muted">
            In
          </p>
          <p class="truncate text-callout font-semibold tabular-nums text-money-in sm:text-headline">
            {{ formatNumber(total.income) }} <span class="text-caption-1 font-normal text-muted">{{ total.currency }}</span>
          </p>
        </div>
        <div class="min-w-0">
          <p class="text-footnote text-muted">
            Out
          </p>
          <p class="truncate text-callout font-semibold tabular-nums text-money-out sm:text-headline">
            {{ formatNumber(total.expense) }} <span class="text-caption-1 font-normal text-muted">{{ total.currency }}</span>
          </p>
        </div>
        <div class="min-w-0">
          <p class="text-footnote text-muted">
            Net
          </p>
          <p
            class="truncate text-callout font-semibold tabular-nums sm:text-headline"
            :class="total.net < 0 ? 'text-money-out' : 'text-highlighted'"
          >
            {{ formatSigned(total.net) }} <span class="text-caption-1 font-normal text-muted">{{ total.currency }}</span>
          </p>
        </div>
      </div>
      <div
        v-for="note in notes"
        :key="note.text"
        class="flex items-center gap-2 px-4 py-2.5 text-footnote"
        :class="note.tone"
      >
        <UIcon
          :name="note.icon"
          class="size-4 shrink-0"
        />
        <span>{{ note.text }}</span>
      </div>
      <div
        v-if="toInvoice.length"
        class="flex items-center gap-2 px-4 py-2.5 text-footnote text-warning"
      >
        <UIcon
          name="i-lucide-receipt-text"
          class="size-4 shrink-0"
        />
        <span>
          To invoice:
          {{ toInvoice.map(t => `${formatMoney(t.amount, t.currency)} (${t.count} ${t.count === 1 ? 'line' : 'lines'})`).join(' · ') }}
        </span>
      </div>
    </ListSection>
  </div>
</template>
