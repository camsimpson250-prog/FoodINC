import type { Activity, Profile, Sex, Units, WeightLog } from './types'
import { dailyReference, defaultMacros, type Nutrients } from './nutrients'

export const KG_PER_LB = 0.45359237
export const CM_PER_IN = 2.54

export const ACTIVITY: Record<Activity, { factor: number; label: string; note: string }> = {
  sedentary: { factor: 1.2, label: 'Sedentary', note: 'Desk job, little exercise' },
  light: { factor: 1.375, label: 'Lightly active', note: 'Exercise 1 to 3 days a week' },
  moderate: { factor: 1.55, label: 'Moderately active', note: 'Exercise 3 to 5 days a week' },
  very: { factor: 1.725, label: 'Very active', note: 'Hard exercise 6 to 7 days a week' },
  extra: { factor: 1.9, label: 'Extremely active', note: 'Physical job plus hard training' },
}

export const todayLocal = (d = new Date()) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return z.toISOString().slice(0, 10)
}

export function ageOn(born: string, today = todayLocal()): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(born)) return NaN
  const [by, bm, bd] = born.split('-').map(Number)
  const [ty, tm, td] = today.split('-').map(Number)
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0)
}

/** Resting energy, Mifflin-St Jeor (kcal/day). */
export function bmr(sex: Sex, kg: number, cm: number, age: number): number {
  return 10 * kg + 6.25 * cm - 5 * age + (sex === 'male' ? 5 : -161)
}

/** Maintenance calories, rounded to the nearest 10. NaN when inputs are missing. */
export function maintenance(p: Pick<Profile, 'sex' | 'heightCm' | 'activity' | 'born'>, kg: number, today = todayLocal()): number {
  const age = ageOn(p.born, today)
  if (!(kg > 0) || !(p.heightCm > 0) || !(age > 0)) return NaN
  return Math.round((bmr(p.sex, kg, p.heightCm, age) * ACTIVITY[p.activity].factor) / 10) * 10
}

/** Most recent logged weight on or before a date. */
export function latestWeight(log: WeightLog, onOrBefore = todayLocal()): { date: string; kg: number } | null {
  const dates = Object.keys(log).filter((d) => d <= onOrBefore).sort()
  const d = dates.at(-1)
  return d ? { date: d, kg: log[d] } : null
}

/* ---------- units ---------- */
export const kgToLb = (kg: number) => kg / KG_PER_LB
export const lbToKg = (lb: number) => lb * KG_PER_LB
export const cmToFtIn = (cm: number) => {
  const total = Math.round(cm / CM_PER_IN)
  return { ft: Math.floor(total / 12), inch: total % 12 }
}
export const ftInToCm = (ft: number, inch: number) => (ft * 12 + inch) * CM_PER_IN

const r1 = (n: number) => Math.round(n * 10) / 10
export const showWeight = (kg: number, u: Units) => (u === 'imperial' ? `${r1(kgToLb(kg))} lb` : `${r1(kg)} kg`)
export const weightIn = (kg: number, u: Units) => r1(u === 'imperial' ? kgToLb(kg) : kg)
export const weightFrom = (v: number, u: Units) => (u === 'imperial' ? lbToKg(v) : v)
export const showHeight = (cm: number, u: Units) => {
  if (u === 'metric') return `${Math.round(cm)} cm`
  const { ft, inch } = cmToFtIn(cm)
  return `${ft}′ ${inch}″`
}

/* ---------- daily targets ---------- */

export interface Targets { kcal: number; values: Nutrients }

/** Today's targets. Calories = maintenance for now; goals adjust this in a later step. */
export function dailyTargets(p: Profile, weights: WeightLog, date = todayLocal()): Targets | null {
  const w = latestWeight(weights, date) ?? latestWeight(weights, '9999-12-31')
  if (!w) return null
  const kcal = maintenance(p, w.kg, date)
  if (!Number.isFinite(kcal)) return null
  return { kcal, values: { kcal, ...defaultMacros(kcal, w.kg), ...dailyReference(p.sex, ageOn(p.born, date), kcal) } }
}

export const rid = () => Math.random().toString(36).slice(2, 10)

export function shiftDate(date: string, days: number): string {
  const d = new Date(date + 'T12:00')
  d.setDate(d.getDate() + days)
  return todayLocal(d)
}
