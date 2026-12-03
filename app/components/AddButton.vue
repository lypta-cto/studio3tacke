<script setup lang="ts">
import type { QuickAction } from '~/composables/useQuickActions'

/**
 * The one "+" (docs/v1-spec.md: "one obvious + that asks what happened").
 * A filled tint circle in the navigation bar; it opens an action sheet of
 * the things that can happen — Payment in · Expense · Transfer · Session ·
 * Voucher — from useQuickActions. A choice with a second question (Payment
 * in → what for?) opens a second sheet. Hidden for people who can only look.
 */
const { actions } = useQuickActions()
const open = ref(false)
const second = ref<QuickAction | null>(null)
const secondOpen = ref(false)

function toSheet(list: QuickAction[]) {
  return list.map(action => ({
    label: action.label,
    icon: action.icon,
    color: action.color,
    disabled: action.comingSoon,
    hint: action.comingSoon ? 'Coming soon' : undefined,
    onSelect: () => {
      if (action.children) {
        second.value = action
        secondOpen.value = true
      } else {
        action.run?.()
      }
    }
  }))
}

const sheetActions = computed(() => toSheet(actions.value))
const secondActions = computed(() => toSheet(second.value?.children ?? []))
</script>

<template>
  <template v-if="actions.length">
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
      :actions="sheetActions"
    />
    <ActionSheet
      v-model:open="secondOpen"
      :title="second?.childrenTitle ?? second?.label"
      :actions="secondActions"
    />
  </template>
</template>
