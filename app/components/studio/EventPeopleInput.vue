<script setup lang="ts">
import type { AttendeeIn, Client } from '~/composables/useStudio'

/**
 * "Add a name" for an event's people: type a name and press Return, type
 * the next one — the field stays put, as in Reminders. People already in
 * the book come up under the field while typing; a tap links that profile
 * instead of making a new one. A pasted list ("Ana, Marko" or one per line)
 * adds them all. Rows of the parent's ListSection.
 *
 *   <ListSection header="People"><StudioEventPeopleInput :exclude="ids" @add="add" /></ListSection>
 */
const props = withDefaults(defineProps<{
  /** Profiles already on the event: not offered */
  exclude?: string[]
  /** Offer the Child toggle (a birthday, or child seats) */
  children?: boolean
  /** New names start as children (a birthday) */
  childByDefault?: boolean
  busy?: boolean
}>(), {
  exclude: () => [],
  children: false,
  childByDefault: false,
  busy: false
})

const emit = defineEmits<{ add: [AttendeeIn[]] }>()

const { clients, ensure } = useLookups()
onMounted(() => ensure('clients'))

const text = ref('')
const child = ref(props.childByDefault)
watch(() => props.childByDefault, (value) => {
  child.value = value
})
const focused = ref(false)
const input = useTemplateRef<{ inputRef?: HTMLInputElement }>('input')

const needle = computed(() => text.value.trim().toLowerCase())

const matches = computed<Client[]>(() => {
  if (needle.value.length < 2 || /[,\n]/.test(text.value)) {
    return []
  }
  const skip = new Set(props.exclude)
  return clients.value
    .filter(c => !c.archived && c.kind === 'person' && !skip.has(c.id) && c.name.toLowerCase().includes(needle.value))
    .sort((a, b) =>
      Number(!a.name.toLowerCase().startsWith(needle.value)) - Number(!b.name.toLowerCase().startsWith(needle.value))
      || b.stats.visits - a.stats.visits
      || a.name.localeCompare(b.name))
    .slice(0, 4)
})

function focusAgain() {
  nextTick(() => input.value?.inputRef?.focus())
}

/** Return: the name typed (or every name of a pasted list) is someone new */
function addTyped() {
  if (props.busy) {
    return
  }
  const names = text.value.split(/[,\n;]/).map(n => n.trim().replace(/\s+/g, ' ')).filter(Boolean)
  if (!names.length) {
    return
  }
  emit('add', names.map(name => ({ name, child: child.value })))
  text.value = ''
  focusAgain()
}

function pick(client: Client) {
  emit('add', [{ client_id: client.id, child: child.value }])
  text.value = ''
  focusAgain()
}

function onBlur() {
  setTimeout(() => {
    focused.value = false
  }, 150)
}
</script>

<template>
  <div class="group/row flex w-full min-w-0 items-center gap-3 ps-4">
    <UIcon
      name="i-lucide-user-plus"
      class="size-[22px] shrink-0 text-primary lg:size-[18px]"
    />
    <span class="flex min-h-11 min-w-0 flex-1 items-center gap-2 py-1 pe-3 shadow-[inset_0_-0.5px_0_var(--ui-border)] group-last/row:shadow-none lg:min-h-9">
      <UInput
        ref="input"
        v-model="text"
        variant="none"
        autocomplete="off"
        autocapitalize="words"
        enterkeyhint="next"
        placeholder="Add a name"
        class="min-w-0 flex-1"
        :ui="{ base: 'px-0' }"
        aria-label="Add a name"
        @keydown.enter.prevent="addTyped"
        @focus="focused = true"
        @blur="onBlur"
      />
      <button
        v-if="children"
        type="button"
        class="flex min-h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-footnote font-medium transition-colors"
        :class="child ? 'bg-primary text-white' : 'bg-elevated text-muted'"
        :aria-pressed="child"
        @mousedown.prevent
        @click="child = !child"
      >
        <UIcon
          name="i-lucide-baby"
          class="size-3.5"
        />
        Child
      </button>
      <UButton
        v-if="text.trim()"
        label="Add"
        color="primary"
        variant="ghost"
        size="sm"
        class="-me-1 shrink-0"
        :loading="busy"
        @mousedown.prevent
        @click="addTyped"
      />
    </span>
  </div>

  <!-- Already in the book: link the profile instead of a new one -->
  <template v-if="focused && matches.length">
    <ListRow
      v-for="client in matches"
      :key="client.id"
      :title="client.name"
      :subtitle="[client.stats.visits ? `${client.stats.visits} ${client.stats.visits === 1 ? 'visit' : 'visits'}` : 'In the book', client.phone].filter(Boolean).join(' · ')"
      @mousedown.prevent
      @click="pick(client)"
    >
      <template #leading>
        <UIcon
          name="i-lucide-user-round"
          class="size-[22px] shrink-0 text-dimmed lg:size-[18px]"
        />
      </template>
      <template #trailing>
        <span class="shrink-0 text-footnote text-primary">Link</span>
      </template>
    </ListRow>
  </template>
</template>
