/** Routes for people who have no session — signing in belongs here */
const PUBLIC_ROUTES = ['/login']

/** Routes that don't care either way. Google requires these to be readable by
 *  someone who has never signed in, and someone already signed in should be
 *  able to go back and read them too — so they can't live in PUBLIC_ROUTES,
 *  which bounces a signed-in person to Home. */
const OPEN_ROUTES = ['/privacy', '/terms']

export default defineNuxtRouteMiddleware(async (to) => {
  // The refresh cookie belongs to the API's origin, so the Nuxt server can't
  // see it. Auth is resolved on the client; SSR just renders the empty shell.
  if (import.meta.server) {
    return
  }

  const { restore, isAuthenticated } = useAuth()

  // Turns the httpOnly cookie back into a session. Runs once — `restore`
  // short-circuits after the first attempt has settled.
  await restore()

  if (OPEN_ROUTES.includes(to.path)) {
    return
  }

  const isPublic = PUBLIC_ROUTES.includes(to.path)

  if (isPublic) {
    return isAuthenticated.value ? navigateTo('/') : undefined
  }

  if (!isAuthenticated.value) {
    return navigateTo({ path: '/login', query: { redirect: to.fullPath } })
  }
})
