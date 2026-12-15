/**
 * Invoices — Milica's Fakturify invoices, mirrored read-only by the API
 * (studio3tacke-backend, `app/api/routes/invoices.py`) and linked to the
 * Money income line each one covers. Fakturify stays the source of truth:
 * nothing here creates, changes or cancels an invoice.
 */
import type { EntryKind } from '~/composables/useMoney'

export interface LinkedEntry {
  id: string
  date: string
  kind: EntryKind
  amount: number
  currency: string
  counterparty: string | null
  note: string | null
  needs_invoice: boolean
}

export interface Invoice {
  id: string
  fakturify_id: string
  number: string
  /** As Fakturify reports it: regular, proforma, credit_note, correction */
  invoice_type: string | null
  /** As Fakturify reports it: draft, sent, paid, cancelled… */
  status: string | null
  issue_date: string | null
  due_date: string | null
  paid_date: string | null
  client_name: string | null
  client_pib: string | null
  client_mb: string | null
  total: number
  currency: string
  pdf_available: boolean
  synced_at: string
  money_entry_id: string | null
  money_entry: LinkedEntry | null
}

export interface InvoiceMatch {
  entry: LinkedEntry
  score: number
  reasons: string[]
}

export interface InvoiceLink {
  money_entry_id: string
  invoice_id: string
  number: string
  status: string | null
}

export interface SyncResult {
  fetched: number
  new: number
  updated: number
  unchanged: number
  missing: number
  synced_at: string
}

export interface FakturifyStatus {
  configured: boolean
  missing: string[]
  account_found: boolean | null
  account_pib: string | null
  error: string | null
  invoice_count: number
  last_synced_at: string | null
}

export interface InvoiceQuery {
  year?: number
  month?: number
  status?: string
  q?: string
  linked?: boolean
}

/**
 * How each Fakturify status reads: a glyph and a **dot and a word** (`tone`
 * is a StatusDot / StatePill tone). `pill` is legacy, read by StatePill for
 * its tone only.
 */
export const INVOICE_STATUSES: Record<string, { label: string, icon: string, pill: string, tone: 'done' | 'progress' | 'empty' | 'quiet' }> = {
  paid: { label: 'Paid', icon: 'i-lucide-check', pill: 'text-money-in', tone: 'done' },
  sent: { label: 'Sent', icon: 'i-lucide-send', pill: 'text-amber', tone: 'progress' },
  draft: { label: 'Draft', icon: 'i-lucide-pencil-line', pill: 'text-ink-3', tone: 'empty' },
  cancelled: { label: 'Cancelled', icon: 'i-lucide-ban', pill: 'text-ink-3', tone: 'quiet' }
}

export function invoiceStatus(status: string | null) {
  if (status && INVOICE_STATUSES[status]) {
    return INVOICE_STATUSES[status]
  }
  const label = status ? status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, ' ') : '—'
  return { label, icon: 'i-lucide-circle-dashed', pill: 'text-ink-3', tone: 'quiet' as const }
}

export function useInvoices() {
  const api = useApi()

  return {
    status: () => api.get<FakturifyStatus>('/integrations/fakturify/status'),
    sync: () => api.post<SyncResult>('/invoices/sync'),
    list: (query: InvoiceQuery) => api.get<Invoice[]>('/invoices', { query: { ...query } }),
    link: (id: string, moneyEntryId: string | null) =>
      api.patch<Invoice>(`/invoices/${id}`, { money_entry_id: moneyEntryId }),
    matches: (id: string) => api.get<InvoiceMatch[]>(`/invoices/${id}/matches`),
    links: (month: string) => api.get<InvoiceLink[]>('/invoices/links', { query: { month } }),

    /**
     * The PDF needs the session's Bearer token, so a plain link cannot open
     * it: the tab is opened first (inside the click, so no popup blocker
     * steps in), then pointed at the downloaded file.
     */
    async openPdf(id: string) {
      const tab = window.open('', '_blank')
      try {
        const response = await api.raw<Blob>(`/invoices/${id}/pdf`, { responseType: 'blob' })
        const url = URL.createObjectURL(response._data as Blob)
        if (tab) {
          tab.location.href = url
        } else {
          // Popup blocked: save it under Fakturify's name instead of leaving the app
          const disposition = response.headers.get('content-disposition') ?? ''
          const link = document.createElement('a')
          link.href = url
          link.download = disposition.match(/filename="([^"]+)"/)?.[1] ?? 'invoice.pdf'
          link.click()
        }
        // The tab has its own copy once it has loaded
        setTimeout(() => URL.revokeObjectURL(url), 60_000)
      } catch (error) {
        tab?.close()
        throw error
      }
    }
  }
}
