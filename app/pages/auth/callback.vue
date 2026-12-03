<script setup lang="ts">
/**
 * Where Google sign-in lands. The backend has already set the refresh
 * cookie — one refresh call trades it for an access token, then straight
 * to the Dashboard. A failed trade falls back to the login screen.
 */
definePageMeta({ layout: 'auth' })

const { refresh } = useAuthState()

onMounted(async () => {
  const ok = await refresh()
  await navigateTo(ok ? '/' : '/login?error=google_denied', { replace: true })
})
</script>

<template>
  <div class="flex min-h-[60svh] items-center justify-center">
    <AppLogoMark class="size-10 animate-pulse text-primary" />
  </div>
</template>
