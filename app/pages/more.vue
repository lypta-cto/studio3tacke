<script setup lang="ts">
/**
 * More — the phone's fifth tab: everything the tab bar has no room for
 * (Courses, Events, Vouchers, Sales, Programs, Invoices, Settings), the
 * signed-in person, and Sign out. On a
 * Mac the sidebar shows all of it, so this page is only linked from the
 * tab bar.
 */
const { links, tabs } = useNavigation()
const { user, displayName, avatarUrl, initials, logout } = useAuth()
const { confirm } = useConfirm()

// What the tab bar does not already show
const rest = computed(() => links.value.filter(link => !tabs.some(tab => tab.to === link.to)))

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
    <ListSection>
      <ListRow
        to="/settings"
      >
        <template #leading>
          <UAvatar
            :src="avatarUrl"
            :alt="displayName"
            :text="initials"
            class="size-12 text-lg"
          />
        </template>
        <span class="block truncate text-title-3 font-medium text-highlighted">{{ displayName }}</span>
        <span class="block truncate text-subhead text-muted">{{ user?.email }}</span>
      </ListRow>
    </ListSection>

    <ListSection>
      <ListRow
        v-for="link in rest"
        :key="link.to"
        :title="link.label"
        :icon="link.icon"
        :icon-color="link.color ?? 'gray'"
        :to="link.to"
      />
    </ListSection>

    <ListSection>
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
