<script setup lang="ts">
definePageMeta({ layout: 'legal' })
useHead({ title: 'Terms' })

const updated = '21 September 2026'
</script>

<template>
  <article class="space-y-7 text-[15px] leading-relaxed text-ink sm:text-[14px]">
    <header class="space-y-1">
      <h1 class="text-title-2 font-semibold tracking-[-0.01em] text-ink">
        Terms
      </h1>
      <p class="text-[12px] text-ink-3">
        Last updated {{ updated }}
      </p>
    </header>

    <p class="text-[15px] leading-relaxed text-ink-2">
      Studio 3 tačke is a private tool for running the ceramics studio, used by
      invitation. These terms are short because the arrangement is simple.
    </p>

    <section class="space-y-2.5">
      <h2 class="text-[15px] font-semibold text-ink">
        Using it
      </h2>
      <p>
        Your account is yours and is not to be shared. Use the app for the
        studio it was made for. Don't try to reach other people's data, and
        don't upload anything you have no right to upload.
      </p>
    </section>

    <section class="space-y-2.5">
      <h2 class="text-[15px] font-semibold text-ink">
        What you put in
      </h2>
      <p>
        What you write and upload stays yours. We store it so the app can show
        it back to you and to the others working in the studio, and we do
        nothing else with it.
      </p>
    </section>

    <section class="space-y-2.5">
      <h2 class="text-[15px] font-semibold text-ink">
        What we promise
      </h2>
      <p>
        Not very much, honestly. This is a small private application, provided
        as it is, with no guarantee that it is always available or free of
        faults. Keep your own copy of anything you cannot afford to lose.
      </p>
      <p>
        An account can be closed at your request, or withdrawn if it is being
        used against these terms.
      </p>
    </section>

    <section class="space-y-2.5">
      <h2 class="text-[15px] font-semibold text-ink">
        Asking
      </h2>
      <p>
        <a
          href="mailto:luka.savovic@lypta.ai"
          class="font-medium text-data underline-offset-2 hover:underline"
        >
          luka.savovic@lypta.ai</a>.
      </p>
    </section>
  </article>
</template>
