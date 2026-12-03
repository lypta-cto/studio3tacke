import type { PaymentIn } from '~/composables/useStudio'

/**
 * A payment as a form holds it (MoneyPaymentFields): taken now or not, how
 * much (empty: what is due), cash or bank, the day. `paymentOf` turns it
 * into the API's PaymentIn — `{}` means "in full, into the cash jar, today".
 */
export interface PaymentDraft {
  now: boolean
  amount: string
  account_id?: string
  date: string
  note: string
}

export function emptyPayment(now = false): PaymentDraft {
  return { now, amount: '', account_id: undefined, date: todayIso(), note: '' }
}

export function paymentOf(draft: PaymentDraft): PaymentIn | null {
  if (!draft.now) {
    return null
  }
  const amount = parseQuickAmount(draft.amount).amount
  return {
    ...(amount ? { amount } : {}),
    ...(draft.account_id ? { account_id: draft.account_id } : {}),
    ...(draft.date && draft.date !== todayIso() ? { date: draft.date } : {}),
    ...(draft.note.trim() ? { note: draft.note.trim() } : {})
  }
}

/** The amount typed is not a number (empty is fine: what is due) */
export function paymentProblem(draft: PaymentDraft): string | null {
  if (!draft.now || !draft.amount.trim()) {
    return null
  }
  const amount = parseQuickAmount(draft.amount).amount
  return amount === null || amount <= 0 ? 'The amount paid is a number above zero' : null
}
