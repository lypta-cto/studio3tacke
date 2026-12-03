<script setup lang="ts">
defineProps<{
  /** Hide the wordmark and render the mark only (collapsed sidebar) */
  collapsed?: boolean
}>()

// Falls back to app.config.ts until the workspace has loaded
const { name } = useWorkspace()
</script>

<template>
  <!-- The mark on its tint tile heads the sidebar; collapsed, it sits on the rail's centre line -->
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
      class="truncate text-[15px] font-semibold text-highlighted"
    >
      {{ name }}
    </span>
  </NuxtLink>
</template>
