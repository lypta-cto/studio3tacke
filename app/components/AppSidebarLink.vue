<script setup lang="ts">
import type { NavLink } from '~/composables/useNavigation'

/**
 * One row of the Mac sidebar's source list (AppSidebar), from the CTO app's
 * sidebar made more macOS: a tinted glyph, the 13px label, the current page
 * on a rounded accent pill with white glyph and label. 28px tall on a desk,
 * 44px under a finger. `rail` is the collapsed sidebar's icon-only button.
 */
defineProps<{
  item: NavLink
  active: boolean
  rail?: boolean
}>()
</script>

<template>
  <NuxtLink
    :to="item.to"
    :aria-current="active ? 'page' : undefined"
    :aria-label="rail ? item.label : undefined"
    class="relative flex items-center rounded-md outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary/50 motion-reduce:transition-none"
    :class="[
      rail
        ? 'mx-auto h-8 w-10 justify-center pointer-coarse:size-11'
        : 'min-h-7 gap-2 px-2 py-1 text-[13px] leading-[18px] pointer-coarse:min-h-11',
      active
        ? 'bg-primary text-white'
        : 'text-highlighted hover:bg-black/5 active:bg-black/10 dark:hover:bg-white/8 dark:active:bg-white/12'
    ]"
  >
    <span class="flex size-5 shrink-0 items-center justify-center">
      <UIcon
        :name="item.icon"
        class="size-[17px]"
        :class="active ? 'text-white' : 'text-primary'"
      />
    </span>

    <span
      v-if="!rail"
      class="min-w-0 flex-1 truncate"
      :class="active ? 'font-medium' : ''"
    >{{ item.label }}</span>
  </NuxtLink>
</template>
