<script setup lang="ts">
// Public by design: Google requires these pages to be readable by someone who
// has never signed in, and so does anyone deciding whether to sign in at all.
const { name: appName, load } = useWorkspace()
await load()
</script>

<template>
  <div class="app-canvas min-h-svh">
    <header class="flex items-center justify-between gap-3 p-6">
      <NuxtLink to="/login">
        <AppLogo />
      </NuxtLink>
      <ThemeToggle />
    </header>

    <main class="app-page-in mx-auto w-full max-w-2xl px-6 pb-20 pt-6">
      <slot />
    </main>

    <footer class="mx-auto w-full max-w-2xl px-6 pb-10 text-sm text-dimmed">
      © {{ new Date().getFullYear() }} {{ appName }} ·
      <NuxtLink
        to="/privacy"
        class="hover:text-default"
      >Privacy</NuxtLink> ·
      <NuxtLink
        to="/terms"
        class="hover:text-default"
      >Terms</NuxtLink>
    </footer>
  </div>
</template>
