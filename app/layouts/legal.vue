<script setup lang="ts">
// Public by design: Google requires these pages to be readable by someone who
// has never signed in, and so does anyone deciding whether to sign in at all.
const { name: appName, load } = useWorkspace()
await load()
</script>

<template>
  <div class="min-h-svh bg-grouped pt-[env(safe-area-inset-top)]">
    <header class="s3t-bar s3t-hairline-b sticky top-0 z-20">
      <div class="mx-auto flex h-12 max-w-2xl items-center px-4 sm:px-6">
        <NuxtLink
          to="/login"
          class="-ms-1 flex min-h-11 items-center gap-0.5 text-[17px] text-primary active:opacity-50"
        >
          <UIcon
            name="i-lucide-chevron-left"
            class="size-7"
          />
          Sign in
        </NuxtLink>
      </div>
    </header>

    <main class="app-page-in mx-auto w-full max-w-2xl px-4 pt-6 pb-16 sm:px-6">
      <slot />
    </main>

    <footer class="mx-auto w-full max-w-2xl px-4 pb-[calc(2.5rem+env(safe-area-inset-bottom))] text-footnote text-muted sm:px-6">
      © {{ new Date().getFullYear() }} {{ appName }} ·
      <NuxtLink
        to="/privacy"
        class="text-primary"
      >Privacy</NuxtLink> ·
      <NuxtLink
        to="/terms"
        class="text-primary"
      >Terms</NuxtLink>
    </footer>
  </div>
</template>
