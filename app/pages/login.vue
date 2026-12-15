<script setup lang="ts">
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

const { name: appName, tagline } = useWorkspace()

const form = reactive({ email: '', password: '' })
const fieldErrors = ref<Record<string, string>>({})

// Plain function rather than a schema library, so the app stays dependency-free
function validate(): boolean {
  const errors: Record<string, string> = {}
  if (!form.email) {
    errors.email = 'Email is required'
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
    errors.email = 'Enter a valid email address'
  }
  if (!form.password) {
    errors.password = 'Password is required'
  }
  fieldErrors.value = errors
  return !Object.keys(errors).length
}

async function onSubmit() {
  if (!validate()) {
    return
  }
  loading.value = true
  serverError.value = null

  try {
    await login({
      email: form.email,
      password: form.password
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
  <div class="flex flex-col items-center">
    <!-- One white sheet: the mark, the studio, the front door -->
    <div class="ax-stagger flex w-full flex-col items-center rounded-card bg-panel px-6 pt-9 pb-6 text-center shadow-card sm:px-8">
      <AppLogoMark class="ax-rise size-16 shadow-[0_6px_18px_-8px_rgb(0_0_0/35%)]" />

      <h1
        class="ax-rise mt-5 text-title-2 font-semibold tracking-[-0.01em] text-ink"
        style="--ax-i: 1"
      >
        {{ appName }}
      </h1>
      <p
        v-if="tagline"
        class="ax-rise mt-1 max-w-xs text-pretty text-[13px] text-ink-2"
        style="--ax-i: 1"
      >
        {{ tagline }}
      </p>

      <div
        v-if="serverError"
        role="alert"
        class="mt-6 flex w-full items-start gap-2 rounded-[10px] bg-alert-soft px-3.5 py-2.5 text-start text-[13px] text-alert-ink"
      >
        <UIcon
          name="i-lucide-circle-alert"
          class="mt-0.5 size-4 shrink-0"
        />
        <span>{{ serverError }}</span>
      </div>

      <!-- Google is the front door: the ink pill -->
      <a
        :href="googleUrl"
        class="ax-rise mt-8 flex h-11 w-full items-center justify-center gap-2.5 rounded-full bg-ink-fill text-[15px] font-medium text-on-ink outline-none transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-data/50 focus-visible:ring-offset-2 focus-visible:ring-offset-(--wb-panel)"
        style="--ax-i: 2"
      >
        <UIcon
          name="i-simple-icons-google"
          class="size-4"
        />
        Sign in with Google
      </a>

      <!-- The email form waits folded behind this -->
      <button
        type="button"
        class="mt-2 flex min-h-11 items-center gap-1 rounded-[10px] px-3 text-[13px] font-medium text-ink-2 outline-none transition-colors duration-150 hover:text-ink focus-visible:underline pointer-coarse:text-[15px]"
        :aria-expanded="emailOpen"
        @click="emailOpen = !emailOpen"
      >
        {{ emailOpen ? 'Hide email sign-in' : 'Sign in with email instead' }}
        <UIcon
          name="i-lucide-chevron-down"
          class="size-4 transition-transform duration-200"
          :class="emailOpen && 'rotate-180'"
        />
      </button>

      <div
        class="grid w-full transition-[grid-template-rows,opacity] duration-300 ease-out"
        :class="emailOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"
      >
        <div
          class="overflow-hidden"
          :inert="!emailOpen"
        >
          <form
            class="flex flex-col gap-3 px-0.5 pt-2 pb-1 text-start"
            novalidate
            @submit.prevent="onSubmit"
          >
            <UFormField
              label="Email"
              name="email"
              :error="fieldErrors.email"
            >
              <UInput
                id="login-email"
                v-model="form.email"
                type="email"
                autocomplete="username"
                placeholder="you@studio.com"
                size="lg"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="Password"
              name="password"
              :error="fieldErrors.password"
            >
              <UInput
                id="login-password"
                v-model="form.password"
                type="password"
                autocomplete="current-password"
                placeholder="Required"
                size="lg"
                class="w-full"
              />
            </UFormField>
            <UButton
              type="submit"
              label="Sign In"
              color="neutral"
              variant="outline"
              size="lg"
              block
              class="mt-1"
              :loading="loading"
            />
          </form>
        </div>
      </div>
    </div>

    <!-- No public sign-up: accounts are created by an admin, then linked on
         the person's first Google sign-in. -->
    <p class="mt-5 text-[12px] text-ink-3">
      Access is by invitation ·
      <NuxtLink
        to="/privacy"
        class="text-ink-2 underline-offset-2 hover:text-ink hover:underline"
      >Privacy</NuxtLink> ·
      <NuxtLink
        to="/terms"
        class="text-ink-2 underline-offset-2 hover:text-ink hover:underline"
      >Terms</NuxtLink>
    </p>
  </div>
</template>
