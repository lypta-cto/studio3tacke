<script setup lang="ts">
import type { Balance, MoneyAccount, MoneyCategory, MoneyEntry, MonthSummary } from '~/composables/useMoney'
import type { Overview } from '~/composables/useStudio'
import type { QuickAction } from '~/composables/useQuickActions'

/**
 * Home — the studio at a glance, the way she opens it in the morning:
 *
 * 1. the balance now: cash (jar and wallets) · bank · total, then each
 *    account (v1-spec: "the balance is the first thing she wants");
 * 2. what happened? — the "+" choices as buttons (Payment in asks what for);
 * 3. this month: in, out, net (the studio book);
 * 4. this week's sessions still to come, how full they are;
 * 5. the latest money lines.
 *
 * Every number goes somewhere: a row opens the account's lines, the session,
 * the month, the line itself.
 *
 * On a phone it is one column in that order. From xl it is two: the balance,
 * the "+" choices and the latest lines on the left, this month and this week
 * on the right. Each column is `contents` below xl, so its sections join the
 * one column and `order-*` keeps the phone's order.
 */
const { user } = useAuth()
const money = useMoney()
const studio = useStudio()
const { actions } = useQuickActions()

const firstName = computed(() => user.value?.full_name?.split(' ')[0] ?? null)
const todayLabel = computed(() => new Date(`${todayIso()}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))

const summary = ref<MonthSummary | null>(null)
const balance = ref<Balance | null>(null)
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
    money.balance().then((value) => {
      balance.value = value
    }).catch(() => null),
    money.summary(month, 'studio').then((value) => {
      summary.value = value
    }).catch(() => null),
    money.entries({ month, book: 'all' }).then((list) => {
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

/** Cash · bank · total per currency; a currency with nothing in it drops out */
const balanceTotals = computed(() => {
  const all = balance.value?.totals ?? []
  const some = all.filter(t => t.total || t.cash || t.bank)
  return some.length ? some : all.slice(0, 1)
})
const balanceRows = computed(() => (balance.value?.accounts ?? []).filter(a => !a.archived || a.balance))

/** The month's money per currency; a currency that only sat still shows its balance */
const totals = computed(() => summary.value?.totals ?? [])
const flows = computed(() => totals.value.filter(t => t.income || t.expense))

/** Sessions still to come this week (today's included), in order */
const upcoming = computed(() => (week.value?.sessions ?? [])
  .filter(session => session.starts_at && dayOfIso(session.starts_at) >= todayIso() && session.status !== 'cancelled')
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
  return [what, relativeDay(entry.date) ?? shortDate(entry.date), entry.book === 'radnja' ? 'Radnja' : null].filter(Boolean).join(' · ')
}

/* What happened? — the "+" as buttons; Payment in asks what for */
const paymentOpen = ref(false)
const paymentAction = computed(() => actions.value.find(a => a.children))

function runAction(action: QuickAction) {
  if (action.children) {
    paymentOpen.value = true
  } else {
    action.run?.()
  }
}

const paymentSheet = computed(() => (paymentAction.value?.children ?? []).map(child => ({
  label: child.label,
  icon: child.icon,
  color: child.color,
  onSelect: () => child.run?.()
})))
</script>

<template>
  <AppPage
    :title="firstName ? `Hi, ${firstName}` : 'Home'"
    :description="todayLabel"
  >
    <div class="grid gap-7 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] xl:items-start xl:gap-8">
      <!-- Left: the balance, what happened, the latest lines -->
      <div class="contents xl:flex xl:flex-col xl:gap-8">
        <!-- 1. The balance, now -->
        <ListSection
          class="order-1 xl:order-none"
          header="Balance"
          divided
          footer="What there is now, every book. Tap an account to see its lines."
        >
          <div
            v-if="loading && !balance"
            class="space-y-3 p-4"
          >
            <USkeleton class="h-8 w-1/2" />
            <USkeleton class="h-4 w-1/3" />
          </div>
          <template v-else-if="balance">
            <NuxtLink
              v-for="t in balanceTotals"
              :key="t.currency"
              to="/money"
              class="s3t-pressable grid grid-cols-[1fr_1fr_1.25fr] gap-2 px-4 py-3"
            >
              <span class="min-w-0">
                <span class="block text-footnote text-muted">Cash</span>
                <span class="block truncate text-callout font-semibold tabular-nums text-highlighted sm:text-headline">{{ formatNumber(t.cash) }}</span>
              </span>
              <span class="min-w-0">
                <span class="block text-footnote text-muted">Bank</span>
                <span class="block truncate text-callout font-semibold tabular-nums text-highlighted sm:text-headline">{{ formatNumber(t.bank + t.other) }}</span>
              </span>
              <span class="min-w-0">
                <span class="block text-footnote text-muted">Total</span>
                <span
                  class="block truncate text-callout font-bold tabular-nums sm:text-headline"
                  :class="t.total < 0 ? 'text-money-out' : 'text-highlighted'"
                >{{ formatNumber(t.total) }} <span class="text-caption-1 font-normal text-muted">{{ t.currency }}</span></span>
              </span>
            </NuxtLink>
            <ListRow
              v-for="row in balanceRows"
              :key="`${row.account_id}-${row.currency}`"
              :title="row.name"
              :icon="accountIcon(row.kind)"
              :icon-color="row.archived ? 'gray' : ACCOUNT_TILE[row.kind]"
              :to="`/money?account=${row.account_id}`"
              numeric
            >
              <template #value>
                <span :class="row.balance < 0 ? 'text-money-out' : 'text-highlighted'">{{ formatMoney(row.balance, row.currency) }}</span>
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

        <!-- 2. What happened? -->
        <div
          v-if="actions.length"
          class="order-2 grid grid-cols-3 gap-2.5 sm:grid-cols-5 xl:order-none"
        >
          <button
            v-for="action in actions"
            :key="action.id"
            type="button"
            class="s3t-pressable flex flex-col items-center gap-1.5 rounded-section bg-default px-2 py-3 text-center outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            @click="runAction(action)"
          >
            <IconTile
              :icon="action.icon"
              :color="action.color"
            />
            <span class="text-footnote font-medium text-highlighted">{{ action.label }}</span>
          </button>
        </div>
        <ActionSheet
          v-model:open="paymentOpen"
          :title="paymentAction?.childrenTitle"
          :actions="paymentSheet"
        />

        <!-- 5. The latest money lines -->
        <ListSection
          v-if="recent.length"
          class="order-5 xl:order-none"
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
            :to="`/money?line=${entry.id}${entry.date.startsWith(month) ? '' : `&month=${entry.date.slice(0, 7)}`}`"
            :chevron="false"
            numeric
          >
            <template #value>
              <span :class="ENTRY_KINDS[entry.kind].amount">{{ ENTRY_KINDS[entry.kind].sign }}{{ formatMoney(entry.amount, entry.currency) }}</span>
            </template>
          </ListRow>
        </ListSection>
      </div>

      <!-- Right: this month, this week -->
      <div class="contents xl:flex xl:flex-col xl:gap-8">
        <!-- 3. This month -->
        <ListSection
          v-if="summary"
          class="order-3 xl:order-none"
          :header="`${monthLabel(month)} · Studio`"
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

        <!-- 4. This week's sessions -->
        <ListSection
          class="order-4 xl:order-none"
          header="This Week"
        >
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
              :subtitle="[relativeDay(dayOfIso(session.starts_at)) ?? `${weekdayLong(dayOfIso(session.starts_at))}`, `${timeOf(session.starts_at)}–${timeOf(session.ends_at)}`, teamLabel(session)].filter(Boolean).join(' · ')"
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
      </div>
    </div>
  </AppPage>
</template>
