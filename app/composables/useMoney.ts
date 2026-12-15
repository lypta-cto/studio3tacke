import type { IconTileColor } from '~/utils/colors'

/**
 * Money — the studio's cash book: accounts (the cash jar, the bank
 * account), categories (Workshop, Rent, Ads…), entries, and the month's and
 * year's sums. The API is `/money/*` (studio3tacke-backend,
 * `app/api/routes/money.py`); every sum is per currency, never converted.
 */

export type AccountKind = 'cash' | 'bank' | 'wallet' | 'other'
export type Direction = 'income' | 'expense'
export type EntryKind = 'income' | 'expense' | 'transfer' | 'refund'
/** The studio's own book, or Milica's sole proprietorship ("radnja") */
export type Book = 'studio' | 'radnja'
export type ExpenseGroup = 'fixed' | 'variable' | 'materials' | 'marketing' | 'payouts' | 'other'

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
  /** Expense categories only */
  group: ExpenseGroup | null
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
  book: Book
  client_id: string | null
  team_member_id: string | null
  /** What an income line or a refund pays for (at most one) */
  booking_id: string | null
  enrollment_id: string | null
  voucher_id: string | null
  sale_id: string | null
  /** The session (an event) an expense was spent on */
  session_id: string | null
  /** A count's adjustment line */
  count_id: string | null
  /** A card charge in another currency: what was charged there (amount is in the account's) */
  original_amount?: number | null
  original_currency?: string | null
  /** On a write: "1 000 RSD more than this booking costs has been paid" */
  warning?: string | null
  created_by_id: string | null
  created_at: string
  updated_at: string
}

export type EntryPayload = Partial<Pick<MoneyEntry,
  'date' | 'kind' | 'amount' | 'currency' | 'account_id' | 'to_account_id'
  | 'category_id' | 'counterparty' | 'note' | 'needs_invoice' | 'book' | 'client_id' | 'team_member_id'
  | 'booking_id' | 'enrollment_id' | 'voucher_id' | 'sale_id' | 'session_id' | 'original_amount' | 'original_currency'>>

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
  /** Net of refunds */
  income: number
  refunds: number
  expense: number
  transfers_in: number
  transfers_out: number
  /** What the other book moved through this account (signed) */
  other_books: number
  /** Jar-count differences (signed), outside income and expense */
  adjustments?: number
  closing: number
}

export interface CurrencyTotals {
  currency: string
  opening: number
  /** Net of refunds */
  income: number
  refunds: number
  expense: number
  net: number
  /** The payouts group, inside `expense` */
  payouts?: number
  /** The result before money paid out to the team: net + payouts */
  net_before_payouts?: number
  other_books: number
  /** Count differences (signed), kept out of income, expense and net */
  adjustments: number
  closing: number
}

export interface CategoryMonth {
  category_id: string
  name: string
  direction: Direction
  color: string | null
  icon: string | null
  group: ExpenseGroup | null
  currency: string
  amount: number
  count: number
  /** Of the month's income (or expenses) in that currency, 0–1 */
  share: number
}

export interface GroupMonth {
  group: ExpenseGroup
  currency: string
  amount: number
  count: number
  share: number
}

export interface PayoutMonth {
  team_member_id: string | null
  name: string
  currency: string
  amount: number
  count: number
}

export interface MonthSummary {
  month: string
  book: Book
  start: string
  end: string
  accounts: AccountMonth[]
  totals: CurrencyTotals[]
  categories: CategoryMonth[]
  groups: GroupMonth[]
  marketing: { currency: string, amount: number }[]
  payouts: PayoutMonth[]
  to_invoice: { currency: string, amount: number, count: number }[]
  entry_count: number
}

export interface FlowTotals {
  currency: string
  income: number
  expense: number
  net: number
  adjustments?: number
  payouts?: number
  net_before_payouts?: number
}

export interface YearSummary {
  year: number
  book: Book
  months: { month: string, totals: FlowTotals[] }[]
  totals: FlowTotals[]
}

export interface CountBrief {
  id: string
  date: string
  counted: number
  expected: number
  difference: number
}

export interface AccountBalance {
  account_id: string
  name: string
  kind: AccountKind
  archived: boolean
  currency: string
  balance: number
  last_count: CountBrief | null
  /** v2: the month's +/− on this account (every book, transfers and counts included; signed) */
  month_change?: number
}

export interface BalanceTotals {
  currency: string
  /** The jar and wallets */
  cash: number
  bank: number
  other: number
  total: number
  /** v2: the month's +/− of every account together (a transfer between two cancels out) */
  month_change?: number
}

export interface Balance {
  date: string
  /** v2: the month `month_change` covers (YYYY-MM) */
  month?: string
  accounts: AccountBalance[]
  totals: BalanceTotals[]
}

export interface MoneyCount {
  id: string
  account_id: string
  account_name: string
  date: string
  currency: string
  counted: number
  expected: number
  /** counted − expected: above zero, more was there than the book said */
  difference: number
  note: string | null
  entry: MoneyEntry | null
  created_at: string
}

/** The category a count's difference is written in (made by the API on demand) — not for a line by hand */
export const ADJUSTMENT_CATEGORY = 'Count difference'

export const EXPENSE_GROUPS: { value: ExpenseGroup, label: string, icon: string, color: IconTileColor }[] = [
  { value: 'fixed', label: 'Fixed', icon: 'i-lucide-house', color: 'indigo' },
  { value: 'variable', label: 'Variable & utilities', icon: 'i-lucide-zap', color: 'yellow' },
  { value: 'materials', label: 'Materials', icon: 'i-lucide-package', color: 'brown' },
  { value: 'marketing', label: 'Marketing', icon: 'i-lucide-megaphone', color: 'pink' },
  { value: 'payouts', label: 'Payouts', icon: 'i-lucide-hand-coins', color: 'teal' },
  { value: 'other', label: 'Other', icon: 'i-lucide-ellipsis', color: 'gray' }
]

export function groupMeta(group: ExpenseGroup | null | undefined) {
  return EXPENSE_GROUPS.find(g => g.value === group) ?? EXPENSE_GROUPS.at(-1)!
}

export const BOOKS: { value: Book, label: string, long: string }[] = [
  { value: 'studio', label: 'Studio', long: 'Studio' },
  { value: 'radnja', label: 'Radnja', long: 'Radnja (Milica)' }
]

/**
 * The book the Money screens show — the studio's unless she switched to the
 * radnja's. Kept in a cookie so it survives a reload and holds across pages.
 */
export function useBook() {
  return useCookie<Book>('s3t-book', { default: () => 'studio', maxAge: 60 * 60 * 24 * 365 })
}

/**
 * How each kind reads in the ledger: one icon, a sign and the money colour
 * for the amount, and a **dot and a word** for the kind (`tone` is a
 * StatusDot / StatePill tone). `pill` is legacy (old pill classes, read by
 * StatePill for its tone only) — the kind is never a coloured badge.
 */
export const ENTRY_KINDS: Record<EntryKind, { label: string, short: string, icon: string, pill: string, amount: string, sign: string, tone: 'in' | 'out' | 'quiet' }> = {
  income: {
    label: 'Money in',
    short: 'In',
    icon: 'i-lucide-arrow-down-left',
    pill: 'text-money-in',
    amount: 'text-money-in',
    sign: '+',
    tone: 'in'
  },
  expense: {
    label: 'Money out',
    short: 'Out',
    icon: 'i-lucide-arrow-up-right',
    pill: 'text-money-out',
    amount: 'text-money-out',
    sign: '−',
    tone: 'out'
  },
  transfer: {
    label: 'Transfer',
    short: 'Move',
    icon: 'i-lucide-arrow-left-right',
    pill: 'text-ink-2',
    amount: 'text-ink',
    sign: '',
    tone: 'quiet'
  },
  refund: {
    label: 'Refund',
    short: 'Refund',
    icon: 'i-lucide-undo-2',
    pill: 'text-money-out',
    amount: 'text-money-out',
    sign: '−',
    tone: 'out'
  }
}

/** The tile colour of a line's kind */
export const KIND_TILE: Record<EntryKind, IconTileColor> = { income: 'green', expense: 'red', transfer: 'gray', refund: 'orange' }

export const ACCOUNT_KINDS: { value: AccountKind, label: string, icon: string }[] = [
  { value: 'cash', label: 'Cash', icon: 'i-lucide-coins' },
  { value: 'bank', label: 'Bank', icon: 'i-lucide-landmark' },
  { value: 'wallet', label: 'Wallet', icon: 'i-lucide-wallet' },
  { value: 'other', label: 'Other', icon: 'i-lucide-credit-card' }
]

/** The tile colour per account kind: cash green, bank blue, wallet teal, anything else orange */
export const ACCOUNT_TILE: Record<AccountKind, IconTileColor> = { cash: 'green', bank: 'blue', wallet: 'teal', other: 'orange' }

export function accountIcon(kind: AccountKind) {
  return ACCOUNT_KINDS.find(k => k.value === kind)?.icon ?? 'i-lucide-wallet'
}

/**
 * The name a segmented control shows. With the classic two (a jar and a
 * bank) "Cash" / "Bank" say it shortest; once there are more — Studio 3
 * tačke, Milica's card, Cash jar (v2-spec §1) — every account says its own
 * name, so "Bank" never hides which bank account it is.
 */
export function accountShort(account: Pick<MoneyAccount, 'name' | 'kind'>, all: Pick<MoneyAccount, 'kind'>[]) {
  const same = all.filter(a => a.kind === account.kind).length
  if (same > 1 || all.length > 2) {
    return account.name
  }
  return account.kind === 'cash' ? 'Cash' : account.kind === 'bank' ? 'Bank' : account.name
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

    entries: (query: {
      month?: string
      account_id?: string
      category_id?: string
      kind?: EntryKind
      q?: string
      book?: Book | 'all'
      client_id?: string
      session_id?: string
      team_member_id?: string
      limit?: number
    }) => api.get<MoneyEntry[]>('/money/entries', { query }),
    entry: (id: string) => api.get<MoneyEntry>(`/money/entries/${id}`),
    add: (body: EntryPayload) => api.post<MoneyEntry>('/money/entries', body),
    update: (id: string, body: EntryPayload) => api.patch<MoneyEntry>(`/money/entries/${id}`, body),
    remove: (id: string) => api.del(`/money/entries/${id}`),

    summary: (month: string, book: Book = 'studio') => api.get<MonthSummary>('/money/summary', { query: { month, book } }),
    year: (year: number, book: Book = 'studio') => api.get<YearSummary>('/money/summary/year', { query: { year, book } }),
    /** The balance at the end of `date` (today) and each account's +/− in `month` (the date's month) */
    balance: (date?: string, month?: string) => api.get<Balance>('/money/balance', {
      query: { ...(date ? { date } : {}), ...(month ? { month } : {}) }
    }),
    counts: (accountId?: string) => api.get<MoneyCount[]>('/money/counts', { query: accountId ? { account_id: accountId } : {} }),
    addCount: (body: { account_id: string, counted: number, date?: string, currency?: string, note?: string | null }) =>
      api.post<MoneyCount>('/money/counts', body),
    removeCount: (id: string) => api.del(`/money/counts/${id}`),
    counterparties: (q?: string) => api.get<Counterparty[]>('/money/counterparties', { query: q ? { q } : {} })
  }
}
