<script setup lang="ts">
const colorMode = useColorMode()
const toast = useToast()
const api = useApi()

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

/* --- One Save for the page, in the navigation bar --------------------------- */

const changed = computed(() => profileChanged.value || (canEditWorkspace.value && workspaceChanged.value))
const saving = computed(() => savingProfile.value || savingWorkspace.value)

async function saveAll() {
  if (profileChanged.value) {
    await saveProfile()
  }
  if (canEditWorkspace.value && workspaceChanged.value) {
    await saveWorkspace()
  }
}
</script>

<template>
  <AppPage
    title="Settings"
    :add="false"
  >
    <template #actions>
      <UButton
        v-if="changed"
        label="Save"
        color="primary"
        variant="ghost"
        :loading="saving"
        @click="saveAll"
      />
    </template>

    <!-- The profile header -->
    <div class="flex flex-col items-center text-center">
      <AvatarUpload />
      <p class="mt-1 text-title-2 font-semibold text-highlighted">
        {{ user?.full_name || user?.email }}
      </p>
      <p class="text-subhead text-muted">
        {{ user?.email }}
      </p>
    </div>

    <!-- One column on a phone; on a wide screen two, as macOS Settings
         groups its panes: you and the studio · how it looks and who works.
         Below xl the columns dissolve (`contents`) and `order-*` keeps the
         phone's order -->
    <div class="grid gap-7 xl:grid-cols-2 xl:items-start xl:gap-8">
      <div class="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-8">
        <ListSection
          class="order-1 xl:order-none"
          header="Profile"
          footer="Your name is how you're shown to the rest of the studio. The email is how you sign in; changing it isn't supported yet."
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
          class="order-2 xl:order-none"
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

        <ListSection
          class="order-5 xl:order-none"
          footer="The cash jar, the bank account and any other place money sits; the categories income and expenses are sorted by."
        >
          <ListRow
            title="Accounts and Categories"
            icon="i-lucide-banknote"
            icon-color="green"
            to="/money/settings"
          />
        </ListSection>
      </div>

      <div class="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-8">
        <ListSection
          class="order-3 xl:order-none"
          header="Appearance"
          footer="Automatic follows your iPhone or Mac. The accent colour marks buttons, links and what's selected. Both are kept on this device."
          divided
        >
          <!-- Same inset as the rows, so the control and "Accent Colour" start on one line -->
          <div class="px-4 py-3">
            <ClientOnly>
              <SegmentedControl
                v-model="mode"
                :items="MODES"
                label="Appearance"
              />
              <template #fallback>
                <div class="h-8 rounded-[9px] bg-elevated" />
              </template>
            </ClientOnly>
          </div>
          <div class="px-4 py-3">
            <div class="flex items-baseline justify-between gap-3">
              <span class="text-body text-highlighted">Accent Colour</span>
              <span class="text-body text-muted">{{ currentAccent.label }}</span>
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
                  class="relative size-8 rounded-full cursor-pointer ring-1 ring-inset ring-black/10 transition-transform duration-150 active:scale-90 motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  :class="accent === color.value && 'ring-2 ring-offset-2 ring-offset-default ring-(--swatch)'"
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
        <div class="order-4 min-w-0 xl:order-none">
          <StudioTeamSection />
        </div>
      </div>
    </div>
  </AppPage>
</template>
