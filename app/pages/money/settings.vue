<script setup lang="ts">
import type { Direction, MoneyAccount, MoneyCategory } from '~/composables/useMoney'

/**
 * Money settings — the accounts money sits in and the categories it is
 * sorted by, as a record page in the Clean look (docs/style.md → A record
 * page): Economy › Money › Accounts and Categories, then white cards of
 * rows — the accounts in their sort order (that order is the balance
 * tiles' order on Home and Money), the income categories, the expense
 * categories banded by their group. "Add …" is the tint row at each foot.
 * Renaming is free; archiving is how something leaves once lines use it
 * (deleting is for mistakes, and only for an admin). Archived rows go quiet
 * and sink to the end.
 */
const api = useMoney()
const { can } = useAuth()
const toast = useToast()

const accounts = ref<MoneyAccount[]>([])
const categories = ref<MoneyCategory[]>([])
const loading = ref(true)

onMounted(async () => {
  try {
    const [a, c] = await Promise.all([api.accounts(), api.categories()])
    accounts.value = a
    categories.value = c
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load Money settings'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
})

// --- Accounts -----------------------------------------------------------------------

const accountOpen = ref(false)
const editingAccount = ref<MoneyAccount | null>(null)

function openAccount(account: MoneyAccount | null) {
  if (!can('member')) {
    return
  }
  editingAccount.value = account
  accountOpen.value = true
}

function accountSaved(account: MoneyAccount) {
  accounts.value = accounts.value.some(a => a.id === account.id)
    ? accounts.value.map(a => (a.id === account.id ? account : a))
    : [...accounts.value, account]
}

function accountRemoved(account: MoneyAccount) {
  accounts.value = accounts.value.filter(a => a.id !== account.id)
}

// --- Categories ------------------------------------------------------------------------

const categoryOpen = ref(false)
const editingCategory = ref<MoneyCategory | null>(null)
const newDirection = ref<Direction>('expense')

function openCategory(category: MoneyCategory | null, direction: Direction = 'expense') {
  if (!can('member')) {
    return
  }
  editingCategory.value = category
  newDirection.value = direction
  categoryOpen.value = true
}

function categorySaved(category: MoneyCategory) {
  categories.value = categories.value.some(c => c.id === category.id)
    ? categories.value.map(c => (c.id === category.id ? category : c))
    : [...categories.value, category]
}

function categoryRemoved(category: MoneyCategory) {
  categories.value = categories.value.filter(c => c.id !== category.id)
}

/** A row opens its form only for someone who may change it */
const onTap = (open: () => void) => (can('member') ? { click: open } : {})

const sortedAccounts = computed(() => [...accounts.value]
  .sort((a, b) => Number(a.archived) - Number(b.archived) || a.sort_order - b.sort_order))

/** The expense categories in their groups (Fixed, Variable, Materials, Marketing…), empty groups left out */
const expenseBands = computed(() => EXPENSE_GROUPS
  .map(group => ({ ...group, rows: categoriesOf('expense').filter(c => (c.group ?? 'other') === group.value) }))
  .filter(band => band.rows.length))

function accountKindLabel(account: MoneyAccount) {
  return ACCOUNT_KINDS.find(k => k.value === account.kind)?.label ?? account.kind
}

function categoryColor(category: MoneyCategory, direction: Direction) {
  if (category.archived) {
    return 'gray' as const
  }
  return category.color ? tileColorOf(category.color) : (direction === 'income' ? 'green' as const : 'red' as const)
}

function categoriesOf(direction: Direction) {
  return categories.value
    .filter(c => c.direction === direction)
    .sort((a, b) => Number(a.archived) - Number(b.archived) || a.sort_order - b.sort_order || a.name.localeCompare(b.name))
}
</script>

<template>
  <AppPage
    title="Accounts and Categories"
    description="The accounts money sits in and the categories it is sorted by."
    back="Money"
    back-to="/money"
    :add="false"
  >
    <div class="ax-stagger grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
      <!-- The accounts, in the balance tiles' order -->
      <ListSection
        header="Accounts"
        :count="loading ? null : accounts.filter(a => !a.archived).length"
        footer="One tile each on Home and Money, in this order. Each account's book starts on its own day, from its opening balance; archived accounts take no new lines and keep their history."
        class="lg:col-span-2"
      >
        <SkeletonRows
          v-if="loading && !accounts.length"
          :rows="3"
          avatar
          lined
        />
        <ListRow
          v-for="account in sortedAccounts"
          :key="account.id"
          :title="account.name"
          :subtitle="`${accountKindLabel(account)} · from ${formatMoney(account.opening_balance, account.currency)} on ${longDate(account.opening_date)}`"
          :icon="accountIcon(account.kind)"
          :icon-color="account.archived ? 'gray' : ACCOUNT_TILE[account.kind]"
          :chevron="can('member')"
          v-on="onTap(() => openAccount(account))"
        >
          <template
            v-if="account.archived"
            #trailing
          >
            <StatusDot
              tone="empty"
              label="Archived"
              bare
              class="text-[12px] text-ink-3"
            />
          </template>
        </ListRow>
        <ListRow
          v-if="can('member')"
          title="Add Account"
          icon="i-lucide-plus"
          tint
          @click="openAccount(null)"
        />
      </ListSection>

      <!-- What money comes in for -->
      <ListSection
        header="Income Categories"
        :count="loading ? null : categoriesOf('income').filter(c => !c.archived).length"
        footer="What money comes in for."
      >
        <SkeletonRows
          v-if="loading && !categories.length"
          :rows="4"
          avatar
        />
        <ListRow
          v-for="category in categoriesOf('income')"
          :key="category.id"
          :title="category.name"
          :icon="category.icon ?? 'i-lucide-tag'"
          :icon-color="categoryColor(category, 'income')"
          :chevron="can('member')"
          v-on="onTap(() => openCategory(category))"
        >
          <template
            v-if="category.archived"
            #trailing
          >
            <StatusDot
              tone="empty"
              label="Archived"
              bare
              class="text-[12px] text-ink-3"
            />
          </template>
        </ListRow>
        <ListRow
          v-if="can('member')"
          title="Add Category"
          icon="i-lucide-plus"
          tint
          @click="openCategory(null, 'income')"
        />
      </ListSection>

      <!-- What money goes out on, banded by the group the month adds up -->
      <ListSection
        header="Expense Categories"
        :count="loading ? null : categoriesOf('expense').filter(c => !c.archived).length"
        footer="Each in a group (fixed, marketing, payouts…) the month adds up. Archived categories stay on the lines that use them."
      >
        <SkeletonRows
          v-if="loading && !categories.length"
          :rows="5"
          avatar
        />
        <template
          v-for="band in expenseBands"
          :key="band.value"
        >
          <div class="flex h-8 items-center gap-2 border-y border-line bg-subtle px-4 text-[12px] font-medium text-ink-2 first:border-t-0">
            <span
              class="ax-dot"
              :style="{ '--tone': toneVar(band.color) }"
              aria-hidden="true"
            />
            {{ band.label }}
            <span class="ax-count">{{ band.rows.length }}</span>
          </div>
          <ListRow
            v-for="category in band.rows"
            :key="category.id"
            :title="category.name"
            :icon="category.icon ?? 'i-lucide-tag'"
            :icon-color="categoryColor(category, 'expense')"
            :chevron="can('member')"
            v-on="onTap(() => openCategory(category))"
          >
            <template
              v-if="category.archived"
              #trailing
            >
              <StatusDot
                tone="empty"
                label="Archived"
                bare
                class="text-[12px] text-ink-3"
              />
            </template>
          </ListRow>
        </template>
        <ListRow
          v-if="can('member')"
          title="Add Category"
          icon="i-lucide-plus"
          tint
          @click="openCategory(null, 'expense')"
        />
      </ListSection>
    </div>

    <MoneyAccountForm
      v-model:open="accountOpen"
      :account="editingAccount"
      @saved="accountSaved"
      @removed="accountRemoved"
    />
    <MoneyCategoryForm
      v-model:open="categoryOpen"
      :category="editingCategory"
      :direction="newDirection"
      @saved="categorySaved"
      @removed="categoryRemoved"
    />
  </AppPage>
</template>
