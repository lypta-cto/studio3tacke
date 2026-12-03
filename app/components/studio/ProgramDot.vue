<script setup lang="ts">
/**
 * A program's colour, wherever its name appears: a small dot, or — with an
 * `icon` — an iOS icon tile (white glyph on the colour) the size of IconTile
 * (`size="lg"` for the tile heading a screen).
 */
const props = withDefaults(defineProps<{
  color: string | null | undefined
  /** Render a rounded tile with this glyph instead of a dot */
  icon?: string
  size?: 'md' | 'lg'
}>(), {
  icon: undefined,
  size: 'md'
})

const classes = computed(() => programColor(props.color).dot)
</script>

<template>
  <span
    v-if="icon"
    class="inline-flex shrink-0 items-center justify-center text-white"
    :class="[classes, size === 'lg' ? 'size-14 rounded-[14px]' : 'size-[29px] rounded-[7px] lg:size-6 lg:rounded-[6px]']"
    aria-hidden="true"
  >
    <UIcon
      :name="icon"
      :class="size === 'lg' ? 'size-8' : 'size-[18px] lg:size-[15px]'"
    />
  </span>
  <span
    v-else
    class="inline-block size-2.5 shrink-0 rounded-full"
    :class="classes"
    aria-hidden="true"
  />
</template>
