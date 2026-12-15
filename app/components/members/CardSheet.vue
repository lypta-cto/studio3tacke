<script setup lang="ts">
import type { Member } from '~/composables/useMembers'

/**
 * One A4 sheet of membership cards (210 × 297 mm): two columns of five
 * credit-card-size cards (85.6 × 54 mm), 8 mm between the columns and 3 mm
 * between the rows, centred, with hairline crop marks at every card's
 * corners in the gaps — cut along the marks, laminate, done. Drawn in
 * millimetres: the print page shows it scaled down on screen and prints it
 * as it is (`@page s3t-cards`, no margins).
 */
defineProps<{
  members: Member[]
  studio: string
}>()
</script>

<template>
  <div class="s3t-sheet">
    <div class="s3t-sheet__grid">
      <div
        v-for="m in members"
        :key="m.id"
        class="s3t-sheet__slot"
      >
        <i class="s3t-crop s3t-crop--tl" />
        <i class="s3t-crop s3t-crop--tr" />
        <i class="s3t-crop s3t-crop--bl" />
        <i class="s3t-crop s3t-crop--br" />
        <MembersCard
          :name="m.name"
          :code="m.member_code"
          :since="m.member_since"
          :studio="studio"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.s3t-sheet {
  display: flex;
  width: 210mm;
  height: 297mm;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: #fff;
  break-after: page;
  page: s3t-cards;
}

.s3t-sheet:last-child {
  break-after: auto;
}

.s3t-sheet__grid {
  display: grid;
  grid-template-columns: repeat(2, 85.6mm);
  grid-template-rows: repeat(5, 54mm);
  gap: 3mm 8mm;
}

.s3t-sheet__slot {
  position: relative;
}

/* Crop marks: 0.15 mm lines just outside each corner */
.s3t-crop {
  position: absolute;
  display: block;
  background: #9c958c;
}

.s3t-crop--tl,
.s3t-crop--bl {
  left: -4mm;
  width: 3mm;
  height: 0.15mm;
}

.s3t-crop--tr,
.s3t-crop--br {
  right: -4mm;
  width: 3mm;
  height: 0.15mm;
}

.s3t-crop--tl,
.s3t-crop--tr {
  top: 0;
}

.s3t-crop--bl,
.s3t-crop--br {
  bottom: 0;
}

/* The vertical half of each mark, in the row gap */
.s3t-crop::after {
  position: absolute;
  width: 0.15mm;
  height: 1.3mm;
  background: inherit;
  content: '';
}

.s3t-crop--tl::after {
  right: -1mm;
  bottom: 0.15mm;
  transform: translateY(-0.2mm);
}

.s3t-crop--tr::after {
  left: -1mm;
  bottom: 0.15mm;
  transform: translateY(-0.2mm);
}

.s3t-crop--bl::after {
  right: -1mm;
  top: 0.15mm;
  transform: translateY(0.2mm);
}

.s3t-crop--br::after {
  left: -1mm;
  top: 0.15mm;
  transform: translateY(0.2mm);
}
</style>
