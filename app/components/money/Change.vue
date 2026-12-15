<script setup lang="ts">
/**
 * A month's +/− under a balance (v2-spec §1): the signed figure in Geist
 * Mono, green in and red out, then a short grey "this month" / "in Nov".
 * Kept short so it never truncates on a 2-across phone tile.
 *
 *   <MoneyChange :value="19250" when="this month" />  → +19,250 this month
 *   <MoneyChange :value="0" when="in Nov" />          → No change in Nov
 */
defineProps<{
  value: number
  when: string
}>()
</script>

<template>
  <span v-if="value">
    <span
      class="font-mono"
      :class="value > 0 ? 's3t-in' : 's3t-out'"
    >{{ formatSigned(value) }}</span>
    <span class="ms-1 text-ink-3">{{ when }}</span>
  </span>
  <span
    v-else
    class="text-ink-3"
  >No change {{ when }}</span>
</template>
