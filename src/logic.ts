import type { Activity, Goal, Profile, Sex, Units, WeightLog } from './types'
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

export interface Targets { kcal: number; maintenance: number; values: Nutrients }

/** Energy in 1 kg of body weight change (kcal), the usual rule of thumb. */
export const KCAL_PER_KG = 7700

/** Daily calorie change for a goal (negative when losing). */
export const goalDelta = (g: Goal) => (g.type === 'maintain' ? 0 : (g.type === 'lose' ? -1 : 1) * Math.round((g.rateKg * KCAL_PER_KG) / 7 / 10) * 10)

/** Rate choices offered, in kg/week. Losing faster than ~1% of body weight a week, or gaining faster than 0.5 kg, isn't offered. */
export function rateOptions(type: Goal['type'], kg: number, u: Units): number[] {
  if (type === 'maintain') return []
  const steps = u === 'imperial' ? [0.25, 0.5, 0.75, 1, 1.5, 2].map(lbToKg) : [0.1, 0.25, 0.5, 0.75, 1]
  const max = type === 'lose' ? Math.max(0.25, kg * 0.01) : 0.5
  return steps.filter((r) => r <= max + 1e-6)
}

export const showRate = (kg: number, u: Units) => (u === 'imperial' ? `${+kgToLb(kg).toFixed(2)} lb` : `${+kg.toFixed(2)} kg`) + ' / week'

/** Today's targets: maintenance (with any learned correction) plus the goal's daily change, then macros and micros. */
export function dailyTargets(p: Profile, weights: WeightLog, date = todayLocal()): Targets | null {
  const w = latestWeight(weights, date) ?? latestWeight(weights, '9999-12-31')
  if (!w) return null
  const base = maintenance(p, w.kg, date)
  if (!Number.isFinite(base)) return null
  const g = p.goal
  const maint = base + (g.adjustKcal ?? 0)
  const kcal = Math.max(1000, maint + goalDelta(g))
  // More protein while losing helps keep muscle.
  const m = defaultMacros(kcal, w.kg, g.type === 'lose' ? 2 : 1.6)
  const macros = { ...m, ...stripEmpty(g.macros) }
  if (g.macros && (g.macros.protein != null || g.macros.fat != null) && g.macros.carbs == null)
    macros.carbs = Math.max(0, Math.round((kcal - macros.protein * 4 - macros.fat * 9) / 4))
  return { kcal, maintenance: maint, values: { kcal, ...macros, ...dailyReference(p.sex, ageOn(p.born, date), kcal), ...stripEmpty(g.micros) } }
}

function stripEmpty<T extends object>(o: T | undefined): Partial<T> {
  const out: Partial<T> = {}
  if (o) for (const [k, v] of Object.entries(o)) if (typeof v === 'number' && Number.isFinite(v)) (out as Record<string, number>)[k] = v
  return out
}

export const rid = () => Math.random().toString(36).slice(2, 10)

export function shiftDate(date: string, days: number): string {
  const d = new Date(date + 'T12:00')
  d.setDate(d.getDate() + days)
  return todayLocal(d)
}

const VULGAR: Record<string, number> = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅕': 0.2, '⅛': 0.125, '⅙': 1 / 6, '⅐': 1 / 7 }

/** Parse an amount like "2", "1.5", "1,5", "2/7", "1 1/2", "1½" or "½". NaN if it isn't one. */
export function parseQty(input: string): number {
  let s = input.trim().replace(',', '.')
  let extra = 0
  const v = s.slice(-1)
  if (VULGAR[v] != null) { extra = VULGAR[v]; s = s.slice(0, -1).trim() }
  if (s === '') return extra || NaN
  const m = s.match(/^(?:(\d+(?:\.\d+)?)\s+)?(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/)
  if (m) { const d = Number(m[3]); return d ? (m[1] ? Number(m[1]) : 0) + Number(m[2]) / d + extra : NaN }
  return /^\d*\.?\d+$|^\d+\.$/.test(s) ? Number(s) + extra : NaN
}
