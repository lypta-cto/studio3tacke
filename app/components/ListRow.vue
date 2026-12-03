<script setup lang="ts">
import type { IconTileColor } from '~/utils/colors'

/**
 * One row of an inset grouped list (ListSection), as in iOS Settings:
 *
 *   [tile] Title                      value  ›
 *          subtitle
 *
 * 44pt tall at least, separators inset to where the text starts, a chevron
 * when it goes somewhere. It renders a NuxtLink (`to`), a link (`href`), a
 * button (a click listener) or a plain row — so a tap target is always the
 * whole row.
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
  /** The icon tile's colour; without it the icon is a plain tinted glyph */
  iconColor?: IconTileColor
  to?: string | Record<string, unknown>
  href?: string
  target?: string
  /** Show the disclosure chevron; defaults to on for `to` */
  chevron?: boolean
  /** An action row: title in the tint colour, no chevron ("Add participant") */
  tint?: boolean
  /** A destructive action row: title in red */
  destructive?: boolean
  /** A checkmark on the right (a choice list) */
  selected?: boolean
  disabled?: boolean
  /** Numbers in the value: tabular figures */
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
    class="group/row flex w-full min-w-0 items-center gap-3 ps-4 text-start outline-none focus-visible:bg-elevated"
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
        class="size-[22px] shrink-0 lg:size-[18px]"
        :class="destructive ? 'text-error' : 'text-primary'"
      />
    </slot>

    <!-- Everything right of the icon carries the separator, so it starts where the text does -->
    <span
      class="flex min-h-11 min-w-0 flex-1 items-center gap-2 py-2.5 pe-4 shadow-[inset_0_-0.5px_0_var(--ui-border)] group-last/row:shadow-none lg:min-h-9 lg:py-2"
    >
      <span class="min-w-0 flex-1">
        <slot>
          <span
            class="block text-body"
            :class="[
              wrap ? 'text-pretty' : 'truncate',
              destructive ? 'text-error' : tint ? 'text-primary' : 'text-highlighted'
            ]"
          >{{ title }}</span>
          <span
            v-if="subtitle || $slots.subtitle"
            class="mt-0.5 block text-subhead text-muted"
            :class="wrap ? 'text-pretty' : 'truncate'"
          >
            <slot name="subtitle">{{ subtitle }}</slot>
          </span>
        </slot>
      </span>

      <span
        v-if="(value !== undefined && value !== null && value !== '') || $slots.value"
        class="max-w-[55%] shrink-0 truncate text-end text-body text-muted"
        :class="numeric ? 'tabular-nums' : ''"
      >
        <slot name="value">{{ value }}</slot>
      </span>

      <slot name="trailing" />

      <UIcon
        v-if="selected"
        name="i-lucide-check"
        class="size-5 shrink-0 text-primary"
      />
      <UIcon
        v-if="showChevron"
        name="i-lucide-chevron-right"
        class="-me-1 size-[18px] shrink-0 text-dimmed rtl:rotate-180"
      />
    </span>
  </component>
</template>
