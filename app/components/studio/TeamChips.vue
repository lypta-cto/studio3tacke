<script setup lang="ts">
/**
 * Who ran it: the team as chips — tap to add or take off, as many as ran it
 * (Milica, Tijana, Stefan). The ids go to the API as `team_ids`.
 *
 *   <StudioTeamChips v-model="form.team_ids" />
 */
const model = defineModel<string[]>({ default: () => [] })

const { team, ensure } = useLookups()
onMounted(() => ensure('team'))

// An archived member already on it stays shown
const members = computed(() => team.value.filter(t => t.active || model.value.includes(t.id)))

function toggle(id: string) {
  model.value = model.value.includes(id) ? model.value.filter(m => m !== id) : [...model.value, id]
}
</script>

<template>
  <div
    class="flex flex-wrap gap-2"
    role="group"
    aria-label="Who ran it"
  >
    <button
      v-for="member in members"
      :key="member.id"
      type="button"
      class="flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors pointer-coarse:min-h-11"
      :class="model.includes(member.id) ? 'bg-ink-fill text-on-ink' : 'bg-panel text-ink shadow-[inset_0_0_0_1px_var(--wb-line-strong)] hover:bg-subtle'"
      :aria-pressed="model.includes(member.id)"
      @click="toggle(member.id)"
    >
      <UIcon
        v-if="model.includes(member.id)"
        name="i-lucide-check"
        class="size-4"
      />
      {{ member.name }}
    </button>
    <span
      v-if="!members.length"
      class="text-subhead text-ink-3"
    >No team yet — add them in Settings.</span>
  </div>
</template>
