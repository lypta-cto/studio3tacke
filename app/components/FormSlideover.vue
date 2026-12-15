<script setup lang="ts">
/**
 * A form in a sheet (docs/style.md → Form sheet): Cancel · title · the ink
 * pill Save in the head,
 * the fields in the body, an optional destructive "Delete …" at the bottom.
 * Enter in a field submits, like the header's Save.
 *
 *   <FormSlideover v-model:open="open" title="Edit line" submit-label="Save"
 *                  :loading="saving" :disabled="!!problem"
 *                  delete-label="Delete Line" @delete="remove" @submit="save">
 *     <ListSection>…fields…</ListSection>
 *   </FormSlideover>
 *
 * The `footer` slot is still honoured (rendered under the fields) for
 * anything that is not a delete; the old Cancel / Save footer buttons are
 * not needed any more — the header has them.
 */
withDefaults(defineProps<{
  title: string
  description?: string
  submitLabel?: string
  cancelLabel?: string
  loading?: boolean
  /** Disable the submit button — pass your form's validity */
  disabled?: boolean
  /** Shows a red "Delete …" button at the bottom of the sheet */
  deleteLabel?: string
  size?: 'md' | 'lg'
}>(), {
  description: undefined,
  submitLabel: 'Save',
  cancelLabel: 'Cancel',
  loading: false,
  disabled: false,
  deleteLabel: undefined,
  size: 'md'
})

const emit = defineEmits<{
  submit: []
  cancel: []
  delete: []
}>()

const open = defineModel<boolean>('open', { default: false })

defineSlots<{
  /** Form fields */
  default?: () => unknown
  /** Extra content under the fields */
  footer?: () => unknown
}>()

/** One id per sheet, so two open forms never submit each other */
const formId = useId()
</script>

<template>
  <AppSheet
    v-model:open="open"
    :title="title"
    :description="description"
    :cancel-label="cancelLabel"
    :done-label="submitLabel"
    :done-disabled="disabled"
    :loading="loading"
    :form="formId"
    :size="size"
    @cancel="emit('cancel')"
  >
    <form
      :id="formId"
      class="flex flex-col gap-4"
      @submit.prevent="emit('submit')"
    >
      <slot />

      <div
        v-if="$slots.footer"
        class="flex flex-col gap-2"
      >
        <slot name="footer" />
      </div>

      <ListSection v-if="deleteLabel">
        <ListRow
          :title="deleteLabel"
          destructive
          :disabled="loading"
          class="justify-center"
          @click="emit('delete')"
        />
      </ListSection>
    </form>
  </AppSheet>
</template>
