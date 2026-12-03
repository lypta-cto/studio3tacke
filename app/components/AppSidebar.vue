<script setup lang="ts">
import type { NavSection } from '~/composables/useNavigation'

/**
 * The Mac / iPad-landscape sidebar (lg and up; phones get the TabBar). The
 * CTO app's source list, pushed further toward macOS:
 *
 * - a translucent, blurred surface (vibrancy) over the window's canvas;
 * - Home on top, then sections under small quiet headings with a
 *   disclosure chevron, as in Finder: open by default, a fold is remembered
 *   (cookie `s3t-nav-folded`), and a folded section opens by itself when
 *   you land on one of its pages;
 * - tinted glyphs, 13px labels, the current page on a rounded accent pill;
 * - Settings and Sign out in a footer of their own;
 * - collapsed, a centred icon rail: links with tooltips, a section as one
 *   glyph whose entries open in a popover on hover.
 */
const { sections, settingsLink, foldedGroups, isActive } = useNavigation()
const { logout } = useAuth()
const route = useRoute()

// The old cookie listed the *open* sections; it is replaced by the folded
// list, so drop it rather than let it linger
const legacyOpen = useCookie('s3t-nav-open')
if (legacyOpen.value !== undefined) {
  legacyOpen.value = null
}
// …and the sidebar's old per-build size cookies (see `id="main"` below)
for (const pair of document.cookie.split('; ')) {
  const key = pair.split('=')[0]
  if (key?.startsWith('s3t-dashboard-sidebar-v-')) {
    document.cookie = `${key}=; max-age=0; path=/`
  }
}

// Tracked here so the footer can be centred in the collapsed rail
const collapsed = ref(false)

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

/** A section glyph in the rail, clicked: the sidebar comes back with that section open */
function openFromRail(section: NavSection, collapse?: (value: boolean) => void) {
  unfold(section)
  collapse?.(false)
}

/** The section heading: quiet, 11px semibold, a fixed line so nothing shifts */
const headingClass = 'group/heading mt-3 flex h-6 w-full items-center gap-1 rounded-md px-2 text-start text-[11px] leading-4 font-semibold text-dimmed outline-none transition-colors duration-150 hover:bg-black/5 hover:text-muted focus-visible:ring-2 focus-visible:ring-primary/50 motion-reduce:transition-none dark:hover:bg-white/8 pointer-coarse:h-11'

/** The rail's section button: the same 40×32 box as a rail link */
const railButtonClass = 'relative mx-auto flex h-8 w-10 items-center justify-center rounded-md outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary/50 motion-reduce:transition-none pointer-coarse:size-11'
</script>

<template>
  <!-- A fixed id: without one the storage key is built from useId(), which
       changes between builds, so the width / collapsed state was forgotten
       and a new `s3t-dashboard-sidebar-v-…` cookie piled up each time -->
  <UDashboardSidebar
    id="main"
    v-model:collapsed="collapsed"
    collapsible
    resizable
    mode="slideover"
    :default-size="15"
    :min-size="13"
    :max-size="20"
    :collapsed-size="4.5"
    class="s3t-sidebar shadow-[inset_-0.5px_0_0_var(--ui-border)] transition-[width] duration-200 ease-out data-[dragging=true]:transition-none"
    :ui="{
      header: 'h-14 px-3',
      body: 's3t-scroll gap-0 px-2.5 pt-1 pb-3',
      footer: [
        'flex-col items-stretch gap-0.5 px-2.5 pt-2 pb-3 s3t-hairline-t',
        collapsed && 'items-center'
      ]
    }"
  >
    <template #header="{ collapsed: isCollapsed, collapse }">
      <!-- px-2 matches the rows' own padding, so the mark sits on the glyphs' left edge -->
      <AppLogo
        :collapsed="isCollapsed"
        class="w-full px-2"
      />

      <!-- Sits on the sidebar's right edge so it reads as "pull the panel in/out" -->
      <UTooltip
        :text="isCollapsed ? 'Show sidebar' : 'Hide sidebar'"
        :content="{ side: 'right' }"
      >
        <button
          type="button"
          class="absolute -end-3 top-4 z-20 hidden size-6 items-center justify-center rounded-full bg-default text-muted shadow-[0_0_0_0.5px_var(--ui-border),0_1px_3px_rgb(0_0_0/10%)] outline-none transition-colors hover:text-highlighted focus-visible:ring-2 focus-visible:ring-primary/50 lg:flex"
          :aria-label="isCollapsed ? 'Show sidebar' : 'Hide sidebar'"
          @click="collapse(!isCollapsed)"
        >
          <UIcon
            name="i-lucide-chevron-left"
            class="size-3.5 transition-transform duration-200 ease-out"
            :class="isCollapsed && 'rotate-180'"
          />
        </button>
      </UTooltip>
    </template>

    <template #default="{ collapsed: isCollapsed, collapse }">
      <nav aria-label="Main">
        <!-- The source list -->
        <template v-if="!isCollapsed">
          <section
            v-for="section in sections"
            :key="section.id"
            :aria-label="section.label"
          >
            <button
              v-if="section.label"
              type="button"
              :class="headingClass"
              :aria-expanded="isOpen(section)"
              :aria-controls="`nav-section-${section.id}`"
              @click="toggle(section)"
            >
              <span class="truncate">{{ section.label }}</span>
              <!-- The disclosure chevron: always there (a folded heading with
                   nothing under it must still read as "open me"), down when
                   open, right when folded; a little stronger on hover -->
              <UIcon
                name="i-lucide-chevron-right"
                class="ms-auto size-3.5 shrink-0 opacity-70 transition-[transform,opacity] duration-200 group-hover/heading:opacity-100 group-focus-visible/heading:opacity-100 motion-reduce:transition-none"
                :class="isOpen(section) && 'rotate-90'"
              />
            </button>

            <!-- Folds by its row height, so it slides instead of jumping;
                 a folded section is inert, so Tab skips what can't be seen -->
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
                  />
                </li>
              </ul>
            </div>
          </section>
        </template>

        <!-- The rail: links stay links, a section is one glyph -->
        <ul
          v-else
          class="flex flex-col items-center gap-1 pt-1"
        >
          <template
            v-for="(section, index) in sections"
            :key="section.id"
          >
            <li
              v-if="index > 0 && !sections[index - 1]?.label"
              aria-hidden="true"
              class="my-1 h-px w-6 scale-y-50 bg-(--ui-border)"
            />
            <template v-if="!section.label">
              <li
                v-for="item in section.items"
                :key="item.to"
                class="w-full"
              >
                <UTooltip
                  :text="item.label"
                  :content="{ side: 'right' }"
                >
                  <AppSidebarLink
                    :item="item"
                    :active="isActive(item.to)"
                    rail
                  />
                </UTooltip>
              </li>
            </template>
            <li
              v-else
              class="w-full"
            >
              <UPopover
                mode="hover"
                :open-delay="0"
                :close-delay="120"
                :content="{ side: 'right', align: 'start', sideOffset: 10 }"
                :ui="{ content: 'min-w-52 p-1.5' }"
              >
                <button
                  type="button"
                  :class="[railButtonClass, holdsCurrent(section) ? 'bg-primary text-white' : 'text-primary hover:bg-black/5 dark:hover:bg-white/8']"
                  :aria-label="`${section.label} — open the section`"
                  @click="openFromRail(section, collapse)"
                >
                  <UIcon
                    :name="section.icon ?? 'i-lucide-folder'"
                    class="size-[17px]"
                  />
                </button>

                <template #content>
                  <p class="px-2 pt-1 pb-1.5 text-[11px] leading-4 font-semibold text-dimmed">
                    {{ section.label }}
                  </p>
                  <ul class="flex flex-col gap-px">
                    <li
                      v-for="item in section.items"
                      :key="item.to"
                    >
                      <AppSidebarLink
                        :item="item"
                        :active="isActive(item.to)"
                      />
                    </li>
                  </ul>
                </template>
              </UPopover>
            </li>
          </template>
        </ul>
      </nav>
    </template>

    <template #footer="{ collapsed: isCollapsed }">
      <UTooltip
        :text="settingsLink.label"
        :disabled="!isCollapsed"
        :content="{ side: 'right' }"
      >
        <AppSidebarLink
          :item="settingsLink"
          :active="isActive(settingsLink.to)"
          :rail="isCollapsed"
          class="w-full"
        />
      </UTooltip>

      <!-- Sign out, quiet in grey -->
      <UTooltip
        text="Sign out"
        :disabled="!isCollapsed"
        :content="{ side: 'right' }"
      >
        <button
          type="button"
          class="flex items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-black/5 hover:text-highlighted focus-visible:ring-2 focus-visible:ring-primary/50 motion-reduce:transition-none dark:hover:bg-white/8"
          :class="isCollapsed
            ? 'mx-auto h-8 w-10 justify-center pointer-coarse:size-11'
            : 'min-h-7 w-full gap-2 px-2 py-1 text-[13px] leading-[18px] pointer-coarse:min-h-11'"
          :aria-label="isCollapsed ? 'Sign out' : undefined"
          @click="logout()"
        >
          <span class="flex size-5 shrink-0 items-center justify-center">
            <UIcon
              name="i-lucide-log-out"
              class="size-[17px]"
            />
          </span>
          <span v-if="!isCollapsed">Sign out</span>
        </button>
      </UTooltip>
    </template>
  </UDashboardSidebar>
</template>
