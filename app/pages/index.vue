<script setup lang="ts">
/**
 * Home — the first thing anyone sees after signing in.
 *
 * A banner carrying the mark, and below it the space the studio's own
 * overview will fill. Build it from the blocks in `app/components/`
 * (SheetCard for lists, ContentCard for panels, StatCard for numbers).
 */
const { user } = useAuth()
const { name: appName } = useWorkspace()

const firstName = computed(() => user.value?.full_name?.split(' ')[0] ?? null)
</script>

<template>
  <AppPage
    title="Home"
    :description="firstName ? `Welcome back, ${firstName}.` : 'Welcome back.'"
    :breadcrumb="[{ icon: 'i-lucide-house', to: '/' }, { label: 'Home' }]"
  >
    <!-- The mark, oversized and half off the card: the app's one picture -->
    <section class="app-card relative isolate overflow-hidden px-6 py-10 sm:px-10 sm:py-14">
      <div class="absolute inset-0 -z-10 bg-gradient-to-br from-primary/12 via-transparent to-primary/5" />

      <AppLogoMark
        class="pointer-events-none absolute -right-10 -top-10 -z-10 size-64 text-primary/15 sm:-right-6 sm:size-80"
      />

      <p class="text-[11px] font-semibold uppercase tracking-wide text-primary">
        {{ appName }}
      </p>
      <h2 class="mt-2 max-w-md text-2xl font-semibold text-highlighted sm:text-3xl">
        Everything the studio runs on, in one place.
      </h2>
      <p class="mt-3 max-w-md text-sm text-muted">
        Workshops, orders, customers and invoices — built one piece at a
        time, starting with whatever is hardest to keep track of today.
      </p>
    </section>

    <EmptyState
      icon="i-lucide-amphora"
      title="Nothing here yet"
      description="This is the starting point. The first section of the app goes here."
    />
  </AppPage>
</template>
