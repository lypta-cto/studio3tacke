/**
 * Sales — gift vouchers (sold → redeemed), the small product catalogue, the
 * sales points (the studio and the shops that sell her work) and the sales
 * themselves. The API is `/studio/vouchers`, `/studio/products`,
 * `/studio/sales-points`, `/studio/sales` (docs/api-v1.md).
 */
import type { Channel, ClientRef, EntryBrief, PaymentIn, PaymentState, ProgramKind } from '~/composables/useStudio'

export type VoucherStatus = 'sold' | 'redeemed' | 'expired' | 'refunded' | 'void'
export type SaleKind = 'product' | 'service'

export interface Voucher {
  id: string
  code: string
  buyer_id: string
  buyer_name: string
  recipient_id: string | null
  recipient_name: string | null
  program_kind: ProgramKind | null
  program_id: string | null
  program_name: string | null
  value: number
  currency: string
  channel: Channel | null
  sold_on: string
  valid_until: string | null
  status: VoucherStatus
  redeemed_on: string | null
  redeemed_booking_id: string | null
  redeemed_enrollment_id: string | null
  /** "Wheel throwing · Sat 9 Nov 11:00" */
  redeemed_for: string | null
  payment: PaymentState
  payments: EntryBrief[]
  note: string | null
  created_at: string
}

export interface VoucherResult {
  voucher: Voucher
  warning: string | null
  entry: EntryBrief | null
}

export interface VoucherCreate {
  buyer: ClientRef
  recipient_id?: string
  recipient_name?: string | null
  program_kind?: ProgramKind
  program_id?: string
  value?: number
  currency?: string
  channel?: Channel | null
  sold_on?: string
  valid_until?: string | null
  code?: string | null
  note?: string | null
  payment?: PaymentIn | null
}

export type VoucherUpdate = Partial<Pick<Voucher,
  'recipient_id' | 'recipient_name' | 'program_kind' | 'program_id' | 'value' | 'channel' | 'valid_until' | 'code' | 'status' | 'note'>>

export interface SalesPoint {
  id: string
  name: string
  kind: 'studio' | 'shop'
  note: string | null
  archived: boolean
  sort_order: number
}

export interface Product {
  id: string
  name: string
  price: number | null
  currency: string
  archived: boolean
  sort_order: number
}

export interface Sale {
  id: string
  date: string
  kind: SaleKind
  product_id: string | null
  program_id: string | null
  description: string
  quantity: number
  unit_price: number
  total: number
  currency: string
  client_id: string | null
  client_name: string | null
  sales_point_id: string | null
  sales_point_name: string | null
  payment: PaymentState
  payments: EntryBrief[]
  note: string | null
  created_at: string
}

export interface SaleCreate {
  kind?: SaleKind
  product_id?: string
  program_id?: string
  description?: string | null
  quantity?: number
  unit_price?: number | null
  currency?: string
  date?: string
  client?: ClientRef | null
  sales_point_id?: string
  note?: string | null
  payment?: PaymentIn | null
}

export const VOUCHER_STATUSES: Record<VoucherStatus, { label: string, icon: string, tone: 'neutral' | 'done' | 'quiet' }> = {
  sold: { label: 'Sold', icon: 'i-lucide-gift', tone: 'neutral' },
  redeemed: { label: 'Redeemed', icon: 'i-lucide-check', tone: 'done' },
  expired: { label: 'Expired', icon: 'i-lucide-clock-alert', tone: 'quiet' },
  refunded: { label: 'Refunded', icon: 'i-lucide-undo-2', tone: 'quiet' },
  void: { label: 'Void', icon: 'i-lucide-ban', tone: 'quiet' }
}

export function useSales() {
  const api = useApi()
  const body = (value: object) => value as Record<string, unknown>

  return {
    vouchers: (query: { status?: VoucherStatus, client_id?: string, q?: string, from?: string, to?: string } = {}) =>
      api.get<Voucher[]>('/studio/vouchers', { query }),
    voucher: (id: string) => api.get<Voucher>(`/studio/vouchers/${id}`),
    sellVoucher: (payload: VoucherCreate) => api.post<VoucherResult>('/studio/vouchers', body(payload)),
    updateVoucher: (id: string, payload: VoucherUpdate) => api.patch<Voucher>(`/studio/vouchers/${id}`, body(payload)),
    removeVoucher: (id: string) => api.del(`/studio/vouchers/${id}`),
    redeem: (id: string, payload: { booking_id?: string, enrollment_id?: string, date?: string }) =>
      api.post<VoucherResult>(`/studio/vouchers/${id}/redeem`, body(payload)),
    unredeem: (id: string) => api.del<VoucherResult>(`/studio/vouchers/${id}/redeem`),

    salesPoints: () => api.get<SalesPoint[]>('/studio/sales-points'),
    addSalesPoint: (payload: Partial<SalesPoint>) => api.post<SalesPoint>('/studio/sales-points', body(payload)),
    updateSalesPoint: (id: string, payload: Partial<SalesPoint>) => api.patch<SalesPoint>(`/studio/sales-points/${id}`, body(payload)),
    removeSalesPoint: (id: string) => api.del(`/studio/sales-points/${id}`),

    products: () => api.get<Product[]>('/studio/products'),
    addProduct: (payload: Partial<Product>) => api.post<Product>('/studio/products', body(payload)),
    updateProduct: (id: string, payload: Partial<Product>) => api.patch<Product>(`/studio/products/${id}`, body(payload)),
    removeProduct: (id: string) => api.del(`/studio/products/${id}`),

    sales: (query: { from?: string, to?: string, kind?: SaleKind, sales_point_id?: string, client_id?: string } = {}) =>
      api.get<Sale[]>('/studio/sales', { query }),
    sale: (id: string) => api.get<Sale>(`/studio/sales/${id}`),
    sell: (payload: SaleCreate) => api.post<{ sale: Sale, entry: EntryBrief | null, warning?: string | null }>('/studio/sales', body(payload)),
    updateSale: (id: string, payload: Partial<Pick<Sale, 'description' | 'quantity' | 'unit_price' | 'date' | 'client_id' | 'sales_point_id' | 'note'>>) =>
      api.patch<Sale>(`/studio/sales/${id}`, body(payload)),
    removeSale: (id: string) => api.del(`/studio/sales/${id}`)
  }
}
