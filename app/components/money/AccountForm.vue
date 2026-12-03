<script setup lang="ts">
import type { AccountKind, AccountPayload, MoneyAccount } from '~/composables/useMoney'

/**
 * An account: where money sits (the cash jar, the bank account, a wallet),
 * what was in it on the day its book starts, and whether it is still used.
 */
const props = defineProps<{ account: MoneyAccount | null }>()

const emit = defineEmits<{
  saved: [MoneyAccount]
  removed: [MoneyAccount]
}>()

const open = defineModel<boolean>('open', { default: false })

const api = useMoney()
const { can } = useAuth()
const { confirm } = useConfirm()
const toast = useToast()

const form = reactive({
  name: '',
  kind: 'cash' as AccountKind,
  currency: 'RSD',
  opening_balance: '0',
  opening_date: todayIso(),
  archived: false
})

watch(() => [open.value, props.account] as const, ([isOpen, account]) => {
  if (!isOpen) {
    return
  }
  Object.assign(form, account
    ? {
        name: account.name,
        kind: account.kind,
        currency: account.currency,
        opening_balance: numberInput(account.opening_balance),
        opening_date: account.opening_date,
        archived: account.archived
      }
    : { name: '', kind: 'other', currency: 'RSD', opening_balance: '0', opening_date: todayIso(), archived: false })
}, { immediate: true })

const problem = computed(() => {
  if (!form.name.trim()) {
    return 'Give it a name'
  }
  if (parseAmount(form.opening_balance) === null) {
    return 'The opening balance is a number (0 is fine)'
  }
  if (!form.opening_date) {
    return 'Pick the day its book starts'
  }
  return null
})

const saving = ref(false)

/** The icon tile per kind: cash green, bank blue, anything else orange */
const ACCOUNT_TILE = { cash: 'green', bank: 'blue', other: 'orange' } as const

async function save() {
  if (problem.value) {
    return
  }
  saving.value = true
  const body: AccountPayload = {
    name: form.name.trim(),
    kind: form.kind,
    currency: form.currency,
    opening_balance: parseAmount(form.opening_balance)!,
    opening_date: form.opening_date,
    archived: form.archived
  }
  try {
    emit('saved', props.account ? await api.updateAccount(props.account.id, body) : await api.addAccount(body))
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save the account'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}

async function remove() {
  const account = props.account
  if (!account) {
    return
  }
  const ok = await confirm({
    title: `Delete ${account.name}?`,
    description: 'Only an account with no lines can be deleted. One with history is archived instead.',
    confirmLabel: 'Delete',
    color: 'error',
    icon: 'i-lucide-trash-2'
  })
  if (!ok) {
    return
  }
  try {
    await api.removeAccount(account.id)
    emit('removed', account)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not delete the account'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}
</script>

<template>
  <FormSlideover
    v-model:open="open"
    :title="account ? 'Edit Account' : 'New Account'"
    :submit-label="account ? 'Save' : 'Add'"
    :loading="saving"
    :disabled="!!problem"
    :delete-label="account && can('admin') ? 'Delete Account' : undefined"
    @submit="save"
    @delete="remove"
  >
    <div class="flex flex-col items-center gap-3 pt-2">
      <IconTile
        :icon="accountIcon(form.kind)"
        :color="ACCOUNT_TILE[form.kind]"
        size="lg"
      />
      <SegmentedControl
        v-model="form.kind"
        label="Kind"
        :items="ACCOUNT_KINDS.map(kind => ({ label: kind.label, value: kind.value, icon: kind.icon }))"
      />
    </div>

    <ListSection footer="Where money sits: the cash jar, the bank account, a wallet.">
      <FieldRow label="Name">
        <UInput
          v-model="form.name"
          variant="none"
          placeholder="Wallet"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
        />
      </FieldRow>
    </ListSection>

    <ListSection footer="What was in it on the day its book starts. Lines before that day are refused — move it back to enter older ones.">
      <FieldRow label="Opening balance">
        <UInput
          v-model="form.opening_balance"
          inputmode="decimal"
          variant="none"
          class="min-w-0 flex-1"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
        />
        <USelect
          v-model="form.currency"
          :items="CURRENCIES"
          variant="none"
          aria-label="Currency"
          class="shrink-0"
          :ui="{ base: 'pe-6 ps-2 text-muted' }"
        />
      </FieldRow>
      <FieldRow label="Book starts on">
        <UInput
          v-model="form.opening_date"
          type="date"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
        />
      </FieldRow>
    </ListSection>

    <ListSection
      v-if="account"
      footer="No new lines go to it; its history and balance stay."
    >
      <FieldRow label="Archived">
        <USwitch v-model="form.archived" />
      </FieldRow>
    </ListSection>

    <p
      v-if="problem && form.name"
      class="-mt-2 px-4 text-footnote text-warning"
    >
      {{ problem }}
    </p>
  </FormSlideover>
</template>
