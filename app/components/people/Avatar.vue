<script setup lang="ts">
/**
 * A client's monogram, as in iOS Contacts: initials on the grey contact
 * gradient (a person: a circle; a company: a rounded square with a building).
 * `regular` adds a small tinted star badge on its corner.
 *
 *   <PeopleAvatar :name="p.name" :kind="p.kind" size="md" :regular="p.stats.regular" />
 */
const props = withDefaults(defineProps<{
  name: string
  kind?: 'person' | 'company'
  /** sm 32 · md 36 (32 on a Mac) · lg 56 · xl 80 (72 on a Mac) */
  size?: 'sm' | 'md' | 'lg' | 'xl'
  regular?: boolean
  dimmed?: boolean
}>(), {
  kind: 'person',
  size: 'md',
  regular: false,
  dimmed: false
})

const box = computed(() => ({
  sm: 'size-8 text-[12px]',
  md: 'size-9 text-[13px] lg:size-8 lg:text-[12px]',
  lg: 'size-14 text-[22px]',
  xl: 'size-20 text-[32px] lg:size-18 lg:text-[28px]'
})[props.size])

const glyph = computed(() => ({ sm: 'size-4', md: 'size-4.5 lg:size-4', lg: 'size-7', xl: 'size-10 lg:size-9' })[props.size])

const badge = computed(() => ({
  sm: 'size-3.5 -end-0.5 -bottom-0.5',
  md: 'size-4 -end-0.5 -bottom-0.5',
  lg: 'size-5 end-0 bottom-0',
  xl: 'size-6 end-0.5 bottom-0.5'
})[props.size])

const corner = computed(() => {
  if (props.kind !== 'company') {
    return 'rounded-full'
  }
  return props.size === 'xl' || props.size === 'lg' ? 'rounded-[22%]' : 'rounded-[9px]'
})
</script>

<template>
  <span
    class="relative inline-flex shrink-0"
    aria-hidden="true"
  >
    <span
      class="flex items-center justify-center bg-[linear-gradient(#a5abb9,#858994)] font-semibold leading-none tracking-tight text-white"
      :class="[box, corner, dimmed ? 'opacity-50' : '']"
    >
      <UIcon
        v-if="kind === 'company'"
        name="i-lucide-building-2"
        :class="glyph"
      />
      <template v-else>{{ initialsOf(name) || '?' }}</template>
    </span>
    <span
      v-if="regular"
      class="absolute flex items-center justify-center rounded-full bg-primary text-white ring-2"
      :class="[badge, size === 'xl' ? 'ring-(--s3t-bg)' : 'ring-(--ui-bg)']"
    >
      <UIcon
        name="i-lucide-star"
        class="size-[60%]"
      />
    </span>
  </span>
</template>
