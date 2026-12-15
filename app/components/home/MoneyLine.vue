<script setup lang="ts">
import type { Balance } from '~/composables/useMoney'

/**
 * Money on Today: one line, not four tiles (docs/ux-milica.md §1). The
 * total in the lead currency, the month's + / − beside it; "By account"
 * opens the split in place (a tap on a phone, a click on a desk — nothing
 * hover-only), each account a link to its lines. "Money" goes to the page.
 */
const props = defineProps<{
  balance: Balance | null
}>()

const open = ref(false)

/** RSD when the book has any, else the first currency */
const lead = computed(() => {
  const totals = props.balance?.totals ?? []
  return totals.find(t => t.currency === 'RSD') ?? totals[0] ?? null
})

/** The accounts in the lead currency that hold or moved something */
const accounts = computed(() => (props.balance?.accounts ?? [])
  .filter(a => a.currency === lead.value?.currency && (!a.archived || a.balance !== 0)))

/** Other currencies, said once: "Also 10 EUR" */
const others = computed(() => (props.balance?.totals ?? [])
  .filter(t => t.currency !== lead.value?.currency && t.total !== 0)
  .map(t => formatMoney(t.total, t.currency)))
</script>

<template>
  <section
    v-if="lead"
    class="app-card overflow-hidden"
    aria-label="Money"
  >
    <div class="flex min-h-10 items-center gap-2 px-4 pt-3 sm:px-5">
      <h2 class="flex-1 text-[13px] font-semibold text-ink">
        Money
      </h2>
      <NuxtLink
        to="/money"
        class="ax-link inline-flex min-h-8 items-center gap-1 text-[12px] pointer-coarse:min-h-11"
      >
        Open Money
        <UIcon
          name="i-lucide-arrow-right"
          class="size-3.5"
        />
      </NuxtLink>
    </div>
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pb-3 sm:px-5">
      <NuxtLink
        to="/money"
        class="font-mono text-[24px] leading-8 font-semibold tracking-[-0.03em] text-ink tabular-nums outline-none focus-visible:underline"
        :aria-label="`${formatMoney(lead.total, lead.currency)} in total`"
      >
        {{ formatNumber(lead.total) }}<span class="ms-1 text-[12px] font-medium tracking-normal text-ink-3">{{ lead.currency }}</span>
      </NuxtLink>
      <span
        v-if="lead.month_change"
        class="text-[13px] text-ink-3"
      >
        <span
          class="font-mono font-medium"
          :class="lead.month_change > 0 ? 'text-money-in' : 'text-money-out'"
        >{{ formatSigned(lead.month_change) }}</span> this month
      </span>
      <button
        v-if="accounts.length > 1"
        type="button"
        class="ax-clear ms-auto -me-2 pointer-coarse:h-11"
        :aria-expanded="open"
        aria-controls="home-money-split"
        @click="open = !open"
      >
        By account
        <UIcon
          name="i-lucide-chevron-down"
          class="size-3.5 transition-transform duration-200 motion-reduce:transition-none"
          :class="open && 'rotate-180'"
        />
      </button>
    </div>

    <div
      id="home-money-split"
      class="grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none"
      :class="open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
      :inert="!open || undefined"
    >
      <div class="min-h-0 overflow-hidden">
        <div class="border-t border-line">
          <ListRow
            v-for="account in accounts"
            :key="account.account_id"
            :title="account.name"
            :to="`/money?account=${account.account_id}`"
            :chevron="false"
            numeric
          >
            <template #value>
              <span
                class="font-mono"
                :class="account.balance < 0 ? 'text-money-out' : 'text-ink'"
              >{{ formatNumber(account.balance) }}</span>
              <span class="ms-1 text-[11px] text-ink-3">{{ account.currency }}</span>
            </template>
          </ListRow>
          <p
            v-if="others.length"
            class="border-t border-line px-4 py-2.5 text-[12px] text-ink-3 sm:px-5"
          >
            Also {{ others.join(' · ') }}
          </p>
        </div>
      </div>
    </div>
  </section>
</template>
