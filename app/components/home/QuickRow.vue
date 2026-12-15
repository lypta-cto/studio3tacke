<script setup lang="ts">
import type { QuickAction } from '~/composables/useQuickActions'

/**
 * Today's quick actions (docs/ux-milica.md §6): the daily ones after Add
 * person — Payment in, Expense, New session — and **More** (everything
 * else, grouped, in a sheet). Add person itself is the page's one primary
 * button (the ink pill in the bar on a desk, the thumb-zone pill on a
 * phone), so it is not repeated here.
 *
 * A phone gets four equal tiles (icon over the word, 64px); a desk a row of
 * white page buttons. Payment in asks what for first, as the "+" does.
 */
const { daily, moreGroups } = useQuickActions()

const row = computed(() => daily.value.filter(action => action.id !== 'walkin'))

const moreOpen = ref(false)
const second = ref<QuickAction | null>(null)
const secondOpen = ref(false)

function run(action: QuickAction) {
  if (action.children) {
    second.value = action
    secondOpen.value = true
  } else {
    action.run?.()
  }
}

function fromMore(action: QuickAction) {
  moreOpen.value = false
  // After the sheet has started to close, so its focus trap lets go
  setTimeout(() => run(action), 120)
}

const secondActions = computed(() => (second.value?.children ?? []).map(child => ({
  label: child.label,
  icon: child.icon,
  color: child.color,
  onSelect: () => child.run?.()
})))
</script>

<template>
  <div
    v-if="row.length"
    class="grid grid-cols-4 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2"
    role="group"
    aria-label="Quick actions"
  >
    <button
      v-for="action in row"
      :key="action.id"
      type="button"
      class="s3t-quick"
      @click="run(action)"
    >
      <UIcon
        :name="action.icon"
        class="s3t-quick__icon text-ink-2"
      />
      <span class="s3t-quick__label">{{ action.label }}</span>
    </button>
    <button
      type="button"
      class="s3t-quick"
      aria-haspopup="dialog"
      @click="moreOpen = true"
    >
      <UIcon
        name="i-lucide-ellipsis"
        class="s3t-quick__icon text-ink-2"
      />
      <span class="s3t-quick__label">More</span>
    </button>

    <ActionSheet
      v-model:open="moreOpen"
      title="More"
      :actions="[]"
      wide
    >
      <QuickList
        :groups="moreGroups"
        @select="fromMore"
      />
    </ActionSheet>
    <ActionSheet
      v-model:open="secondOpen"
      :title="second?.childrenTitle ?? second?.label"
      :actions="secondActions"
    />
  </div>
</template>

<style scoped>
/* A phone: a white tile, the glyph over the word. A desk: a white page button */
.s3t-quick {
  display: flex;
  min-width: 0;
  min-height: 64px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 4px;
  border: 0;
  border-radius: 14px;
  background: var(--wb-panel);
  box-shadow: var(--wb-card-shadow);
  font: inherit;
  color: var(--wb-ink);
  cursor: pointer;
  transition: background-color 0.14s ease, box-shadow 0.14s ease, transform 0.14s ease;
}

.s3t-quick:active { transform: scale(0.97); }
.s3t-quick:focus-visible { outline: 2px solid var(--ax-data); outline-offset: 2px; }
.s3t-quick__icon { width: 20px; height: 20px; flex-shrink: 0; }
.s3t-quick__label {
  display: -webkit-box;
  max-width: 100%;
  overflow: hidden;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.2;
  text-align: center;
}

@media (hover: hover) {
  .s3t-quick:hover { box-shadow: var(--wb-lift-shadow); }
}

@media (min-width: 640px) {
  .s3t-quick {
    min-height: 40px;
    flex-direction: row;
    gap: 8px;
    padding: 0 16px 0 13px;
    border-radius: 999px;
  }

  .s3t-quick__icon { width: 16px; height: 16px; }
  .s3t-quick__label { display: block; font-size: 13px; white-space: nowrap; }
}

@media (prefers-reduced-motion: reduce) {
  .s3t-quick { transition: none; }
  .s3t-quick:active { transform: none; }
}
</style>
