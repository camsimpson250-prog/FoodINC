import { scale, sum } from './nutrients'
import type { Food, SavedMeal } from './types'

/** Turn a recipe into a single food: nutrients per 100 g of the whole dish, one serving = total / servings. */
export function recipeFood(m: SavedMeal): Food {
  const total = m.items.reduce((a, i) => a + i.g, 0) || 1
  const n = sum(m.items.map((i) => scale(i.food.per100, i.g)))
  const per100 = Object.fromEntries(Object.entries(n).map(([k, v]) => [k, ((v as number) * 100) / total]))
  const s = m.servings ?? 1
  return { id: `recipe:${m.id}`, name: m.name, source: 'custom', per100, servings: [{ label: '1 serving', g: total / s }, ...(s > 1 ? [{ label: `whole recipe (${s} servings)`, g: total }] : [])] }
}

