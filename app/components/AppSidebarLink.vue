<script setup lang="ts">
import type { NavLink } from '~/composables/useNavigation'

/**
 * One row of the sidebar (`.ax-side__row`, docs/style.md → Shell): 32px
 * (44px under a finger), the page's Phosphor-fill glyph in its area colour,
 * the 13px label and a quiet count. The current page is ink on the grey
 * pill; the glyph keeps its colour.
 */
defineProps<{
  item: NavLink
  active: boolean
}>()
</script>

<template>
  <NuxtLink
    :to="item.to"
    :aria-current="active ? 'page' : undefined"
    class="ax-side__row pointer-coarse:min-h-11"
  >
    <UIcon
      :name="item.glyph"
      class="ax-i"
      :style="{ color: toneVar(item.color) }"
    />
    <span class="ax-side__label">{{ item.label }}</span>
    <span
      v-if="item.count"
      class="ax-count"
    >{{ item.count }}</span>
  </NuxtLink>
</template>
