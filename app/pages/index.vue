<script setup lang="ts">
import type { Balance, MoneyAccount, MoneyCategory, MoneyEntry, MonthSummary } from '~/composables/useMoney'
import type { Overview } from '~/composables/useStudio'
import type { QuickAction } from '~/composables/useQuickActions'

/**
 * Home — the Clean dashboard recipe (docs/style.md → A dashboard), the way
 * she opens it in the morning, on her phone or the studio's tablet:
 *
 * 1. the date small, the greeting (the only heading in the app) and two
 *    facts under it;
 * 2. the **balance** as KPI tiles: one per account, then the total, each
 *    with the month's + / − (v2-spec §1: "how much is on my card");
 * 3. *what happened?* — the "+" choices as grouped tiles in colour (Walk-in
 *    first; Payment in asks what for). The studio's tablet lives here;
 * 4. three panels: this week's sessions still to come, this month (In /
 *    Out / Net, the studio book), the latest money lines.
 *
 * Every number goes somewhere: a tile opens the account's lines, a row the
 * session or the line itself.
 */
const { user } = useAuth()
const money = useMoney()
const studio = useStudio()
const { groups, actions, changed } = useQuickActions()

const firstName = computed(() => user.value?.full_name?.split(' ')[0] ?? null)
const todayLabel = computed(() => new Date(`${todayIso()}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))

/** ISO week number of today, for the date line */
const weekNumber = computed(() => {
  const day = new Date(`${todayIso()}T00:00:00Z`)
  const thursday = new Date(day)
  thursday.setUTCDate(day.getUTCDate() + 3 - ((day.getUTCDay() + 6) % 7))
  const firstThursday = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 4))
  return 1 + Math.round(((thursday.getTime() - firstThursday.getTime()) / 86_400_000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7)
})

const greeting = computed(() => {
  const hour = Number(new Date().toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Europe/Belgrade' }))
  const part = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  return firstName.value ? `${part}, ${firstName.value}` : part
})

const summary = ref<MonthSummary | null>(null)
const balance = ref<Balance | null>(null)
const recent = ref<MoneyEntry[]>([])
const accounts = ref<MoneyAccount[]>([])
const categories = ref<MoneyCategory[]>([])
const week = ref<Overview | null>(null)
const loading = ref(true)

const month = thisMonth()
const monday = weekStart(todayIso())

onMounted(load)
// A walk-in booked from here: the balance, the month and the week moved
watch(changed, load)

async function load() {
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
}

/** The total per currency; a currency with nothing in it drops out */
const balanceTotals = computed(() => {
  const all = balance.value?.totals ?? []
  const some = all.filter(t => t.total || t.cash || t.bank || t.other)
  return some.length ? some : all.slice(0, 1)
})
/** One tile per account, in the accounts' order (the API's) */
const balanceRows = computed(() => (balance.value?.accounts ?? []).filter(a => !a.archived || a.balance))

/** The month's money in and out of one account (every book: other_books counts) */
function accountFlow(accountId: string, currency: string) {
  const row = summary.value?.accounts.find(a => a.account_id === accountId && a.currency === currency)
  if (!row) {
    return null
  }
  const other = row.other_books + (row.adjustments ?? 0)
  return {
    in: row.income + row.transfers_in + Math.max(other, 0),
    out: row.expense + row.transfers_out + Math.max(-other, 0)
  }
}

/** The month's money in and out of all the accounts in one currency (transfers cancel out) */
function totalFlow(currency: string) {
  const rows = (summary.value?.accounts ?? []).filter(a => a.currency === currency)
  if (!rows.length) {
    return null
  }
  return rows.reduce((sum, row) => {
    const other = row.other_books + (row.adjustments ?? 0)
    return { in: sum.in + row.income + Math.max(other, 0), out: sum.out + row.expense + Math.max(-other, 0) }
  }, { in: 0, out: 0 })
}

/** Tiles across on a desk: all of them up to five, then even rows (6 → 3 + 3, 7–8 → 4 + 4) */
const tileCount = computed(() => {
  const n = balanceRows.value.length + balanceTotals.value.length
  return n <= 5 ? Math.max(2, n) : n === 6 ? 3 : 4
})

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

/* What happened? — the "+" as tiles; Payment in asks what for */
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
  <AppPage title="Home">
    <!-- 1. The date, the greeting (the only heading), two facts -->
    <header class="ax-rise -mb-1 min-w-0">
      <p class="text-[12px] font-medium text-ink-3">
        {{ todayLabel }} · Week {{ weekNumber }}
      </p>
      <h1 class="mt-1 text-large-title text-pretty text-ink">
        {{ greeting }}
      </h1>
      <p
        v-if="!loading"
        class="mt-1 text-[13px] text-ink-2"
      >
        <template v-if="upcoming.length">
          <span class="font-medium text-ink">{{ upcoming.length }} {{ upcoming.length === 1 ? 'session' : 'sessions' }}</span> left this week
        </template>
        <template v-else>
          No more sessions this week
        </template>
        <template v-if="summary">
          · <span class="font-medium text-ink">{{ summary.entry_count }}</span> money {{ summary.entry_count === 1 ? 'line' : 'lines' }} in {{ monthLabel(month).split(' ')[0] }}
        </template>
      </p>
    </header>

    <!-- 2. The balance: a tile per account, then the total -->
    <section aria-label="Balance">
      <div
        v-if="loading && !balance"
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
      <div
        v-else-if="balance && balanceRows.length"
        class="ax-kpis ax-stagger"
        :style="{ '--ax-kpis': tileCount }"
      >
        <KpiTile
          v-for="row in balanceRows"
          :key="`${row.account_id}-${row.currency}`"
          :label="row.name"
          :icon="accountIcon(row.kind)"
          :color="row.archived ? 'gray' : ACCOUNT_TILE[row.kind]"
          :value="formatMoney(row.balance, row.currency)"
          :negative="row.balance < 0"
          :to="`/money?account=${row.account_id}`"
        >
          <template #foot>
            <template v-if="accountFlow(row.account_id, row.currency) && (accountFlow(row.account_id, row.currency)!.in || accountFlow(row.account_id, row.currency)!.out)">
              <span class="s3t-in font-mono">+{{ formatNumber(accountFlow(row.account_id, row.currency)!.in) }}</span>
              <span class="text-ink-3"> · </span>
              <span class="s3t-out font-mono">−{{ formatNumber(accountFlow(row.account_id, row.currency)!.out) }}</span>
              <span class="text-ink-3"> this month</span>
            </template>
            <span
              v-else
              class="text-ink-3"
            >Nothing this month</span>
          </template>
        </KpiTile>
        <KpiTile
          v-for="t in balanceTotals"
          :key="`total-${t.currency}`"
          :label="balanceTotals.length > 1 ? `Total · ${t.currency}` : 'Total'"
          icon="i-lucide-sigma"
          color="tint"
          :value="formatMoney(t.total, t.currency)"
          :negative="t.total < 0"
          to="/money"
        >
          <template #foot>
            <template v-if="totalFlow(t.currency) && (totalFlow(t.currency)!.in || totalFlow(t.currency)!.out)">
              <span class="s3t-in font-mono">+{{ formatNumber(totalFlow(t.currency)!.in) }}</span>
              <span class="text-ink-3"> · </span>
              <span class="s3t-out font-mono">−{{ formatNumber(totalFlow(t.currency)!.out) }}</span>
              <span class="text-ink-3"> this month</span>
            </template>
            <span
              v-else
              class="text-ink-3"
            >Every account, every book</span>
          </template>
        </KpiTile>
      </div>
      <div
        v-else
        class="app-card"
      >
        <EmptyState
          compact
          icon="i-lucide-wallet"
          title="No money book yet"
          description="The balance shows here once Money has its accounts."
        >
          <UButton
            to="/money"
            label="Open Money"
            color="neutral"
            variant="outline"
          />
        </EmptyState>
      </div>
    </section>

    <!-- 3. What happened? — the "+" as grouped tiles in colour; Walk-in first -->
    <section
      v-if="groups.length"
      class="ax-rise pt-1"
      style="--ax-i: 4"
      aria-label="What happened?"
    >
      <QuickGrid
        :groups="groups"
        @select="runAction"
      />
    </section>
    <ActionSheet
      v-model:open="paymentOpen"
      :title="paymentAction?.childrenTitle"
      :actions="paymentSheet"
    />

    <!-- 4. Panels: this week, this month, the latest lines -->
    <div class="ax-stagger grid items-start gap-4 lg:grid-cols-2 lg:gap-5 2xl:grid-cols-3">
      <ListSection
        header="This week"
        :count="loading ? null : upcoming.length"
        to="/studio"
        link-label="Sessions"
      >
        <SkeletonRows
          v-if="loading && !week"
          :rows="3"
          avatar
          lined
        />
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
              <span class="w-16 shrink-0">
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
          description="The next sessions show here."
        />
      </ListSection>

      <ListSection
        :header="`${monthLabel(month)} · Studio`"
        to="/money"
        link-label="Money"
      >
        <SkeletonRows
          v-if="loading && !summary"
          :rows="3"
          lined
        />
        <template
          v-for="total in flows.length ? flows : totals.slice(0, 1)"
          v-else
          :key="total.currency"
        >
          <ListRow
            title="In"
            :subtitle="total.refunds ? `After ${formatMoney(total.refunds, total.currency)} refunded` : 'Workshops, courses, sales, vouchers'"
            icon="i-lucide-arrow-down-left"
            icon-color="green"
            to="/money"
            :chevron="false"
            numeric
          >
            <template #value>
              <span class="font-mono font-medium text-money-in"><WbNumber :value="`+${formatNumber(total.income)}`" /></span>
              <span class="ms-1 text-[11px] text-ink-3">{{ total.currency }}</span>
            </template>
          </ListRow>
          <ListRow
            title="Out"
            subtitle="Rent, materials, payouts, marketing"
            icon="i-lucide-arrow-up-right"
            icon-color="red"
            to="/money"
            :chevron="false"
            numeric
          >
            <template #value>
              <span class="font-mono font-medium text-money-out"><WbNumber :value="`−${formatNumber(total.expense)}`" /></span>
              <span class="ms-1 text-[11px] text-ink-3">{{ total.currency }}</span>
            </template>
          </ListRow>
          <ListRow
            title="Net"
            :subtitle="total.payouts && total.net_before_payouts != null ? `${formatSigned(total.net_before_payouts)} before payouts` : 'What the month left'"
            icon="i-lucide-equal"
            icon-color="tint"
            to="/money"
            :chevron="false"
            numeric
          >
            <template #value>
              <span
                class="font-mono font-semibold"
                :class="total.net < 0 ? 'text-money-out' : 'text-ink'"
              ><WbNumber :value="formatSigned(total.net)" /></span>
              <span class="ms-1 text-[11px] text-ink-3">{{ total.currency }}</span>
            </template>
          </ListRow>
        </template>
      </ListSection>

      <ListSection
        header="Recent lines"
        to="/money"
        link-label="All lines"
        class="lg:col-span-2 2xl:col-span-1"
      >
        <SkeletonRows
          v-if="loading && !recent.length"
          :rows="4"
          avatar
          lined
        />
        <template v-else-if="recent.length">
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
              <span
                class="font-mono font-medium"
                :class="ENTRY_KINDS[entry.kind].amount"
              >{{ ENTRY_KINDS[entry.kind].sign }}{{ formatNumber(entry.amount) }}</span>
              <span class="ms-1 text-[11px] text-ink-3">{{ entry.currency }}</span>
            </template>
          </ListRow>
        </template>
        <EmptyState
          v-else
          compact
          icon="i-lucide-receipt"
          title="No lines this month"
          description="Payments and expenses show here as they come."
        />
      </ListSection>
    </div>
  </AppPage>
</template>
