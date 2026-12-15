<script setup lang="ts">
/**
 * More — the phone's fifth tab, laid out like iOS Settings: the signed-in
 * person on top, then everything the tab bar has no room for, grouped as the
 * Mac's sidebar groups it (Studio: Courses, Events, Vouchers, Sales,
 * Programs · Economy: Invoices), Settings on its own, the fine print, Sign
 * Out last. The groups come from `useNavigation().sections`, so a new page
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
            class="my-2.5 size-14 text-xl"
          />
        </template>
        <span class="block truncate text-title-3 font-semibold text-highlighted">{{ displayName }}</span>
        <span class="mt-0.5 block truncate text-subhead text-muted">{{ user?.email }}</span>
      </ListRow>
    </ListSection>

    <ListSection
      v-for="group in groups"
      :key="group.id"
      :header="group.label"
    >
      <ListRow
        v-for="link in group.items"
        :key="link.to"
        :title="link.label"
        :icon="link.glyph"
        :icon-color="link.color ?? 'gray'"
        :to="link.to"
      />
    </ListSection>

    <ListSection>
      <ListRow
        :title="settingsLink.label"
        :icon="settingsLink.glyph"
        :icon-color="settingsLink.color ?? 'gray'"
        :to="settingsLink.to"
      />
      <ListRow
        title="Privacy"
        icon="i-lucide-hand"
        icon-color="blue"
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
