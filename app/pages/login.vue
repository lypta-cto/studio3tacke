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
  <div class="flex flex-col items-center text-center">
    <!-- The mark on its tile, like an app icon -->
    <span class="flex size-20 items-center justify-center rounded-[22px] bg-primary text-white shadow-[0_8px_24px_-8px_color-mix(in_oklab,var(--s3t-tint)_60%,transparent)]">
      <AppLogoMark class="size-14" />
    </span>

    <h1 class="mt-6 text-title-1 font-bold text-highlighted">
      {{ appName }}
    </h1>
    <p class="mt-1.5 max-w-xs text-pretty text-subhead text-muted">
      {{ tagline }}
    </p>

    <div
      v-if="serverError"
      role="alert"
      class="mt-6 flex w-full items-start gap-2 rounded-section bg-money-out/10 px-4 py-3 text-start text-subhead text-money-out"
    >
      <UIcon
        name="i-lucide-circle-alert"
        class="mt-0.5 size-4 shrink-0"
      />
      <span>{{ serverError }}</span>
    </div>

    <!-- Google is the front door — drawn like "Sign in with Apple": a black pill (white in dark) -->
    <a
      :href="googleUrl"
      class="mt-10 flex h-[50px] w-full items-center justify-center gap-2.5 rounded-full bg-black text-[17px] font-semibold text-white outline-none transition-[opacity,transform] duration-150 active:scale-[0.98] active:opacity-80 focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 focus-visible:ring-offset-(--s3t-bg) dark:bg-white dark:text-black"
    >
      <UIcon
        name="i-simple-icons-google"
        class="size-[18px]"
      />
      Sign in with Google
    </a>

    <!-- The email form waits folded behind this -->
    <button
      type="button"
      class="mt-3 flex min-h-11 items-center gap-1 px-3 text-[15px] text-primary outline-none active:opacity-50 focus-visible:underline"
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
      :class="emailOpen ? 'mt-2 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"
    >
      <div
        class="overflow-hidden"
        :inert="!emailOpen"
      >
        <form
          class="flex flex-col gap-4 pt-1 text-start"
          novalidate
          @submit.prevent="onSubmit"
        >
          <ListSection>
            <FieldRow
              label="Email"
              for="login-email"
            >
              <UInput
                id="login-email"
                v-model="form.email"
                type="email"
                variant="none"
                autocomplete="username"
                placeholder="you@studio.com"
                class="w-full"
                :ui="{ base: 'px-0 text-end' }"
              />
            </FieldRow>
            <FieldRow
              label="Password"
              for="login-password"
            >
              <UInput
                id="login-password"
                v-model="form.password"
                type="password"
                variant="none"
                autocomplete="current-password"
                placeholder="Required"
                class="w-full"
                :ui="{ base: 'px-0 text-end' }"
              />
            </FieldRow>
          </ListSection>
          <p
            v-if="fieldErrors.email || fieldErrors.password"
            class="-mt-2 px-4 text-footnote text-money-out"
          >
            {{ fieldErrors.email ?? fieldErrors.password }}
          </p>
          <UButton
            type="submit"
            label="Sign In"
            size="xl"
            block
            :loading="loading"
          />
        </form>
      </div>
    </div>

    <!-- No public sign-up: accounts are created by an admin, then linked on
         the person's first Google sign-in. -->
    <p class="mt-10 text-footnote text-muted">
      Access is by invitation ·
      <NuxtLink
        to="/privacy"
        class="text-primary"
      >Privacy</NuxtLink> ·
      <NuxtLink
        to="/terms"
        class="text-primary"
      >Terms</NuxtLink>
    </p>
  </div>
</template>
