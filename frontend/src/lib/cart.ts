import { useSyncExternalStore } from 'react'
import type { ItemType } from '@/lib/api'

/** The cart is only a list of item references kept in this browser; names and prices always come from the API. */
export type CartItem = { type: ItemType; id: number }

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
      if (Array.isArray(parsed)) items = parsed.filter((i) => ['package', 'bundle', 'addon'].includes(i?.type) && Number.isInteger(i?.id))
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

export const cart = {
  items: read,
  has: (item: CartItem) => read().some((i) => same(i, item)),
  add: (item: CartItem) => !cart.has(item) && write([...read(), { type: item.type, id: item.id }]),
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
