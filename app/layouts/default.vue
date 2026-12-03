<script setup lang="ts">
/**
 * The signed-in shell: the Mac sidebar (lg and up) and the page, the phone's
 * tab bar (below lg), the ⌘K search palette and the one confirm alert.
 */
const { links } = useNavigation()
const { groups: appGroups } = useCommandPalette()

// Only reachable once signed in, which is exactly when the workspace is fetchable
const { load: loadWorkspace } = useWorkspace()
await loadWorkspace()

const searchGroups = computed(() => [
  {
    id: 'navigation',
    label: 'Go to',
    // Every page the sidebar offers
    items: links.value.map(({ label, icon, to }) => ({ label, icon, to }))
  },
  // Anything the app registered via useCommandPalette()
  ...appGroups.value
])
</script>

<template>
  <!-- The window's canvas: a faint warm wash the sidebar's vibrancy picks up -->
  <UDashboardGroup
    unit="rem"
    storage-key="s3t-dashboard"
    class="bg-grouped bg-[radial-gradient(60rem_40rem_at_0%_0%,color-mix(in_oklab,var(--s3t-tint)_14%,transparent),transparent_70%)]"
  >
    <AppSidebar />

    <slot />

    <TabBar />

    <UDashboardSearch
      :groups="searchGroups"
      placeholder="Search pages and commands…"
    />

    <ConfirmDialog />
  </UDashboardGroup>
</template>
