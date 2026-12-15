<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

/**
 * "Mark paid" on a person's row — one tap: what they owe goes into the
 * account she used last (`usePaidInto`). The small button beside it shows
 * that account's glyph (coins: the cash jar, a card, the bank) and opens the
 * choice: pay into another account, or "Other amount…" (a part payment,
 * another day: the parent opens PayForm), then the row's `more`.
 *
 *   <BookingMarkPaid :busy="paying === row.id" @pay="id => markPaid(row, id)" @other="payOf(row)" />
 */
const props = withDefaults(defineProps<{
  /** More for the row, after the accounts: "Copy payment message", "Open booking"… */
  more?: DropdownMenuItem[]
  busy?: boolean
  disabled?: boolean
  /** Who, for the screen reader: "Mark Jovana paid" */
  name?: string
}>(), {
  more: () => [],
  busy: false,
  disabled: false,
  name: undefined
})

const emit = defineEmits<{ pay: [accountId: string], other: [] }>()

const { activeAccounts, ensure } = useLookups()
const { account } = usePaidInto()
onMounted(() => ensure('accounts'))

/** As "Paid now?" offers them: the cash jar, a card, the bank */
const ORDER = ['cash', 'other', 'bank', 'wallet']

const items = computed(() => [
  [{ type: 'label' as const, label: 'Paid into' }],
  [...activeAccounts.value].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.sort_order - b.sort_order).map(a => ({
    label: a.name,
    icon: accountIcon(a.kind),
    trailingIcon: a.id === account.value?.id ? 'i-lucide-check' : undefined,
    onSelect: () => emit('pay', a.id)
  })),
  [{ label: 'Other amount…', icon: 'i-lucide-pencil-line', onSelect: () => emit('other') }],
  ...(props.more.length ? [props.more] : [])
])

const where = computed(() => account.value?.name ?? 'the cash jar')
</script>

<template>
  <span class="inline-flex shrink-0 items-stretch rounded-full bg-panel shadow-[inset_0_0_0_1px_var(--wb-line-strong)]">
    <button
      type="button"
      class="flex h-9 pointer-coarse:h-11 items-center gap-1.5 rounded-s-full ps-3 pe-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-subtle disabled:cursor-default disabled:opacity-50 lg:h-7 lg:text-[12px]"
      :disabled="busy || disabled || !account"
      :aria-label="`Mark ${props.name ? `${props.name} ` : ''}paid into ${where}`"
      :title="`Paid into ${where}`"
      @click="account && emit('pay', account.id)"
    >
      <UIcon
        :name="busy ? 'i-lucide-loader-circle' : 'i-lucide-check'"
        class="size-3.5 shrink-0 text-done"
        :class="busy && 'animate-spin'"
      />
      Mark paid
    </button>
    <span
      class="my-1.5 w-px bg-(--wb-line-strong)"
      aria-hidden="true"
    />
    <UDropdownMenu
      :items="items"
      :content="{ align: 'end', sideOffset: 6 }"
    >
      <button
        type="button"
        class="flex h-9 pointer-coarse:h-11 items-center gap-0.5 rounded-e-full ps-2 pe-2.5 text-ink-3 transition-colors hover:bg-subtle hover:text-ink disabled:cursor-default disabled:opacity-50 lg:h-7"
        :disabled="busy || disabled"
        :aria-label="`Paid into ${where} — choose another account or amount`"
        :title="`Paid into ${where}`"
      >
        <UIcon
          :name="account ? accountIcon(account.kind) : 'i-lucide-coins'"
          class="size-3.5"
        />
        <UIcon
          name="i-lucide-chevron-down"
          class="size-3"
        />
      </button>
    </UDropdownMenu>
  </span>
</template>
