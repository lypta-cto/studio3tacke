<script setup lang="ts">
// Public by design: Google requires these pages to be readable by someone who
// has never signed in, and so does anyone deciding whether to sign in at all.
const { name: appName, load } = useWorkspace()
await load()
</script>

<template>
  <!-- The Clean reading page: the warm grey page, a frosted 44px bar with the
       mark and the way back to sign-in, one white sheet to read on -->
  <div class="min-h-svh bg-page pt-[env(safe-area-inset-top)]">
    <header class="s3t-bar s3t-hairline-b sticky top-0 z-20">
      <div class="mx-auto flex h-11 max-w-3xl items-center gap-2 px-4 sm:px-6">
        <NuxtLink
          to="/login"
          class="-ms-2 flex min-h-11 items-center gap-0.5 rounded-[10px] px-2 text-[13px] font-medium text-ink-2 transition-colors duration-150 hover:text-ink pointer-coarse:text-[15px]"
        >
          <UIcon
            name="i-lucide-chevron-left"
            class="size-4"
          />
          Sign in
        </NuxtLink>
        <span class="ms-auto flex min-w-0 items-center gap-2 text-[13px] font-semibold text-ink">
          <AppLogoMark class="size-6" />
          <span class="truncate">{{ appName }}</span>
        </span>
      </div>
    </header>

    <main class="app-page-in mx-auto w-full max-w-3xl px-4 pt-4 pb-10 sm:px-6 sm:pt-8">
      <div class="rounded-card bg-panel px-5 py-7 shadow-card sm:px-10 sm:py-10">
        <slot />
      </div>
    </main>

    <footer class="mx-auto w-full max-w-3xl px-5 pb-[calc(2.5rem+env(safe-area-inset-bottom))] text-[12px] text-ink-3 sm:px-6">
      © {{ new Date().getFullYear() }} {{ appName }} ·
      <NuxtLink
        to="/privacy"
        class="text-ink-2 underline-offset-2 hover:text-ink hover:underline"
      >Privacy</NuxtLink> ·
      <NuxtLink
        to="/terms"
        class="text-ink-2 underline-offset-2 hover:text-ink hover:underline"
      >Terms</NuxtLink>
    </footer>
  </div>
</template>
