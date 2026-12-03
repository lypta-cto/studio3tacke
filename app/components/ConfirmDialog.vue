<script setup lang="ts">
/**
 * The answer to `useConfirm().confirm(…)`, drawn as an iOS alert: a small
 * centred platter, bold title, the message, then Cancel and the action side
 * by side under a hairline — the action in red when it destroys something
 * (`color: 'error'`), bold otherwise. Mounted once, in the default layout.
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
      content: 'w-[270px] max-w-[calc(100vw-3rem)] rounded-[14px] bg-(--s3t-elevated)/92 backdrop-blur-2xl overflow-hidden data-[state=open]:animate-[scale-in_200ms_var(--ease-spring)] data-[state=closed]:animate-[fade-out_150ms_ease-in]'
    }"
    @update:open="value => !value && respond(false)"
  >
    <template #content>
      <div class="px-4 pt-5 pb-4 text-center">
        <p class="text-headline text-highlighted">
          {{ state.title }}
        </p>
        <p
          v-if="state.description"
          class="mt-1 text-footnote text-highlighted"
        >
          {{ state.description }}
        </p>
      </div>

      <div class="grid grid-cols-2 shadow-[inset_0_0.5px_0_var(--ui-border)]">
        <button
          type="button"
          class="s3t-pressable min-h-11 px-2 text-[17px] text-primary outline-none focus-visible:bg-elevated"
          @click="respond(false)"
        >
          {{ state.cancelLabel ?? 'Cancel' }}
        </button>
        <button
          type="button"
          class="s3t-pressable min-h-11 px-2 text-[17px] font-semibold shadow-[inset_0.5px_0_0_var(--ui-border)] outline-none focus-visible:bg-elevated"
          :class="destructive ? 'text-error' : 'text-primary'"
          @click="respond(true)"
        >
          {{ state.confirmLabel ?? 'Confirm' }}
        </button>
      </div>
    </template>
  </UModal>
</template>
