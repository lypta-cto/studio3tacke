<script setup lang="ts">
import type { IconTileColor } from '~/utils/colors'
import { ICON_TILE_TEXT } from '~/utils/colors'

/** One choice in an action sheet */
export interface SheetAction {
  label: string
  icon?: string
  /** Colours the icon (system colour name) */
  color?: IconTileColor
  /** Red: deletes or discards something */
  destructive?: boolean
  disabled?: boolean
  /** Small grey words after the label ("Coming soon") */
  hint?: string
  onSelect?: () => unknown
}

/**
 * An action sheet (iOS): choices on a rounded platter at the bottom of the
 * screen, Cancel on its own platter below; centred on a wider screen. For
 * "what do you want to do?" and for confirming a destructive choice (the
 * destructive action in red, never the default).
 *
 *   <ActionSheet v-model:open="open" title="New" :actions="[
 *     { label: 'Payment in', icon: 'i-lucide-arrow-down-left', color: 'green', onSelect: … },
 *     { label: 'Delete', destructive: true, onSelect: … }
 *   ]" />
 */
withDefaults(defineProps<{
  actions: SheetAction[]
  title?: string
  message?: string
  cancelLabel?: string
  /** A wider sheet on a Mac / iPad (for a grid in the default slot) */
  wide?: boolean
}>(), {
  title: undefined,
  message: undefined,
  cancelLabel: 'Cancel',
  wide: false
})

defineSlots<{
  /** Replaces the rows: anything else on the platter (the "+"'s grouped tiles) */
  default?: () => unknown
}>()

const open = defineModel<boolean>('open', { default: false })

function select(action: SheetAction) {
  if (action.disabled) {
    return
  }
  open.value = false
  // After the sheet has started to close, so a route change or a second
  // sheet does not fight this one's focus trap
  setTimeout(() => action.onSelect?.(), 120)
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title ?? 'Choose'"
    :description="message"
    :transition="false"
    :ui="{
      overlay: 'bg-(--s3t-overlay) data-[state=open]:animate-[s3t-fade-in_200ms_ease-out] data-[state=closed]:animate-[s3t-fade-out_150ms_ease-in]',
      content: [
        'bg-transparent shadow-none ring-0 rounded-none max-w-none overflow-visible',
        'max-sm:top-auto max-sm:left-2 max-sm:right-2 max-sm:bottom-[calc(0.5rem+env(safe-area-inset-bottom))] max-sm:w-auto max-sm:translate-x-0 max-sm:translate-y-0',
        'max-sm:data-[state=open]:animate-[s3t-sheet-up_320ms_var(--ease-spring)] max-sm:data-[state=closed]:animate-[s3t-sheet-down_200ms_ease-in]',
        wide ? 'sm:w-[28rem]' : 'sm:w-80',
        'sm:data-[state=open]:animate-[s3t-fade-in_150ms_ease-out] sm:data-[state=closed]:animate-[s3t-fade-out_120ms_ease-in]'
      ]
    }"
  >
    <template #content>
      <div class="flex flex-col gap-2">
        <div class="s3t-elevated overflow-hidden rounded-[14px] bg-(--s3t-elevated)/92 backdrop-blur-2xl">
          <div
            v-if="title || message"
            class="px-4 py-3 text-center shadow-[inset_0_-0.5px_0_var(--ui-border)]"
          >
            <p
              v-if="title"
              class="text-footnote font-semibold text-muted"
            >
              {{ title }}
            </p>
            <p
              v-if="message"
              class="mt-0.5 text-footnote text-muted"
            >
              {{ message }}
            </p>
          </div>
          <slot />
          <button
            v-for="(action, index) in $slots.default ? [] : actions"
            :key="index"
            type="button"
            class="s3t-pressable flex min-h-14 w-full items-center justify-center gap-2.5 px-4 text-[20px] outline-none not-last:shadow-[inset_0_-0.5px_0_var(--ui-border)] focus-visible:bg-elevated sm:min-h-12 sm:text-[17px]"
            :class="[
              action.destructive ? 'text-error' : 'text-primary',
              action.disabled ? 'pointer-events-none opacity-40' : ''
            ]"
            :aria-disabled="action.disabled || undefined"
            @click="select(action)"
          >
            <UIcon
              v-if="action.icon"
              :name="action.icon"
              class="size-5 shrink-0"
              :class="action.color && !action.destructive ? ICON_TILE_TEXT[action.color] : ''"
            />
            <span>{{ action.label }}</span>
            <span
              v-if="action.hint"
              class="text-footnote text-muted"
            >{{ action.hint }}</span>
          </button>
        </div>

        <button
          type="button"
          class="s3t-elevated s3t-pressable min-h-14 w-full rounded-[14px] bg-(--s3t-elevated) text-[20px] font-semibold text-primary outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:min-h-12 sm:text-[17px]"
          @click="open = false"
        >
          {{ cancelLabel }}
        </button>
      </div>
    </template>
  </UModal>
</template>
