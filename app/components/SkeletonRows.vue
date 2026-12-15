<script setup lang="ts">
/**
 * The shape of rows while they load (Clean: a skeleton, never a spinner where
 * a row would be). Grey bars that shimmer once a second and a half (`.dt-sk`;
 * still under reduced motion), a hairline between rows when `lined`.
 *
 *   <SkeletonRows :rows="4" />            in a ListSection or a sheet
 *   <SkeletonRows :rows="3" avatar lined />
 */
withDefaults(defineProps<{
  rows?: number
  /** A round face / tile before the bars */
  avatar?: boolean
  /** Hairlines between rows, full row height (in a card of rows) */
  lined?: boolean
}>(), {
  rows: 3,
  avatar: false,
  lined: false
})
</script>

<template>
  <div
    class="dt flex flex-col gap-0"
    aria-busy="true"
    aria-label="Loading"
  >
    <div
      v-for="n in rows"
      :key="n"
      class="flex items-center gap-3"
      :class="lined ? 'min-h-12 px-4 not-last:shadow-[inset_0_-1px_0_var(--wb-line)] lg:min-h-11' : 'py-2'"
    >
      <span
        v-if="avatar"
        class="dt-sk size-6! shrink-0 rounded-lg!"
      />
      <span class="flex min-w-0 flex-1 flex-col gap-1.5">
        <span
          class="dt-sk"
          :style="{ width: `${45 + (n * 17) % 35}%` }"
        />
        <span
          v-if="n % 2"
          class="dt-sk h-2! opacity-70"
          :style="{ width: `${20 + (n * 11) % 20}%` }"
        />
      </span>
      <span
        class="dt-sk w-14! shrink-0"
      />
    </div>
  </div>
</template>
