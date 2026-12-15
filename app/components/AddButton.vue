<script setup lang="ts">
import type { QuickAction } from '~/composables/useQuickActions'

/**
 * The one "+" (docs/v1-spec.md: "one obvious + that asks what happened").
 * The ink pill "+ New" in the top bar (a round "+" on a phone); it opens
 * *What happened?*:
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
    <InkButton
      icon="i-lucide-plus"
      label="New"
      compact
      aria-label="New — what happened?"
      aria-haspopup="dialog"
      @click="open = true"
    />

    <ActionSheet
      v-model:open="open"
      title="What happened?"
      :actions="[]"
      wide
    >
      <div class="p-3">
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
