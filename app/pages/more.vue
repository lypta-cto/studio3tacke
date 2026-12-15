<script setup lang="ts">
/**
 * More — the phone's fifth tab, in the Clean look: white cards of rows on
 * the page grey. The signed-in person on top, then everything the tab bar
 * has no room for — the sidebar's quieter group (Courses, Events, Vouchers,
 * Sales, Invoices), each with its area colour as a small soft tile;
 * Settings (Programs and the weekly schedule live there) and the fine
 * print; Sign Out
 * last, alone, in red. The groups come from `useNavigation().sections`, so a new page
 * shows up here by itself. On a Mac the sidebar shows all of it, so this page
 * is only linked from the tab bar.
 */
const { sections, settingsLink, tabs } = useNavigation()
const { user, displayName, avatarUrl, initials, logout } = useAuth()
const { confirm } = useConfirm()

const onTabBar = (to: string) => tabs.some(tab => tab.to === to)

// Each sidebar group, less what the tab bar already shows
const groups = computed(() => sections.value
  .map(section => ({ ...section, items: section.items.filter(link => !onTabBar(link.to)) }))
  .filter(section => section.items.length))

async function signOut() {
  if (await confirm({ title: 'Sign out?', description: 'You can sign back in with Google any time.', confirmLabel: 'Sign Out', color: 'error' })) {
    await logout()
  }
}
</script>

<template>
  <AppPage
    title="More"
    :add="false"
  >
    <!-- The account, as iOS Settings' account row -->
    <ListSection>
      <ListRow to="/settings">
        <template #leading>
          <UAvatar
            :src="avatarUrl"
            :alt="displayName"
            :text="initials"
            class="my-2.5 size-12 text-lg"
          />
        </template>
        <span class="block truncate text-[15px] font-semibold text-ink">{{ displayName }}</span>
        <span class="mt-0.5 block truncate text-[13px] text-ink-2">{{ user?.email }}</span>
      </ListRow>
    </ListSection>

    <ListSection
      v-for="group in groups"
      :key="group.id"
      :header="group.quiet ? undefined : group.label"
    >
      <ListRow
        v-for="link in group.items"
        :key="link.to"
        :title="link.label"
        :icon="link.icon"
        :icon-color="link.color ?? 'gray'"
        :to="link.to"
      />
    </ListSection>

    <ListSection>
      <ListRow
        :title="settingsLink.label"
        subtitle="Programs, weekly schedule, team"
        :icon="settingsLink.icon"
        :icon-color="settingsLink.color ?? 'gray'"
        :to="settingsLink.to"
      />
      <ListRow
        title="Privacy"
        icon="i-lucide-shield"
        icon-color="gray"
        to="/privacy"
      />
      <ListRow
        title="Terms"
        icon="i-lucide-file-text"
        icon-color="gray"
        to="/terms"
      />
    </ListSection>

    <ListSection>
      <ListRow
        title="Sign Out"
        destructive
        @click="signOut"
      />
    </ListSection>
  </AppPage>
</template>
