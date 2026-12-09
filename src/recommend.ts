// Rule-based food suggestions: what fills today's remaining targets best.
import { CURATED, type Role } from './data/foods'
import { NUTRIENTS, scale, type NutrientKey, type Nutrients } from './nutrients'
import type { Food } from './types'

export interface Suggestion { food: Food; g: number; label: string; n: Nutrients; score: number; why: string; role?: Role }

export interface Need { targets: Nutrients; eaten: Nutrients; micros: NutrientKey[]; focus?: NutrientKey[] }

const LIMITS: NutrientKey[] = ['sodium', 'sugar', 'satFat', 'cholesterol']

/** Score one serving against what's left today. Higher is better. */
export function scoreServing(n: Nutrients, need: Need): { score: number; why: string } {
  const { targets: t, eaten: e } = need
  const room = (t.kcal ?? 0) - (e.kcal ?? 0)
  const weights: Partial<Record<NutrientKey, number>> = { protein: 4, fiber: 1.5, carbs: 0.5, fat: 0.4 }
  // Micros count, but each is capped so one vitamin-rich food doesn't beat a real protein gap.
  for (const k of need.micros) if (!LIMITS.includes(k)) weights[k] = Math.max(weights[k] ?? 0, 0.6)
  for (const k of need.focus ?? []) weights[k] = (weights[k] ?? 1) * 2
  let score = 0
  const parts: { k: NutrientKey; pct: number; w: number }[] = []
  for (const [k, w] of Object.entries(weights) as [NutrientKey, number][]) {
    const target = t[k]
    if (!target) continue
    const left = Math.max(0, target - (e[k] ?? 0))
    const got = Math.min(n[k] ?? 0, left)
    if (got <= 0) continue
    const pct = got / target
    const capped = k === 'protein' || k === 'carbs' || k === 'fat' ? pct : Math.min(pct, k === 'fiber' ? 0.4 : 0.35)
    score += w * capped
    parts.push({ k, pct: got / (left || 1), w: w * capped })
  }
  // Calories: going over the room left costs a lot.
  const kcal = n.kcal ?? 0
  if (kcal > Math.max(room, 0)) score *= Math.max(0.05, Math.max(room, 0) / kcal) ** 1.5
  // Limits already near or over: penalize adding more.
  for (const k of LIMITS) {
    const target = t[k]
    if (target && (e[k] ?? 0) + (n[k] ?? 0) > target && (n[k] ?? 0) > 0) score -= 0.3
  }
  parts.sort((a, b) => b.w - a.w)
  const why = parts.slice(0, 2).filter((p) => p.pct >= 0.1).map((p) => `${Math.round(Math.min(1, p.pct) * 100)}% of the ${NUTRIENTS[p.k].label.replace(/^[A-Z][a-z]/, (c) => c.toLowerCase())} you still need`).join(', ')
  return { score, why }
}

function serve(food: Food) {
  const s = food.servings[0] ?? { label: '100 g', g: 100 }
  return { g: s.g, label: s.label, n: scale(food.per100, s.g) }
}

/** Best foods for the rest of the day. Mixes roles so it isn't five chicken dishes. */
export function suggest(need: Need, extra: Food[] = [], count = 5): Suggestion[] {
  const seen = new Set<string>()
  const pool = [...CURATED, ...extra].filter((f) => f.per100.kcal != null && !seen.has(f.name.toLowerCase()) && seen.add(f.name.toLowerCase()))
  const scored = pool.map((food) => {
    const s = serve(food)
    const { score, why } = scoreServing(s.n, need)
    return { food, ...s, score, why, role: (food as { role?: Role }).role } as Suggestion
  }).filter((s) => s.score > 0.05 && s.why).sort((a, b) => b.score - a.score)
  const out: Suggestion[] = []
  const roles = new Map<string, number>()
  for (const s of scored) {
    const r = s.role ?? 'yours'
    if ((roles.get(r) ?? 0) >= 2) continue
    roles.set(r, (roles.get(r) ?? 0) + 1)
    out.push(s)
    if (out.length >= count) break
  }
  return out
}

/** A simple plate: a protein, a carb and a vegetable that fit the calories left. Not a recipe. */
export function mealIdea(need: Need): Suggestion[] | null {
  const room = (need.targets.kcal ?? 0) - (need.eaten.kcal ?? 0)
  if (room < 350) return null
  const best = (role: Role, budget: number) => {
    const opts = CURATED.filter((f) => f.role === role).map((food) => {
      const s = serve(food)
      return { food, ...s, ...scoreServing(s.n, need), role } as Suggestion
    }).filter((s) => (s.n.kcal ?? 0) <= budget).sort((a, b) => b.score - a.score)
    return opts[0]
  }
  const p = best('protein', room * 0.6)
  if (!p) return null
  const carbsLeft = (need.targets.carbs ?? 0) - (need.eaten.carbs ?? 0)
  const c = carbsLeft > 25 ? best('carb', room - (p.n.kcal ?? 0) - 40) : undefined
  const v = best('veg', 120)
  return [p, c, v].filter((x): x is Suggestion => !!x)
}
