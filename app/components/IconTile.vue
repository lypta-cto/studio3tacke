<script setup lang="ts">
import type { IconTileColor } from '~/utils/colors'
import { ICON_TILE_BG, ICON_TILE_SOFT } from '~/utils/colors'

/**
 * A small coloured tile under a glyph (docs/style.md → Colour): the area or
 * the kind of a row, a quick action, a KPI. Soft by default — the colour at
 * 14 % under a glyph in the colour itself — so a list of them reads as
 * friendly, not loud. `solid` is a white glyph on the full colour (one
 * prominent thing, at most). 28px under a finger, 24px on a desk;
 * `size="lg"` (44px) heads a record, `sm` (20px) sits in a dense row.
 *
 *   <IconTile icon="i-lucide-coins" color="green" />
 *   <IconTile icon="i-ph-users-three-fill" color="blue" size="lg" />
 */
withDefaults(defineProps<{
  icon: string
  color?: IconTileColor
  size?: 'sm' | 'md' | 'lg'
  variant?: 'soft' | 'solid'
}>(), {
  color: 'gray',
  size: 'md',
  variant: 'soft'
})
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center justify-center"
    :class="[
      variant === 'solid' ? [ICON_TILE_BG[color], 'text-white'] : ICON_TILE_SOFT[color],
      size === 'lg' ? 'size-11 rounded-xl' : size === 'sm' ? 'size-5 rounded-[6px]' : 'size-7 rounded-lg lg:size-6 lg:rounded-[7px]'
    ]"
    aria-hidden="true"
  >
    <UIcon
      :name="icon"
      :class="size === 'lg' ? 'size-6' : size === 'sm' ? 'size-3' : 'size-4 lg:size-3.5'"
    />
  </span>
</template>
