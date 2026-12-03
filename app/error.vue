<script setup lang="ts">
import type { NuxtError } from '#app'

defineProps<{ error: NuxtError }>()
</script>

<template>
  <UApp>
    <div class="flex min-h-svh items-center justify-center bg-grouped p-6">
      <div class="flex max-w-sm flex-col items-center gap-2 text-center">
        <UIcon
          name="i-lucide-triangle-alert"
          class="size-12 text-dimmed"
        />
        <p class="text-large-title tabular-nums text-highlighted">
          {{ error.statusCode }}
        </p>
        <p class="text-pretty text-body text-muted">
          {{ error.statusMessage || 'Something went wrong.' }}
        </p>
        <UButton
          class="mt-4"
          label="Back to Home"
          size="lg"
          @click="clearError({ redirect: '/' })"
        />
      </div>
    </div>
  </UApp>
</template>
