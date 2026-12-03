<script setup lang="ts">
import type { EntryBrief } from '~/composables/useStudio'

/**
 * The Money lines a studio thing lists — the payments of a booking, the
 * advances of an event, its costs: date, account, category, the amount
 * green in, red out. A row opens the line in Money.
 */
defineProps<{
  entries: EntryBrief[]
  /** Shown when there are none */
  empty?: string
}>()

const { accounts, categories, ensure } = useLookups()
onMounted(() => ensure('accounts', 'categories'))

const accountName = (id: string) => accounts.value.find(a => a.id === id)?.name ?? ''
const categoryName = (id: string | null) => categories.value.find(c => c.id === id)?.name ?? null
</script>

<template>
  <ListRow
    v-for="entry in entries"
    :key="entry.id"
    :title="entry.kind === 'refund' ? 'Refund' : categoryName(entry.category_id) ?? ENTRY_KINDS[entry.kind].label"
    :subtitle="[relativeDay(entry.date) ?? shortDate(entry.date), accountName(entry.account_id), entry.note].filter(Boolean).join(' · ')"
    :icon="ENTRY_KINDS[entry.kind].icon"
    :icon-color="KIND_TILE[entry.kind]"
    :to="`/money?line=${entry.id}`"
    numeric
  >
    <template #value>
      <span :class="ENTRY_KINDS[entry.kind].amount">{{ ENTRY_KINDS[entry.kind].sign }}{{ formatMoney(entry.amount, entry.currency) }}</span>
    </template>
  </ListRow>
  <p
    v-if="!entries.length && empty"
    class="flex min-h-11 items-center px-4 text-subhead text-dimmed"
  >
    {{ empty }}
  </p>
</template>
