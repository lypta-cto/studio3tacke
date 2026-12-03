<script setup lang="ts">
import type { BreadcrumbItem } from '@nuxt/ui'

/**
 * Every signed-in screen (docs/style.md → AppPage): an iOS navigation bar
 * over a Large Title, the content on the grouped background below it.
 *
 * - The bar is see-through until the large title scrolls under it; then it
 *   turns into translucent material with a hairline and the title shrinks
 *   into its centre — UINavigationBar's large-title behaviour.
 * - `back` puts "‹ Previous" on the left (the previous screen's title, from
 *   `back` as a string, else the breadcrumb's last link, else "Back").
 * - The trailing side holds the page's `actions`, the one "+" (AddButton;
 *   `:add="false"` hides it) and, on a Mac, the user's face — always in
 *   that order, the face on the far right.
 * - The bar's material spans the whole panel; its items and the content
 *   share one column (`COLUMN`): the panel's full width with 16 / 24 / 32 /
 *   40 px sides (phone / tablet / Mac / wide Mac), capped at 96rem (1536 px)
 *   only on a very large display. A page that would be a lone list of rows
 *   at that width lays its sections out in a grid itself (Home, Settings).
 *   It clears the phone's tab bar.
 *
 *   <AppPage title="Programs" back="Studio" back-to="/studio">
 *     <template #actions><UButton … /></template>
 *     <ListSection>…</ListSection>
 *   </AppPage>
 */
const props = withDefaults(defineProps<{
  title: string
  /** One quiet line under the large title */
  description?: string
  /** Read for the back button's label (its last item with a `to`) */
  breadcrumb?: BreadcrumbItem[]
  /** Show the back button; a string is its label (the previous screen) */
  back?: boolean | string
  /** Where back goes when there is no history to go back through */
  backTo?: string
  /** The "+" in the bar (on by default) */
  add?: boolean
}>(), {
  description: undefined,
  breadcrumb: undefined,
  back: false,
  backTo: undefined,
  add: true
})

/**
 * The one column the bar's items and the content share, so the back button,
 * the large title and the sections start on the same line and the avatar
 * ends where the sections end. Change it here only (docs/style.md → AppPage).
 */
const COLUMN = 'mx-auto w-full max-w-[96rem] px-4 sm:px-6 lg:px-8 xl:px-10'

defineSlots<{
  /** Buttons in the navigation bar, before the "+" */
  actions?: () => unknown
  /** Under the large title, above the content (a segmented control, a search field) */
  header?: () => unknown
  /** Page body */
  default?: () => unknown
}>()

useHead({ title: () => props.title })

const router = useRouter()

const backLink = computed(() => [...(props.breadcrumb ?? [])].reverse().find(item => item.to && item.to !== '/' && item.label))

const backLabel = computed(() => {
  if (typeof props.back === 'string') {
    return props.back
  }
  return backLink.value?.label ?? 'Back'
})

function goBack() {
  // A screen opened from a link (or a reload) has nothing to go back to
  if (window.history.state?.back) {
    router.back()
    return
  }
  const to = props.backTo ?? (backLink.value?.to as string | undefined) ?? '/'
  router.push(to)
}

// --- The large title collapsing into the bar ------------------------------------

const titleEl = useTemplateRef<HTMLElement>('titleEl')
const collapsed = ref(false)
let observer: IntersectionObserver | null = null

onMounted(() => {
  if (!titleEl.value || !('IntersectionObserver' in window)) {
    return
  }
  // The bar is 44px (52 on a Mac) under the safe area: the title counts as
  // gone once it has slid under it
  observer = new IntersectionObserver(([entry]) => {
    collapsed.value = !!entry && !entry.isIntersecting
  }, { rootMargin: '-60px 0px 0px 0px', threshold: 0 })
  observer.observe(titleEl.value)
})

onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <!-- `min-h-0` lets the body shrink inside the fixed shell so it scrolls
       instead of pushing the panel past the viewport -->
  <UDashboardPanel
    :ui="{
      root: 'min-h-0 bg-grouped',
      body: 's3t-scroll min-h-0 gap-0 p-0 sm:gap-0 sm:p-0'
    }"
  >
    <template #body>
      <!-- Navigation bar -->
      <header
        class="sticky top-0 z-30 shrink-0 pt-[env(safe-area-inset-top)] transition-[background-color,box-shadow] duration-200"
        :class="collapsed ? 's3t-bar s3t-hairline-b' : 'bg-grouped'"
      >
        <div
          class="grid h-11 grid-cols-[1fr_auto_1fr] items-center gap-2 lg:h-13"
          :class="COLUMN"
        >
          <div class="flex min-w-0 items-center">
            <!-- Pulled out so the chevron's glyph, not its box, sits on the
                 column's edge (on a phone a little outside it, as in iOS) -->
            <button
              v-if="back"
              type="button"
              class="-ms-3 flex min-h-11 min-w-0 items-center gap-0.5 rounded-lg pe-2 text-[17px] text-primary outline-none transition-opacity active:opacity-50 focus-visible:ring-2 focus-visible:ring-primary/40 lg:-ms-2 lg:text-[15px]"
              @click="goBack"
            >
              <UIcon
                name="i-lucide-chevron-left"
                class="size-7 shrink-0 lg:size-6 rtl:rotate-180"
              />
              <span class="truncate">{{ backLabel }}</span>
            </button>
          </div>

          <p
            class="max-w-[50vw] truncate text-center text-headline text-highlighted transition-opacity duration-200 sm:max-w-md"
            :class="collapsed ? 'opacity-100' : 'opacity-0'"
            :aria-hidden="!collapsed"
          >
            {{ title }}
          </p>

          <!-- Page actions · "+" · the face on the far right (Mac only; on a
               phone the account lives in More) -->
          <div class="flex min-w-0 items-center justify-end gap-3">
            <div
              v-if="$slots.actions"
              class="flex min-w-0 items-center justify-end gap-1"
            >
              <slot name="actions" />
            </div>
            <AddButton v-if="add" />
            <div class="hidden shrink-0 lg:flex">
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
        class="app-page-in pb-[calc(50px+env(safe-area-inset-bottom)+2.5rem)] lg:pb-12"
        :class="COLUMN"
      >
        <div
          ref="titleEl"
          class="pt-0.5 pb-5"
        >
          <h1 class="text-large-title text-pretty text-highlighted">
            {{ title }}
          </h1>
          <p
            v-if="description"
            class="mt-1 text-subhead text-muted"
          >
            {{ description }}
          </p>
        </div>

        <div
          v-if="$slots.header"
          class="mb-6"
        >
          <slot name="header" />
        </div>

        <div class="flex flex-col gap-7 lg:gap-8">
          <slot />
        </div>
      </div>
    </template>
  </UDashboardPanel>
</template>
