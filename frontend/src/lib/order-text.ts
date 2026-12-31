import type { OrderStatus } from '@/lib/api'

/** A date without a time ("2027-01-06") is that day everywhere; read in local time it would be a day early in the Americas. */
export const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', ...(iso.length === 10 && { timeZone: 'UTC' }) })

/** An order's payment status in the customer's words. */
export const PAYMENT: Record<OrderStatus['status'], string> = {
  paid: 'Paid',
  pending: 'Awaiting payment',
  failed: 'Payment failed',
  expired: 'Payment not completed',
  refunded: 'Refunded',
}
