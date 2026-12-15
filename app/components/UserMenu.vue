<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

/**
 * The signed-in person and their menu (Profile, Settings, Sign out). A round
 * face in the top bar; `wide` is the sidebar's foot — face, name and e-mail
 * on one 44px row (`.ax-side__who`).
 */
defineProps<{
  /** The sidebar foot: face, name and e-mail */
  wide?: boolean
}>()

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
  <UDropdownMenu
    :items="items"
    :ui="{ content: 'w-60' }"
    :content="wide ? { side: 'top', align: 'start', sideOffset: 6 } : { align: 'end', sideOffset: 8 }"
  >
    <button
      v-if="wide"
      type="button"
      class="flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-lg px-1.5 text-start outline-none transition-colors duration-150 hover:bg-(--wb-fill) focus-visible:ring-2 focus-visible:ring-data/50"
      aria-label="Open user menu"
    >
      <UAvatar
        :src="avatarUrl"
        :alt="displayName"
        :text="initials"
        size="sm"
        class="size-7 shrink-0 text-[10px] ring-1 ring-line"
      />
      <span class="ax-side__who flex-1">
        <strong>{{ displayName }}</strong>
        <span>{{ user?.email }}</span>
      </span>
      <UIcon
        name="i-lucide-chevrons-up-down"
        class="size-3.5 shrink-0 text-ink-3"
      />
    </button>
    <button
      v-else
      type="button"
      class="relative rounded-full outline-none before:absolute before:-inset-1.5 focus-visible:ring-2 focus-visible:ring-data/50"
      aria-label="Open user menu"
    >
      <UAvatar
        :src="avatarUrl"
        :alt="displayName"
        :text="initials"
        size="sm"
        class="size-7 text-[10px] ring-1 ring-line"
      />
    </button>
  </UDropdownMenu>
</template>
