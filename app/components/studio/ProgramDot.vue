<script setup lang="ts">
/** A program's colour as a small dot, wherever its name appears. */
const props = defineProps<{ color: string | null | undefined }>()
const classes = computed(() => programColor(props.color).dot)
</script>

<template>
  <span
    class="inline-block size-2.5 shrink-0 rounded-full"
    :class="classes"
    aria-hidden="true"
  />
</template>
