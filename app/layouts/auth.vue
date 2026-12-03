<script setup lang="ts">
// Reading the workspace is public, so the login screen shows the real branding
const { load } = useWorkspace()
await load()
</script>

<template>
  <!-- One calm column on the grouped background, centred; never scrolls the page
       unless the screen is very short -->
  <div class="flex min-h-svh flex-col bg-grouped pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
    <main class="flex flex-1 items-center justify-center px-6 py-10">
      <div class="app-page-in w-full max-w-sm">
        <slot />
      </div>
    </main>
  </div>
</template>
