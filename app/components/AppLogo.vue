<script setup lang="ts">
defineProps<{
  /** Hide the wordmark and render the mark only (collapsed sidebar) */
  collapsed?: boolean
}>()

// Falls back to app.config.ts until the workspace has loaded
const { name } = useWorkspace()
</script>

<template>
  <!-- The mark on its tint tile heads the sidebar; collapsed, it sits on the rail's centre line.
       The studio's name is never cut to an ellipsis on one line: it wraps
       onto a second (14px, tight) when it doesn't fit, as a macOS sidebar
       title does -->
  <NuxtLink
    to="/"
    class="flex min-w-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
    :class="collapsed && 'justify-center px-0!'"
    :aria-label="name || 'Home'"
  >
    <span class="flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-primary text-white">
      <AppLogoMark class="size-5" />
    </span>

    <span
      v-if="!collapsed"
      class="line-clamp-2 min-w-0 flex-1 text-[14px] leading-[17px] font-semibold text-pretty break-words text-highlighted"
    >
      {{ name }}
    </span>
  </NuxtLink>
</template>
