<script setup lang="ts" generic="T extends string | number">
import type { IconTileColor } from '~/utils/colors'

/** One chip of a page row */
export interface PageChip<V> {
  value: V
  label: string
  count?: number | null
  /** A lucide glyph before the label */
  icon?: string
  /** …or a dot in an area / program colour */
  color?: IconTileColor
  /** …or a face: a photo or initials */
  avatar?: { src?: string | null, text?: string }
}

/**
 * The page's chips (Clean's `.ax-chips` › `.ax-chip`, docs/style.md → Page
 * chips): a row between the KPI tiles and the sheet that narrows the list —
 * whose, which program, which account. White pills with a hairline, a face,
 * a glyph or a coloured dot, the label and a grey count; the picked one is
 * the ink fill. Scrolls sideways when it doesn't fit (fading at the end).
 * Click the picked chip again to clear (`clearable`).
 *
 *   <PageChips v-model="who" :items="[{ value: 'all', label: 'Everyone', count: 128, icon: 'i-lucide-users' }, …]" />
 */
const props = withDefaults(defineProps<{
  items: PageChip<T>[]
  /** Picking the picked chip again sets the model to null */
  clearable?: boolean
  label?: string
}>(), {
  clearable: false,
  label: 'Filter'
})

const model = defineModel<T | null>({ default: null })

function pick(value: T) {
  model.value = props.clearable && model.value === value ? null : value
}
</script>

<template>
  <div
    class="ax-chips"
    role="radiogroup"
    :aria-label="label"
  >
    <button
      v-for="item in items"
      :key="String(item.value)"
      type="button"
      role="radio"
      :aria-checked="model === item.value"
      class="ax-chip pointer-coarse:h-10"
      :class="[model === item.value && 'ax-chip--on', !item.avatar && !item.icon && !item.color && 'ps-3', item.icon && 'ps-2.5']"
      @click="pick(item.value)"
    >
      <span
        v-if="item.avatar"
        class="ax-face ax-face--sm"
      >
        <img
          v-if="item.avatar.src"
          :src="item.avatar.src"
          alt=""
          class="size-full object-cover"
        >
        <template v-else>{{ item.avatar.text }}</template>
      </span>
      <UIcon
        v-else-if="item.icon"
        :name="item.icon"
        class="ax-i ax-i--14 opacity-80"
      />
      <span
        v-else-if="item.color"
        class="ax-dot ms-1.5"
        :style="{ '--tone': toneVar(item.color) }"
        aria-hidden="true"
      />
      <span>{{ item.label }}</span>
      <span
        v-if="item.count !== undefined && item.count !== null"
        class="ax-chip__n"
      >{{ item.count }}</span>
    </button>
  </div>
</template>
