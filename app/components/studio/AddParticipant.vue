<script setup lang="ts">
import type { Participant } from '~/composables/useStudio'

/**
 * "Add someone" on a session's roster: type a name, pick them from the
 * people already in the book (regulars first), or add the name as someone
 * new — one Enter either way. Matches the name, phone, Instagram and tags.
 *
 * Drawn as the last rows of the roster's inset section: a tint "+" field,
 * and the suggestions as rows right under it (inline, not a floating list —
 * the section clips, and on a phone inline is what iOS does).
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
  <div class="group/row">
    <!-- The field, as an action row -->
    <label class="flex min-h-11 items-center gap-3 ps-4 lg:min-h-9">
      <UIcon
        :name="busy ? 'i-lucide-loader-circle' : 'i-lucide-user-plus'"
        class="size-[22px] shrink-0 text-primary lg:size-[18px]"
        :class="busy ? 'animate-spin' : ''"
      />
      <span
        class="flex min-w-0 flex-1 items-center self-stretch pe-4"
        :class="focused && options.length ? 'shadow-[inset_0_-0.5px_0_var(--ui-border)]' : ''"
      >
        <input
          v-model="text"
          type="text"
          enterkeyhint="done"
          placeholder="Add someone — type a name"
          class="w-full min-w-0 bg-transparent py-2.5 text-body text-highlighted outline-none placeholder:text-primary/80 focus:placeholder:text-dimmed"
          autocomplete="off"
          aria-label="Add someone to this session"
          role="combobox"
          :aria-expanded="focused && options.length > 0"
          @focus="focused = true"
          @blur="onBlur"
          @keydown="onKey"
        >
      </span>
    </label>

    <!-- Suggestions: people already in the book, then "someone new" -->
    <div
      v-if="focused && options.length"
      role="listbox"
    >
      <button
        v-for="(option, index) in options"
        :key="option.kind === 'existing' ? option.participant.id : 'new'"
        type="button"
        role="option"
        :aria-selected="index === highlight"
        class="group/opt flex w-full items-center gap-3 ps-4 text-start transition-colors"
        :class="index === highlight ? 'bg-elevated' : ''"
        @mousedown.prevent="choose(option)"
        @mouseenter="highlight = index"
      >
        <UIcon
          :name="option.kind === 'existing' ? 'i-lucide-user-round' : 'i-lucide-plus'"
          class="size-[22px] shrink-0 lg:size-[18px]"
          :class="option.kind === 'existing' ? 'text-dimmed' : 'text-primary'"
        />
        <span class="flex min-h-11 min-w-0 flex-1 items-center gap-2 py-2 pe-4 shadow-[inset_0_-0.5px_0_var(--ui-border)] group-last/opt:shadow-none lg:min-h-9">
          <template v-if="option.kind === 'existing'">
            <span class="min-w-0 flex-1 truncate text-body text-highlighted">{{ option.participant.name }}</span>
            <span
              v-if="option.participant.stats.regular"
              class="shrink-0 rounded-full bg-primary/12 px-1.5 text-caption-2 font-semibold text-primary"
            >Regular</span>
            <span class="shrink-0 text-subhead tabular-nums text-muted">{{ lastSeen(option.participant) }}</span>
          </template>
          <span
            v-else
            class="min-w-0 flex-1 truncate text-body text-primary"
          >Add “{{ option.name }}” as someone new</span>
        </span>
      </button>
    </div>
  </div>
</template>
