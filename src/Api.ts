import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

export type PriceItem = {
  id: string
  name: string
  url: string
  currentPrice: number
  originalPrice: number
  currency: string
  lastChecked: string
  priceHistory: { date: string; price: number }[]
}

const store = new Map<string, PriceItem>()

export const getItems = createServerFn({ method: 'GET' }).handler(async () => {
  return Array.from(store.values())
})

export const addItem = createServerFn({ method: 'POST' })
  .inputValidator(z.object({
    name: z.string().min(1),
    url: z.string().url(),
    currentPrice: z.number().positive(),
    currency: z.string().default('INR'),
  }))
  .handler(async ({ data }) => {
    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    const item: PriceItem = {
      id,
      name: data.name,
      url: data.url,
      currentPrice: data.currentPrice,
      originalPrice: data.currentPrice,
      currency: data.currency,
      lastChecked: now,
      priceHistory: [{ date: now, price: data.currentPrice }],
    }
    store.set(id, item)
    return item
  })

export const updatePrice = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ id: z.string(), newPrice: z.number().positive() }))
  .handler(async ({ data }) => {
    const item = store.get(data.id)
    if (!item) throw new Error('Item not found')
    const now = new Date().toISOString()
    item.currentPrice = data.newPrice
    item.lastChecked = now
    item.priceHistory.push({ date: now, price: data.newPrice })
    store.set(data.id, item)
    return item
  })

export const deleteItem = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ id: z.string() }))
  .handler(async ({ data }) => {
    store.delete(data.id)
    return { success: true }
  })
