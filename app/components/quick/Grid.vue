<script setup lang="ts">
import type { QuickAction, QuickGroup } from '~/composables/useQuickActions'

/**
 * The quick actions as small labelled groups of tiles, like iOS Control
 * Center: People and Sell side by side (two tiles each), then Studio and
 * Money (four each). Home shows it on the page; the "+" shows the same grid
 * on its action sheet, so both entry points agree. A prominent action (the
 * walk-in) is drawn in the tint.
 *
 *   <QuickGrid :groups="groups" @select="run" />
 */
withDefaults(defineProps<{
  groups: QuickGroup[]
  /** On the "+" sheet's platter: tiles on the grouped fill, tighter */
  inSheet?: boolean
}>(), {
  inSheet: false
})

const emit = defineEmits<{ select: [QuickAction] }>()
</script>

<template>
  <div
    class="grid grid-cols-4 gap-x-2.5"
    :class="inSheet ? 'gap-y-3' : 'gap-y-4'"
  >
    <section
      v-for="group in groups"
      :key="group.id"
      class="min-w-0"
      :class="group.actions.length > 2 ? 'col-span-4' : 'col-span-2'"
      :aria-label="group.label"
    >
      <h3 class="truncate px-1 pb-1.5 text-footnote uppercase text-muted">
        {{ group.label }}
      </h3>
      <div
        class="grid gap-2.5"
        :class="group.actions.length > 2 ? 'grid-cols-4' : 'grid-cols-2'"
      >
        <button
          v-for="action in group.actions"
          :key="action.id"
          type="button"
          class="flex min-h-[78px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-section px-1 py-2.5 text-center outline-none focus-visible:ring-2 focus-visible:ring-primary/40 lg:min-h-16"
          :class="[
            action.prominent
              ? 'bg-primary text-white transition-[filter,transform] duration-150 ease-apple active:scale-[0.97] active:brightness-90 motion-reduce:active:scale-100'
              : 's3t-pressable bg-default text-highlighted',
            action.comingSoon ? 'pointer-events-none opacity-40' : ''
          ]"
          :aria-disabled="action.comingSoon || undefined"
          @click="emit('select', action)"
        >
          <span
            v-if="action.prominent"
            class="inline-flex size-[29px] shrink-0 items-center justify-center rounded-[7px] bg-white/22 lg:size-6 lg:rounded-[6px]"
            aria-hidden="true"
          >
            <UIcon
              :name="action.icon"
              class="size-[18px] lg:size-[15px]"
            />
          </span>
          <IconTile
            v-else
            :icon="action.icon"
            :color="action.color"
          />
          <span
            class="line-clamp-2 text-footnote leading-tight"
            :class="action.prominent ? 'font-semibold' : 'font-medium'"
          >{{ action.label }}</span>
        </button>
      </div>
    </section>
  </div>
</template>
