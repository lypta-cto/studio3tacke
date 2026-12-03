/**
 * The API's base URL, guaranteed to be something.
 *
 * In production this is a same-origin `/api/v1` that Vercel rewrites to the
 * Render service. It arrives from `NUXT_PUBLIC_API_BASE` at *build* time, and
 * an environment variable that exists but is empty overrides the default with
 * `''` rather than being ignored. That strips the prefix off every request and
 * turns the Google sign-in link into `/auth/google/authorize` — an in-app route
 * that doesn't exist, so the middleware bounces it straight back to the login
 * screen. A dead button and not one error anywhere. (2026-09-21. It happened.)
 *
 * Falling back to the same-origin path means an empty value can only ever mean
 * "same origin", which is the one thing it could sensibly have meant.
 */
export function useApiBase(): string {
  const { apiBase } = useRuntimeConfig().public
  return (typeof apiBase === 'string' && apiBase.trim()) || '/api/v1'
}
