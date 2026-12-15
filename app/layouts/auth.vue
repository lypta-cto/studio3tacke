<script setup lang="ts">
// Reading the workspace is public, so the login screen shows the real branding
const { load } = useWorkspace()
await load()
</script>

<template>
  <!-- The Clean sign-in: the warm grey page, one white sheet in the middle;
       never scrolls the page unless the screen is very short -->
  <div class="flex min-h-svh flex-col bg-page pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
    <main class="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
      <div class="app-page-in w-full max-w-[400px]">
        <slot />
      </div>
    </main>
  </div>
</template>
