<script setup lang="ts">
/**
 * AppSheet — how every form opens (docs/style.md → Form sheet). A bottom
 * sheet with a grabber on a phone (swipe down to dismiss), a centred 16px
 * sheet on a desk, both on the page grey so the white cards inside read as
 * the form. The head: Cancel (grey) on the left, the title in the middle,
 * the confirming action (Done / Add / Save) as the sheet's ink pill.
 *
 *   <AppSheet v-model:open="open" title="New program" done-label="Add" :done-disabled="!valid"
 *          :loading="saving" @done="save">
 *     <ListSection>…</ListSection>
 *   </AppSheet>
 *
 * The body sits on the page grey, so ListSections inside read as the form. `form` makes the Done button submit that form id instead of
 * emitting `done` (FormSlideover uses it: Enter in a field submits too).
 */
const props = withDefaults(defineProps<{
  title: string
  description?: string
  cancelLabel?: string
  /** The confirming action; `null` hides it (a sheet that only shows) */
  doneLabel?: string | null
  doneDisabled?: boolean
  loading?: boolean
  /** The id of a <form> in the body the Done button submits */
  form?: string
  /** Desktop width */
  size?: 'md' | 'lg'
  /** Cancel hidden: a read-only sheet closes with Done */
  hideCancel?: boolean
}>(), {
  description: undefined,
  cancelLabel: 'Cancel',
  doneLabel: 'Done',
  doneDisabled: false,
  loading: false,
  form: undefined,
  size: 'md',
  hideCancel: false
})

const emit = defineEmits<{
  done: []
  cancel: []
}>()

const open = defineModel<boolean>('open', { default: false })

defineSlots<{
  default?: () => unknown
  /** Pinned under the body (a toolbar, a big primary button) */
  footer?: () => unknown
}>()

const phone = usePhone()
const UDrawer = resolveComponent('UDrawer')
const UModal = resolveComponent('UModal')

function cancel() {
  emit('cancel')
  open.value = false
}

function done() {
  if (!props.form) {
    emit('done')
  }
}
</script>

<template>
  <component
    :is="phone ? UDrawer : UModal"
    v-model:open="open"
    :title="title"
    :description="description"
    v-bind="phone
      ? {
        direction: 'bottom',
        handle: true,
        ui: {
          content: 'max-h-[calc(100dvh-env(safe-area-inset-top)-0.5rem)] bg-page',
          container: 'gap-0 p-0',
          handle: 'mt-1.5'
        }
      }
      : {
        ui: {
          content: [size === 'lg' ? 'max-w-2xl' : 'max-w-lg', 'bg-page overflow-hidden'],
          header: 'hidden',
          body: 'p-0 sm:p-0'
        }
      }"
  >
    <template #content>
      <div class="flex min-h-0 flex-1 flex-col">
        <!-- Cancel · Title · Done -->
        <header class="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-line px-3 pt-1 pb-2.5 sm:px-4 sm:py-3">
          <span class="flex justify-start">
            <UButton
              v-if="!hideCancel"
              :label="cancelLabel"
              color="neutral"
              variant="ghost"
              size="sm"
              class="-ms-1"
              :disabled="loading"
              @click="cancel"
            />
          </span>
          <span class="min-w-0 text-center">
            <span class="block truncate text-[14px] font-semibold text-ink">{{ title }}</span>
            <span
              v-if="description"
              class="block truncate text-[12px] text-ink-3"
            >{{ description }}</span>
          </span>
          <span class="flex justify-end">
            <InkButton
              v-if="doneLabel !== null"
              :label="doneLabel"
              :type="form ? 'submit' : 'button'"
              :form="form"
              :loading="loading"
              :disabled="doneDisabled"
              @click="done"
            />
          </span>
        </header>

        <div class="s3t-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-3 sm:px-4 sm:pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6">
          <slot />
        </div>

        <div
          v-if="$slots.footer"
          class="shrink-0 px-4 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-4"
        >
          <slot name="footer" />
        </div>
      </div>
    </template>
  </component>
</template>
