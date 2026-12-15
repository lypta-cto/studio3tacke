<script setup lang="ts">
/**
 * The answer to `useConfirm().confirm(…)`: a small white floating card, the
 * bold title and the message, then Cancel (a page button) and the action —
 * the ink pill, or the alert colour when it destroys something
 * (`color: 'error'`). Mounted once, in the default layout.
 */
const { state, respond } = useConfirm()

const destructive = computed(() => state.value.color === 'error')
</script>

<template>
  <UModal
    :open="state.open"
    :title="state.title"
    :description="state.description"
    :transition="false"
    :ui="{
      overlay: 'bg-(--s3t-overlay) data-[state=open]:animate-[s3t-fade-in_150ms_ease-out] data-[state=closed]:animate-[s3t-fade-out_150ms_ease-in]',
      content: 'w-[320px] max-w-[calc(100vw-2rem)] rounded-2xl bg-(--wb-raised) shadow-float overflow-hidden data-[state=open]:animate-[scale-in_200ms_var(--ease-spring)] data-[state=closed]:animate-[fade-out_150ms_ease-in]'
    }"
    @update:open="value => !value && respond(false)"
  >
    <template #content>
      <div class="px-5 pt-5 pb-4">
        <p class="text-[15px] font-semibold text-ink">
          {{ state.title }}
        </p>
        <p
          v-if="state.description"
          class="mt-1 text-[13px] text-ink-2"
        >
          {{ state.description }}
        </p>
      </div>

      <div class="flex justify-end gap-2 px-5 pb-5">
        <UButton
          :label="state.cancelLabel ?? 'Cancel'"
          color="neutral"
          variant="outline"
          @click="respond(false)"
        />
        <UButton
          :label="state.confirmLabel ?? 'Confirm'"
          :color="destructive ? 'error' : 'primary'"
          variant="solid"
          @click="respond(true)"
        />
      </div>
    </template>
  </UModal>
</template>
