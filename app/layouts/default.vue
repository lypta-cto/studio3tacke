<script setup lang="ts">
/**
 * The signed-in shell (docs/style.md → Shell): the sidebar (lg and up) and
 * the page on the warm grey, the phone's tab bar (below lg), the ⌘K search
 * palette and the one confirm alert.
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
  <UDashboardGroup
    unit="rem"
    storage-key="s3t-dashboard"
    class="bg-page"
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
