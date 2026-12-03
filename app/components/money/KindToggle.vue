<script setup lang="ts">
import type { EntryKind } from '~/composables/useMoney'
import { ENTRY_KINDS } from '~/composables/useMoney'

/** In / Out / Transfer — the first question of every line */
const kind = defineModel<EntryKind>({ required: true })

const KINDS: EntryKind[] = ['income', 'expense', 'transfer']
</script>

<template>
  <div
    class="grid grid-cols-3 gap-0.5 rounded-lg bg-elevated/70 p-0.5"
    role="radiogroup"
    aria-label="Kind"
  >
    <button
      v-for="value in KINDS"
      :key="value"
      type="button"
      role="radio"
      :aria-checked="kind === value"
      class="flex h-7 items-center justify-center gap-1 rounded-md px-2 text-xs font-medium transition-colors"
      :class="kind === value ? `${ENTRY_KINDS[value].amount} bg-default shadow-sm` : 'text-muted hover:text-default'"
      :title="ENTRY_KINDS[value].label"
      @click="kind = value"
    >
      <UIcon
        :name="ENTRY_KINDS[value].icon"
        class="size-3.5"
      />
      {{ value === 'transfer' ? 'Transfer' : ENTRY_KINDS[value].short }}
    </button>
  </div>
</template>
