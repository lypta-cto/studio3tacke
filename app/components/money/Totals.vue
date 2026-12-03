<script setup lang="ts">
import type { MonthSummary } from '~/composables/useMoney'

/**
 * The month at a glance, at the top of the page: what came in, went out and
 * what is left over, a row per currency; each account from where the month
 * opened to where it closes; and what is owed an invoice.
 */
const props = defineProps<{
  summary: MonthSummary | null
  loading?: boolean
  /** The account the ledger is filtered to: its row carries a checkmark */
  active?: string | null
}>()

const emit = defineEmits<{ account: [string] }>()

// A currency only carried over (euros sitting in the jar) has no row of its own
const totals = computed(() => {
  const all = props.summary?.totals ?? []
  const moved = all.filter(t => t.income || t.expense)
  return moved.length ? moved : all.slice(0, 1)
})
const toInvoice = computed(() => props.summary?.to_invoice ?? [])

const ACCOUNT_TILE = { cash: 'green', bank: 'blue', other: 'orange' } as const
</script>

<template>
  <div class="grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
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

    <!-- Each account, where the month opened → where it closes -->
    <ListSection
      v-if="summary?.accounts.length"
      header="Accounts"
      footer="Tap an account to see only its lines."
    >
      <ListRow
        v-for="row in summary.accounts"
        :key="`${row.account_id}-${row.currency}`"
        :title="row.name"
        :subtitle="`From ${formatMoney(row.opening, row.currency)}`"
        :icon="accountIcon(row.kind)"
        :icon-color="row.archived ? 'gray' : ACCOUNT_TILE[row.kind]"
        :selected="active === row.account_id"
        numeric
        @click="emit('account', row.account_id)"
      >
        <template #value>
          <span
            class="font-medium"
            :class="row.closing < 0 ? 'text-money-out' : 'text-highlighted'"
          >{{ formatMoney(row.closing, row.currency) }}</span>
        </template>
      </ListRow>
    </ListSection>
  </div>
</template>
