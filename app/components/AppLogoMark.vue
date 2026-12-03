<script setup lang="ts">
/**
 * The studio's logo: "tri tačke" in script over three overlapping circles on
 * olive (`public/logo.png`, from Milica, 2026-12-03). It is a full square
 * tile: callers set the size (`size-8`, `size-20`, …) and it rounds itself
 * like an app icon (22 % corners), so it needs no coloured tile behind it.
 *
 * The source is 150 px; a larger original should replace `public/logo.png`
 * and the icons made from it (favicon-32, apple-touch-icon, icon-192/512).
 */
</script>

<template>
  <img
    src="/logo.png"
    alt=""
    aria-hidden="true"
    draggable="false"
    class="shrink-0 rounded-[22%] object-cover select-none"
  >
</template>
