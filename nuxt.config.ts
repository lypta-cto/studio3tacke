// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  // Everything meaningful sits behind auth that only the client can resolve —
  // the API's httpOnly cookie never reaches a Nuxt server, so SSR could only
  // render the signed-out shell and then fight hydration over the real UI.
  // A private workspace needs no SEO; render where the truth lives.
  modules: [
    '@nuxt/eslint',
    '@nuxt/ui'
  ],

  ssr: false,

  devtools: {
    enabled: true
  },

  // Feels native when added to the Home Screen: edge to edge under the
  // status bar (the shell pads with env(safe-area-inset-*)), standalone,
  // the studio's icon. theme-color follows light / dark in useApplyTheme.
  app: {
    head: {
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
        { name: 'apple-mobile-web-app-title', content: 'Studio 3 tačke' },
        { name: 'application-name', content: 'Studio 3 tačke' },
        { name: 'format-detection', content: 'telephone=no' }
      ],
      link: [
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32.png' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/manifest.webmanifest' }
      ]
    }
  },

  css: ['~/assets/css/main.css'],

  colorMode: {
    preference: 'system',
    fallback: 'light',
    // Namespaced: localhost storage is shared across ports, so sibling apps
    // would otherwise overwrite each other's light/dark choice
    storageKey: 's3t-color-mode'
  },

  // Override at runtime with NUXT_PUBLIC_API_BASE
  runtimeConfig: {
    public: {
      apiBase: 'http://localhost:8006/api/v1'
    }
  },

  // Nuxt's own chunk reload retries straight into a browser cache that a
  // deploy swap may have poisoned; plugins/chunk-heal.client.ts clears the
  // cache first, then reloads
  experimental: {
    emitRouteChunkError: 'manual'
  },

  compatibilityDate: '2026-06-30',

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  },

  // Geist for everything, Geist Mono for amounts and ids (docs/style.md).
  // @nuxt/fonts comes with Nuxt UI; it self-hosts the files at build time
  fonts: {
    families: [
      { name: 'Geist', provider: 'google', weights: [400, 500, 600], global: true },
      { name: 'Geist Mono', provider: 'google', weights: [400, 500], global: true }
    ]
  }
})
