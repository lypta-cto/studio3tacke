<script setup lang="ts">
// Keeps the browser chrome the colour of the page (light / dark)
useApplyTheme()

// Falls back to app.config.ts until the workspace loads
const { name: appName } = useWorkspace()

// The session is restored from the API's httpOnly cookie on the client, so
// hold the shell back until we know who (if anyone) is signed in — otherwise
// the dashboard flashes before the middleware can redirect to /login.
const { ready } = useAuth()
const showApp = computed(() => import.meta.server || ready.value)

useHead({
  titleTemplate: title => (title ? `${title} · ${appName.value}` : appName.value),
  htmlAttrs: {
    lang: 'en'
  }
})
</script>

<template>
  <UApp :toaster="{ position: 'top-center', duration: 3000 }">
    <NuxtLayout v-if="showApp">
      <NuxtPage />
    </NuxtLayout>

    <div
      v-else
      class="flex min-h-svh items-center justify-center bg-grouped"
    >
      <AppLogoMark class="size-10 animate-pulse text-primary" />
    </div>
  </UApp>
</template>
