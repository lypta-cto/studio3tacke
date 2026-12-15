<script setup lang="ts">
import type { BreadcrumbItem } from '@nuxt/ui'
import type { IconTileColor } from '~/utils/colors'

/** One crumb in the top bar */
export interface PageCrumb {
  label: string
  to?: string
  /** A Phosphor-fill glyph (the page's sidebar glyph) */
  icon?: string
  /** The glyph's area colour */
  color?: IconTileColor
  /** A quiet count after the label */
  count?: number | null
}

/**
 * Every signed-in screen (docs/style.md → AppPage), in the Clean look: a
 * 44px top bar on the page grey, then the content. **No page titles** — the
 * breadcrumb names the page.
 *
 * - **Crumbs** come from `useNavigation().current`: on a list page the area
 *   (Studio, Economy) › the page, with its sidebar glyph and `count`; on a
 *   record or sub page (`back` set) the list page as a link › `title`. A
 *   `back` label that names a different screen than the sidebar entry
 *   (a booking's "Session") becomes a crumb of its own, linking `backTo`.
 *   `crumbs` replaces all of it. On a phone only the current crumb shows,
 *   after a back chevron when `back` is set.
 * - **The bar's end**: the page's `#actions` (grey icon buttons, page
 *   buttons), the one ink pill "+ New" (AddButton; `:add="false"` hides it),
 *   and on a desk the person's face.
 * - **A record page** (`back` set) shows its `title` as the record's own
 *   header (20px, with `description` under it) — content, not a page title.
 *   A list page shows `description` as one quiet line, if at all.
 * - `#header` sits above the content (a period switch, a search, chips).
 * - **Air**: 20px between blocks on a phone, 24px on a desk (calmer since
 *   2026-12-15); the content starts 20 / 28px under the bar.
 * - **Width**: the bar's items and the content share one column (`COLUMN`):
 *   the panel's full width, sides 16 / 24 / 32 / 40 px (phone / tablet /
 *   desk / wide), capped at 96rem only on a very large display.
 *
 *   <AppPage title="People" :count="clients.length">
 *     <template #actions><UButton icon="i-lucide-download" color="neutral" variant="ghost" /></template>
 *     <KpiTiles …/> <DataTable …/>
 *   </AppPage>
 */
const props = withDefaults(defineProps<{
  /** The page's name: the current crumb, the document title, a record's header */
  title: string
  /** One quiet line (a list page) or the line under a record's name */
  description?: string
  /** Read for the back button's target (its last item with a `to`) */
  breadcrumb?: BreadcrumbItem[]
  /** A record or sub page: the back chevron on a phone; a string names the previous screen */
  back?: boolean | string
  /** Where back goes when there is no history to go back through */
  backTo?: string
  /** The ink pill "+ New" in the bar (on by default) */
  add?: boolean
  /** The count after the current crumb (the list's size) */
  count?: number | null
  /** The current crumb's glyph, when it is not the sidebar's */
  icon?: string
  /** Replaces the crumbs worked out from the route */
  crumbs?: PageCrumb[]
  /** Show `title` as the record's header (default: when `back` is set) */
  heading?: boolean
}>(), {
  description: undefined,
  breadcrumb: undefined,
  back: false,
  backTo: undefined,
  add: true,
  count: undefined,
  icon: undefined,
  crumbs: undefined,
  heading: undefined
})

/**
 * The one column the bar's items and the content share, so the crumbs, the
 * tiles and the sheets start on one line. Change it here only.
 */
const COLUMN = 'mx-auto w-full max-w-[96rem] px-4 sm:px-6 lg:px-8 xl:px-10'

defineSlots<{
  /** In the bar, before the "+": grey icon buttons, a menu, page buttons */
  actions?: () => unknown
  /** Above the content: a period switch, a search, page chips */
  header?: () => unknown
  /** Page body */
  default?: () => unknown
}>()

useHead({ title: () => props.title })

const router = useRouter()
const route = useRoute()
const { current } = useNavigation()

const backLink = computed(() => [...(props.breadcrumb ?? [])].reverse().find(item => item.to && item.to !== '/' && item.label))

const isRecord = computed(() => !!props.back)
const showHeading = computed(() => props.heading ?? isRecord.value)

const trail = computed<PageCrumb[]>(() => {
  if (props.crumbs) {
    return props.crumbs
  }
  const here = current.value
  const link = here?.link
  const list: PageCrumb[] = []

  if (!link) {
    return [{ label: props.title, icon: props.icon, count: props.count }]
  }

  // A list page: the area › the page
  if (!isRecord.value && route.path === link.to) {
    if (here.section?.label) {
      list.push({ label: here.section.label })
    }
    list.push({ label: props.title, icon: props.icon ?? link.glyph, color: link.color, count: props.count })
    return list
  }

  // A record or sub page: the list page › (the screen before) › this
  list.push({ label: link.label, to: link.to, icon: link.glyph, color: link.color })
  const backTarget = props.backTo ?? (backLink.value?.to as string | undefined)
  if (typeof props.back === 'string' && props.back !== link.label && backTarget && backTarget !== link.to) {
    list.push({ label: props.back, to: backTarget })
  }
  list.push({ label: props.title, icon: props.icon, count: props.count })
  return list
})

function goBack() {
  // A screen opened from a link (or a reload) has nothing to go back to
  if (window.history.state?.back) {
    router.back()
    return
  }
  const to = props.backTo ?? (backLink.value?.to as string | undefined) ?? trail.value.at(-2)?.to ?? '/'
  router.push(to)
}
</script>

<template>
  <!-- `min-h-0` lets the body shrink inside the fixed shell so it scrolls
       instead of pushing the panel past the viewport -->
  <UDashboardPanel
    :ui="{
      root: 'min-h-0 bg-page',
      body: 's3t-scroll min-h-0 gap-0 p-0 sm:gap-0 sm:p-0'
    }"
  >
    <template #body>
      <!-- The top bar: the crumbs name the page; the actions and the ink pill on the right -->
      <header class="sticky top-0 z-30 shrink-0 border-b border-line bg-page/92 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div
          class="flex h-11 items-center justify-between gap-2"
          :class="COLUMN"
        >
          <div class="flex min-w-0 items-center gap-1">
            <!-- Back, on a phone only: on a desk the crumbs are the way back -->
            <button
              v-if="back"
              type="button"
              class="ax-icon-btn -ms-2 shrink-0 sm:hidden pointer-coarse:size-11"
              aria-label="Back"
              @click="goBack"
            >
              <UIcon
                name="i-lucide-chevron-left"
                class="size-5 rtl:rotate-180"
              />
            </button>

            <nav
              class="ax-crumbs"
              aria-label="Breadcrumb"
            >
              <template
                v-for="(crumb, index) in trail"
                :key="`${index}-${crumb.label}`"
              >
                <UIcon
                  v-if="index > 0"
                  name="i-lucide-chevron-right"
                  class="ax-crumbs__sep"
                  aria-hidden="true"
                />
                <span
                  v-if="index === trail.length - 1"
                  class="ax-crumb ax-crumb--current"
                  aria-current="page"
                >
                  <UIcon
                    v-if="crumb.icon"
                    :name="crumb.icon"
                    class="ax-i"
                    :style="crumb.color ? { color: toneVar(crumb.color) } : undefined"
                  />
                  <span class="truncate">{{ crumb.label }}</span>
                  <span
                    v-if="crumb.count !== undefined && crumb.count !== null"
                    class="ax-count"
                  >{{ crumb.count }}</span>
                </span>
                <NuxtLink
                  v-else-if="crumb.to"
                  :to="crumb.to"
                  class="ax-crumb"
                >
                  <UIcon
                    v-if="crumb.icon"
                    :name="crumb.icon"
                    class="ax-i"
                    :style="crumb.color ? { color: toneVar(crumb.color) } : undefined"
                  />
                  <span class="truncate">{{ crumb.label }}</span>
                </NuxtLink>
                <span
                  v-else
                  class="ax-crumb text-ink-2!"
                >{{ crumb.label }}</span>
              </template>
            </nav>
          </div>

          <!-- Page actions · the ink pill · the face (desk) -->
          <div class="flex shrink-0 items-center gap-1.5">
            <div
              v-if="$slots.actions"
              class="flex min-w-0 items-center justify-end gap-1"
            >
              <slot name="actions" />
            </div>
            <AddButton v-if="add" />
            <div class="ms-1 hidden shrink-0 lg:flex">
              <UserMenu />
            </div>
          </div>
        </div>
      </header>

      <!-- Keyed on the path, not the full URL: a page that keeps state in the
           query (Money's ?month=) must not replay its entrance — or lose a
           half-typed form — on every change -->
      <div
        :key="$route.path"
        class="app-page-in pt-5 pb-[calc(56px+env(safe-area-inset-bottom)+2rem)] lg:pt-7 lg:pb-14"
        :class="COLUMN"
      >
        <!-- A record's own header: its name and one line of facts -->
        <div
          v-if="showHeading"
          class="mb-4 min-w-0 lg:mb-5"
        >
          <h1 class="text-title-2 font-semibold text-pretty text-ink">
            {{ title }}
          </h1>
          <p
            v-if="description"
            class="mt-0.5 text-subhead text-ink-2"
          >
            {{ description }}
          </p>
        </div>
        <p
          v-else-if="description"
          class="mb-3 text-subhead text-ink-3"
        >
          {{ description }}
        </p>

        <div
          v-if="$slots.header"
          class="mb-5 lg:mb-6"
        >
          <slot name="header" />
        </div>

        <div class="flex flex-col gap-5 lg:gap-6">
          <slot />
        </div>
      </div>
    </template>
  </UDashboardPanel>
</template>
