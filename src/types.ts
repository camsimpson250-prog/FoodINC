import type { NutrientKey, Nutrients } from './nutrients'
import { DEFAULT_MICROS } from './nutrients'

export type Sex = 'male' | 'female'
export type Units = 'imperial' | 'metric'
export type Activity = 'sedentary' | 'light' | 'moderate' | 'very' | 'extra'

export interface Profile {
  onboarded: boolean
  sex: Sex
  born: string // YYYY-MM-DD
  heightCm: number
  activity: Activity
  units: Units
  micros: NutrientKey[] // micronutrients this person wants on the dashboard
  goal: Goal
}

export type GoalType = 'lose' | 'maintain' | 'gain'
export interface Goal {
  type: GoalType
  rateKg: number // kg per week, positive number; ignored for maintain
  targetKg?: number // optional goal weight
  macros?: { protein?: number; carbs?: number; fat?: number } // grams/day overrides
  micros?: Partial<Record<NutrientKey, number>> // daily target overrides
  adjustKcal?: number // correction to the maintenance estimate, learned from weigh-ins
}
export const defaultGoal = (): Goal => ({ type: 'maintain', rateKg: 0 })

export const emptyProfile = (): Profile => ({ onboarded: false, sex: 'male', born: '', heightCm: 0, activity: 'moderate', units: 'imperial', micros: DEFAULT_MICROS, goal: defaultGoal() })

export type WeightLog = Record<string, number> // local date YYYY-MM-DD -> kg

export interface Serving { label: string; g: number }
export type FoodSource = 'usda' | 'off' | 'custom'

/** A food as found or created. Nutrients are per 100 g (custom foods: per 100 "units" of their serving). */
export interface Food { id: string; name: string; brand?: string; source: FoodSource; per100: Nutrients; servings: Serving[]; updated?: number }

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'] as const
export type Meal = (typeof MEALS)[number]
export const MEAL_LABEL: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks' }

/** One logged food. Keeps a copy of the food so later edits to the food don't rewrite history. */
export interface Entry {
  id: string; date: string; meal: Meal; food: Food; g: number; amount: string; at: number
  /** Set when one batch or weekly meal was split evenly across several days. */
  spread?: { group: string; part: number; of: number }
  /** Set when a meal was repeated onto other days; all its copies share the group. */
  repeat?: string
}

/** Something cooked that's being eaten over several days. What's left is worked out from the log (see leftovers.ts). */
export interface Batch {
  id: string; name: string
  total: Nutrients // nutrients in the whole batch
  rawG: number // ingredient weight, used until the pot is weighed
  cookedG?: number // weight of the whole cooked batch
  servings: number
  date: string // day it was cooked
  recipe?: string // SavedMeal id it came from
  done?: boolean // finished or thrown out
  at: number
}

/** A saved group of foods that can be logged again in one tap. */
export interface SavedMeal { id: string; name: string; items: { food: Food; g: number; amount: string; q?: string /* ingredient text this food was matched to, so the same pick is reused */ }[]; updated: number; servings?: number /* recipes: how many servings the whole thing makes */ }
