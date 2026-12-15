<script setup lang="ts">
/**
 * The search well (Clean's `.ax-find`, docs/style.md → The sheet): a quiet
 * grey well at the end of a sheet's tabs row that widens from 220 to 300px
 * and takes the accent ring when used; a full-width line of its own on a
 * phone (16px text, so iOS doesn't zoom). "/" focuses it, Esc clears it.
 *
 *   <DataTable …><template #tabs-end><SearchWell v-model="q" placeholder="Search lines" /></template></DataTable>
 */
withDefaults(defineProps<{
  placeholder?: string
  /** Listen for "/" anywhere on the page (one per page) */
  hotkey?: boolean
}>(), {
  placeholder: 'Search',
  hotkey: true
})

const model = defineModel<string>({ default: '' })
const input = useTemplateRef<HTMLInputElement>('input')

function onKey(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null
  if (event.key === '/' && !target?.closest('input, textarea, select, [contenteditable]')) {
    event.preventDefault()
    input.value?.focus()
  }
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

function clear() {
  model.value = ''
  input.value?.blur()
}
</script>

<template>
  <label
    class="ax-find"
    :class="model && 'ax-find--on'"
  >
    <UIcon
      name="i-lucide-search"
      class="ax-find__icon"
    />
    <input
      ref="input"
      v-model="model"
      type="search"
      class="ax-find__input"
      :placeholder="placeholder"
      :aria-label="placeholder"
      @keydown.esc="clear"
    >
    <button
      v-if="model"
      type="button"
      class="ax-icon-btn size-6! rounded-md!"
      aria-label="Clear the search"
      @click="clear"
    >
      <UIcon
        name="i-lucide-x"
        class="size-3.5"
      />
    </button>
    <kbd
      v-else-if="hotkey"
      class="ax-find__kbd max-sm:hidden"
    >/</kbd>
  </label>
</template>
