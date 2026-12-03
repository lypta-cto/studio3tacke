<script setup lang="ts">
/**
 * The phone's tab bar (below lg): five tabs on a translucent bar over the
 * content, a hairline on top, the home indicator's safe area below. The
 * selected tab is in the tint; the rest are grey. The tabs themselves live
 * in useNavigation().tabs.
 */
const { tabs, isTabActive } = useNavigation()
</script>

<template>
  <nav
    aria-label="Tabs"
    class="s3t-bar s3t-hairline-t fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)] lg:hidden"
  >
    <ul class="mx-auto grid h-[50px] max-w-xl grid-cols-5">
      <li
        v-for="tab in tabs"
        :key="tab.to"
      >
        <NuxtLink
          :to="tab.to"
          :aria-current="isTabActive(tab) ? 'page' : undefined"
          class="flex h-full flex-col items-center justify-center gap-0.5 pt-1 outline-none transition-colors duration-150 focus-visible:bg-elevated"
          :class="isTabActive(tab) ? 'text-primary' : 'text-[#8e8e93] dark:text-[#98989d]'"
        >
          <UIcon
            :name="tab.icon"
            class="size-6"
          />
          <span class="text-[10px] leading-3 font-medium">{{ tab.label }}</span>
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>
