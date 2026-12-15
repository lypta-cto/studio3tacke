<script setup lang="ts">
import type { Client } from '~/composables/useStudio'
import type { ClientDraft } from '~/utils/client-draft'

/**
 * "Who?" in a form — the payer of a booking, a voucher's buyer, whoever
 * orders an event. Type a name: people already in the book come up under
 * the field (regulars first) and a tap picks one; otherwise the name is
 * someone new, and Phone / Instagram (and Company, where it fits) appear so
 * the profile starts with a way to reach them. Rows of an inset section,
 * as iOS does it — no floating list.
 *
 *   <StudioClientPicker v-model="form.payer" label="Payer" companies />
 */
const props = withDefaults(defineProps<{
  label?: string
  placeholder?: string
  /** Offer the Company switch for someone new */
  companies?: boolean
  /** Ask for a phone and Instagram for someone new (default on) */
  contacts?: boolean
  /** With `contacts`: the Instagram row too (default on; Add person asks only the phone) */
  instagram?: boolean
  /** Not offered (already on the session) */
  exclude?: string[]
  header?: string
  footer?: string
  /** Focus the name field when it appears (the walk-in: type straight away) */
  autofocus?: boolean
}>(), {
  label: 'Name',
  placeholder: 'Type a name',
  companies: false,
  contacts: true,
  instagram: true,
  exclude: () => [],
  header: undefined,
  footer: undefined,
  autofocus: false
})

const model = defineModel<ClientDraft>({ required: true })

const { clients, ensure } = useLookups()
onMounted(() => ensure('clients'))

const focused = ref(false)
const needle = computed(() => model.value.name.trim().toLowerCase())

const picked = computed(() => model.value.client_id ? clients.value.find(c => c.id === model.value.client_id) ?? null : null)

const matches = computed<Client[]>(() => {
  if (!needle.value || model.value.client_id) {
    return []
  }
  const skip = new Set(props.exclude)
  const flat = needle.value.replace(/\s/g, '')
  return clients.value
    .filter(c => !c.archived && !skip.has(c.id) && (
      c.name.toLowerCase().includes(needle.value)
      || (c.phone ?? '').replace(/\s/g, '').includes(flat)
      || (c.instagram ?? '').toLowerCase().includes(needle.value)
    ))
    .sort((a, b) =>
      Number(!a.name.toLowerCase().startsWith(needle.value)) - Number(!b.name.toLowerCase().startsWith(needle.value))
      || b.stats.visits - a.stats.visits
      || a.name.localeCompare(b.name))
    .slice(0, 5)
})

function choose(client: Client) {
  model.value = { ...model.value, client_id: client.id, name: client.name, kind: client.kind }
  focused.value = false
}

function clear() {
  model.value = { ...model.value, client_id: undefined, name: '', phone: '', instagram: '' }
}

function onInput(value: string) {
  model.value = { ...model.value, client_id: undefined, name: value }
}

function onBlur(event: FocusEvent) {
  const field = event.target
  setTimeout(() => {
    // A sheet opening can take the focus and hand it straight back: still typing
    if (document.activeElement !== field) {
      focused.value = false
    }
  }, 150)
}

const isNew = computed(() => !model.value.client_id && !!needle.value)

function facts(client: Client) {
  const last = client.stats.last_visit
  return [
    client.kind === 'company' ? 'Company' : null,
    client.stats.visits ? `${client.stats.visits} ${client.stats.visits === 1 ? 'visit' : 'visits'}` : null,
    last ? `last ${shortDate(dayOfIso(last))}` : null,
    client.phone
  ].filter(Boolean).join(' · ') || 'In the book'
}
</script>

<template>
  <ListSection
    :header="header"
    :footer="footer"
  >
    <!-- Someone from the book -->
    <ListRow
      v-if="model.client_id"
      :title="picked?.name ?? model.name"
      :subtitle="picked ? facts(picked) : undefined"
    >
      <template #leading>
        <span
          class="flex size-8 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(#a5abb9,#858994)] text-[12px] font-semibold text-white"
          aria-hidden="true"
        >{{ initialsOf(picked?.name ?? model.name) }}</span>
      </template>
      <template #trailing>
        <span
          v-if="picked?.stats.regular"
          class="shrink-0 rounded-full bg-primary/12 px-1.5 text-caption-2 font-semibold text-primary"
        >Regular</span>
        <UButton
          label="Change"
          color="primary"
          variant="ghost"
          size="sm"
          class="-me-2"
          @click="clear"
        />
      </template>
    </ListRow>

    <template v-else>
      <FieldRow :label="label">
        <UInput
          :model-value="model.name"
          variant="none"
          autocomplete="off"
          autocapitalize="words"
          :placeholder="placeholder"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
          :aria-label="label"
          :autofocus="autofocus"
          @update:model-value="onInput(String($event))"
          @focus="focused = true"
          @blur="onBlur"
        />
      </FieldRow>

      <!-- People already in the book -->
      <template v-if="focused && matches.length">
        <ListRow
          v-for="client in matches"
          :key="client.id"
          :title="client.name"
          :subtitle="facts(client)"
          @mousedown.prevent
          @click="choose(client)"
        >
          <template #leading>
            <UIcon
              :name="client.kind === 'company' ? 'i-lucide-building-2' : 'i-lucide-user-round'"
              class="size-[22px] shrink-0 text-dimmed lg:size-[18px]"
            />
          </template>
          <template
            v-if="client.stats.regular"
            #trailing
          >
            <span class="shrink-0 rounded-full bg-primary/12 px-1.5 text-caption-2 font-semibold text-primary">Regular</span>
          </template>
        </ListRow>
      </template>

      <!-- Someone new: a way to reach them -->
      <template v-if="isNew && !(focused && matches.length)">
        <FieldRow
          v-if="companies"
          label="Company"
        >
          <USwitch
            :model-value="model.kind === 'company'"
            aria-label="A company"
            @update:model-value="model = { ...model, kind: $event ? 'company' : 'person' }"
          />
        </FieldRow>
        <template v-if="contacts">
          <FieldRow label="Phone">
            <UInput
              :model-value="model.phone"
              type="tel"
              inputmode="tel"
              variant="none"
              placeholder="Optional"
              class="w-full"
              :ui="{ base: 'px-0 text-end' }"
              @update:model-value="model = { ...model, phone: String($event) }"
            />
          </FieldRow>
          <FieldRow
            v-if="instagram"
            label="Instagram"
          >
            <UInput
              :model-value="model.instagram"
              variant="none"
              autocapitalize="off"
              placeholder="Optional"
              class="w-full"
              :ui="{ base: 'px-0 text-end' }"
              @update:model-value="model = { ...model, instagram: String($event) }"
            />
          </FieldRow>
        </template>
      </template>
    </template>
    <template
      v-if="isNew && !footer"
      #footer
    >
      New to the book — a profile is made for “{{ model.name.trim() }}”.
    </template>
  </ListSection>
</template>
