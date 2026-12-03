<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

const { user, displayName, avatarUrl, initials, logout } = useAuth()

const items = computed<DropdownMenuItem[][]>(() => [
  [{
    label: displayName.value,
    description: user.value?.email,
    type: 'label' as const,
    avatar: { src: avatarUrl.value, alt: displayName.value, text: initials.value }
  }],
  [
    { label: 'Profile', icon: 'i-lucide-user', to: '/settings' },
    { label: 'Settings', icon: 'i-lucide-settings', to: '/settings' }
  ],
  [
    { label: 'Sign out', icon: 'i-lucide-log-out', color: 'error' as const, onSelect: () => logout() }
  ]
])
</script>

<template>
  <!-- A round face in the bar; the menu is a raised Apple platter -->
  <UDropdownMenu
    :items="items"
    :ui="{ content: 'w-60' }"
    :content="{ align: 'end', sideOffset: 8 }"
  >
    <button
      type="button"
      class="relative rounded-full outline-none before:absolute before:-inset-1.5 focus-visible:ring-2 focus-visible:ring-primary/50"
      aria-label="Open user menu"
    >
      <UAvatar
        :src="avatarUrl"
        :alt="displayName"
        :text="initials"
        size="sm"
        class="size-7"
      />
    </button>
  </UDropdownMenu>
</template>
