<script setup lang="ts">
import type { IconTileColor } from '~/utils/colors'
import { ICON_TILE_BG } from '~/utils/colors'

/**
 * The leading icon of a list row, as in iOS Settings: a white glyph on a
 * small rounded square of a system colour. 29pt on a phone, 22pt on a Mac
 * (`lg:`), or `size="lg"` for a tile that heads a screen.
 */
withDefaults(defineProps<{
  icon: string
  color?: IconTileColor
  size?: 'md' | 'lg'
}>(), {
  color: 'gray',
  size: 'md'
})
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center justify-center text-white"
    :class="[
      ICON_TILE_BG[color],
      size === 'lg' ? 'size-14 rounded-[14px]' : 'size-[29px] rounded-[7px] lg:size-6 lg:rounded-[6px]'
    ]"
    aria-hidden="true"
  >
    <UIcon
      :name="icon"
      :class="size === 'lg' ? 'size-8' : 'size-[18px] lg:size-[15px]'"
    />
  </span>
</template>
