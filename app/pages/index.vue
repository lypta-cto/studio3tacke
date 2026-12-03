<script setup lang="ts">
import type { MoneyAccount, MoneyCategory, MoneyEntry, MonthSummary } from '~/composables/useMoney'
import type { Overview } from '~/composables/useStudio'

/**
 * Home — the studio at a glance, the way she opens it in the morning:
 *
 * 1. the balance: how much is in the jar and in the bank now, and in total
 *    (v1-spec: "the balance is the first thing she wants");
 * 2. this month: in, out, net;
 * 3. this week's sessions still to come, how full they are;
 * 4. the latest money lines.
 *
 * Every number goes somewhere: a row opens the account's lines, the session,
 * the month. Read-only: it uses the same composables as Money and Studio.
 */
const { user } = useAuth()
const money = useMoney()
const studio = useStudio()

const firstName = computed(() => user.value?.full_name?.split(' ')[0] ?? null)
const todayLabel = computed(() => new Date(`${todayIso()}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))

const summary = ref<MonthSummary | null>(null)
const recent = ref<MoneyEntry[]>([])
const accounts = ref<MoneyAccount[]>([])
const categories = ref<MoneyCategory[]>([])
const week = ref<Overview | null>(null)
const loading = ref(true)

const month = thisMonth()
const monday = weekStart(todayIso())

onMounted(async () => {
  // Accounts first, alone: the first visit creates the book's defaults, and
  // a 401 here refreshes the session once before the rest go out
  try {
    accounts.value = await money.accounts()
  } catch {
    // Money is not everyone's: the sections below just stay empty
  }
  await Promise.all([
    money.summary(month).then((value) => {
      summary.value = value
    }).catch(() => null),
    money.entries({ month }).then((list) => {
      recent.value = [...list]
        .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
        .slice(0, 5)
    }).catch(() => null),
    money.categories().then((list) => {
      categories.value = list
    }).catch(() => null),
    studio.overview(monday, addDays(monday, 6)).then((value) => {
      week.value = value
    }).catch(() => null)
  ])
  loading.value = false
})

/** The month's money per currency; a currency that only sat still shows its balance */
const totals = computed(() => summary.value?.totals ?? [])
const flows = computed(() => totals.value.filter(t => t.income || t.expense))

/** Sessions still to come this week (today's included), in order */
const upcoming = computed(() => (week.value?.sessions ?? [])
  .filter(session => dayOfIso(session.starts_at) >= todayIso() && session.status !== 'cancelled')
  .slice(0, 6))

const categoryName = (id: string | null) => categories.value.find(c => c.id === id)?.name ?? null
const accountName = (id: string | null) => accounts.value.find(a => a.id === id)?.name ?? '—'

function lineTitle(entry: MoneyEntry) {
  return entry.counterparty ?? entry.note ?? (entry.kind === 'transfer' ? 'Transfer' : categoryName(entry.category_id) ?? '—')
}

function lineSubtitle(entry: MoneyEntry) {
  const what = entry.kind === 'transfer'
    ? `${accountName(entry.account_id)} → ${accountName(entry.to_account_id)}`
    : categoryName(entry.category_id)
  return [what, relativeDay(entry.date) ?? shortDate(entry.date)].filter(Boolean).join(' · ')
}

const KIND_TILE = { income: 'green', expense: 'red', transfer: 'gray' } as const
const ACCOUNT_TILE = { cash: 'green', bank: 'blue', other: 'orange' } as const
</script>

<template>
  <AppPage
    :title="firstName ? `Hi, ${firstName}` : 'Home'"
    :description="todayLabel"
  >
    <!-- 1. The balance -->
    <ListSection
      header="Balance"
      footer="What each account holds today. Tap one to see its lines."
    >
      <div
        v-if="loading && !summary"
        class="space-y-3 p-4"
      >
        <USkeleton class="h-8 w-1/2" />
        <USkeleton class="h-4 w-1/3" />
      </div>
      <template v-else-if="summary">
        <div class="px-4 pt-4 pb-3 shadow-[inset_0_-0.5px_0_var(--ui-border)]">
          <p class="text-footnote text-muted">
            Total
          </p>
          <p
            v-for="total in totals.length ? totals : [{ currency: 'RSD', closing: 0 }]"
            :key="total.currency"
            class="text-title-1 font-bold tabular-nums"
            :class="total.closing < 0 ? 'text-money-out' : 'text-highlighted'"
          >
            {{ formatMoney(total.closing, total.currency) }}
          </p>
        </div>
        <ListRow
          v-for="row in summary.accounts.filter(a => !a.archived || a.closing)"
          :key="`${row.account_id}-${row.currency}`"
          :title="row.name"
          :icon="accountIcon(row.kind)"
          :icon-color="ACCOUNT_TILE[row.kind]"
          :to="`/money?account=${row.account_id}`"
          numeric
        >
          <template #value>
            <span :class="row.closing < 0 ? 'text-money-out' : 'text-highlighted'">{{ formatMoney(row.closing, row.currency) }}</span>
          </template>
        </ListRow>
      </template>
      <EmptyState
        v-else
        compact
        icon="i-lucide-wallet"
        title="No money book yet"
      >
        <UButton
          to="/money"
          label="Open Money"
          variant="soft"
        />
      </EmptyState>
    </ListSection>

    <!-- 2. This month -->
    <ListSection
      v-if="summary"
      :header="monthLabel(month)"
    >
      <template #actions>
        <ULink
          to="/money"
          class="text-footnote text-primary"
        >
          See All
        </ULink>
      </template>
      <NuxtLink
        v-for="total in flows.length ? flows : totals.slice(0, 1)"
        :key="total.currency"
        to="/money"
        class="s3t-pressable grid grid-cols-3 gap-2 px-4 py-3"
      >
        <span class="min-w-0">
          <span class="block text-footnote text-muted">In</span>
          <span class="block truncate text-callout font-semibold tabular-nums text-money-in sm:text-headline">{{ formatNumber(total.income) }} <span class="text-caption-1 font-normal text-muted">{{ total.currency }}</span></span>
        </span>
        <span class="min-w-0">
          <span class="block text-footnote text-muted">Out</span>
          <span class="block truncate text-callout font-semibold tabular-nums text-money-out sm:text-headline">{{ formatNumber(total.expense) }} <span class="text-caption-1 font-normal text-muted">{{ total.currency }}</span></span>
        </span>
        <span class="min-w-0">
          <span class="block text-footnote text-muted">Net</span>
          <span
            class="block truncate text-callout font-semibold tabular-nums sm:text-headline"
            :class="total.net < 0 ? 'text-money-out' : 'text-highlighted'"
          >{{ formatSigned(total.net) }} <span class="text-caption-1 font-normal text-muted">{{ total.currency }}</span></span>
        </span>
      </NuxtLink>
    </ListSection>

    <!-- 3. This week's sessions -->
    <ListSection header="This Week">
      <template #actions>
        <ULink
          to="/studio"
          class="text-footnote text-primary"
        >
          See All
        </ULink>
      </template>
      <div
        v-if="loading && !week"
        class="p-4"
      >
        <USkeleton class="h-4 w-2/3" />
      </div>
      <template v-else-if="upcoming.length">
        <ListRow
          v-for="session in upcoming"
          :key="session.id"
          :to="`/studio/sessions/${session.id}`"
          :title="sessionName(session)"
          :subtitle="[relativeDay(dayOfIso(session.starts_at)) ?? `${weekdayLong(dayOfIso(session.starts_at))}`, `${timeOf(session.starts_at)}–${timeOf(session.ends_at)}`, session.led_by].filter(Boolean).join(' · ')"
        >
          <template #leading>
            <IconTile
              :icon="programKindIcon(session.program.kind)"
              :color="tileColorOf(session.program.color)"
            />
          </template>
          <template #trailing>
            <span class="w-14 shrink-0">
              <StatePill
                icon="i-lucide-users"
                :label="fillLabel(session)"
                :tone="fillTone(session)"
              />
            </span>
          </template>
        </ListRow>
      </template>
      <EmptyState
        v-else
        compact
        icon="i-lucide-calendar"
        title="Nothing else this week"
      >
        <UButton
          to="/studio"
          label="Open Sessions"
          variant="soft"
        />
      </EmptyState>
    </ListSection>

    <!-- 4. The latest money lines -->
    <ListSection
      v-if="recent.length"
      header="Recent"
    >
      <template #actions>
        <ULink
          to="/money"
          class="text-footnote text-primary"
        >
          See All
        </ULink>
      </template>
      <ListRow
        v-for="entry in recent"
        :key="entry.id"
        :title="lineTitle(entry)"
        :subtitle="lineSubtitle(entry)"
        :icon="ENTRY_KINDS[entry.kind].icon"
        :icon-color="KIND_TILE[entry.kind]"
        to="/money"
        :chevron="false"
        numeric
      >
        <template #value>
          <span :class="ENTRY_KINDS[entry.kind].amount">{{ ENTRY_KINDS[entry.kind].sign }}{{ formatMoney(entry.amount, entry.currency) }}</span>
        </template>
      </ListRow>
    </ListSection>
  </AppPage>
</template>
