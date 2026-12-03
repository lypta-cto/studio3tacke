<script setup lang="ts">
/** One button of a contact card's action row */
export interface PersonAction {
  label: string
  icon: string
  /** A link out (tel:, mailto:, Instagram) */
  href?: string
  onSelect?: () => unknown
  /** Greyed out: nothing to do it with (no phone number yet) */
  disabled?: boolean
}

/**
 * The row of buttons under a contact card's header in iOS Contacts
 * (message · call · video · mail): equal tiles on the cell surface, a tinted
 * glyph over a small label. A greyed tile says what is missing rather than
 * disappearing, so the row keeps its shape.
 */
defineProps<{
  actions: PersonAction[]
}>()
</script>

<template>
  <div
    class="grid auto-cols-fr grid-flow-col gap-1.5 sm:gap-2"
    role="group"
    aria-label="Actions"
  >
    <component
      :is="action.disabled ? 'span' : action.href ? 'a' : 'button'"
      v-for="action in actions"
      :key="action.label"
      :type="!action.disabled && !action.href ? 'button' : undefined"
      :href="action.disabled ? undefined : action.href"
      :target="action.href?.startsWith('http') ? '_blank' : undefined"
      :rel="action.href?.startsWith('http') ? 'noopener' : undefined"
      :aria-disabled="action.disabled || undefined"
      class="flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-section bg-default px-0.5 py-2 outline-none focus-visible:ring-2 focus-visible:ring-primary/40 lg:min-h-13"
      :class="action.disabled ? 'cursor-default text-dimmed' : 'cursor-pointer text-primary transition-[opacity,filter] duration-150 active:opacity-60 hover:brightness-[0.97] dark:hover:brightness-125'"
      @click="!action.disabled && action.onSelect?.()"
    >
      <UIcon
        :name="action.icon"
        class="size-5 shrink-0 lg:size-[18px]"
      />
      <span class="w-full truncate text-center text-caption-2 font-medium sm:text-caption-1">{{ action.label }}</span>
    </component>
  </div>
</template>
