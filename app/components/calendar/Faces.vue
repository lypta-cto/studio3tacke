<script setup lang="ts">
import type { TeamBrief } from '~/composables/useStudio'

/**
 * Who works it, as small overlapping faces (initials on grey): the team on
 * a slot, a session, a calendar block. `size="xs"` for a calendar block.
 *
 *   <CalendarFaces :team="session.team" />
 */
withDefaults(defineProps<{
  team: TeamBrief[]
  size?: 'xs' | 'sm'
  /** Show at most this many, then "+2" */
  max?: number
}>(), {
  size: 'sm',
  max: 3
})
</script>

<template>
  <span
    v-if="team.length"
    class="inline-flex shrink-0 items-center"
    :title="team.map(t => t.name).join(', ')"
    :aria-label="`Works it: ${team.map(t => t.name).join(', ')}`"
  >
    <span
      v-for="(member, index) in team.slice(0, max)"
      :key="member.id"
      class="ax-face"
      :class="[
        size === 'xs' ? 'size-4! text-[7.5px]! ring-1 ring-(--wb-panel)' : 'ax-face--sm ring-2 ring-(--wb-panel)',
        index > 0 && (size === 'xs' ? '-ms-1' : '-ms-1.5')
      ]"
      aria-hidden="true"
    >{{ initialsOf(member.name) }}</span>
    <span
      v-if="team.length > max"
      class="ms-1 text-[11px] text-ink-3 tabular-nums"
      aria-hidden="true"
    >+{{ team.length - max }}</span>
  </span>
</template>
