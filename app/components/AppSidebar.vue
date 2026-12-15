<script setup lang="ts">
import type { NavSection } from '~/composables/useNavigation'

/**
 * The desk sidebar (lg and up; phones get the TabBar) — Clean's sidebar
 * (`.ax-side`, docs/style.md → Shell), kept warm:
 *
 * - white, 224px, a hairline on its edge; the studio's logo and name on top;
 * - **Today · Calendar · People · Money** (her day), then a quieter group
 *   under a small grey heading (Courses, Events, Vouchers, Sales, Invoices:
 *   grey glyphs until current). A heading folds its section (the chevron is
 *   always there); a fold is remembered in the cookie `s3t-nav-folded`, and
 *   a folded section opens by itself when you land on one of its pages;
 * - 32px rows: a Phosphor-fill glyph in the area's colour, the 13px label, a
 *   quiet count; the current page ink on the grey pill (AppSidebarLink);
 * - Settings above the foot, the signed-in person at the foot (their menu
 *   holds Profile and Sign out).
 */
const { sections, settingsLink, foldedGroups, isActive } = useNavigation()
const route = useRoute()

// Cookies of earlier sidebars: the open list (replaced by the folded one) and
// the resizable sidebar's sizes — this one has a fixed width
const legacyOpen = useCookie('s3t-nav-open')
if (legacyOpen.value !== undefined) {
  legacyOpen.value = null
}
for (const pair of document.cookie.split('; ')) {
  const key = pair.split('=')[0]
  if (key?.startsWith('s3t-dashboard-sidebar')) {
    document.cookie = `${key}=; max-age=0; path=/`
  }
}

const isOpen = (section: NavSection) => !section.label || !foldedGroups.value.includes(section.id)

function unfold(section: NavSection) {
  if (foldedGroups.value.includes(section.id)) {
    foldedGroups.value = foldedGroups.value.filter(id => id !== section.id)
  }
}

function toggle(section: NavSection) {
  if (isOpen(section)) {
    foldedGroups.value = [...foldedGroups.value, section.id]
  } else {
    unfold(section)
  }
}

const holdsCurrent = (section: NavSection) => section.items.some(item => isActive(item.to))

// Never hide where you are: landing on a page in a folded section opens it
watch(() => route.path, () => {
  sections.value.filter(holdsCurrent).forEach(unfold)
}, { immediate: true })
</script>

<template>
  <aside
    class="ax-side hidden lg:flex"
    aria-label="Main"
  >
    <!-- The studio: its logo and name (wraps to two lines rather than cut) -->
    <div class="ax-side__head">
      <AppLogo class="w-full" />
    </div>

    <nav
      class="ax-side__nav s3t-scroll"
      aria-label="Pages"
    >
      <section
        v-for="section in sections"
        :key="section.id"
        :aria-label="section.label"
        :class="section.quiet && 'mt-3'"
      >
        <button
          v-if="section.label"
          type="button"
          class="ax-side__heading group/heading flex w-full items-center gap-1 rounded-md text-start outline-none transition-colors duration-150 hover:text-ink-2 focus-visible:ring-2 focus-visible:ring-data/50 pointer-coarse:min-h-11"
          :aria-expanded="isOpen(section)"
          :aria-controls="`nav-section-${section.id}`"
          @click="toggle(section)"
        >
          <span class="truncate">{{ section.label }}</span>
          <!-- Always there, so a folded heading still reads as "open me" -->
          <UIcon
            name="i-lucide-chevron-down"
            class="ms-auto size-3 shrink-0 opacity-60 transition-transform duration-200 group-hover/heading:opacity-100 motion-reduce:transition-none"
            :class="!isOpen(section) && '-rotate-90'"
          />
        </button>

        <!-- Folds by its rows' height, so it slides instead of jumping; a
             folded section is inert, so Tab skips what can't be seen -->
        <div
          :id="`nav-section-${section.id}`"
          class="grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none"
          :class="isOpen(section) ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
          :inert="!isOpen(section) || undefined"
        >
          <ul class="flex min-h-0 flex-col gap-px overflow-hidden">
            <li
              v-for="item in section.items"
              :key="item.to"
            >
              <AppSidebarLink
                :item="item"
                :active="isActive(item.to)"
                :quiet="section.quiet"
              />
            </li>
          </ul>
        </div>
      </section>
    </nav>

    <div class="px-3.5 pb-2">
      <AppSidebarLink
        :item="settingsLink"
        :active="isActive(settingsLink.to)"
      />
    </div>

    <div class="ax-side__foot !px-2.5 !py-2">
      <UserMenu
        wide
        class="w-full"
      />
    </div>
  </aside>
</template>
