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
 *   `:add="false"` hides it) and, on a Mac, the user's face.
 * - Content is one column, `max-w-3xl` (iPad Settings width) or `wide` for
 *   a screen with a dense table; it clears the phone's tab bar.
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
  /** Wide content for dense tables (Money on a Mac) */
  wide?: boolean
}>(), {
  description: undefined,
  breadcrumb: undefined,
  back: false,
  backTo: undefined,
  add: true,
  wide: false
})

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
          class="mx-auto grid h-11 w-full grid-cols-[1fr_auto_1fr] items-center gap-2 px-2 sm:px-4 lg:h-13 lg:px-8"
          :class="wide ? 'max-w-6xl' : 'max-w-3xl'"
        >
          <div class="flex min-w-0 items-center">
            <button
              v-if="back"
              type="button"
              class="-ms-1 flex min-h-11 min-w-0 items-center gap-0.5 rounded-lg pe-2 text-[17px] text-primary outline-none transition-opacity active:opacity-50 focus-visible:ring-2 focus-visible:ring-primary/40 lg:text-[15px]"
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
            class="max-w-[50vw] truncate text-center text-headline text-highlighted transition-opacity duration-200 sm:max-w-sm"
            :class="collapsed ? 'opacity-100' : 'opacity-0'"
            :aria-hidden="!collapsed"
          >
            {{ title }}
          </p>

          <div class="flex min-w-0 items-center justify-end gap-3">
            <slot name="actions" />
            <AddButton v-if="add" />
            <div class="hidden lg:block">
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
        class="app-page-in mx-auto w-full px-4 pb-[calc(50px+env(safe-area-inset-bottom)+2.5rem)] sm:px-6 lg:px-8 lg:pb-12"
        :class="wide ? 'max-w-6xl' : 'max-w-3xl'"
      >
        <div
          ref="titleEl"
          class="px-0 pt-0.5 pb-5 sm:px-0"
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
