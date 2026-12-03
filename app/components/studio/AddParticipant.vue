<script setup lang="ts">
import type { Participant } from '~/composables/useStudio'

/**
 * "Add someone" on a session's roster: type a name, pick them from the
 * people already in the book (regulars first), or add the name as someone
 * new — one Enter either way. Matches the name, phone, Instagram and tags.
 */
const props = defineProps<{
  participants: Participant[]
  /** Already on this session: not offered again */
  booked: string[]
  busy?: boolean
}>()

const emit = defineEmits<{
  add: [{ participant_id?: string, name?: string }]
}>()

const text = ref('')
const focused = ref(false)
const highlight = ref(0)

const needle = computed(() => text.value.trim().toLowerCase())

const matches = computed(() => {
  if (!needle.value) {
    return []
  }
  const taken = new Set(props.booked)
  return props.participants
    .filter(p => !taken.has(p.id) && !p.archived && (
      p.name.toLowerCase().includes(needle.value)
      || (p.phone ?? '').replace(/\s/g, '').includes(needle.value.replace(/\s/g, ''))
      || (p.instagram ?? '').toLowerCase().includes(needle.value)
      || p.tags.some(tag => tag.includes(needle.value))
    ))
    .sort((a, b) =>
      Number(!a.name.toLowerCase().startsWith(needle.value)) - Number(!b.name.toLowerCase().startsWith(needle.value))
      || b.stats.visits - a.stats.visits
      || a.name.localeCompare(b.name))
    .slice(0, 6)
})

type Option = { kind: 'existing', participant: Participant } | { kind: 'new', name: string }

const options = computed<Option[]>(() => {
  const list: Option[] = matches.value.map(participant => ({ kind: 'existing', participant }))
  const exact = props.participants.some(p => p.name.toLowerCase() === needle.value)
  if (needle.value && !exact) {
    list.push({ kind: 'new', name: text.value.trim() })
  }
  return list
})

watch(needle, () => {
  highlight.value = 0
})

function choose(option: Option | undefined) {
  if (!option || props.busy) {
    return
  }
  emit('add', option.kind === 'existing' ? { participant_id: option.participant.id } : { name: option.name })
  text.value = ''
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    highlight.value = Math.min(highlight.value + 1, options.value.length - 1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    highlight.value = Math.max(highlight.value - 1, 0)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    choose(options.value[highlight.value])
  } else if (event.key === 'Escape') {
    text.value = ''
  }
}

function onBlur() {
  // Let a click on an option land first
  setTimeout(() => {
    focused.value = false
  }, 150)
}

function lastSeen(participant: Participant) {
  const last = participant.stats.last_visit
  return last ? `last ${shortDate(dayOfIso(last))}` : 'not yet came'
}
</script>

<template>
  <!-- z-30: the page's children each animate in (a stacking context apiece),
       so the list has to lift its whole block over the roster below -->
  <div class="relative z-30">
    <UInput
      v-model="text"
      icon="i-lucide-user-plus"
      placeholder="Add someone — type a name"
      class="w-full"
      :loading="busy"
      autocomplete="off"
      aria-label="Add someone to this session"
      @focus="focused = true"
      @blur="onBlur"
      @keydown="onKey"
    />
    <div
      v-if="focused && options.length"
      class="app-card absolute inset-x-0 top-full z-30 mt-1 overflow-hidden py-1 shadow-lg"
      role="listbox"
    >
      <button
        v-for="(option, index) in options"
        :key="option.kind === 'existing' ? option.participant.id : 'new'"
        type="button"
        role="option"
        :aria-selected="index === highlight"
        class="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm"
        :class="index === highlight ? 'bg-elevated' : 'hover:bg-elevated/60'"
        @mousedown.prevent="choose(option)"
        @mouseenter="highlight = index"
      >
        <template v-if="option.kind === 'existing'">
          <UIcon
            name="i-lucide-user"
            class="size-4 shrink-0 text-muted"
          />
          <span class="min-w-0 flex-1 truncate text-highlighted">{{ option.participant.name }}</span>
          <span
            v-if="option.participant.stats.regular"
            class="rounded bg-primary/15 px-1.5 text-[10px] font-semibold text-primary"
          >Regular</span>
          <span class="shrink-0 text-xs tabular-nums text-dimmed">{{ lastSeen(option.participant) }}</span>
        </template>
        <template v-else>
          <UIcon
            name="i-lucide-plus"
            class="size-4 shrink-0 text-primary"
          />
          <span class="min-w-0 flex-1 truncate">Add <span class="font-medium text-highlighted">{{ option.name }}</span> as someone new</span>
        </template>
      </button>
    </div>
  </div>
</template>
