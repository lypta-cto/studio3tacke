<script setup lang="ts">
/**
 * A Studio list on a wide screen: the list on the left, a side column on
 * the right (the "New …" row, what the list adds up to, a filter). Below
 * `xl` it is one column, the side first — on a phone the numbers and the
 * action come before the long list.
 *
 *   <StudioSplit>
 *     <template #side><ListSection>…New Block…</ListSection><StudioSummaryTiles … /></template>
 *     <ListSection v-for="…">…</ListSection>
 *   </StudioSplit>
 */
</script>

<template>
  <div class="grid gap-7 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-start xl:gap-8">
    <div
      v-if="$slots.side"
      class="flex min-w-0 flex-col gap-7 xl:order-last xl:gap-8"
    >
      <slot name="side" />
    </div>
    <div class="flex min-w-0 flex-col gap-7 xl:gap-8">
      <slot />
    </div>
  </div>
</template>
