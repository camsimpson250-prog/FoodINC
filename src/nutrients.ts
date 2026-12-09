import type { Sex } from './types'

export type Kind = 'energy' | 'macro' | 'micro'
interface Def { label: string; unit: string; kind: Kind; group?: string; limit?: boolean }

// Order here is display order. Units are what we store and show.
export const NUTRIENTS = {
  kcal: { label: 'Calories', unit: 'kcal', kind: 'energy' },
  protein: { label: 'Protein', unit: 'g', kind: 'macro' },
  carbs: { label: 'Carbs', unit: 'g', kind: 'macro' },
  fat: { label: 'Fat', unit: 'g', kind: 'macro' },
  fiber: { label: 'Fiber', unit: 'g', kind: 'micro', group: 'Carbs & fats' },
  sugar: { label: 'Sugar', unit: 'g', kind: 'micro', group: 'Carbs & fats', limit: true },
  satFat: { label: 'Saturated fat', unit: 'g', kind: 'micro', group: 'Carbs & fats', limit: true },
  cholesterol: { label: 'Cholesterol', unit: 'mg', kind: 'micro', group: 'Carbs & fats', limit: true },
  sodium: { label: 'Sodium', unit: 'mg', kind: 'micro', group: 'Minerals', limit: true },
  potassium: { label: 'Potassium', unit: 'mg', kind: 'micro', group: 'Minerals' },
  calcium: { label: 'Calcium', unit: 'mg', kind: 'micro', group: 'Minerals' },
  iron: { label: 'Iron', unit: 'mg', kind: 'micro', group: 'Minerals' },
  magnesium: { label: 'Magnesium', unit: 'mg', kind: 'micro', group: 'Minerals' },
  phosphorus: { label: 'Phosphorus', unit: 'mg', kind: 'micro', group: 'Minerals' },
  zinc: { label: 'Zinc', unit: 'mg', kind: 'micro', group: 'Minerals' },
  copper: { label: 'Copper', unit: 'mg', kind: 'micro', group: 'Minerals' },
  manganese: { label: 'Manganese', unit: 'mg', kind: 'micro', group: 'Minerals' },
  selenium: { label: 'Selenium', unit: 'µg', kind: 'micro', group: 'Minerals' },
  vitA: { label: 'Vitamin A', unit: 'µg', kind: 'micro', group: 'Vitamins' },
  vitC: { label: 'Vitamin C', unit: 'mg', kind: 'micro', group: 'Vitamins' },
  vitD: { label: 'Vitamin D', unit: 'µg', kind: 'micro', group: 'Vitamins' },
  vitE: { label: 'Vitamin E', unit: 'mg', kind: 'micro', group: 'Vitamins' },
  vitK: { label: 'Vitamin K', unit: 'µg', kind: 'micro', group: 'Vitamins' },
  thiamin: { label: 'Thiamin (B1)', unit: 'mg', kind: 'micro', group: 'Vitamins' },
  riboflavin: { label: 'Riboflavin (B2)', unit: 'mg', kind: 'micro', group: 'Vitamins' },
  niacin: { label: 'Niacin (B3)', unit: 'mg', kind: 'micro', group: 'Vitamins' },
  pantothenic: { label: 'Pantothenic acid (B5)', unit: 'mg', kind: 'micro', group: 'Vitamins' },
  vitB6: { label: 'Vitamin B6', unit: 'mg', kind: 'micro', group: 'Vitamins' },
  folate: { label: 'Folate', unit: 'µg', kind: 'micro', group: 'Vitamins' },
  vitB12: { label: 'Vitamin B12', unit: 'µg', kind: 'micro', group: 'Vitamins' },
  choline: { label: 'Choline', unit: 'mg', kind: 'micro', group: 'Vitamins' },
} as const satisfies Record<string, Def>

export type NutrientKey = keyof typeof NUTRIENTS
export type Nutrients = Partial<Record<NutrientKey, number>>
export const KEYS = Object.keys(NUTRIENTS) as NutrientKey[]
export const MICROS = KEYS.filter((k) => NUTRIENTS[k].kind === 'micro')
export const DEFAULT_MICROS: NutrientKey[] = ['fiber', 'sodium', 'potassium', 'calcium', 'iron', 'magnesium', 'vitC', 'vitD', 'vitB12']

export function scale(per100: Nutrients, grams: number): Nutrients {
  const out: Nutrients = {}
  for (const k of KEYS) { const v = per100[k]; if (v != null) out[k] = (v * grams) / 100 }
  return out
}

export function sum(list: Nutrients[]): Nutrients {
  const out: Nutrients = {}
  for (const n of list) for (const k of KEYS) { const v = n[k]; if (v != null) out[k] = (out[k] ?? 0) + v }
  return out
}

/** Calories from macros when a food has none listed. */
export function withEnergy(n: Nutrients): Nutrients {
  if (n.kcal != null || (n.protein == null && n.carbs == null && n.fat == null)) return n
  return { ...n, kcal: 4 * (n.protein ?? 0) + 4 * (n.carbs ?? 0) + 9 * (n.fat ?? 0) }
}

/**
 * Daily reference amounts for adults (US Dietary Reference Intakes: RDA or AI; limits use
 * the Dietary Guidelines). Ages under 19 use adult values.
 */
export function dailyReference(sex: Sex, age: number, kcal: number): Nutrients {
  const m = sex === 'male'
  const old = age > 50
  return {
    fiber: Math.round((14 * kcal) / 1000) || (m ? 38 : 25),
    sugar: Math.round((0.1 * kcal) / 4) || 50, // added sugar limit, 10% of calories
    satFat: Math.round((0.1 * kcal) / 9) || 22,
    cholesterol: 300,
    sodium: 2300,
    potassium: m ? 3400 : 2600,
    calcium: (m ? age > 70 : old) ? 1200 : 1000,
    iron: m || old ? 8 : 18,
    magnesium: m ? (age <= 30 ? 400 : 420) : (age <= 30 ? 310 : 320),
    phosphorus: 700,
    zinc: m ? 11 : 8,
    copper: 0.9,
    manganese: m ? 2.3 : 1.8,
    selenium: 55,
    vitA: m ? 900 : 700,
    vitC: m ? 90 : 75,
    vitD: age > 70 ? 20 : 15,
    vitE: 15,
    vitK: m ? 120 : 90,
    thiamin: m ? 1.2 : 1.1,
    riboflavin: m ? 1.3 : 1.1,
    niacin: m ? 16 : 14,
    pantothenic: 5,
    vitB6: old ? (m ? 1.7 : 1.5) : 1.3,
    folate: 400,
    vitB12: 2.4,
    choline: m ? 550 : 425,
  }
}

/** Default macro split: protein per kg (1.6 g default), fat 30% of calories, carbs the rest. */
export function defaultMacros(kcal: number, kg: number, proteinPerKg = 1.6): { protein: number; fat: number; carbs: number } {
  const protein = Math.round(proteinPerKg * kg)
  const fat = Math.round((0.3 * kcal) / 9)
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4))
  return { protein, fat, carbs }
}

export function fmt(v: number | undefined, unit: string): string {
  if (v == null || !Number.isFinite(v)) return '—'
  const d = v >= 100 || unit === 'kcal' ? 0 : v >= 10 ? 0 : v >= 1 ? 1 : 2
  return `${v.toFixed(d).replace(/\.0+$/, '')}${unit === 'kcal' ? '' : ' ' + unit}`
}
