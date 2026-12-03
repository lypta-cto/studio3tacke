/**
 * Money — the studio's cash book: accounts (the cash jar, the bank
 * account), categories (Workshop, Rent, Ads…), entries, and the month's and
 * year's sums. The API is `/money/*` (studio3tacke-backend,
 * `app/api/routes/money.py`); every sum is per currency, never converted.
 */

export type AccountKind = 'cash' | 'bank' | 'other'
export type Direction = 'income' | 'expense'
export type EntryKind = 'income' | 'expense' | 'transfer'

export interface MoneyAccount {
  id: string
  name: string
  kind: AccountKind
  /** The account's own currency: the opening balance is in it, new lines start in it */
  currency: string
  opening_balance: number
  /** The day its book starts; nothing can be entered before it */
  opening_date: string
  archived: boolean
  sort_order: number
}

export interface MoneyCategory {
  id: string
  name: string
  direction: Direction
  /** A Tailwind palette name ("emerald") */
  color: string | null
  /** A lucide icon ("i-lucide-hand") */
  icon: string | null
  archived: boolean
  sort_order: number
}

export interface MoneyEntry {
  id: string
  date: string
  kind: EntryKind
  amount: number
  currency: string
  account_id: string
  /** Transfers only: where the money went */
  to_account_id: string | null
  /** Income and expense only */
  category_id: string | null
  counterparty: string | null
  note: string | null
  /** A company paid: an invoice is owed from Fakturify */
  needs_invoice: boolean
  created_by_id: string | null
  created_at: string
  updated_at: string
}

export type EntryPayload = Partial<Pick<MoneyEntry,
  'date' | 'kind' | 'amount' | 'currency' | 'account_id' | 'to_account_id'
  | 'category_id' | 'counterparty' | 'note' | 'needs_invoice'>>

export type AccountPayload = Partial<Omit<MoneyAccount, 'id'>>
export type CategoryPayload = Partial<Omit<MoneyCategory, 'id'>>

export interface Counterparty {
  name: string
  uses: number
  last_date: string
  last_kind: EntryKind
  last_category_id: string | null
  last_account_id: string
}

export interface AccountMonth {
  account_id: string
  name: string
  kind: AccountKind
  archived: boolean
  currency: string
  opening: number
  income: number
  expense: number
  transfers_in: number
  transfers_out: number
  closing: number
}

export interface CurrencyTotals {
  currency: string
  opening: number
  income: number
  expense: number
  net: number
  closing: number
}

export interface CategoryMonth {
  category_id: string
  name: string
  direction: Direction
  color: string | null
  icon: string | null
  currency: string
  amount: number
  count: number
  /** Of the month's income (or expenses) in that currency, 0–1 */
  share: number
}

export interface MonthSummary {
  month: string
  start: string
  end: string
  accounts: AccountMonth[]
  totals: CurrencyTotals[]
  categories: CategoryMonth[]
  to_invoice: { currency: string, amount: number, count: number }[]
  entry_count: number
}

export interface FlowTotals {
  currency: string
  income: number
  expense: number
  net: number
}

export interface YearSummary {
  year: number
  months: { month: string, totals: FlowTotals[] }[]
  totals: FlowTotals[]
}

/** How each kind reads in the ledger: one icon and one colour per answer */
export const ENTRY_KINDS: Record<EntryKind, { label: string, short: string, icon: string, pill: string, amount: string, sign: string }> = {
  income: {
    label: 'Money in',
    short: 'In',
    icon: 'i-lucide-arrow-down-left',
    pill: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    amount: 'text-emerald-600 dark:text-emerald-400',
    sign: '+'
  },
  expense: {
    label: 'Money out',
    short: 'Out',
    icon: 'i-lucide-arrow-up-right',
    pill: 'bg-red-500/15 text-red-500 dark:text-red-400',
    amount: 'text-red-500 dark:text-red-400',
    sign: '−'
  },
  transfer: {
    label: 'Transfer',
    short: 'Move',
    icon: 'i-lucide-arrow-left-right',
    pill: 'bg-elevated text-muted',
    amount: 'text-default',
    sign: ''
  }
}

export const ACCOUNT_KINDS: { value: AccountKind, label: string, icon: string }[] = [
  { value: 'cash', label: 'Cash', icon: 'i-lucide-coins' },
  { value: 'bank', label: 'Bank', icon: 'i-lucide-landmark' },
  { value: 'other', label: 'Other', icon: 'i-lucide-wallet' }
]

export function accountIcon(kind: AccountKind) {
  return ACCOUNT_KINDS.find(k => k.value === kind)?.icon ?? 'i-lucide-wallet'
}

/** Remembered per browser: what the quick-add row starts with next time */
const MEMORY_KEY = 's3t-money-quick-add'

export interface QuickAddMemory {
  kind?: EntryKind
  account_id?: string
  to_account_id?: string
  currency?: string
  category?: Partial<Record<Direction, string>>
}

export function readQuickAddMemory(): QuickAddMemory {
  try {
    return JSON.parse(localStorage.getItem(MEMORY_KEY) ?? '{}') as QuickAddMemory
  } catch {
    return {}
  }
}

export function writeQuickAddMemory(memory: QuickAddMemory) {
  try {
    localStorage.setItem(MEMORY_KEY, JSON.stringify(memory))
  } catch {
    // Private window or storage blocked: the form just starts from defaults
  }
}

export function useMoney() {
  const api = useApi()

  return {
    accounts: () => api.get<MoneyAccount[]>('/money/accounts'),
    addAccount: (body: AccountPayload) => api.post<MoneyAccount>('/money/accounts', body),
    updateAccount: (id: string, body: AccountPayload) => api.patch<MoneyAccount>(`/money/accounts/${id}`, body),
    removeAccount: (id: string) => api.del(`/money/accounts/${id}`),

    categories: () => api.get<MoneyCategory[]>('/money/categories'),
    addCategory: (body: CategoryPayload) => api.post<MoneyCategory>('/money/categories', body),
    updateCategory: (id: string, body: CategoryPayload) => api.patch<MoneyCategory>(`/money/categories/${id}`, body),
    removeCategory: (id: string) => api.del(`/money/categories/${id}`),

    entries: (query: { month?: string, account_id?: string, category_id?: string, q?: string }) =>
      api.get<MoneyEntry[]>('/money/entries', { query }),
    add: (body: EntryPayload) => api.post<MoneyEntry>('/money/entries', body),
    update: (id: string, body: EntryPayload) => api.patch<MoneyEntry>(`/money/entries/${id}`, body),
    remove: (id: string) => api.del(`/money/entries/${id}`),

    summary: (month: string) => api.get<MonthSummary>('/money/summary', { query: { month } }),
    year: (year: number) => api.get<YearSummary>('/money/summary/year', { query: { year } }),
    counterparties: (q?: string) => api.get<Counterparty[]>('/money/counterparties', { query: q ? { q } : {} })
  }
}
