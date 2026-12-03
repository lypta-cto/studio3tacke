/**
 * Appearance preferences.
 *
 * The design system (docs/style.md) fixes the font, the corners and the greys;
 * what stays the owner's to pick is light / dark (useColorMode) and the accent
 * colour — the one tint that marks buttons, links, the selected tab and the
 * + button, like the accent colour in macOS System Settings. Every accent has
 * a light and a dark value, both at least 4.4:1 against the page.
 */

export interface AccentColor {
  value: string
  label: string
  light: string
  dark: string
}

export const ACCENT_COLORS: AccentColor[] = [
  { value: 'terracotta', label: 'Terracotta', light: '#b05437', dark: '#d4693f' },
  { value: 'red', label: 'Red', light: '#d70015', dark: '#ff453a' },
  { value: 'pink', label: 'Pink', light: '#d30f45', dark: '#ff375f' },
  { value: 'orange', label: 'Orange', light: '#b84b00', dark: '#e8720c' },
  { value: 'green', label: 'Green', light: '#1f7a35', dark: '#2aa84a' },
  { value: 'teal', label: 'Teal', light: '#00749c', dark: '#1f9fc4' },
  { value: 'blue', label: 'Blue', light: '#0066d6', dark: '#0a84ff' },
  { value: 'indigo', label: 'Indigo', light: '#4b49c6', dark: '#7d7aff' },
  { value: 'purple', label: 'Purple', light: '#8944ab', dark: '#bf5af2' },
  { value: 'graphite', label: 'Graphite', light: '#636366', dark: '#8e8e93' }
]

export const DEFAULT_ACCENT = 'terracotta'

/** A stale or hand-edited cookie shouldn't be able to break rendering */
function sanitize(value?: string | null): string {
  return ACCENT_COLORS.some(color => color.value === value) ? value! : DEFAULT_ACCENT
}

/**
 * Reads / writes the accent colour. Kept in a cookie (per device, like
 * light / dark), so it is there before the first paint.
 */
export function useThemeSettings() {
  const cookie = useCookie<string>('s3t-accent', {
    default: () => DEFAULT_ACCENT,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 365
  })

  // useState (not the cookie ref) is the shared reactive source — a change in
  // Settings reaches app.vue instantly; the cookie is only persistence
  const accent = useState<string>('s3t-accent', () => sanitize(cookie.value))

  function setAccent(value: string) {
    accent.value = sanitize(value)
    cookie.value = accent.value
  }

  const current = computed(() => ACCENT_COLORS.find(color => color.value === accent.value) ?? ACCENT_COLORS[0]!)
  const isDefault = computed(() => accent.value === DEFAULT_ACCENT)

  return { accent, current, setAccent, isDefault }
}

/**
 * Applies the appearance to the document. Call exactly once, from app.vue.
 *
 * Overrides --s3t-tint (main.css), which --ui-primary, `text-primary`,
 * `bg-sys-tint` and the rest follow. `:root:root` beats main.css's `:root` and
 * `.dark` without !important. Also keeps the browser chrome (Safari's bar,
 * the Home Screen app's status bar) the colour of the page behind it.
 */
export function useApplyTheme() {
  const colorMode = useColorMode()
  const { current, isDefault } = useThemeSettings()

  const css = computed(() => isDefault.value
    ? ''
    : `:root:root:not(.dark) { --s3t-tint: ${current.value.light}; } :root:root.dark { --s3t-tint: ${current.value.dark}; }`
  )

  useHead({
    style: [{ id: 's3t-accent', innerHTML: css, tagPriority: 'critical' }],
    meta: [
      { name: 'theme-color', content: computed(() => (colorMode.value === 'dark' ? '#000000' : '#f2f2f7')) }
    ]
  })
}
