<script setup lang="ts">
import type { DtTab } from '~/utils/dataTable'

/**
 * The sheet's shell without the table (docs/style.md → The sheet): one white
 * card with the underline tabs (counts, an optional dot, `sep` before the
 * quieter ones), `#tabs-end` (the search well), the tools row (`#tools`),
 * then whatever the page draws — a calendar, fold rows, caption bands, list
 * rows — and `#foot`. For a list with columns use DataTable, which has the
 * same tabs and tools.
 *
 *   <ListSheet v-model:tab="view" :tabs="[{ key: 'month', label: 'Month' }, { key: 'week', label: 'Week' }]">
 *     <template #tools><button class="dt-pill">…</button></template>
 *     …
 *   </ListSheet>
 */
withDefaults(defineProps<{
  tabs?: DtTab[]
  tabsLabel?: string
}>(), {
  tabs: () => [],
  tabsLabel: 'View'
})

const tab = defineModel<string>('tab')
</script>

<template>
  <section class="dt">
    <div class="dt-card">
      <div
        v-if="tabs.length || $slots['tabs-end']"
        class="dt-tabs"
      >
        <div
          class="dt-tabs__list"
          role="radiogroup"
          :aria-label="tabsLabel"
        >
          <template
            v-for="item in tabs"
            :key="item.key"
          >
            <span
              v-if="item.sep"
              class="dt-tab-sep"
              aria-hidden="true"
            />
            <button
              type="button"
              role="radio"
              :aria-checked="tab === item.key"
              class="dt-tab"
              :class="tab === item.key && 'dt-tab--active'"
              @click="tab = item.key"
            >
              <span
                v-if="item.dot"
                class="ax-dot"
                :style="{ '--tone': item.dot }"
                aria-hidden="true"
              />
              {{ item.label }}
              <span
                v-if="item.n !== null && item.n !== undefined"
                class="dt-tab__n"
              >{{ item.n }}</span>
            </button>
          </template>
        </div>
        <div
          v-if="$slots['tabs-end']"
          class="dt-tabs__end"
        >
          <slot name="tabs-end" />
        </div>
      </div>

      <div
        v-if="$slots.tools"
        class="dt-tools"
      >
        <slot name="tools" />
      </div>

      <slot />

      <div
        v-if="$slots.foot"
        class="ax-foot"
      >
        <slot name="foot" />
      </div>
    </div>
  </section>
</template>
