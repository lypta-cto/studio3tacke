<script setup lang="ts">
/**
 * `/studio` was the sessions list; it is now the Calendar's List view
 * (docs/ux-milica.md, "Fewer places"). Old links and the "+" keep working:
 * `?week=` and `?add=` (session, series, booking) — and anything else in the
 * query — are carried over.
 */
definePageMeta({
  redirect: to => ({ path: '/studio/calendar', query: { ...to.query, view: 'list' } })
})
</script>

<template>
  <div />
</template>
