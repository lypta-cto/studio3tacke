// Tailwind's `sm` is 640px — below it is where the markup says "phone"
const PHONE = '(max-width: 639.98px)'

let listening = false

/**
 * Whether the screen is phone-sized, for the few choices CSS can't make: a
 * bottom sheet instead of a centred one (Sheet, ActionSheet), which component
 * renders. Layout itself stays in `sm:` / `lg:` classes. (From the CTO app.)
 */
export function usePhone() {
  const phone = useState('phone', () => import.meta.client && window.matchMedia(PHONE).matches)
  if (import.meta.client && !listening) {
    listening = true
    window.matchMedia(PHONE).addEventListener('change', (event) => {
      phone.value = event.matches
    })
  }
  return phone
}
