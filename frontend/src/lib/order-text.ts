import type { OrderStatus } from '@/lib/api'

export const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

/** An order's payment status in the customer's words. */
export const PAYMENT: Record<OrderStatus['status'], string> = {
  paid: 'Paid',
  pending: 'Awaiting payment',
  failed: 'Payment failed',
  expired: 'Payment not completed',
  refunded: 'Refunded',
}
