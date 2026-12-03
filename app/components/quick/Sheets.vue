<script setup lang="ts">
import type { Client } from '~/composables/useStudio'

/**
 * The sheets a quick action opens right where she is (useQuickActions'
 * `sheet`): the walk-in and a new person's profile. Mounted once, inside the
 * "+" (AddButton), so Home's tiles and the "+" share it.
 */
const { sheet, changed } = useQuickActions()
const toast = useToast()

const walkInOpen = computed({
  get: () => sheet.value === 'walkin',
  set: (value: boolean) => {
    sheet.value = value ? 'walkin' : null
  }
})

const clientOpen = computed({
  get: () => sheet.value === 'client',
  set: (value: boolean) => {
    sheet.value = value ? 'client' : null
  }
})

function walkedIn() {
  changed.value++
}

function clientSaved(client: Client) {
  toast.add({ title: `${client.name} added`, color: 'success', icon: 'i-lucide-user-round-plus' })
  navigateTo(`/studio/clients/${client.id}`)
}
</script>

<template>
  <StudioWalkIn
    v-model:open="walkInOpen"
    @saved="walkedIn"
  />
  <StudioClientForm
    v-model:open="clientOpen"
    :client="null"
    @saved="clientSaved"
  />
</template>
