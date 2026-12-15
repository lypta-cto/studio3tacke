/**
 * Clients, v2 (docs/v2-spec.md §3; the backend's `docs/api-v1.md` → v2 → 3):
 * a company's address, contact person and what it comes for; a person's
 * company; the membership card (a number, "member since", printed or not);
 * the join form on the studio's tablet; the members and their cards.
 *
 * The fields are mixed into `Client` / `ClientDetail` / `ClientPayload` in
 * `useStudio.ts`; the calls that are new in v2 live here.
 */
import type { Channel, Client, ClientKind } from '~/composables/useStudio'

/** What a company comes to the studio for */
export type CompanyInterest = 'team_building' | 'products' | 'other'

export const COMPANY_INTERESTS: { value: CompanyInterest, label: string, icon: string }[] = [
  { value: 'team_building', label: 'Team building', icon: 'i-lucide-users' },
  { value: 'products', label: 'Products', icon: 'i-lucide-gift' },
  { value: 'other', label: 'Other', icon: 'i-lucide-ellipsis' }
]

export function interestLabel(value: CompanyInterest) {
  return COMPANY_INTERESTS.find(i => i.value === value)?.label ?? value
}

/** The v2 fields every `ClientRead` carries */
export interface ClientV2Fields {
  /** A company */
  address: string | null
  contact_name: string | null
  contact_phone: string | null
  contact_email: string | null
  comes_for: CompanyInterest[]
  /** A person's company */
  company_id: string | null
  company_name: string | null
  /** The membership card: the number (`member_code` as printed, "0007") */
  member_number: number | null
  member_code: string | null
  member_since: string | null
  card_printed_at: string | null
}

/** One of a company's people (`ClientDetail.people`) */
export interface CompanyPerson {
  id: string
  name: string
  kind: ClientKind
  phone: string | null
  email: string | null
  member_number: number | null
}

/** What a create / PATCH may name in v2 (all optional) */
export interface ClientV2Payload {
  address?: string | null
  contact_name?: string | null
  contact_phone?: string | null
  contact_email?: string | null
  comes_for?: CompanyInterest[]
  company_id?: string | null
  /** true gives the next number; false takes it back (422 once printed) */
  member?: boolean
  member_since?: string | null
  /** true stamps the card printed now, false clears it */
  card_printed?: boolean
}

/** The join form: the guest's own details */
export interface JoinIn {
  name: string
  phone?: string | null
  email?: string | null
  instagram?: string | null
  channel?: Channel | null
  member?: boolean
}

/** Only the guest's own name and number — never anything else from the book */
export interface JoinResult {
  client_id: string
  name: string
  created: boolean
  member_number: number | null
  member_code: string | null
  member_since: string | null
  became_member: boolean
}

export interface Member {
  id: string
  name: string
  phone: string | null
  email: string | null
  instagram: string | null
  member_number: number
  member_code: string
  member_since: string | null
  card_printed_at: string | null
  archived: boolean
}

/** "0007" from a number, when only the number is at hand */
export function memberCode(value: number | null | undefined) {
  return value === null || value === undefined ? '' : String(value).padStart(4, '0')
}

export function useMembers() {
  const api = useApi()

  const body = <T extends object>(payload: T) => payload as unknown as Record<string, unknown>

  return {
    /** `/studio/clients` with the v2 filters: a company's people, members only (or not) */
    clients: (query: { company_id?: string, member?: boolean, kind?: ClientKind, q?: string, sort?: 'last_visit' | 'visits' | 'name', include_archived?: boolean } = {}) =>
      api.get<Client[]>('/studio/clients', { query }),
    /** The tablet's join form: creates or updates the person, gives the number */
    join: (payload: JoinIn) => api.post<JoinResult>('/studio/clients/join', body(payload)),
    /** Members by number; `card_printed: false` — cards still to print */
    members: (query: { card_printed?: boolean, q?: string, include_archived?: boolean } = {}) =>
      api.get<Member[]>('/studio/members', { query }),
    /** After printing: marks their cards printed (`printed: false` unmarks) */
    cardsPrinted: (clientIds: string[], printed = true) =>
      api.post<Member[]>('/studio/members/cards-printed', { client_ids: clientIds, printed })
  }
}
