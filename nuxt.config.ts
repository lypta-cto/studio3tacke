// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  // Everything meaningful sits behind auth that only the client can resolve —
  // the API's httpOnly cookie never reaches a Nuxt server, so SSR could only
  // render the signed-out shell and then fight hydration over the real UI.
  // A private workspace needs no SEO; render where the truth lives.
  modules: [
    '@nuxt/eslint',
    '@nuxt/fonts',
    '@nuxt/ui'
  ],

  ssr: false,

  devtools: {
    enabled: true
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

  // Families offered in Settings → Appearance (see app/assets/css/main.css)
  fonts: {
    defaults: {
      weights: [400, 500, 600, 700]
    },
    families: [
      { name: 'Inter', provider: 'google' },
      { name: 'Geist', provider: 'google' },
      { name: 'DM Sans', provider: 'google' },
      { name: 'Plus Jakarta Sans', provider: 'google' }
    ]
  }
})
