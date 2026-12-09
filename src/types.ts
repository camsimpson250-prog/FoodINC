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
}

/** A saved group of foods that can be logged again in one tap. */
export interface SavedMeal { id: string; name: string; items: { food: Food; g: number; amount: string }[]; updated: number; servings?: number /* recipes: how many servings the whole thing makes */ }
