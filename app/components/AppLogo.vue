<script setup lang="ts">
defineProps<{
  /** The mark only */
  collapsed?: boolean
}>()

// Falls back to app.config.ts until the workspace has loaded
const { name } = useWorkspace()
</script>

<template>
  <!-- The studio's logo and name head the sidebar. The name is never cut to
       an ellipsis on one line: it wraps onto a second when it doesn't fit -->
  <NuxtLink
    to="/"
    class="flex min-w-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-data/50"
    :class="collapsed && 'justify-center'"
    :aria-label="name || 'Home'"
  >
    <AppLogoMark class="size-7 ring-1 ring-line" />

    <span
      v-if="!collapsed"
      class="line-clamp-2 min-w-0 flex-1 text-[14px] leading-[17px] font-semibold tracking-[-0.01em] text-pretty break-words text-ink"
    >
      {{ name }}
    </span>
  </NuxtLink>
</template>
