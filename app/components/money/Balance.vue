<script setup lang="ts">
import type { AccountMonth, Balance } from '~/composables/useMoney'

/**
 * What there is right now, first on the Money page: cash (the jar and the
 * wallets), bank and the total, a row per currency; then each account with
 * its balance and the month's money in and out. "Count the Jar" sits under
 * the cash. Every book counts here — a balance is physical.
 */
const props = defineProps<{
  balance: Balance | null
  /** The month on screen: each account's + / − */
  accounts?: AccountMonth[]
  loading?: boolean
  /** The account the ledger is filtered to */
  active?: string | null
  canCount?: boolean
}>()

const emit = defineEmits<{ account: [string], count: [] }>()

const totals = computed(() => {
  const all = props.balance?.totals ?? []
  const some = all.filter(t => t.total || t.cash || t.bank)
  return some.length ? some : all.slice(0, 1)
})

const rows = computed(() => (props.balance?.accounts ?? []).filter(a => !a.archived || a.balance))

/** "+25,000 · −2,500 this month" */
function movement(accountId: string, currency: string) {
  const month = props.accounts?.find(a => a.account_id === accountId && a.currency === currency)
  if (!month) {
    return undefined
  }
  const moved = month.transfers_in - month.transfers_out + month.other_books
  const parts = [
    month.income ? `+${formatNumber(month.income)}` : null,
    // Income is already net of refunds
    month.expense ? `−${formatNumber(month.expense)}` : null,
    moved ? `moved ${formatSigned(moved)}` : null,
    month.adjustments ? `counted ${formatSigned(month.adjustments)}` : null
  ].filter(Boolean)
  return parts.length ? `${parts.join(' · ')} this month` : 'Nothing this month'
}

function lastCount(accountId: string) {
  const count = props.balance?.accounts.find(a => a.account_id === accountId && a.last_count)?.last_count
  if (!count) {
    return 'Not counted yet'
  }
  return `Counted ${shortDate(count.date)}${count.difference ? ` · ${formatSigned(count.difference)} off` : ' · matched'}`
}

const jar = computed(() => rows.value.find(a => a.kind === 'cash' && !a.archived) ?? null)
</script>

<template>
  <ListSection
    header="Balance"
    divided
    :footer="balance ? `Now — every book, every account.` : undefined"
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
        No accounts yet.
      </p>
    </div>
    <div
      v-for="t in totals"
      :key="t.currency"
      class="grid grid-cols-3 gap-2 px-4 py-3"
    >
      <div class="min-w-0">
        <p class="text-footnote text-muted">
          Cash
        </p>
        <p class="truncate text-callout font-semibold tabular-nums text-highlighted sm:text-headline">
          {{ formatNumber(t.cash) }}
        </p>
      </div>
      <div class="min-w-0">
        <p class="text-footnote text-muted">
          Bank
        </p>
        <p class="truncate text-callout font-semibold tabular-nums text-highlighted sm:text-headline">
          {{ formatNumber(t.bank + t.other) }}
        </p>
      </div>
      <div class="min-w-0">
        <p class="text-footnote text-muted">
          Total
        </p>
        <p
          class="truncate text-callout font-semibold tabular-nums sm:text-headline"
          :class="t.total < 0 ? 'text-money-out' : 'text-highlighted'"
        >
          {{ formatNumber(t.total) }} <span class="text-caption-1 font-normal text-muted">{{ t.currency }}</span>
        </p>
      </div>
    </div>

    <ListRow
      v-for="row in rows"
      :key="`${row.account_id}-${row.currency}`"
      :title="row.name"
      :subtitle="movement(row.account_id, row.currency)"
      :icon="accountIcon(row.kind)"
      :icon-color="row.archived ? 'gray' : ACCOUNT_TILE[row.kind]"
      :selected="active === row.account_id"
      numeric
      @click="emit('account', row.account_id)"
    >
      <template #value>
        <span
          class="font-medium"
          :class="row.balance < 0 ? 'text-money-out' : 'text-highlighted'"
        >{{ formatMoney(row.balance, row.currency) }}</span>
      </template>
    </ListRow>

    <ListRow
      v-if="canCount && jar"
      title="Count the Jar"
      :subtitle="lastCount(jar.account_id)"
      icon="i-lucide-hand-coins"
      tint
      @click="emit('count')"
    />
  </ListSection>
</template>
