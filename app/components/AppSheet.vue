<script setup lang="ts">
/**
 * AppSheet — how every form opens (docs/style.md). A bottom sheet with a
 * grabber on a phone (swipe down to dismiss), a centred sheet on an iPad or
 * a Mac. The header is iOS's: Cancel on the left, the title in the middle,
 * the confirming action (Done / Add / Save) on the right in bold.
 *
 *   <AppSheet v-model:open="open" title="New program" done-label="Add" :done-disabled="!valid"
 *          :loading="saving" @done="save">
 *     <ListSection>…</ListSection>
 *   </AppSheet>
 *
 * The body sits on the grouped background, so ListSections inside read as
 * an iOS form. `form` makes the Done button submit that form id instead of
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
          content: 'max-h-[calc(100dvh-env(safe-area-inset-top)-0.5rem)] bg-grouped',
          container: 'gap-0 p-0',
          handle: 'mt-1.5'
        }
      }
      : {
        ui: {
          content: [size === 'lg' ? 'max-w-2xl' : 'max-w-lg', 'bg-grouped overflow-hidden'],
          header: 'hidden',
          body: 'p-0 sm:p-0'
        }
      }"
  >
    <template #content>
      <div class="flex min-h-0 flex-1 flex-col">
        <!-- Cancel · Title · Done -->
        <header class="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-2 pt-1 pb-2 sm:px-3 sm:pt-3">
          <span class="flex justify-start">
            <UButton
              v-if="!hideCancel"
              :label="cancelLabel"
              color="primary"
              variant="ghost"
              class="font-normal"
              :disabled="loading"
              @click="cancel"
            />
          </span>
          <span class="min-w-0 text-center">
            <span class="block truncate text-headline text-highlighted">{{ title }}</span>
            <span
              v-if="description"
              class="block truncate text-footnote text-muted"
            >{{ description }}</span>
          </span>
          <span class="flex justify-end">
            <UButton
              v-if="doneLabel !== null"
              :label="doneLabel"
              color="primary"
              variant="ghost"
              :type="form ? 'submit' : 'button'"
              :form="form"
              :loading="loading"
              :disabled="doneDisabled"
              @click="done"
            />
          </span>
        </header>

        <div class="s3t-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-2 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6">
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
