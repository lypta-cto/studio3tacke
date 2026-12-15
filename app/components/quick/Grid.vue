<script setup lang="ts">
import type { QuickAction, QuickGroup } from '~/composables/useQuickActions'

/**
 * The quick actions as small labelled groups of tiles: a group of two sits
 * beside the next one of two, a larger group takes the row (its tiles share
 * it evenly); a group with no label (the four daily ones on top of the "+")
 * gets no heading. Home shows it
 * on the page (white tiles with a hairline ring that lift under the
 * pointer); the "+" shows the same grid on its platter, so both entry points
 * agree. Each tile wears its soft coloured tile; the prominent action (the
 * walk-in) sits on the accent's wash with a solid tile.
 *
 *   <QuickGrid :groups="groups" @select="run" />
 */
withDefaults(defineProps<{
  groups: QuickGroup[]
  /** On a sheet's platter: tiles on the grouped fill, the glyph always over the word */
  inSheet?: boolean
}>(), {
  inSheet: false
})

const emit = defineEmits<{ select: [QuickAction] }>()
</script>

<template>
  <div
    class="grid grid-cols-4 gap-x-3"
    :class="inSheet ? 'gap-y-3' : 'gap-y-4'"
  >
    <section
      v-for="group in groups"
      :key="group.id"
      class="min-w-0"
      :class="group.actions.length > 2 ? 'col-span-4' : 'col-span-2'"
      :aria-label="group.label"
    >
      <h3
        v-if="group.label"
        class="truncate px-1 pb-2 text-[12px] leading-4 font-medium text-ink-3"
      >
        {{ group.label }}
      </h3>
      <div
        class="grid gap-2 sm:gap-3"
        :style="{ gridTemplateColumns: `repeat(${group.actions.length > 2 ? group.actions.length : 2}, minmax(0, 1fr))` }"
      >
        <button
          v-for="action in group.actions"
          :key="action.id"
          type="button"
          class="group/tile flex min-h-[84px] min-w-0 flex-col items-center justify-center gap-2 rounded-2xl px-1 py-3 text-center outline-none transition-[box-shadow,background-color,transform] duration-200 active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-data/40 motion-reduce:transition-none motion-reduce:active:scale-100"
          :class="[
            inSheet ? 'min-h-[76px]' : 'sm:flex-row sm:justify-start sm:gap-2.5 sm:px-3 sm:text-start lg:min-h-14',
            action.prominent
              ? 'bg-data-soft text-data-ink shadow-[0_0_0_1px_color-mix(in_oklab,var(--ax-data)_22%,transparent)] hover:shadow-[0_0_0_1px_color-mix(in_oklab,var(--ax-data)_40%,transparent)]'
              : inSheet
                ? 'bg-subtle text-ink shadow-[0_0_0_1px_var(--wb-line)] hover:bg-(--wb-fill)'
                : 'bg-panel text-ink shadow-card hover:shadow-lift',
            action.comingSoon ? 'pointer-events-none opacity-40' : ''
          ]"
          :aria-disabled="action.comingSoon || undefined"
          @click="emit('select', action)"
        >
          <IconTile
            :icon="action.icon"
            :color="action.prominent ? 'tint' : action.color"
            :variant="action.prominent ? 'solid' : 'soft'"
            class="size-8! rounded-[9px]! [&>span]:size-[18px]! transition-transform duration-200 group-hover/tile:-translate-y-px motion-reduce:transition-none"
          />
          <span
            class="line-clamp-2 min-w-0 text-[12.5px] leading-tight sm:text-[13px]"
            :class="action.prominent ? 'font-semibold' : 'font-medium'"
          >{{ action.label }}</span>
        </button>
      </div>
    </section>
  </div>
</template>
