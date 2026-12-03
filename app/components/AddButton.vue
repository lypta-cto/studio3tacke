<script setup lang="ts">
import type { QuickAction } from '~/composables/useQuickActions'

/**
 * The one "+" (docs/v1-spec.md: "one obvious + that asks what happened").
 * A filled tint circle in the navigation bar; it opens *What happened?*:
 * the quick actions in their groups (People · Sell · Studio · Money) as
 * tiles, the same grid Home shows (QuickGrid). A choice with a second
 * question (Payment in → what for?) opens a second sheet. It also hosts the
 * sheets a choice opens in place (QuickSheets: the walk-in, a new person).
 * Hidden for people who can only look.
 */
const { groups } = useQuickActions()
const open = ref(false)
const second = ref<QuickAction | null>(null)
const secondOpen = ref(false)

function select(action: QuickAction) {
  open.value = false
  // After the sheet has started to close, so a route change or a second
  // sheet does not fight this one's focus trap
  setTimeout(() => {
    if (action.children) {
      second.value = action
      secondOpen.value = true
    } else {
      action.run?.()
    }
  }, 120)
}

const secondActions = computed(() => (second.value?.children ?? []).map(action => ({
  label: action.label,
  icon: action.icon,
  color: action.color,
  disabled: action.comingSoon,
  hint: action.comingSoon ? 'Coming soon' : undefined,
  onSelect: () => action.run?.()
})))
</script>

<template>
  <template v-if="groups.length">
    <UTooltip
      text="Add"
      :content="{ side: 'bottom' }"
    >
      <button
        type="button"
        class="relative inline-flex size-[30px] shrink-0 items-center justify-center rounded-full bg-primary text-white outline-none transition-transform duration-150 before:absolute before:-inset-2 active:scale-90 focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-(--s3t-bg) motion-reduce:active:scale-100 lg:size-7"
        aria-label="Add — what happened?"
        aria-haspopup="dialog"
        @click="open = true"
      >
        <UIcon
          name="i-lucide-plus"
          class="size-[18px] lg:size-4"
        />
      </button>
    </UTooltip>

    <ActionSheet
      v-model:open="open"
      title="What happened?"
      :actions="[]"
      wide
    >
      <div class="bg-grouped p-3">
        <QuickGrid
          :groups="groups"
          in-sheet
          @select="select"
        />
      </div>
    </ActionSheet>
    <ActionSheet
      v-model:open="secondOpen"
      :title="second?.childrenTitle ?? second?.label"
      :actions="secondActions"
    />

    <QuickSheets />
  </template>
</template>
