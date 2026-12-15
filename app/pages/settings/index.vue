<script setup lang="ts">
import type { ScheduleSlot } from '~/composables/useSchedule'

/**
 * Settings — you (profile), the studio (name, tagline), how it runs (the
 * weekly schedule and workshop types → `/settings/schedule`; the programs
 * → `/studio/programs`, out of the sidebar since 2026-12-15; the payment
 * instructions copied to a new guest; accounts and categories), how it
 * looks (light / dark, the accent) and who works (the team).
 *
 * The record recipe (docs/style.md): the person's face and name once, then
 * two columns of white cards from `lg`. One Save, the bar's ink pill, for
 * the fields typed here; the schedule and the team save as they change.
 */
const colorMode = useColorMode()
const toast = useToast()
const api = useApi()
const schedule = useSchedule()

const { user, can } = useAuth()
const { workspace, name: workspaceName, tagline, update: updateWorkspace } = useWorkspace()

/* --- Profile ------------------------------------------------------------- */

const profile = reactive({ full_name: user.value?.full_name ?? '' })
const savingProfile = ref(false)

const profileChanged = computed(
  () => profile.full_name.trim() !== (user.value?.full_name ?? '')
)

async function saveProfile() {
  savingProfile.value = true

  try {
    user.value = await api.patch('/auth/me', { full_name: profile.full_name.trim() || null })
    toast.add({ title: 'Profile updated', icon: 'i-lucide-circle-check', color: 'success' })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error), icon: 'i-lucide-circle-alert', color: 'error' })
  } finally {
    savingProfile.value = false
  }
}

/* --- Workspace ----------------------------------------------------------- */

const canEditWorkspace = computed(() => can('admin'))

const workspaceForm = reactive({
  name: workspaceName.value,
  tagline: tagline.value ?? ''
})

// The workspace loads after this page's setup runs, so mirror it in
watch(workspace, (value) => {
  if (value) {
    workspaceForm.name = value.name
    workspaceForm.tagline = value.tagline ?? ''
  }
}, { immediate: true })

const savingWorkspace = ref(false)

const workspaceChanged = computed(() =>
  workspaceForm.name.trim() !== (workspace.value?.name ?? '')
  || workspaceForm.tagline.trim() !== (workspace.value?.tagline ?? '')
)

async function saveWorkspace() {
  savingWorkspace.value = true

  try {
    await updateWorkspace({
      name: workspaceForm.name.trim(),
      tagline: workspaceForm.tagline.trim() || null
    })
    toast.add({ title: 'Workspace updated', icon: 'i-lucide-circle-check', color: 'success' })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error), icon: 'i-lucide-circle-alert', color: 'error' })
  } finally {
    savingWorkspace.value = false
  }
}

/* --- Payment instructions (v2: copied to a new guest) ---------------------- */

const instructions = ref('')
const savedInstructions = ref('')
const savingInstructions = ref(false)
const instructionsChanged = computed(() => instructions.value.trim() !== savedInstructions.value.trim())

async function loadInstructions() {
  try {
    const settings = await schedule.settings()
    instructions.value = settings.payment_instructions ?? ''
    savedInstructions.value = instructions.value
  } catch {
    // The rest of Settings still works
  }
}

async function saveInstructions() {
  savingInstructions.value = true
  try {
    const settings = await schedule.updateSettings({ payment_instructions: instructions.value.trim() || null })
    instructions.value = settings.payment_instructions ?? ''
    savedInstructions.value = instructions.value
    toast.add({ title: 'Payment instructions saved', icon: 'i-lucide-circle-check', color: 'success' })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error), icon: 'i-lucide-circle-alert', color: 'error' })
  } finally {
    savingInstructions.value = false
  }
}

async function copyInstructions() {
  const ok = await copyText(instructions.value.trim())
  toast.add(ok
    ? { title: 'Copied', description: 'Paste it into the message to the guest.', icon: 'i-lucide-clipboard-check', color: 'success' }
    : { title: 'Could not copy', icon: 'i-lucide-circle-alert', color: 'error' })
}

/* --- The schedule, at a glance ------------------------------------------- */

const slots = ref<ScheduleSlot[] | null>(null)

async function loadSlots() {
  try {
    slots.value = await schedule.slots()
  } catch {
    slots.value = []
  }
}

const scheduleLine = computed(() => {
  if (!slots.value) {
    return undefined
  }
  const active = slots.value.filter(s => s.active)
  if (!active.length) {
    return 'No slots yet — set the week once'
  }
  const days = [...new Set(active.map(s => s.weekday))].sort().map(d => WEEKDAYS[d]!.short)
  return `${active.length} ${active.length === 1 ? 'slot' : 'slots'} · ${days.join(', ')}`
})

onMounted(() => {
  loadInstructions()
  loadSlots()
})

/* --- Appearance ---------------------------------------------------------- */

// The design system fixes the font and the corners (docs/style.md); light /
// dark and the accent colour are the owner's to pick
const { accent, current: currentAccent, setAccent } = useThemeSettings()

const MODES = [
  { value: 'system', label: 'Automatic' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' }
]

const mode = computed({
  get: () => colorMode.preference,
  set: (value: string) => {
    colorMode.preference = value
  }
})

/* --- One Save for the page, in the top bar ------------------------------- */

const changed = computed(() => profileChanged.value
  || (canEditWorkspace.value && (workspaceChanged.value || instructionsChanged.value)))
const saving = computed(() => savingProfile.value || savingWorkspace.value || savingInstructions.value)

async function saveAll() {
  if (profileChanged.value) {
    await saveProfile()
  }
  if (canEditWorkspace.value && workspaceChanged.value) {
    await saveWorkspace()
  }
  if (canEditWorkspace.value && instructionsChanged.value) {
    await saveInstructions()
  }
}
</script>

<template>
  <AppPage
    title="Settings"
    :add="false"
  >
    <template #actions>
      <InkButton
        v-if="changed"
        label="Save"
        icon="i-lucide-check"
        :loading="saving"
        @click="saveAll"
      />
    </template>

    <!-- Who is signed in: the face and the name, once -->
    <div class="flex items-center gap-4">
      <AvatarUpload />
      <div class="min-w-0">
        <p class="truncate text-title-2 font-semibold text-ink">
          {{ user?.full_name || user?.email }}
        </p>
        <p class="truncate text-subhead text-ink-2">
          {{ user?.email }}<template v-if="user?.role">
            · <span class="capitalize">{{ user.role }}</span>
          </template>
        </p>
      </div>
    </div>

    <!-- One column on a phone; from lg two: you and the studio · how it looks and who works.
         Below lg the columns dissolve (`contents`) and `order-*` keeps the phone's order -->
    <div class="grid gap-4 lg:grid-cols-2 lg:items-start lg:gap-5">
      <div class="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-5">
        <ListSection
          class="order-1 lg:order-none"
          header="Profile"
          footer="Your name is how you're shown to the rest of the studio. The email is how you sign in."
        >
          <FieldRow
            label="Name"
            for="settings-name"
          >
            <UInput
              id="settings-name"
              v-model="profile.full_name"
              variant="none"
              placeholder="Your name"
              autocomplete="name"
              class="w-full"
              :ui="{ base: 'px-0 text-end' }"
              @keyup.enter="profileChanged && saveProfile()"
            />
          </FieldRow>
          <ListRow
            title="Email"
            :value="user?.email"
          />
        </ListSection>

        <ListSection
          class="order-2 lg:order-none"
          header="Studio"
          :footer="canEditWorkspace
            ? 'The name shows in the sidebar, the browser tab and on the sign-in screen; the tagline under it.'
            : 'Only an admin can change the studio\'s name and tagline.'"
        >
          <FieldRow
            label="Name"
            for="settings-workspace"
          >
            <UInput
              id="settings-workspace"
              v-model="workspaceForm.name"
              variant="none"
              placeholder="Studio 3 tačke"
              class="w-full"
              :ui="{ base: 'px-0 text-end' }"
              :disabled="!canEditWorkspace"
              @keyup.enter="workspaceChanged && saveWorkspace()"
            />
          </FieldRow>
          <FieldRow
            label="Tagline"
            for="settings-tagline"
            stacked
          >
            <UTextarea
              id="settings-tagline"
              v-model="workspaceForm.tagline"
              variant="none"
              placeholder="Clay, classes and invoices in one place."
              :rows="2"
              autoresize
              class="w-full"
              :ui="{ base: 'px-0' }"
              :disabled="!canEditWorkspace"
            />
          </FieldRow>
        </ListSection>

        <!-- How the studio runs: the week, where money sits -->
        <ListSection
          class="order-3 lg:order-none"
          header="Running the studio"
        >
          <ListRow
            title="Weekly Schedule"
            :subtitle="scheduleLine ?? 'Slots, workshop types, generate sessions'"
            icon="i-lucide-calendar-range"
            icon-color="red"
            to="/settings/schedule"
          />
          <ListRow
            title="Programs"
            subtitle="Workshops, courses, events and services: prices, lengths, colours"
            icon="i-lucide-shapes"
            icon-color="orange"
            to="/studio/programs"
          />
          <ListRow
            title="Accounts and Categories"
            subtitle="Where money sits, how lines are sorted"
            icon="i-lucide-banknote"
            icon-color="green"
            to="/money/settings"
          />
        </ListSection>

        <ListSection
          class="order-4 lg:order-none"
          header="Payment instructions"
        >
          <template #actions>
            <UButton
              label="Copy"
              icon="i-lucide-copy"
              color="neutral"
              variant="outline"
              size="xs"
              :disabled="!instructions.trim()"
              @click="copyInstructions"
            />
          </template>
          <FieldRow
            label="Sent to a new guest to confirm a booking"
            for="settings-payment"
            stacked
          >
            <UTextarea
              id="settings-payment"
              v-model="instructions"
              variant="none"
              :placeholder="'Uplata na račun 160-0000000000000-00\nPrimalac: Studio 3 tačke\nIznos: {iznos}\nSvrha: radionica {termin}'"
              :rows="5"
              autoresize
              class="w-full"
              :ui="{ base: 'px-0 font-mono text-[13px]' }"
              :disabled="!canEditWorkspace"
            />
          </FieldRow>
          <template #footer>
            <template v-if="canEditWorkspace">
              Account number, amount, reference. On a booking, <span class="font-mono text-ink-2">{iznos}</span>,
              <span class="font-mono text-ink-2">{ime}</span> and <span class="font-mono text-ink-2">{termin}</span>
              are filled in; without <span class="font-mono text-ink-2">{iznos}</span> the amount is added at the end.
            </template>
            <template v-else>
              Only an admin can change them.
            </template>
          </template>
        </ListSection>
      </div>

      <div class="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-5">
        <ListSection
          class="order-5 lg:order-none"
          header="Appearance"
          footer="Automatic follows your iPhone or Mac. The accent colour marks today, what's new and what's selected. Both are kept on this device."
          divided
        >
          <div class="px-4 py-3">
            <ClientOnly>
              <SegmentedControl
                v-model="mode"
                :items="MODES"
                label="Appearance"
              />
              <template #fallback>
                <div class="h-8 rounded-[9px] bg-subtle" />
              </template>
            </ClientOnly>
          </div>
          <div class="px-4 py-3">
            <div class="flex items-baseline justify-between gap-3">
              <span class="text-body font-medium text-ink">Accent colour</span>
              <span class="text-body text-ink-2">{{ currentAccent.label }}</span>
            </div>
            <ClientOnly>
              <div
                role="radiogroup"
                aria-label="Accent colour"
                class="mt-3 grid grid-cols-[repeat(5,2rem)] justify-between gap-y-3 sm:flex sm:flex-wrap sm:justify-start sm:gap-3"
              >
                <button
                  v-for="color in ACCENT_COLORS"
                  :key="color.value"
                  type="button"
                  role="radio"
                  :aria-checked="accent === color.value"
                  :aria-label="color.label"
                  :title="color.label"
                  class="relative size-8 cursor-pointer rounded-full ring-1 ring-inset ring-black/10 transition-transform duration-150 active:scale-90 motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ax-data)"
                  :class="accent === color.value && 'ring-2 ring-offset-2 ring-offset-(--wb-panel) ring-(--swatch)'"
                  :style="{ '--swatch': $colorMode.value === 'dark' ? color.dark : color.light, 'backgroundColor': 'var(--swatch)' }"
                  @click="setAccent(color.value)"
                >
                  <span
                    v-if="accent === color.value"
                    class="absolute inset-0 m-auto size-2.5 rounded-full bg-white"
                  />
                </button>
              </div>
              <template #fallback>
                <div class="mt-3 h-8" />
              </template>
            </ClientOnly>
          </div>
        </ListSection>

        <!-- Wrapped: the section has more than one root (its sheet), so a class would not land -->
        <div class="order-6 min-w-0 lg:order-none">
          <StudioTeamSection />
        </div>
      </div>
    </div>
  </AppPage>
</template>
