<script setup lang="ts">
import type { CalendarSession, CalendarSummary } from '~/composables/useSchedule'

/**
 * The month for paper (v2-spec §5, "Print the month"): an A4 landscape
 * page — the month and its summary, then a grid of weeks, each session a
 * line: time, name (and the slot's tag), filled / max, pending, who works
 * it. Below the minimum is marked only in the next 7 days, like on screen. Rendered
 * only for print, outside the app's scrolling shell (teleported to
 * `<body>`); while the calendar is on screen everything else is hidden
 * from the printer. The styles are this page's own.
 */
const props = defineProps<{
  month: string
  sessions: CalendarSession[]
  summary: CalendarSummary | null
  filter: string
}>()

const first = computed(() => `${props.month}-01`)
const last = computed(() => addDays(`${shiftMonth(props.month, 1)}-01`, -1))
const weeks = computed(() => {
  const out: string[][] = []
  for (let monday = weekStart(first.value); monday <= last.value; monday = addDays(monday, 7)) {
    out.push(Array.from({ length: 7 }, (_, i) => addDays(monday, i)))
  }
  return out
})

const byDay = computed(() => {
  const map = new Map<string, CalendarSession[]>()
  for (const s of props.sessions) {
    const day = dayOfIso(s.starts_at)
    map.set(day, [...(map.get(day) ?? []), s])
  }
  return map
})

function line(s: CalendarSession) {
  const fill = s.max_people ? `${s.taken}/${s.max_people}` : String(s.taken)
  return {
    time: timeOf(s.starts_at),
    name: [s.title || s.program.name, slotTag(s.slot_label, s.starts_at)].filter(Boolean).join(' · '),
    fill: s.state === 'cancelled' ? 'cancelled' : needsPeople(s) ? `${fill} · ${needsMoreLabel(s).toLowerCase()}` : s.state === 'full' ? `${fill} full` : fill,
    pending: s.pending,
    team: s.team.map(t => initialsOf(t.name)).join(' ')
  }
}

const needPeople = computed(() => props.sessions.filter(needsPeople).length)

onMounted(() => document.documentElement.classList.add('s3t-printing-calendar'))
onBeforeUnmount(() => document.documentElement.classList.remove('s3t-printing-calendar'))
</script>

<template>
  <Teleport to="body">
    <div
      class="s3t-cal-print"
      aria-hidden="true"
    >
      <header class="s3t-cal-print__head">
        <h1>{{ monthLabel(month) }}</h1>
        <p v-if="summary">
          {{ filter }} · {{ summary.sessions }} sessions · {{ summary.seats }} seats · {{ summary.booked }} booked<template v-if="summary.pending_seats">
            ({{ summary.pending_seats }} waiting for payment)
          </template> · {{ summary.free }} free<template v-if="needPeople">
            · {{ needPeople }} need people in the next 7 days
          </template>
        </p>
      </header>
      <table>
        <thead>
          <tr>
            <th
              v-for="d in WEEKDAYS"
              :key="d.value"
            >
              {{ d.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="week in weeks"
            :key="week[0]"
          >
            <td
              v-for="day in week"
              :key="day"
              :class="day.slice(0, 7) !== month && 's3t-cal-print__out'"
            >
              <span class="s3t-cal-print__day">{{ dayOf(day) }}</span>
              <template v-if="day.slice(0, 7) === month">
                <div
                  v-for="s in byDay.get(day) ?? []"
                  :key="s.id"
                  class="s3t-cal-print__s"
                  :class="[needsPeople(s) && 's3t-cal-print__s--low', s.state === 'cancelled' && 's3t-cal-print__s--off']"
                >
                  <b>{{ line(s).time }}</b> {{ line(s).name }}<br>
                  <span>{{ line(s).fill }}<template v-if="line(s).pending"> · {{ line(s).pending }} waiting for payment</template><template v-if="line(s).team"> · {{ line(s).team }}</template></span>
                </div>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </Teleport>
</template>

<style>
/* The calendar's paper: hidden on screen; when printing from the calendar, the only thing printed */
.s3t-cal-print { display: none; }

@page s3t-calendar { size: A4 landscape; margin: 9mm; }

@media print {
  html.s3t-printing-calendar body > *:not(.s3t-cal-print) { display: none !important; }
  html.s3t-printing-calendar,
  html.s3t-printing-calendar body { background: #fff !important; height: auto !important; overflow: visible !important; }
  html.s3t-printing-calendar .s3t-cal-print {
    display: block;
    page: s3t-calendar;
    color: #1c1917;
    font: 9pt/1.25 Geist, system-ui, sans-serif;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .s3t-cal-print__head { display: flex; align-items: baseline; gap: 12pt; margin-bottom: 6pt; }
  .s3t-cal-print__head h1 { margin: 0; font-size: 15pt; font-weight: 600; }
  .s3t-cal-print__head p { margin: 0; color: #67615b; }
  .s3t-cal-print table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .s3t-cal-print th { padding: 3pt 4pt; border-bottom: 1px solid #a39b93; text-align: left; font-size: 8pt; font-weight: 600; color: #67615b; }
  .s3t-cal-print td { height: 27mm; padding: 3pt 4pt; border: 1px solid #dcd7d0; vertical-align: top; overflow: hidden; break-inside: avoid; }
  .s3t-cal-print__out { background: #f5f3f0; }
  .s3t-cal-print__day { display: block; margin-bottom: 2pt; font-weight: 600; }
  .s3t-cal-print__s { margin-bottom: 3pt; padding-left: 4pt; border-left: 2pt solid #a39b93; font-size: 8pt; line-height: 1.2; }
  .s3t-cal-print__s span { color: #67615b; }
  .s3t-cal-print__s--low { border-left-color: #c0283d; }
  .s3t-cal-print__s--low span { color: #c0283d; }
  .s3t-cal-print__s--off { text-decoration: line-through; color: #a39b93; }
}
</style>
