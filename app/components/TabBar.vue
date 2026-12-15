<script setup lang="ts">
/**
 * The phone's tab bar (below lg): five tabs on a white bar over the content,
 * a hairline on top, the home indicator's safe area below. The selected tab
 * shows its Phosphor-fill glyph in the area's colour and an ink label; the
 * rest are grey outlines. The tabs live in useNavigation().tabs.
 */
const { tabs, isTabActive } = useNavigation()
</script>

<template>
  <nav
    aria-label="Tabs"
    class="s3t-bar fixed inset-x-0 bottom-0 z-40 border-t border-line pb-[env(safe-area-inset-bottom)] lg:hidden"
  >
    <ul class="mx-auto grid h-[54px] max-w-xl grid-cols-5">
      <li
        v-for="tab in tabs"
        :key="tab.to"
      >
        <NuxtLink
          :to="tab.to"
          :aria-current="isTabActive(tab) ? 'page' : undefined"
          class="flex h-full flex-col items-center justify-center gap-1 pt-1 outline-none transition-colors duration-150 focus-visible:bg-subtle"
          :class="isTabActive(tab) ? 'text-ink' : 'text-ink-3'"
        >
          <UIcon
            :name="isTabActive(tab) ? (tab.activeIcon ?? tab.icon) : tab.icon"
            class="size-[22px]"
            :style="isTabActive(tab) && tab.color ? { color: toneVar(tab.color) } : undefined"
          />
          <span
            class="text-[10.5px] leading-3"
            :class="isTabActive(tab) ? 'font-semibold' : 'font-medium'"
          >{{ tab.label }}</span>
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>
