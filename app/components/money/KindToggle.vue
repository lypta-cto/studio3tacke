<script setup lang="ts">
import type { EntryKind } from '~/composables/useMoney'
import { ENTRY_KINDS } from '~/composables/useMoney'

/** In / Out / Transfer — the first question of every line, as a segmented control */
const kind = defineModel<EntryKind>({ required: true })

const KINDS: EntryKind[] = ['income', 'expense', 'transfer']

const items = KINDS.map(value => ({
  value,
  label: value === 'transfer' ? 'Transfer' : ENTRY_KINDS[value].short,
  icon: ENTRY_KINDS[value].icon,
  title: ENTRY_KINDS[value].label,
  class: ENTRY_KINDS[value].amount
}))
</script>

<template>
  <SegmentedControl
    v-model="kind"
    label="Kind"
    :items="items"
  />
</template>
