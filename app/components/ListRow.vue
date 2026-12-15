<script setup lang="ts">
import type { IconTileColor } from '~/utils/colors'

/**
 * One row of a white card (ListSection), in the Clean look:
 *
 *   [tile] Title                      value  ›
 *          sub-line
 *
 * 48px under a finger, 44px on a desk; a hairline under every row but the
 * last; the title 500 in ink, the sub-line and the value grey, numbers in
 * Geist Mono (`numeric`); a soft coloured tile (`icon` + `icon-color`) or a
 * grey glyph (`icon` alone); a chevron when it goes somewhere. It renders a
 * NuxtLink (`to`), a link (`href`), a button (a click listener) or a plain
 * row — so a tap target is always the whole row.
 *
 *   <ListRow title="Sessions" icon="i-lucide-calendar-days" icon-color="red" to="/studio" />
 *   <ListRow title="Add participant" icon="i-lucide-plus" tint @click="…" />
 *   <ListRow title="Delete line" destructive @click="…" />
 *   <ListRow title="Cash jar" value="74,000 RSD"><template #trailing>…</template></ListRow>
 */
const props = withDefaults(defineProps<{
  title?: string | number | null
  subtitle?: string | null
  /** Secondary text on the right (the current value) */
  value?: string | number | null
  icon?: string
  /** The soft tile's colour; without it the icon is a plain grey glyph */
  iconColor?: IconTileColor
  to?: string | Record<string, unknown>
  href?: string
  target?: string
  /** Show the disclosure chevron; defaults to on for `to` */
  chevron?: boolean
  /** An action row: title in the accent, no chevron ("Add participant") */
  tint?: boolean
  /** A destructive action row: title in red */
  destructive?: boolean
  /** A checkmark on the right (a choice list) */
  selected?: boolean
  disabled?: boolean
  /** Numbers in the value: Geist Mono, tabular figures */
  numeric?: boolean
  /** Let the title wrap instead of truncating */
  wrap?: boolean
}>(), {
  title: undefined,
  subtitle: undefined,
  value: undefined,
  icon: undefined,
  iconColor: undefined,
  to: undefined,
  href: undefined,
  target: undefined,
  chevron: undefined,
  tint: false,
  destructive: false,
  selected: false,
  disabled: false,
  numeric: false,
  wrap: false
})

defineSlots<{
  /** Replaces the leading icon */
  leading?: () => unknown
  /** Replaces the title (and subtitle) block */
  default?: () => unknown
  subtitle?: () => unknown
  /** Replaces the value text */
  value?: () => unknown
  /** After the value, before the chevron: a switch, a pill, a stepper */
  trailing?: () => unknown
}>()

const attrs = useAttrs()

const tag = computed(() => {
  if (props.disabled) {
    return 'div'
  }
  if (props.to) {
    return resolveComponent('NuxtLink')
  }
  if (props.href) {
    return 'a'
  }
  return attrs.onClick ? 'button' : 'div'
})

const interactive = computed(() => !props.disabled && !!(props.to || props.href || attrs.onClick))
const showChevron = computed(() => props.chevron ?? (!!props.to && !props.tint && !props.destructive))
</script>

<template>
  <component
    :is="tag"
    :to="disabled ? undefined : to"
    :href="disabled ? undefined : href"
    :target="target"
    :type="tag === 'button' ? 'button' : undefined"
    :aria-disabled="disabled || undefined"
    class="group/row flex min-h-12 w-full min-w-0 items-center gap-3 px-4 py-2 text-start outline-none not-last:shadow-[inset_0_-1px_0_var(--wb-line)] focus-visible:bg-subtle lg:min-h-11"
    :class="[
      interactive ? 's3t-pressable cursor-pointer' : '',
      disabled ? 'opacity-45' : ''
    ]"
  >
    <slot name="leading">
      <IconTile
        v-if="icon && iconColor"
        :icon="icon"
        :color="iconColor"
      />
      <UIcon
        v-else-if="icon"
        :name="icon"
        class="size-4 shrink-0"
        :class="destructive ? 'text-alert' : tint ? 'text-data-ink' : 'text-ink-2'"
      />
    </slot>

    <span class="min-w-0 flex-1">
      <slot>
        <span
          class="block text-body"
          :class="[
            wrap ? 'text-pretty' : 'truncate',
            destructive ? 'text-alert-ink font-medium' : tint ? 'text-data-ink font-medium' : 'text-ink font-medium'
          ]"
        >{{ title }}</span>
        <span
          v-if="subtitle || $slots.subtitle"
          class="mt-px block text-subhead text-ink-3"
          :class="wrap ? 'text-pretty' : 'truncate'"
        >
          <slot name="subtitle">{{ subtitle }}</slot>
        </span>
      </slot>
    </span>

    <span
      v-if="(value !== undefined && value !== null && value !== '') || $slots.value"
      class="max-w-[55%] shrink-0 truncate text-end text-body text-ink-2"
      :class="numeric ? 'tabular-nums' : ''"
    >
      <slot name="value">{{ value }}</slot>
    </span>

    <slot name="trailing" />

    <UIcon
      v-if="selected"
      name="i-lucide-check"
      class="size-4 shrink-0 text-data-ink"
    />
    <UIcon
      v-if="showChevron"
      name="i-lucide-chevron-right"
      class="-me-1 size-4 shrink-0 text-ink-3 transition-transform duration-150 group-hover/row:translate-x-0.5 motion-reduce:transition-none rtl:rotate-180"
    />
  </component>
</template>
