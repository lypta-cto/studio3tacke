<script setup lang="ts">
/**
 * One membership card, credit-card size (85.6 × 54 mm, ISO ID-1), drawn in
 * millimetres so it prints true. The studio's olive (the logo's ground) as
 * a band on the left with the logo, a warm paper ground, the studio's name,
 * "Članska kartica" with the three terracotta dots (tri tačke), the
 * member's name, "Član od" and the number in Geist Mono, in terracotta.
 *
 * The brand colours are fixed here on purpose — a printed card does not
 * follow the app's accent or dark mode.
 *
 *   <MembersCard name="Ana Petrović" code="0012" since="2026-12-15" studio="Studio 3 tačke" />
 */
const props = defineProps<{
  name: string
  code: string
  /** ISO day */
  since: string | null
  studio: string
}>()

/** "15. 12. 2026." — the Serbian way */
const sinceText = computed(() => {
  if (!props.since) {
    return '—'
  }
  const [y, m, d] = props.since.split('-').map(Number)
  return `${d}. ${m}. ${y}.`
})

/** Long names get a smaller size so they stay on two lines at most */
const nameSize = computed(() => (props.name.length > 26 ? '3.5mm' : props.name.length > 18 ? '4.1mm' : '4.7mm'))
</script>

<template>
  <div class="s3t-card">
    <div class="s3t-card__band">
      <img
        src="/logo.png"
        alt=""
        class="s3t-card__logo"
        draggable="false"
      >
      <span class="s3t-card__dots">
        <i /><i /><i />
      </span>
    </div>
    <div class="s3t-card__body">
      <div class="s3t-card__head">
        <span class="s3t-card__studio">{{ studio }}</span>
        <span class="s3t-card__kind">Članska kartica</span>
      </div>
      <div
        class="s3t-card__name"
        :style="{ fontSize: nameSize }"
      >
        {{ name }}
      </div>
      <div class="s3t-card__foot">
        <span class="s3t-card__since">
          <span class="s3t-card__label">Član od</span>
          <span class="s3t-card__date">{{ sinceText }}</span>
        </span>
        <span class="s3t-card__number">
          <span class="s3t-card__label">Br.</span>
          <span class="s3t-card__code">{{ code }}</span>
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.s3t-card {
  --olive: #98973b;
  --olive-deep: #6f6e24;
  --terracotta: #b05437;
  --paper: #fbf8f1;
  --ink: #2b2620;
  --ink-soft: #7a7166;

  position: relative;
  display: flex;
  width: 85.6mm;
  height: 54mm;
  overflow: hidden;
  border-radius: 3mm;
  background: var(--paper);
  box-shadow: inset 0 0 0 0.2mm rgb(60 50 30 / 14%);
  color: var(--ink);
  font-family: Geist, ui-sans-serif, system-ui, sans-serif;
  print-color-adjust: exact;
  -webkit-print-color-adjust: exact;
  break-inside: avoid;
}

.s3t-card__band {
  display: flex;
  width: 24mm;
  flex-shrink: 0;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: 5mm 0 4.5mm;
  background: var(--olive);
}

.s3t-card__logo {
  width: 20mm;
  height: 20mm;
  object-fit: cover;
  user-select: none;
}

.s3t-card__dots {
  display: flex;
  gap: 1.3mm;
}

.s3t-card__dots i {
  width: 1.7mm;
  height: 1.7mm;
  border-radius: 50%;
  background: #fbf8f1;
  opacity: 0.85;
}

.s3t-card__dots i:nth-child(2) {
  background: var(--terracotta);
  opacity: 1;
}

.s3t-card__body {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  justify-content: space-between;
  padding: 4.6mm 4.8mm 4.2mm 4.6mm;
  background:
    radial-gradient(circle at 100% 0%, rgb(152 151 59 / 10%) 0 14mm, transparent 14.1mm),
    var(--paper);
}

.s3t-card__head {
  display: flex;
  flex-direction: column;
  gap: 0.7mm;
}

.s3t-card__studio {
  font-size: 3.3mm;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--olive-deep);
}

.s3t-card__kind {
  font-size: 2.2mm;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--terracotta);
}

.s3t-card__name {
  display: -webkit-box;
  overflow: hidden;
  font-weight: 600;
  line-height: 1.12;
  letter-spacing: -0.015em;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.s3t-card__foot {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 2mm;
  padding-top: 2mm;
  border-top: 0.25mm solid rgb(152 151 59 / 45%);
}

.s3t-card__since,
.s3t-card__number {
  display: flex;
  flex-direction: column;
  gap: 0.4mm;
}

.s3t-card__number {
  align-items: flex-end;
}

.s3t-card__label {
  font-size: 1.9mm;
  font-weight: 600;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--ink-soft);
}

.s3t-card__date {
  font-size: 2.9mm;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.s3t-card__code {
  font-family: 'Geist Mono', ui-monospace, monospace;
  font-size: 5.6mm;
  font-weight: 500;
  line-height: 1;
  letter-spacing: 0.06em;
  color: var(--terracotta);
}
</style>
