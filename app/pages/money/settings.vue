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

// Name · kind · opening balance · book starts · state
const ACCOUNT_COLUMNS = 'grid items-center gap-x-3 '
  + 'grid-cols-[minmax(0,1fr)_7rem_1.75rem] '
  + 'sm:grid-cols-[minmax(0,1fr)_4.5rem_8rem_6.5rem_4.5rem]'

const ACCOUNT_HEADERS = [
  { label: 'Account' },
  { label: 'Kind', align: 'center' as const },
  { label: 'Opening', align: 'right' as const },
  { label: 'Book starts', align: 'right' as const },
  { label: '', align: 'center' as const }
]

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

const CATEGORY_COLUMNS = 'grid items-center gap-x-3 grid-cols-[minmax(0,1fr)_4.5rem]'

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
  { direction: 'income' as const, title: 'Income categories', icon: 'i-lucide-arrow-down-left' },
  { direction: 'expense' as const, title: 'Expense categories', icon: 'i-lucide-arrow-up-right' }
]

function categoriesOf(direction: Direction) {
  return categories.value
    .filter(c => c.direction === direction)
    .sort((a, b) => Number(a.archived) - Number(b.archived) || a.sort_order - b.sort_order || a.name.localeCompare(b.name))
}

const kindLabel = (kind: string) => ACCOUNT_KINDS.find(k => k.value === kind)?.label ?? kind
</script>

<template>
  <AppPage
    title="Money settings"
    description="The accounts money sits in and the categories it is sorted by."
    :breadcrumb="[{ icon: 'i-lucide-house', to: '/' }, { label: 'Money', to: '/money' }, { label: 'Settings' }]"
    back
  >
    <SheetCard
      title="Accounts"
      icon="i-lucide-wallet"
      :count="accounts.length"
      :columns="ACCOUNT_COLUMNS"
      :headers="ACCOUNT_HEADERS"
      :loading="loading"
      :is-empty="!accounts.length"
      empty="No accounts."
    >
      <template #actions>
        <UButton
          v-if="can('member')"
          label="Add"
          icon="i-lucide-plus"
          size="xs"
          color="neutral"
          variant="ghost"
          @click="openAccount(null)"
        />
      </template>

      <div
        v-for="account in accounts"
        :key="account.id"
        class="px-4 py-2 sm:px-5"
        :class="[ACCOUNT_COLUMNS, can('member') ? 'cursor-pointer hover:bg-elevated/60' : '']"
        @click="openAccount(account)"
      >
        <span class="flex min-w-0 items-center gap-2">
          <UIcon
            :name="accountIcon(account.kind)"
            class="size-4 shrink-0 text-muted"
          />
          <span class="min-w-0">
            <span
              class="block truncate text-sm"
              :class="account.archived ? 'text-muted line-through decoration-dimmed' : 'text-highlighted'"
            >{{ account.name }}</span>
            <span class="block truncate text-xs text-dimmed sm:hidden">from {{ longDate(account.opening_date) }}</span>
          </span>
        </span>
        <StatePill
          :label="kindLabel(account.kind)"
          tone="quiet"
          sm-up
        />
        <span class="truncate text-right text-sm tabular-nums text-default">{{ formatMoney(account.opening_balance, account.currency) }}</span>
        <span class="hidden truncate text-right text-xs tabular-nums text-muted sm:block">{{ longDate(account.opening_date) }}</span>
        <StatePill
          :icon="account.archived ? 'i-lucide-archive' : 'i-lucide-check'"
          :label="account.archived ? 'Archived' : null"
          :tone="account.archived ? 'quiet' : 'done'"
          :title="account.archived ? 'Archived — takes no new lines' : 'In use'"
          compact
        />
      </div>
    </SheetCard>

    <div class="grid gap-4 lg:grid-cols-2">
      <SheetCard
        v-for="group in GROUPS"
        :key="group.direction"
        :title="group.title"
        :icon="group.icon"
        :count="categoriesOf(group.direction).filter(c => !c.archived).length"
        :columns="CATEGORY_COLUMNS"
        :loading="loading"
        :is-empty="!categoriesOf(group.direction).length"
        empty="None yet."
      >
        <template #actions>
          <UButton
            v-if="can('member')"
            label="Add"
            icon="i-lucide-plus"
            size="xs"
            color="neutral"
            variant="ghost"
            @click="openCategory(null, group.direction)"
          />
        </template>

        <div
          v-for="category in categoriesOf(group.direction)"
          :key="category.id"
          class="px-4 py-1.5 sm:px-5"
          :class="[CATEGORY_COLUMNS, can('member') ? 'cursor-pointer hover:bg-elevated/60' : '']"
          @click="openCategory(category)"
        >
          <span class="flex min-w-0 items-center gap-2">
            <UIcon
              :name="category.icon ?? 'i-lucide-tag'"
              class="size-4 shrink-0 text-muted"
            />
            <span
              class="truncate text-sm"
              :class="category.archived ? 'text-muted line-through decoration-dimmed' : 'text-highlighted'"
            >{{ category.name }}</span>
          </span>
          <StatePill
            v-if="category.archived"
            icon="i-lucide-archive"
            label="Archived"
            tone="quiet"
            compact
          />
          <span v-else />
        </div>
      </SheetCard>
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
