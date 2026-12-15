<script setup lang="ts">
import type { StudioSession } from '~/composables/useStudio'

/**
 * Today — the first screen (docs/ux-milica.md, "One home: Today"). It
 * answers, in this order, what she asks in the morning or between classes:
 *
 * 1. the date, the greeting (the app's only heading) and one plain line
 *    ("5 people coming today · 2 still to pay");
 * 2. the quick actions: Payment in · Expense · New session · More. **Add
 *    person** is the page's one primary button — the ink pill in the bar on
 *    a desk, the pill in the thumb zone on a phone — and opens the walk-in
 *    sheet (QuickSheets is mounted here, since the "+" is hidden);
 * 3. **today's sessions**, each with its people and who still owes
 *    (HomeTodaySession) — or "Nothing on today" and the next session;
 * 4. **Needs you** (HomeNeedsYou): waiting for payment, came and didn't pay,
 *    sessions that need people, next month to fill, cards to print, no date
 *    — hidden when there is nothing;
 * 5. the rest of this week, compact;
 * 6. money as one line (HomeMoneyLine), the split by account on a tap.
 *
 * A desk puts today on the left and the rest on the right; a phone stacks
 * them. The data comes from useToday (existing endpoints only).
 */
const { user, can } = useAuth()
const { changed, sheet } = useQuickActions()
const { today, loading, failed, todays, restOfWeek, nextSession, needs, balance, load } = useToday()

const canAct = computed(() => can('member'))

const firstName = computed(() => user.value?.full_name?.split(' ')[0] ?? null)
const todayLabel = computed(() => new Date(`${today.value}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))

const greeting = computed(() => {
  const hour = Number(new Date().toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Europe/Belgrade' }))
  const part = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  return firstName.value ? `${part}, ${firstName.value}` : part
})

onMounted(load)
// Someone added from here (or anywhere in the "+" sheets): the day changed
watch(changed, load)

/** One plain line under the greeting: who is coming, who still has to pay */
const summary = computed(() => {
  if (loading.value || failed.value) {
    return null
  }
  if (!todays.value.length) {
    // The card below says it, with the next session
    return null
  }
  const people = todays.value.reduce((sum, t) => sum + t.session.taken, 0)
  const toPay = todays.value.reduce((sum, t) => sum + t.people.filter(p => p.state === 'owes' || p.state === 'waiting').length, 0)
  const parts = [
    people ? `${people} ${people === 1 ? 'person' : 'people'} coming today` : `${todays.value.length === 1 ? 'One session' : `${todays.value.length} sessions`} today, nobody booked yet`,
    toPay ? `${toPay} still to pay` : null
  ].filter(Boolean)
  return `${parts.join(' · ')}.`
})

function addPerson() {
  sheet.value = 'walkin'
}

/** "Wed", "16" — the day column of the week list */
function dayParts(session: StudioSession) {
  const day = dayOfIso(session.starts_at)
  return { weekday: weekdayOf(day), date: String(Number(day.slice(8, 10))) }
}

/** A week row's word on the right: "Needs 1 more" (alert), "Full", "3 of 6", "6 free" */
function weekState(session: StudioSession) {
  const short = shortOf(session)
  if (short > 0) {
    return { alert: true, label: needsLabel(short) }
  }
  if (session.effective_capacity && session.taken >= session.effective_capacity) {
    return { alert: false, label: 'Full' }
  }
  if (!session.taken) {
    return { alert: false, label: session.effective_capacity ? `${session.effective_capacity} free` : '' }
  }
  return { alert: false, label: session.effective_capacity ? `${session.taken} of ${session.effective_capacity}` : `${session.taken} booked` }
}
</script>

<template>
  <AppPage
    title="Today"
    :add="false"
  >
    <!-- The page's one primary button, top right on a desk -->
    <template
      v-if="canAct"
      #actions
    >
      <InkButton
        class="max-lg:hidden"
        icon="i-lucide-user-round-plus"
        label="Add person"
        @click="addPerson"
      />
    </template>

    <!-- 1. The date, the greeting (the only heading), one plain line; 2. the quick actions -->
    <header class="ax-rise flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
      <div class="min-w-0">
        <p class="text-[13px] font-medium text-ink-3">
          {{ todayLabel }}
        </p>
        <h1 class="mt-1 text-large-title text-pretty text-ink">
          {{ greeting }}
        </h1>
        <p
          v-if="summary"
          class="mt-1.5 text-[15px] text-ink-2"
        >
          {{ summary }}
        </p>
      </div>
      <HomeQuickRow
        v-if="canAct"
        class="shrink-0"
      />
    </header>

    <div class="grid items-start gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-6">
      <!-- 3. Today's sessions -->
      <section
        class="flex min-w-0 flex-col gap-3"
        aria-labelledby="home-today"
      >
        <h2
          id="home-today"
          class="flex items-center gap-2 px-1 text-[13px] font-semibold text-ink"
        >
          Today
          <span
            v-if="todays.length > 1"
            class="ax-count"
          >{{ todays.length }}</span>
        </h2>

        <div
          v-if="loading"
          class="app-card"
        >
          <SkeletonRows
            :rows="3"
            avatar
            lined
          />
        </div>

        <div
          v-else-if="failed"
          class="app-card"
        >
          <EmptyState
            compact
            icon="i-lucide-wifi-off"
            title="Today's sessions didn't load"
            description="Check the connection, then try again."
          >
            <UButton
              label="Try again"
              color="neutral"
              variant="outline"
              @click="load"
            />
          </EmptyState>
        </div>

        <div
          v-else-if="todays.length"
          class="ax-stagger flex flex-col gap-3"
        >
          <HomeTodaySession
            v-for="item in todays"
            :key="item.session.id"
            :item="item"
          />
        </div>

        <!-- Nothing today: say so, and what comes next -->
        <div
          v-else
          class="app-card overflow-hidden"
        >
          <p class="px-4 pt-4 pb-1 text-[15px] font-semibold text-ink sm:px-5">
            Nothing on today
          </p>
          <template v-if="nextSession">
            <p class="px-4 pb-2 text-[13px] text-ink-3 sm:px-5">
              Next up
            </p>
            <ListRow
              class="border-t border-line"
              :to="`/studio/sessions/${nextSession.id}`"
              :title="sessionName(nextSession)"
              :subtitle="whenLabel(nextSession.starts_at)"
            >
              <template #leading>
                <span
                  class="ax-dot"
                  :style="{ '--tone': toneVar(tileColorOf(nextSession.program.color)) }"
                  aria-hidden="true"
                />
              </template>
            </ListRow>
          </template>
          <p
            v-else
            class="px-4 pb-4 text-[13px] text-ink-3 sm:px-5"
          >
            No sessions in the next 30 days. <NuxtLink
              to="/studio/calendar"
              class="ax-link underline decoration-line-strong underline-offset-3"
            >Open the calendar</NuxtLink>
          </p>
        </div>
      </section>

      <!-- 4–6. What needs her, the rest of the week, money -->
      <div class="ax-stagger flex min-w-0 flex-col gap-5 lg:pt-8">
        <HomeNeedsYou
          v-if="!loading && needs.length"
          :items="needs"
        />

        <ListSection
          v-if="!loading && restOfWeek.length"
          header="Rest of the week"
          :count="restOfWeek.length"
          to="/studio/calendar"
          link-label="Calendar"
        >
          <NuxtLink
            v-for="session in restOfWeek"
            :key="session.id"
            :to="`/studio/sessions/${session.id}`"
            class="s3t-pressable flex min-h-12 items-center gap-3 px-4 py-2 outline-none not-last:shadow-[inset_0_-1px_0_var(--wb-line)] focus-visible:bg-subtle lg:min-h-11"
          >
            <span class="flex w-9 shrink-0 flex-col items-center leading-none">
              <span class="text-[11px] font-medium text-ink-3">{{ dayParts(session).weekday }}</span>
              <span class="mt-0.5 text-[15px] font-semibold text-ink tabular-nums">{{ dayParts(session).date }}</span>
            </span>
            <span class="min-w-0 flex-1">
              <span class="flex min-w-0 items-center gap-2">
                <span
                  class="ax-dot shrink-0"
                  :style="{ '--tone': toneVar(tileColorOf(session.program.color)) }"
                  aria-hidden="true"
                />
                <span class="truncate text-body font-medium text-ink">{{ sessionName(session) }}</span>
              </span>
              <span class="mt-px flex min-w-0 items-center gap-x-2.5 text-[12.5px] text-ink-3">
                <span class="tabular-nums">{{ timeOf(session.starts_at) }}</span>
                <span
                  v-if="weekState(session).label"
                  class="flex shrink-0 items-center gap-1.5"
                  :class="weekState(session).alert ? 'font-medium text-alert-ink' : 'tabular-nums'"
                >
                  <span
                    v-if="weekState(session).alert"
                    class="ax-dot"
                    data-tone="alert"
                    aria-hidden="true"
                  />
                  {{ weekState(session).label }}
                </span>
                <span
                  v-if="(session.pending ?? 0) > 0"
                  class="truncate font-medium text-alert-ink"
                >{{ session.pending }} waiting for payment</span>
              </span>
            </span>
            <UIcon
              name="i-lucide-chevron-right"
              class="-me-1 size-4 shrink-0 text-ink-3"
            />
          </NuxtLink>
        </ListSection>

        <HomeMoneyLine
          v-if="!loading"
          :balance="balance"
        />
      </div>
    </div>

    <!-- A phone: Add person in the thumb zone, above the tab bar -->
    <div
      v-if="canAct"
      class="h-14 lg:hidden"
      aria-hidden="true"
    />
    <Teleport to="body">
      <button
        v-if="canAct"
        type="button"
        class="s3t-thumb"
        @click="addPerson"
      >
        <UIcon
          name="i-lucide-user-round-plus"
          class="size-5"
        />
        Add person
      </button>
    </Teleport>

    <!-- The walk-in and new-profile sheets: the "+" that usually hosts them is hidden here -->
    <QuickSheets v-if="canAct" />
  </AppPage>
</template>

<style scoped>
/* The thumb-zone primary on a phone: the ink pill, 52px, bottom right above the tab bar.
   From lg the bar's ink pill is the primary and this one is gone */
@media (min-width: 1024px) {
  .s3t-thumb { display: none !important; }
}

.s3t-thumb {
  position: fixed;
  right: 16px;
  bottom: calc(54px + env(safe-area-inset-bottom) + 14px);
  /* No z-index of its own: painted after the app (over the tab bar's
     context) and before any sheet that opens later (those come after it
     in the body), so a sheet always covers it */
  z-index: auto;
  display: inline-flex;
  height: 52px;
  align-items: center;
  gap: 10px;
  padding: 0 22px 0 18px;
  border: 0;
  border-radius: 999px;
  background: var(--ax-ink-fill);
  box-shadow: 0 10px 28px -8px rgb(28 22 18 / 45%), 0 2px 6px rgb(28 22 18 / 18%);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  color: var(--ax-on-ink);
  cursor: pointer;
  transition: transform 0.14s ease;
}

.s3t-thumb:active { transform: scale(0.97); }
.s3t-thumb:focus-visible { outline: 2px solid var(--ax-data); outline-offset: 3px; }

:global(.dark) .s3t-thumb { box-shadow: 0 10px 28px -8px rgb(0 0 0 / 80%); }

@media (prefers-reduced-motion: reduce) {
  .s3t-thumb { transition: none; }
  .s3t-thumb:active { transform: none; }
}
</style>
