import type { Food } from './types'

async function get(params: string): Promise<Food[]> {
  const r = await fetch(`/api/food?${params}`)
  const d = (await r.json().catch(() => ({}))) as { foods?: Food[]; error?: string }
  if (!r.ok) throw new Error(d.error || `Lookup failed (${r.status})`)
  return d.foods ?? []
}

export const searchFoods = (q: string) => get(`q=${encodeURIComponent(q)}`)
export const lookupBarcode = (code: string) => get(`barcode=${encodeURIComponent(code)}`)
export const foodDetails = (id: string) => get(`id=${encodeURIComponent(id)}`)
