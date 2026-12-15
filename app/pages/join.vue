<script setup lang="ts">
import type { Channel } from '~/composables/useStudio'
import type { JoinResult } from '~/composables/useMembers'

/**
 * The join screen (docs/v2-spec.md §3, "Join screen") — the studio's tablet,
 * on the guest's side of the counter. Milica opens it signed in and hands
 * the tablet over; the guest types their own details and may ask for the
 * membership card. `POST /studio/clients/join` finds them (phone, then
 * e-mail, with a first name that fits) or makes a new profile, and answers
 * with only the guest's own name and card number.
 *
 * The guest's words are in **Serbian**; the rest of the app is English.
 * It never shows anything from the book: no search, no lists, no names but
 * the one just typed, and it clears itself a few seconds after the thank
 * you (or on a tap) for the next guest. No sidebar, no tab bar — the logo
 * on top and a quiet "Done" in the corner back to the app — held for a second,
 * so a guest's tap can't open the client list.
 */
definePageMeta({ layout: false })

useHead({
  title: 'Učlanite se',
  htmlAttrs: { lang: 'sr' }
})

const { join } = useMembers()
const { name: studioName } = useWorkspace()
const { refresh } = useLookups()

/** "Kako ste čuli za nas" — the API's channels, in the guest's words */
const FOUND_US: { value: Channel, label: string, icon: string }[] = [
  { value: 'instagram', label: 'Instagram', icon: 'i-lucide-instagram' },
  { value: 'recommendation', label: 'Preporuka', icon: 'i-lucide-message-circle-heart' },
  { value: 'walk_in', label: 'Prolazio/la sam', icon: 'i-lucide-door-open' },
  { value: 'website', label: 'Sajt', icon: 'i-lucide-globe' },
  { value: 'other', label: 'Drugo', icon: 'i-lucide-ellipsis' }
]

/** How long the thank-you stays before the form is ready for the next guest */
const THANKS_MS = 9000

function blank() {
  return { name: '', phone: '', email: '', instagram: '', channel: null as Channel | null, member: false }
}

const form = reactive(blank())
const sending = ref(false)
const error = ref<string | null>(null)
const result = ref<JoinResult | null>(null)
const nameInput = useTemplateRef<HTMLInputElement>('nameInput')

const ready = computed(() => form.name.trim().length > 1)

/** "Ana Petrović" → "Ana", for the thank-you */
const firstName = computed(() => result.value?.name.split(/\s+/)[0] ?? '')

let timer: ReturnType<typeof setTimeout> | undefined

async function submit() {
  if (!ready.value || sending.value) {
    return
  }
  sending.value = true
  error.value = null
  try {
    result.value = await join({
      name: form.name.trim(),
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      instagram: form.instagram.trim() || null,
      channel: form.channel,
      member: form.member
    })
    // The guest's details leave the screen with the thank-you
    Object.assign(form, blank())
    refresh('clients')
    ;(document.activeElement as HTMLElement | null)?.blur()
    clearTimeout(timer)
    timer = setTimeout(next, THANKS_MS)
  } catch (e) {
    const status = (e as { response?: { status?: number } })?.response?.status
    error.value = status === 401 || status === 403
      ? 'Tablet nije prijavljen. Pozovite nekoga iz studija.'
      : 'Nešto nije u redu. Pokušajte ponovo ili pozovite nekoga iz studija.'
  } finally {
    sending.value = false
  }
}

/** Ready for the next guest */
function next() {
  clearTimeout(timer)
  result.value = null
  error.value = null
  Object.assign(form, blank())
  nextTick(() => nameInput.value?.focus({ preventScroll: true }))
}

// --- Guarding the way out ------------------------------------------------------
// The tablet is on the guest's side of the counter and the app behind "Done"
// lists every client, so a tap does nothing: the studio holds it for a second.
const EXIT_HOLD_MS = 900
const holding = ref(false)
let exitTimer: ReturnType<typeof setTimeout> | undefined

function holdStart() {
  holding.value = true
  clearTimeout(exitTimer)
  exitTimer = setTimeout(() => {
    holding.value = false
    navigateTo('/')
  }, EXIT_HOLD_MS)
}

function holdEnd() {
  holding.value = false
  clearTimeout(exitTimer)
}

// A half-filled form (or one left after an error) doesn't wait for the next
// guest: after a minute and a half without a touch, it clears itself
const IDLE_MS = 90_000
let idleTimer: ReturnType<typeof setTimeout> | undefined

function touched() {
  clearTimeout(idleTimer)
  idleTimer = setTimeout(() => {
    if (!result.value && (form.name || form.phone || form.email || form.instagram || error.value)) {
      next()
    }
  }, IDLE_MS)
}

watch(form, touched, { deep: true })

onBeforeUnmount(() => {
  clearTimeout(timer)
  clearTimeout(exitTimer)
  clearTimeout(idleTimer)
})
</script>

<template>
  <div class="s3t-join flex min-h-svh flex-col bg-page text-ink">
    <!-- The top: the logo in the middle, a quiet way back for the studio -->
    <header class="relative flex shrink-0 items-center justify-center px-6 pt-[max(env(safe-area-inset-top),1.25rem)] pb-2">
      <div class="flex items-center gap-3">
        <AppLogoMark class="size-12 sm:size-14" />
        <span class="text-[17px] font-semibold tracking-tight sm:text-[19px]">{{ studioName }}</span>
      </div>
      <button
        type="button"
        class="absolute end-3 top-[max(env(safe-area-inset-top),0.75rem)] flex min-h-11 touch-none items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-ink-3 transition-colors select-none hover:text-ink-2"
        :class="holding && 'bg-fill text-ink-2'"
        aria-label="Done — hold to go back to the app"
        title="Hold to go back to the app"
        @pointerdown="holdStart"
        @pointerup="holdEnd"
        @pointerleave="holdEnd"
        @pointercancel="holdEnd"
        @contextmenu.prevent
      >
        <span
          class="relative size-3.5 rounded-full border border-current"
          aria-hidden="true"
        >
          <span
            class="absolute inset-0 rounded-full bg-current transition-transform ease-linear"
            :class="holding ? 'scale-100 duration-[900ms]' : 'scale-0 duration-150'"
          />
        </span>
        Done
      </button>
    </header>

    <main class="flex flex-1 items-start justify-center px-4 pt-4 pb-[max(env(safe-area-inset-bottom),2rem)] sm:items-center sm:px-8">
      <Transition
        name="s3t-join-swap"
        mode="out-in"
      >
        <!-- Thank you: only their own name and number -->
        <button
          v-if="result"
          key="thanks"
          type="button"
          class="flex w-full max-w-xl cursor-pointer flex-col items-center rounded-[28px] bg-panel px-6 py-12 text-center shadow-card outline-none sm:px-12 sm:py-16"
          aria-label="Gotovo — sledeći gost"
          @click="next"
        >
          <span class="flex size-20 items-center justify-center rounded-full bg-data-soft text-data">
            <UIcon
              name="i-lucide-heart-handshake"
              class="size-10"
            />
          </span>
          <span class="mt-6 text-[44px] leading-none font-semibold tracking-tight sm:text-[56px]">Hvala!</span>
          <span class="mt-3 text-[20px] text-ink-2 sm:text-[22px]">
            {{ result.created ? `Dobro došli, ${firstName}.` : `Drago nam je što ste ponovo tu, ${firstName}.` }}
          </span>

          <span
            v-if="result.member_code"
            class="mt-8 flex flex-col items-center gap-2"
          >
            <span class="text-[15px] font-medium tracking-wide text-ink-3 uppercase">
              {{ result.became_member ? 'Vaš broj članske kartice' : 'Već ste naš član — vaš broj je' }}
            </span>
            <span class="rounded-2xl bg-data-soft px-6 py-2 font-mono text-[52px] leading-tight font-semibold tracking-[0.08em] text-data-ink sm:text-[64px]">
              {{ result.member_code }}
            </span>
            <span
              v-if="result.became_member"
              class="text-[16px] text-ink-2"
            >Karticu ćemo odštampati i dati vam je uskoro.</span>
          </span>

          <span class="mt-10 text-[14px] text-ink-3">Dodirnite ekran za sledećeg gosta</span>
          <span
            class="s3t-join-countdown mt-3 h-1 w-40 overflow-hidden rounded-full bg-(--wb-fill-strong)"
            aria-hidden="true"
          >
            <span
              class="block h-full rounded-full bg-data"
              :style="{ animationDuration: `${THANKS_MS}ms` }"
            />
          </span>
        </button>

        <!-- The form -->
        <form
          v-else
          key="form"
          class="flex w-full max-w-2xl flex-col gap-6 lg:max-w-5xl"
          autocomplete="off"
          @submit.prevent="submit"
        >
          <div class="text-center">
            <h1 class="text-[30px] leading-tight font-semibold tracking-tight sm:text-[38px]">
              Dobro došli!
            </h1>
            <p class="mt-2 text-[17px] text-ink-2 sm:text-[19px]">
              Ostavite nam svoje podatke — samo ime je obavezno.
            </p>
          </div>

          <div class="grid gap-5 lg:grid-cols-2 lg:items-start">
            <div class="flex flex-col gap-4 rounded-[24px] bg-panel p-5 shadow-card sm:p-7">
              <label class="s3t-join-field">
                <span>Ime i prezime</span>
                <input
                  ref="nameInput"
                  v-model="form.name"
                  type="text"
                  autocomplete="off"
                  autocapitalize="words"
                  enterkeyhint="next"
                  required
                  placeholder="Ana Petrović"
                >
              </label>
              <div class="grid gap-4 sm:grid-cols-2">
                <label class="s3t-join-field">
                  <span>Telefon</span>
                  <input
                    v-model="form.phone"
                    type="tel"
                    inputmode="tel"
                    autocomplete="off"
                    enterkeyhint="next"
                    placeholder="064 123 4567"
                  >
                </label>
                <label class="s3t-join-field">
                  <span>E-mail</span>
                  <input
                    v-model="form.email"
                    type="email"
                    inputmode="email"
                    autocomplete="off"
                    autocapitalize="off"
                    enterkeyhint="next"
                    placeholder="ana@primer.rs"
                  >
                </label>
              </div>
              <label class="s3t-join-field">
                <span>Instagram</span>
                <input
                  v-model="form.instagram"
                  type="text"
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck="false"
                  enterkeyhint="done"
                  placeholder="@vas.profil"
                >
              </label>
            </div>

            <!-- On a landscape tablet the choices, the card and Send sit beside the fields -->
            <div class="flex flex-col gap-5">
              <div class="rounded-[24px] bg-panel p-5 shadow-card sm:p-7">
                <fieldset class="flex flex-col gap-2.5">
                  <legend class="mb-2.5 text-[15px] font-medium text-ink-2">
                    Kako ste čuli za nas?
                  </legend>
                  <div class="flex flex-wrap gap-2.5">
                    <button
                      v-for="item in FOUND_US"
                      :key="item.value"
                      type="button"
                      class="s3t-join-choice"
                      :class="form.channel === item.value && 's3t-join-choice--on'"
                      :aria-pressed="form.channel === item.value"
                      @click="form.channel = form.channel === item.value ? null : item.value"
                    >
                      <UIcon
                        :name="item.icon"
                        class="size-5 shrink-0"
                      />
                      {{ item.label }}
                    </button>
                  </div>
                </fieldset>
              </div>

              <!-- The card -->
              <label
                class="flex min-h-20 cursor-pointer items-center gap-4 rounded-[24px] bg-panel px-5 py-4 shadow-card transition-shadow sm:px-7"
                :class="form.member && 'ring-2 ring-data'"
              >
                <input
                  v-model="form.member"
                  type="checkbox"
                  class="peer sr-only"
                >
                <span
                  class="flex size-9 shrink-0 items-center justify-center rounded-[10px] border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-data/40"
                  :class="form.member ? 'border-data bg-data text-white' : 'border-line-strong bg-panel'"
                >
                  <UIcon
                    v-if="form.member"
                    name="i-lucide-check"
                    class="size-6"
                  />
                </span>
                <span class="flex min-w-0 flex-col">
                  <span class="text-[20px] font-semibold">Želim člansku karticu</span>
                  <span class="text-[15px] text-ink-2">Dobićete broj odmah, a karticu uskoro.</span>
                </span>
                <UIcon
                  name="i-lucide-id-card"
                  class="ms-auto size-9 shrink-0 text-data max-sm:hidden"
                />
              </label>

              <p
                v-if="error"
                class="rounded-2xl bg-alert-soft px-5 py-3 text-center text-[16px] text-alert-ink"
                role="alert"
              >
                {{ error }}
              </p>

              <button
                type="submit"
                class="flex min-h-16 w-full items-center justify-center gap-3 rounded-full bg-ink-fill text-[20px] font-semibold text-on-ink transition-[transform,opacity] active:scale-[0.98] disabled:opacity-35"
                :disabled="!ready || sending"
              >
                <UIcon
                  v-if="sending"
                  name="i-lucide-loader-circle"
                  class="size-6 animate-spin"
                />
                {{ sending ? 'Šaljem…' : 'Pošalji' }}
              </button>
              <p class="text-center text-[13px] text-ink-3">
                Vaše podatke koristi samo studio, da bismo vas kontaktirali o radionicama.
              </p>
            </div>
          </div>
        </form>
      </Transition>
    </main>
  </div>
</template>

<style scoped>
.s3t-join-field {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.s3t-join-field > span {
  font-size: 15px;
  font-weight: 500;
  color: var(--wb-ink-2, var(--ui-text-muted));
}

.s3t-join-field > input {
  width: 100%;
  min-height: 60px;
  padding: 0 1.125rem;
  border-radius: 16px;
  border: 0;
  background: var(--wb-fill);
  box-shadow: inset 0 0 0 1px var(--wb-line);
  font: inherit;
  font-size: 21px;
  color: inherit;
  outline: none;
  transition: background-color 0.15s, box-shadow 0.15s;
}

.s3t-join-field > input::placeholder {
  color: var(--wb-ink-3, var(--ui-text-dimmed));
  opacity: 0.7;
}

.s3t-join-field > input:focus {
  background: var(--wb-raised);
  box-shadow: inset 0 0 0 2px var(--ax-data);
}

.s3t-join-choice {
  display: inline-flex;
  min-height: 52px;
  align-items: center;
  gap: 0.5rem;
  padding: 0 1.125rem;
  border-radius: 999px;
  background: var(--wb-raised);
  box-shadow: inset 0 0 0 1px var(--wb-line-strong);
  font-size: 17px;
  font-weight: 500;
  transition: background-color 0.15s, box-shadow 0.15s, color 0.15s, transform 0.1s;
}

.s3t-join-choice:active {
  transform: scale(0.97);
}

.s3t-join-choice--on {
  background: var(--ax-data-soft);
  color: var(--ax-data-ink);
  box-shadow: inset 0 0 0 2px var(--ax-data);
}

.s3t-join-countdown > span {
  animation-name: s3t-join-countdown;
  animation-timing-function: linear;
  animation-fill-mode: forwards;
}

@keyframes s3t-join-countdown {
  from { width: 100%; }
  to { width: 0%; }
}

.s3t-join-swap-enter-active,
.s3t-join-swap-leave-active {
  transition: opacity 0.25s, transform 0.25s;
}

.s3t-join-swap-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.s3t-join-swap-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .s3t-join-swap-enter-active,
  .s3t-join-swap-leave-active {
    transition: none;
  }

  .s3t-join-countdown > span {
    animation: none;
  }
}
</style>
