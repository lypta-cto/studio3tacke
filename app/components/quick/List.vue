<script setup lang="ts">
import type { QuickAction, QuickGroup } from '~/composables/useQuickActions'

/**
 * The quick actions that are not daily, as grouped rows on a sheet's
 * platter (Today's More, the lower part of the "+"): a small grey group name,
 * then rows with the action's soft tile and its whole name — never cut off.
 * Two groups side by side from `sm`, one column on a phone. 48px rows under
 * a finger.
 *
 *   <QuickList :groups="moreGroups" @select="run" />
 */
defineProps<{
  groups: QuickGroup[]
}>()

const emit = defineEmits<{ select: [QuickAction] }>()
</script>

<template>
  <div class="grid gap-x-2 gap-y-3 p-1.5 sm:grid-cols-2">
    <section
      v-for="group in groups"
      :key="group.id"
      class="min-w-0"
      :aria-label="group.label"
    >
      <h3 class="px-2.5 pt-1.5 pb-1 text-[12px] font-medium text-ink-3">
        {{ group.label }}
      </h3>
      <button
        v-for="action in group.actions"
        :key="action.id"
        type="button"
        class="flex min-h-12 w-full items-center gap-3 rounded-xl px-2.5 text-start text-[14px] font-medium text-ink outline-none transition-colors duration-150 hover:bg-subtle focus-visible:bg-subtle active:bg-(--wb-fill-strong) sm:min-h-11 sm:text-[13px]"
        :class="action.comingSoon && 'pointer-events-none opacity-40'"
        :aria-disabled="action.comingSoon || undefined"
        @click="emit('select', action)"
      >
        <IconTile
          :icon="action.icon"
          :color="action.color"
        />
        <span class="min-w-0 flex-1 truncate">{{ action.label }}</span>
      </button>
    </section>
  </div>
</template>
