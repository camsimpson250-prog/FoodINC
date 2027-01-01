// The leftovers shelf. A batch stores what was cooked; what's left is always worked out from the log,
// so editing, moving or deleting a logged portion puts the right amount back.
import { scale, sum, type Nutrients } from './nutrients'
import type { Batch, Entry, Food, SavedMeal } from './types'

const OZ = 28.349523125
const WHOLE = 'whole batch'

export function newBatch(m: SavedMeal, servings: number, date: string, id: string): Batch {
  return { id, name: m.name, total: sum(m.items.map((i) => scale(i.food.per100, i.g))), rawG: m.items.reduce((a, i) => a + i.g, 0) || 1, servings, date, recipe: m.id, at: Date.now() }
}

export const batchG = (b: Batch) => b.cookedG ?? b.rawG

/** The batch as a food. Once the pot is weighed, portions can be entered in grams or ounces too. */
export function batchFood(b: Batch): Food {
  const g = batchG(b)
  const per100 = Object.fromEntries(Object.entries(b.total).map(([k, v]) => [k, ((v as number) * 100) / g])) as Nutrients
  return { id: `batch:${b.id}`, name: b.name, source: 'custom', per100, servings: [{ label: '1 serving', g: g / b.servings }, { label: WHOLE, g }, ...(b.cookedG ? [{ label: 'grams', g: 1 }, { label: 'oz', g: OZ }] : [])] }
}

/** Share of the batch a logged entry used. Entries keep the weights from when they were logged, so weighing later changes nothing already eaten. */
export function usedBy(e: Entry, id: string): number {
  if (e.food.id !== `batch:${id}`) return 0
  const whole = e.food.servings.find((s) => s.label === WHOLE)?.g
  return whole ? e.g / whole : 0
}

/** Servings left, never below 0. */
export function servingsLeft(b: Batch, entries: Entry[]): number {
  const used = entries.reduce((a, e) => a + usedBy(e, b.id), 0)
  const left = b.servings * (1 - used)
  return left < 0.02 ? 0 : left
}

export const isBatchFood = (f: Food) => f.id.startsWith('batch:')

export const activeBatches = (batches: Batch[], entries: Entry[]) =>
  batches.filter((b) => !b.done).map((b) => ({ batch: b, left: servingsLeft(b, entries) })).filter((x) => x.left > 0).sort((a, b) => a.batch.at - b.batch.at)

/** Weigh what's in the pot now. If some was already eaten, the whole batch weight is worked back from the share that's left. */
export function weighPot(b: Batch, entries: Entry[], potNowG: number): Batch {
  const share = servingsLeft(b, entries) / b.servings
  return { ...b, cookedG: potNowG / (share || 1) }
}

/** "4", "2.5", "½" */
export function showServings(n: number): string {
  const r = Math.round(n * 4) / 4
  const v = Math.abs(n - r) < 0.02 ? r : Math.round(n * 10) / 10
  const w = Math.floor(v)
  const f = ({ 0.25: '¼', 0.5: '½', 0.75: '¾' } as Record<number, string>)[v - w]
  return f ? `${w || ''}${f}` : String(v)
}
export const servingsText = (n: number) => `${showServings(n)} serving${n > 1.001 ? 's' : ''}`

/** A log entry for some servings of a batch. */
export function batchEntry(b: Batch, servings: number, date: string, meal: Entry['meal'], id: string, amount?: string): Entry {
  const food = batchFood(b)
  return { id, date, meal, food, g: food.servings[0].g * servings, amount: amount ?? servingsText(servings), at: Date.now() }
}
