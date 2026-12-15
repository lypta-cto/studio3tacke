<script setup lang="ts">
import type { IconTileColor } from '~/utils/colors'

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
 * An action sheet: choices on a white floating platter (each a 48px row with
 * a soft coloured tile), at the bottom of the screen on a phone with Cancel
 * on its own platter below, centred on a wider screen. For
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
        wide ? 'sm:w-[30rem]' : 'sm:w-80',
        'sm:data-[state=open]:animate-[s3t-fade-in_150ms_ease-out] sm:data-[state=closed]:animate-[s3t-fade-out_120ms_ease-in]'
      ]
    }"
  >
    <template #content>
      <div class="flex flex-col gap-2">
        <div class="overflow-hidden rounded-2xl bg-(--wb-raised) shadow-float">
          <div
            v-if="title || message"
            class="border-b border-line px-4 py-3"
          >
            <p
              v-if="title"
              class="text-[13px] font-semibold text-ink"
            >
              {{ title }}
            </p>
            <p
              v-if="message"
              class="mt-0.5 text-[12px] text-ink-3"
            >
              {{ message }}
            </p>
          </div>
          <slot />
          <div
            v-if="!$slots.default"
            class="p-1.5"
          >
            <button
              v-for="(action, index) in actions"
              :key="index"
              type="button"
              class="flex min-h-12 w-full items-center gap-3 rounded-xl px-2.5 text-start text-[14px] font-medium outline-none transition-colors duration-150 hover:bg-subtle focus-visible:bg-subtle active:bg-(--wb-fill-strong) sm:min-h-11 sm:text-[13px]"
              :class="[
                action.destructive ? 'text-alert-ink' : 'text-ink',
                action.disabled ? 'pointer-events-none opacity-40' : ''
              ]"
              :aria-disabled="action.disabled || undefined"
              @click="select(action)"
            >
              <IconTile
                v-if="action.icon"
                :icon="action.icon"
                :color="action.destructive ? 'red' : (action.color ?? 'gray')"
              />
              <span class="min-w-0 flex-1 truncate">{{ action.label }}</span>
              <span
                v-if="action.hint"
                class="text-[12px] font-normal text-ink-3"
              >{{ action.hint }}</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          class="min-h-12 w-full rounded-2xl bg-(--wb-raised) text-[14px] font-semibold text-ink shadow-float outline-none transition-colors hover:bg-subtle focus-visible:ring-2 focus-visible:ring-data/40 sm:hidden"
          @click="open = false"
        >
          {{ cancelLabel }}
        </button>
      </div>
    </template>
  </UModal>
</template>
