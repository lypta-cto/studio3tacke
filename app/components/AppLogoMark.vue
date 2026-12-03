<script setup lang="ts">
/**
 * The brand mark: three dots — "3 tačke".
 *
 * Inline SVG painted with `currentColor`, so `text-primary`, `text-white` or any
 * other colour on the parent tints it, and one mark serves the light theme, the
 * dark theme and the coloured panels. The dots are slightly uneven on purpose,
 * like three drops of slip on a wheel.
 *
 * Callers set the size (`size-7`, `size-10`, …). A real logo from the studio
 * replaces this file and `public/favicon.svg`.
 */
</script>

<template>
  <svg
    viewBox="0 0 48 48"
    fill="currentColor"
    role="img"
    aria-hidden="true"
  >
    <circle
      cx="9"
      cy="27"
      r="6.5"
    />
    <circle
      cx="24"
      cy="21"
      r="7.5"
    />
    <circle
      cx="39"
      cy="27"
      r="6.5"
    />
  </svg>
</template>
