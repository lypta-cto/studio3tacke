<script setup lang="ts">
import type { AuthFormField, FormError, FormSubmitEvent } from '@nuxt/ui'

definePageMeta({ layout: 'auth' })

useHead({ title: 'Sign in' })

const toast = useToast()
const route = useRoute()
const { login } = useAuth()

const loading = ref(false)
const serverError = ref<string | null>(null)

// Google is how people sign in here; the email form unfolds only on request
// and exists for the first owner, before any Google account is linked.
const emailOpen = ref(false)

// A plain link, not fetch() — the OAuth dance needs real browser navigation
const googleUrl = `${useApiBase()}/auth/google/authorize`

// Landing back from Google with a reason it didn't work
const GOOGLE_ERRORS: Record<string, string> = {
  google_denied: 'Google sign-in was cancelled or failed — try again.',
  google_no_email: 'Google returned no email for that account.',
  google_unverified: 'That Google account\'s email is not verified.',
  google_not_allowed: 'This Google account is not approved for this workspace.',
  account_disabled: 'This account is disabled.'
}
onMounted(() => {
  const code = route.query.error
  if (typeof code === 'string' && GOOGLE_ERRORS[code]) {
    serverError.value = GOOGLE_ERRORS[code]
  }
})

const fields: AuthFormField[] = [
  {
    name: 'email',
    type: 'email',
    label: 'Email',
    placeholder: 'you@company.com',
    required: true
  },
  {
    name: 'password',
    type: 'password',
    label: 'Password',
    placeholder: '••••••••',
    required: true
  },
  {
    name: 'remember',
    type: 'checkbox',
    label: 'Keep me signed in'
  }
]

// Plain function rather than a schema library, so the app stays dependency-free
function validate(state: Record<string, unknown>): FormError[] {
  const errors: FormError[] = []
  const email = String(state.email ?? '')
  const password = String(state.password ?? '')

  if (!email) {
    errors.push({ name: 'email', message: 'Email is required' })
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push({ name: 'email', message: 'Enter a valid email address' })
  }

  if (!password) {
    errors.push({ name: 'password', message: 'Password is required' })
  }

  return errors
}

async function onSubmit(event: FormSubmitEvent<Record<string, unknown>>) {
  loading.value = true
  serverError.value = null

  try {
    await login({
      email: String(event.data.email),
      password: String(event.data.password)
    })

    toast.add({ title: 'Signed in', icon: 'i-lucide-circle-check', color: 'success' })

    // Send them back to whatever the middleware interrupted
    await navigateTo(typeof route.query.redirect === 'string' ? route.query.redirect : '/')
  } catch (error) {
    serverError.value = apiErrorMessage(error, 'Could not sign in. Please try again.')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="flex flex-col">
    <div class="text-center">
      <h1 class="text-2xl font-semibold text-highlighted">
        Welcome back
      </h1>
      <p class="mt-1 text-sm text-muted">
        Sign in to your workspace to continue.
      </p>
    </div>

    <UAlert
      v-if="serverError"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="serverError"
      class="mt-5"
    />

    <!-- Google is the front door -->
    <UButton
      label="Sign in with Google"
      icon="i-lucide-chrome"
      size="lg"
      block
      class="mt-6"
      :href="googleUrl"
      external
    />

    <!-- The email form waits folded behind this -->
    <UButton
      :label="emailOpen ? 'Hide email sign-in' : 'Sign in with email instead'"
      color="neutral"
      variant="ghost"
      size="sm"
      block
      class="mt-3"
      :trailing-icon="emailOpen ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
      :aria-expanded="emailOpen"
      @click="emailOpen = !emailOpen"
    />

    <div
      class="grid transition-all duration-300 ease-out"
      :class="emailOpen ? 'mt-2 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"
    >
      <div
        class="overflow-hidden"
        :inert="!emailOpen"
      >
        <UAuthForm
          :fields="fields"
          :validate="validate"
          :loading="loading"
          :submit="{ label: 'Sign in', size: 'lg', block: true }"
          @submit="onSubmit"
        />
      </div>
    </div>

    <!-- No public sign-up: accounts are created by an admin, then linked on
         the person's first Google sign-in. -->
    <p class="mt-6 text-center text-xs text-dimmed">
      Access is by invitation.
    </p>
  </div>
</template>
