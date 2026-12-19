import { useSyncExternalStore } from 'react'
import type { ItemType, Pricing } from '@/lib/api'

/** The cart is only a list of item references kept in this browser; names and prices always come from the API. Shop products also carry the chosen option and quantity. */
export type CartItem = { type: ItemType; id: number; option_id?: number; quantity?: number }

const KEY = 'legitech-cart'
const listeners = new Set<() => void>()
let cache: { raw: string | null; items: CartItem[] } = { raw: null, items: [] }

function read(): CartItem[] {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    // Storage blocked (private mode): the cart is empty and adding does nothing lasting.
  }
  if (raw !== cache.raw) {
    let items: CartItem[] = []
    try {
      const parsed = JSON.parse(raw ?? '[]')
      if (Array.isArray(parsed)) items = parsed.filter((i) => ['package', 'bundle', 'addon', 'product'].includes(i?.type) && Number.isInteger(i?.id) && (i.type !== 'product' || Number.isInteger(i.option_id)))
    } catch {
      // Corrupt value: start again with an empty cart.
    }
    cache = { raw, items }
  }
  return cache.items
}

function write(items: CartItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items))
  } catch {
    cache = { raw: cache.raw, items }
  }
  listeners.forEach((l) => l())
}

const same = (a: CartItem, b: CartItem) => a.type === b.type && a.id === b.id

/** The pricing category an item belongs to; null for items that fit any order (general add-ons, general bundles). */
export function categoryOf(pricing: Pricing, item: CartItem): string | null {
  if (item.type === 'bundle') return pricing.bundles.find((b) => b.id === item.id)?.category ?? null
  const key = item.type === 'package' ? 'packages' : 'addons'
  return pricing.categories.find((c) => c[key].some((x) => x.id === item.id))?.slug ?? null
}

/**
 * An order is one project (one stage, one due date): one package or bundle, and items of one category.
 * Shop products go together, but never with pricing items. The API checks the same.
 */
export function conflicts(pricing: Pricing | null, item: CartItem, other: CartItem) {
  if (same(item, other)) return false
  if ((item.type === 'product') !== (other.type === 'product')) return true
  if (item.type === 'product' || !pricing) return false
  if (item.type !== 'addon' && other.type !== 'addon') return true
  const a = categoryOf(pricing, item)
  const b = categoryOf(pricing, other)
  return a !== null && b !== null && a !== b
}

export const cart = {
  items: read,
  has: (item: CartItem) => read().some((i) => same(i, item)),
  /** Adds the item and drops what it conflicts with; returns the dropped items. */
  add: (item: CartItem, pricing: Pricing | null): CartItem[] => {
    if (cart.has(item) && item.type !== 'product') return []
    const dropped = read().filter((i) => conflicts(pricing, item, i))
    const next = { type: item.type, id: item.id, ...(item.type === 'product' && { option_id: item.option_id, quantity: item.quantity ?? 1 }) }
    // Adding a product that is already in the cart updates its option and quantity in place.
    write(cart.has(item) ? read().map((i) => (same(i, item) ? next : i)) : [...read().filter((i) => !dropped.includes(i)), next])
    return dropped
  },
  /** Changes a product line's option or quantity. */
  update: (item: CartItem) => write(read().map((i) => (same(i, item) ? { ...i, option_id: item.option_id, quantity: item.quantity } : i))),
  remove: (item: CartItem) => write(read().filter((i) => !same(i, item))),
  clear: () => write([]),
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  // Keeps other tabs in step.
  const onStorage = (e: StorageEvent) => e.key === KEY && listener()
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export const useCart = () => useSyncExternalStore(subscribe, read)
