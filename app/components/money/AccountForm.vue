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
    :title="account ? `Edit ${account.name}` : 'New account'"
    description="Where money sits: the cash jar, the bank account, a wallet."
    :loading="saving"
    :disabled="!!problem"
    @submit="save"
  >
    <UFormField
      label="Name"
      required
    >
      <UInput
        v-model="form.name"
        class="w-full"
        placeholder="Wallet"
      />
    </UFormField>

    <UFormField label="Kind">
      <div class="grid grid-cols-3 gap-0.5 rounded-lg bg-elevated/70 p-0.5">
        <button
          v-for="kind in ACCOUNT_KINDS"
          :key="kind.value"
          type="button"
          class="flex h-7 items-center justify-center gap-1 rounded-md text-xs font-medium transition-colors"
          :class="form.kind === kind.value ? 'bg-default text-highlighted shadow-sm' : 'text-muted hover:text-default'"
          @click="form.kind = kind.value"
        >
          <UIcon
            :name="kind.icon"
            class="size-3.5"
          />
          {{ kind.label }}
        </button>
      </div>
    </UFormField>

    <div class="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
      <UFormField
        label="Opening balance"
        help="What was in it on the day its book starts."
      >
        <UInput
          v-model="form.opening_balance"
          inputmode="decimal"
          class="w-full"
          :ui="{ base: 'text-right tabular-nums' }"
        />
      </UFormField>
      <UFormField
        label="Currency"
        help="Its main one."
      >
        <USelect
          v-model="form.currency"
          :items="CURRENCIES"
          class="w-full"
        />
      </UFormField>
    </div>

    <UFormField
      label="Book starts on"
      help="Lines before this day are refused — move it back to enter older ones."
    >
      <UInput
        v-model="form.opening_date"
        type="date"
        class="w-full"
      />
    </UFormField>

    <USwitch
      v-if="account"
      v-model="form.archived"
      label="Archived"
      description="No new lines go to it; its history and balance stay."
    />

    <template
      v-if="account && can('admin')"
      #footer
    >
      <div class="flex w-full items-center gap-2">
        <UButton
          color="error"
          variant="ghost"
          icon="i-lucide-trash-2"
          label="Delete"
          :disabled="saving"
          @click="remove"
        />
        <span class="ml-auto" />
        <UButton
          label="Cancel"
          color="neutral"
          variant="outline"
          :disabled="saving"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="form-slideover"
          label="Save"
          :loading="saving"
          :disabled="!!problem"
        />
      </div>
    </template>
  </FormSlideover>
</template>
