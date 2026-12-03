<script setup lang="ts">
const api = useApi()
const toast = useToast()
const { user, displayName, avatarUrl, initials } = useAuth()

const input = useTemplateRef<HTMLInputElement>('input')
const uploading = ref(false)

// Browser-side mirror of the backend's limit, so an oversized file is rejected
// before it's uploaded rather than after
const MAX_BYTES = 5 * 1024 * 1024
const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif'

async function onFileChange(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) {
    return
  }

  if (file.size > MAX_BYTES) {
    toast.add({
      title: 'Image is too large',
      description: 'Pick something under 5 MB.',
      icon: 'i-lucide-circle-alert',
      color: 'error'
    })
    return
  }

  uploading.value = true

  try {
    const body = new FormData()
    body.append('file', file)

    user.value = await api.post('/auth/me/avatar', body)
    toast.add({ title: 'Photo updated', icon: 'i-lucide-circle-check', color: 'success' })
  } catch (error) {
    toast.add({
      title: apiErrorMessage(error, 'Upload failed'),
      icon: 'i-lucide-circle-alert',
      color: 'error'
    })
  } finally {
    uploading.value = false
    // Reset so picking the same file again still fires `change`
    if (input.value) {
      input.value.value = ''
    }
  }
}

async function removeAvatar() {
  uploading.value = true

  try {
    user.value = await api.del('/auth/me/avatar')
    toast.add({ title: 'Photo removed', icon: 'i-lucide-circle-check', color: 'success' })
  } catch (error) {
    toast.add({
      title: apiErrorMessage(error, 'Could not remove the photo'),
      icon: 'i-lucide-circle-alert',
      color: 'error'
    })
  } finally {
    uploading.value = false
  }
}
</script>

<template>
  <!-- The iOS profile header: the face, centred, "Edit" under it -->
  <div class="flex flex-col items-center gap-2">
    <button
      type="button"
      class="relative rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
      :disabled="uploading"
      aria-label="Change photo"
      @click="input?.click()"
    >
      <UAvatar
        :src="avatarUrl"
        :alt="displayName"
        :text="initials"
        class="size-24 text-3xl"
      />
      <span
        v-if="uploading"
        class="absolute inset-0 flex items-center justify-center rounded-full bg-default/70"
      >
        <UIcon
          name="i-lucide-loader-circle"
          class="size-6 animate-spin text-primary"
        />
      </span>
    </button>

    <div class="flex items-center gap-1">
      <UButton
        :label="user?.avatar_url ? 'Change Photo' : 'Add Photo'"
        color="primary"
        variant="ghost"
        size="sm"
        class="font-normal"
        :disabled="uploading"
        @click="input?.click()"
      />
      <UButton
        v-if="user?.avatar_url"
        label="Remove"
        color="error"
        variant="ghost"
        size="sm"
        class="font-normal"
        :disabled="uploading"
        @click="removeAvatar"
      />
    </div>

    <input
      ref="input"
      type="file"
      :accept="ACCEPT"
      class="hidden"
      @change="onFileChange"
    >
  </div>
</template>
