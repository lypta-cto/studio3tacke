<script setup lang="ts">
import type { Direction, MoneyAccount, MoneyCategory } from '~/composables/useMoney'

/**
 * Money settings — the accounts money sits in and the categories it is
 * sorted by. Renaming is free; archiving is how something leaves once lines
 * use it (deleting is for mistakes, and only for an admin).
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

const GROUPS = [
  { direction: 'income' as const, title: 'Income Categories', footer: 'What money comes in for.' },
  { direction: 'expense' as const, title: 'Expense Categories', footer: 'What money goes out on, each in a group (fixed, marketing, payouts…) the month adds up. Archived categories stay on the lines that use them.' }
]

/** A row opens its form only for someone who may change it */
const onTap = (open: () => void) => (can('member') ? { click: open } : {})

const sortedAccounts = computed(() => [...accounts.value]
  .sort((a, b) => Number(a.archived) - Number(b.archived) || a.sort_order - b.sort_order))

function categoriesOf(direction: Direction) {
  return categories.value
    .filter(c => c.direction === direction)
    .sort((a, b) => Number(a.archived) - Number(b.archived) || a.sort_order - b.sort_order || a.name.localeCompare(b.name))
}
</script>

<template>
  <AppPage
    title="Money Settings"
    description="The accounts money sits in and the categories it is sorted by."
    back="Money"
    back-to="/money"
    :add="false"
  >
    <ListSection
      header="Accounts"
      footer="Each account's book starts on its own day, from its opening balance. Archived accounts take no new lines; their history stays."
    >
      <div
        v-if="loading && !accounts.length"
        class="p-4"
      >
        <USkeleton class="h-4 w-2/3" />
      </div>
      <ListRow
        v-for="account in sortedAccounts"
        :key="account.id"
        :title="account.name"
        :subtitle="`${formatMoney(account.opening_balance, account.currency)} on ${longDate(account.opening_date)}`"
        :icon="accountIcon(account.kind)"
        :icon-color="account.archived ? 'gray' : ACCOUNT_TILE[account.kind]"
        :value="account.archived ? 'Archived' : undefined"
        :chevron="can('member')"
        :class="account.archived ? 'opacity-60' : ''"
        v-on="onTap(() => openAccount(account))"
      />
      <ListRow
        v-if="can('member')"
        title="Add Account"
        icon="i-lucide-plus"
        tint
        @click="openAccount(null)"
      />
    </ListSection>

    <div class="grid gap-7 lg:grid-cols-2 lg:gap-6">
      <ListSection
        v-for="group in GROUPS"
        :key="group.direction"
        :header="group.title"
        :footer="group.footer"
      >
        <div
          v-if="loading && !categories.length"
          class="p-4"
        >
          <USkeleton class="h-4 w-1/2" />
        </div>
        <ListRow
          v-for="category in categoriesOf(group.direction)"
          :key="category.id"
          :title="category.name"
          :subtitle="group.direction === 'expense' ? groupMeta(category.group).label : undefined"
          :icon="category.icon ?? 'i-lucide-tag'"
          :icon-color="category.archived ? 'gray' : (category.color ? tileColorOf(category.color) : (group.direction === 'income' ? 'green' : 'red'))"
          :value="category.archived ? 'Archived' : undefined"
          :chevron="can('member')"
          :class="category.archived ? 'opacity-60' : ''"
          v-on="onTap(() => openCategory(category))"
        />
        <ListRow
          v-if="can('member')"
          title="Add Category"
          icon="i-lucide-plus"
          tint
          @click="openCategory(null, group.direction)"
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
