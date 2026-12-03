export interface AppNotification {
  id: string
  title: string
  description?: string
  icon?: string
  /** ISO string — formatted deterministically so SSR and client agree */
  createdAt: string
  read: boolean
  to?: string
}

/**
 * Notification feed for the bell in the top bar.
 *
 * Client-side only and empty until something fills it — swap the `useState`
 * initialiser for a fetch when the API grows a feed. The menu reads nothing
 * else.
 */
export function useNotifications() {
  const items = useState<AppNotification[]>('notifications', () => [])

  const unreadCount = computed(() => items.value.filter(item => !item.read).length)
  const hasUnread = computed(() => unreadCount.value > 0)

  function markRead(id: string) {
    const target = items.value.find(item => item.id === id)
    if (target) {
      target.read = true
    }
  }

  function markAllRead() {
    items.value = items.value.map(item => ({ ...item, read: true }))
  }

  function dismiss(id: string) {
    items.value = items.value.filter(item => item.id !== id)
  }

  return { items, unreadCount, hasUnread, markRead, markAllRead, dismiss }
}

/** Absolute, locale-fixed so the server and client render the same string */
export function formatNotificationTime(iso: string) {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  })
}
