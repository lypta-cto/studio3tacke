<script setup lang="ts">
// Reading the workspace is public, so the login screen shows the real branding
const { name: appName, tagline, load } = useWorkspace()
await load()
</script>

<template>
  <!-- Locked to the viewport: the auth screen should never scroll the page -->
  <div class="app-canvas h-svh overflow-hidden lg:grid lg:grid-cols-2">
    <!-- Form column — scrolls internally only if the viewport is very short -->
    <div class="flex h-full flex-col overflow-y-auto">
      <header class="flex shrink-0 items-center justify-between gap-3 p-6">
        <AppLogo />
        <ThemeToggle />
      </header>

      <main class="flex flex-1 items-center justify-center px-6 py-8">
        <div class="app-page-in w-full max-w-sm">
          <slot />
        </div>
      </main>
    </div>

    <!-- Brand column — decorative, so it's dropped entirely on small screens -->
    <aside class="relative hidden h-full overflow-hidden lg:flex lg:flex-col p-12 text-white">
      <!-- Warm clay wash with the mark oversized in the corner — no photograph
           until the studio sends one of its own. -->
      <div class="absolute inset-0 bg-gradient-to-br from-brand-500 via-brand-700 to-brand-950" />
      <AppLogoMark
        class="s3t-drift pointer-events-none absolute -right-24 -top-16 size-[34rem] text-white/10"
      />

      <div class="relative mt-auto">
        <p class="text-3xl font-semibold leading-tight text-balance drop-shadow-md">
          {{ tagline }}
        </p>
        <p class="mt-4 max-w-md text-white/80 drop-shadow">
          Sign in with Google to pick up where you left off.
        </p>
      </div>

      <p class="relative mt-10 shrink-0 text-sm text-white/60">
        © {{ new Date().getFullYear() }} {{ appName }}
      </p>
    </aside>
  </div>
</template>
