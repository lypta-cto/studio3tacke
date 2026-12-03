import type { Channel, ClientKind, ClientRef } from '~/composables/useStudio'

/**
 * What a "who" field holds while a form is open: someone already in the book
 * (`client_id`), or a new name with whatever else she typed. `clientRefOf`
 * turns it into the API's ClientRef (null when nothing was typed).
 */
export interface ClientDraft {
  client_id?: string
  name: string
  phone: string
  instagram: string
  kind: ClientKind
  channel?: Channel | null
}

export function emptyClient(kind: ClientKind = 'person'): ClientDraft {
  return { client_id: undefined, name: '', phone: '', instagram: '', kind, channel: null }
}

export function clientRefOf(draft: ClientDraft): ClientRef | null {
  if (draft.client_id) {
    return { client_id: draft.client_id }
  }
  const name = draft.name.trim()
  if (!name) {
    return null
  }
  return {
    name,
    phone: draft.phone.trim() || null,
    instagram: draft.instagram.trim() || null,
    kind: draft.kind,
    ...(draft.channel ? { channel: draft.channel } : {})
  }
}
