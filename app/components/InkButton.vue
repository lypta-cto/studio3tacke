<script setup lang="ts">
/**
 * The ink pill (`.ax-ink-btn`, docs/style.md → Buttons): the one dark pill
 * per screen, for the page's main action — the bar's "+ New", a sheet's
 * Save. Every other button is a page button (`UButton color="neutral"
 * variant="outline"`) or a grey icon button. 32px; under a finger its
 * target is 44px. `compact` drops the label below `sm` (a round "+").
 *
 *   <InkButton icon="i-lucide-plus" label="New" @click="open = true" />
 *   <InkButton label="Save" type="submit" form="line-form" :loading="saving" />
 */
const props = withDefaults(defineProps<{
  label?: string
  icon?: string
  to?: string
  type?: 'button' | 'submit'
  form?: string
  disabled?: boolean
  loading?: boolean
  /** The label only from `sm` up; a round icon button on a phone */
  compact?: boolean
}>(), {
  label: undefined,
  icon: undefined,
  to: undefined,
  type: 'button',
  form: undefined,
  disabled: false,
  loading: false,
  compact: false
})

const NuxtLink = resolveComponent('NuxtLink')
const tag = computed(() => (props.to && !props.disabled ? NuxtLink : 'button'))
</script>

<template>
  <component
    :is="tag"
    :to="tag === 'button' ? undefined : to"
    :type="tag === 'button' ? type : undefined"
    :form="tag === 'button' ? form : undefined"
    :disabled="tag === 'button' ? (disabled || loading) : undefined"
    class="ax-ink-btn relative shrink-0 before:absolute before:-inset-1.5 disabled:cursor-default disabled:opacity-45 pointer-coarse:before:-inset-2"
    :class="compact && 'max-sm:w-8 max-sm:justify-center max-sm:px-0'"
    :aria-busy="loading || undefined"
  >
    <UIcon
      v-if="loading"
      name="i-lucide-loader-circle"
      class="ax-i animate-spin"
    />
    <UIcon
      v-else-if="icon"
      :name="icon"
      class="ax-i"
    />
    <span
      v-if="label || $slots.default"
      :class="compact && 'max-sm:sr-only'"
    ><slot>{{ label }}</slot></span>
  </component>
</template>
