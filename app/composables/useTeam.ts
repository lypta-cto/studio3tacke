/**
 * The team — Milica, Tijana, Stefan: profiles, not users. Who ran a session
 * and who a payout went to. `/team` (docs/api-v1.md).
 */
import type { CurrencyAmount } from '~/composables/useStudio'

export interface TeamMember {
  id: string
  name: string
  color: string | null
  active: boolean
  sort_order: number
  /** With `month`: sessions run that month */
  sessions: number | null
  /** With `month`: paid out that month */
  payouts: CurrencyAmount[] | null
}

export function useTeam() {
  const api = useApi()

  return {
    list: (query: { include_inactive?: boolean, month?: string } = {}) => api.get<TeamMember[]>('/team', { query }),
    add: (body: { name: string, color?: string | null }) => api.post<TeamMember>('/team', body),
    update: (id: string, body: Partial<Pick<TeamMember, 'name' | 'active' | 'color' | 'sort_order'>>) =>
      api.patch<TeamMember>(`/team/${id}`, body),
    remove: (id: string) => api.del(`/team/${id}`)
  }
}
