<script setup lang="ts">
definePageMeta({ layout: 'legal' })
useHead({ title: 'Privacy' })

const updated = '21 September 2026'
</script>

<template>
  <article class="space-y-7 text-[15px] leading-relaxed text-ink sm:text-[14px]">
    <header class="space-y-1">
      <h1 class="text-title-2 font-semibold tracking-[-0.01em] text-ink">
        Privacy
      </h1>
      <p class="text-[12px] text-ink-3">
        Last updated {{ updated }}
      </p>
    </header>

    <p class="text-[15px] leading-relaxed text-ink-2">
      Studio 3 tačke is a private workspace for running the ceramics studio.
      Access is by invitation: there is no public sign-up, and nobody can create
      an account here on their own.
    </p>

    <section class="space-y-2.5">
      <h2 class="text-[15px] font-semibold text-ink">
        What we hold
      </h2>
      <p>
        When you sign in with Google we receive, and store, four things: your
        Google account identifier, your email address, your name, and your
        profile picture. That is the whole of the <code>openid</code>,
        <code>email</code> and <code>profile</code> permissions the app asks
        for. It cannot read your Gmail, Drive, Calendar, contacts or anything
        else in your Google account, and it never asks to.
      </p>
      <p>
        Beyond that, we hold whatever you yourself put into the app, and one row
        for each signed-in session — the browser it was opened in, the IP
        address it came from, and when. That record exists so that "sign out
        everywhere" in Settings is a real button and not a decoration.
      </p>
    </section>

    <section class="space-y-2.5">
      <h2 class="text-[15px] font-semibold text-ink">
        What we don't do
      </h2>
      <p>
        There is no advertising, no analytics, no tracking pixels and no
        third-party scripts following you around. Nothing here is sold, rented
        or shared with anyone, and nothing is used to train anything.
      </p>
    </section>

    <section class="space-y-2.5">
      <h2 class="text-[15px] font-semibold text-ink">
        Where it lives
      </h2>
      <p>
        The database is Azure Database for PostgreSQL in Germany. The
        application runs on Render in Frankfurt, and the site is served by
        Vercel. Those three hold the data on our behalf and for no purpose of
        their own.
      </p>
      <p>
        Your session is kept in a cookie the page's own JavaScript cannot read,
        scoped to this site alone. It is there to keep you signed in — it is not
        used to track you, and there are no other cookies.
      </p>
    </section>

    <section class="space-y-2.5">
      <h2 class="text-[15px] font-semibold text-ink">
        Your say
      </h2>
      <p>
        Ask and you get a copy of everything held about you, a correction, or
        deletion. Deletion means deletion: the account and everything attached
        to it goes, and the session records go with it. You can also disconnect
        the app at any time from
        <a
          href="https://myaccount.google.com/permissions"
          rel="noopener"
          target="_blank"
          class="font-medium text-data underline-offset-2 hover:underline"
        >your Google account permissions</a>.
      </p>
    </section>

    <section class="space-y-2.5">
      <h2 class="text-[15px] font-semibold text-ink">
        Asking
      </h2>
      <p>
        Write to
        <a
          href="mailto:luka.savovic@lypta.ai"
          class="font-medium text-data underline-offset-2 hover:underline"
        >
          luka.savovic@lypta.ai</a>. A person reads it.
      </p>
    </section>
  </article>
</template>
