// Rule-based feedback. Pure functions so they can be tested without the UI.
import { dailyTargets, KCAL_PER_KG, shiftDate, showRate, showWeight, todayLocal } from './logic'
import { NUTRIENTS, scale, sum, type NutrientKey, type Nutrients } from './nutrients'
import type { Entry, Profile, WeightLog } from './types'

/* ---------- weight trend ---------- */
export interface TrendPoint { date: string; kg?: number; trend: number }

/**
 * Smoothed weight, one point per day from the first weigh-in to `end`.
 * Exponential moving average (10% per day), carried across days with no weigh-in,
 * so water swings don't read as fat gain or loss.
 */
export function weightTrend(log: WeightLog, end = todayLocal(), alpha = 0.1): TrendPoint[] {
  const dates = Object.keys(log).sort()
  if (!dates.length) return []
  const out: TrendPoint[] = []
  let t = log[dates[0]]
  for (let d = dates[0]; d <= end; d = shiftDate(d, 1)) {
    const kg = log[d]
    if (kg != null) t = t + alpha * (kg - t)
    out.push({ date: d, kg, trend: t })
  }
  return out
}

/** kg/week change of the trend over the last `days` days (least squares). NaN with too little data. */
export function trendRate(points: TrendPoint[], days = 21): number {
  const pts = points.slice(-days)
  const weighed = pts.filter((p) => p.kg != null).length
  if (pts.length < 10 || weighed < 5) return NaN
  const n = pts.length
  const mx = (n - 1) / 2
  const my = pts.reduce((a, p) => a + p.trend, 0) / n
  let num = 0, den = 0
  pts.forEach((p, i) => { num += (i - mx) * (p.trend - my); den += (i - mx) ** 2 })
  return (num / den) * 7
}

/* ---------- intake ---------- */
export function dayTotals(entries: Entry[]): Map<string, Nutrients> {
  const by = new Map<string, Entry[]>()
  for (const e of entries) by.set(e.date, [...(by.get(e.date) ?? []), e])
  return new Map([...by].map(([d, es]) => [d, sum(es.map((e) => scale(e.food.per100, e.g)))]))
}

/* ---------- feedback ---------- */
export type Tone = 'good' | 'warn' | 'info'
export interface Tip { id: string; tone: Tone; title: string; body: string; action?: { label: string; adjustKcal: number } }

const round10 = (n: number) => Math.round(n / 10) * 10

export function coach(p: Profile, weights: WeightLog, entries: Entry[], today = todayLocal()): Tip[] {
  const tips: Tip[] = []
  const t = dailyTargets(p, weights, today)
  if (!t) return [{ id: 'setup', tone: 'info', title: 'Finish setup', body: 'Add your details and a weight in Setup to get targets and feedback.' }]
  const u = p.units
  const g = p.goal

  // Last 7 complete days (today is still in progress).
  const week = Array.from({ length: 7 }, (_, i) => shiftDate(today, -7 + i))
  const totals = dayTotals(entries)
  const logged = week.filter((d) => (totals.get(d)?.kcal ?? 0) > 300)
  const avg = (k: NutrientKey) => logged.reduce((a, d) => a + (totals.get(d)?.[k] ?? 0), 0) / (logged.length || 1)
  const avgKcal = avg('kcal')

  // Logging consistency comes first: everything else depends on it.
  if (logged.length < 4) {
    tips.push({ id: 'logging', tone: 'info', title: logged.length ? `Logged ${logged.length} of the last 7 days` : 'Start logging your meals',
      body: 'Feedback on calories, protein and micronutrients needs at least 4 logged days a week. Log everything you eat, even on off days.' })
  } else if (logged.length === 7) {
    tips.push({ id: 'logging', tone: 'good', title: 'Logged every day this week', body: 'Consistent logging is what makes the feedback here reliable. Keep it up.' })
  }

  // Weight trend vs goal.
  const trend = weightTrend(weights, today)
  const rate = trendRate(trend)
  const weighIns = week.filter((d) => weights[d] != null).length
  const goalRate = g.type === 'maintain' ? 0 : g.type === 'lose' ? -g.rateKg : g.rateKg
  const now = trend.at(-1)?.trend

  if (g.targetKg && now != null && g.type !== 'maintain' && (g.type === 'lose' ? now <= g.targetKg : now >= g.targetKg)) {
    tips.push({ id: 'reached', tone: 'good', title: 'You reached your goal weight', body: `Your trend is at ${showWeight(now, u)}. Switch your goal to maintain to hold it, or set a new target.` })
  } else if (!Number.isFinite(rate)) {
    tips.push({ id: 'weigh', tone: 'info', title: weighIns ? 'Keep weighing in' : 'Weigh in most mornings',
      body: 'After about 2 weeks of morning weigh-ins your trend becomes clear and you get feedback on your pace. Weigh after the bathroom, before eating.' })
  } else {
    const diff = rate - goalRate
    const tol = Math.max(0.1, Math.abs(goalRate) * 0.35) // kg/week
    const rateText = rate === 0 ? 'holding steady' : `${rate < 0 ? 'losing' : 'gaining'} ${showRate(Math.abs(rate), u)}`
    // What the data says maintenance really is: what you ate, minus what your weight change implies.
    const implied = logged.length >= 5 ? round10(avgKcal - (rate * KCAL_PER_KG) / 7) : NaN
    const correction = Number.isFinite(implied) ? implied - t.maintenance : 0
    const action = Number.isFinite(implied) && Math.abs(correction) >= 100 ? { label: `Use ${implied.toLocaleString()} kcal as maintenance`, adjustKcal: (g.adjustKcal ?? 0) + correction } : undefined
    const intakeOff = logged.length >= 4 ? avgKcal - t.kcal : 0

    if (Math.abs(diff) <= tol) {
      tips.push({ id: 'pace', tone: 'good', title: g.type === 'maintain' ? 'Weight is stable' : 'Right on pace', body: `Your trend is ${rateText}, in line with your goal. Keep doing what you're doing.` })
    } else if (Math.abs(intakeOff) > 100) {
      // Off pace and intake is off target: the fix is eating closer to target.
      const over = intakeOff > 0
      tips.push({ id: 'pace', tone: 'warn', title: over ? `Averaging ${round10(intakeOff)} kcal over target` : `Averaging ${round10(-intakeOff)} kcal under target`,
        body: `Your trend is ${rateText}. Bringing intake closer to ${t.kcal.toLocaleString()} kcal a day should move you toward ${g.type === 'maintain' ? 'a stable weight' : showRate(g.rateKg, u)}.` })
    } else {
      const slow = g.type === 'lose' ? diff > 0 : g.type === 'gain' ? diff < 0 : false
      const title = g.type === 'maintain' ? `Weight is ${rate < 0 ? 'drifting down' : 'creeping up'}` : slow ? 'Progress is slower than planned' : 'Progress is faster than planned'
      if (action) {
        // Eating on target but off pace: the maintenance estimate is off for this person.
        tips.push({ id: 'pace', tone: 'warn', title, action,
          body: `Your trend is ${rateText} while eating close to target, so your real maintenance looks closer to ${implied.toLocaleString()} kcal than ${t.maintenance.toLocaleString()}. Update it to adjust your targets.` })
      } else {
        tips.push({ id: 'pace', tone: 'info', title, body: `Your trend is ${rateText}. That's a little off your goal, but not enough to change anything yet. Keep logging and weighing in, and check back next week.` })
      }
    }
  }

  // Protein.
  const pt = t.values.protein ?? 0
  if (logged.length >= 4 && pt > 0) {
    const hit = logged.filter((d) => (totals.get(d)?.protein ?? 0) >= pt * 0.9).length
    if (hit >= logged.length - 1) tips.push({ id: 'protein', tone: 'good', title: 'Protein is on target', body: `You hit your protein on ${hit} of ${logged.length} logged days.` })
    else tips.push({ id: 'protein', tone: 'warn', title: `Protein short on ${logged.length - hit} of ${logged.length} days`,
      body: `You're averaging ${Math.round(avg('protein'))} g against a ${pt} g target. Adding a protein source to each meal is the easiest fix.` })
  }

  // Tracked micronutrients: biggest gaps and anything over a limit.
  if (logged.length >= 4 && p.micros.length) {
    const low: string[] = []
    const high: string[] = []
    for (const k of p.micros) {
      const target = t.values[k]
      if (!target) continue
      const pct = avg(k) / target
      if ('limit' in NUTRIENTS[k] && NUTRIENTS[k].limit) { if (pct > 1.1) high.push(NUTRIENTS[k].label) }
      else if (pct < 0.7) low.push(`${NUTRIENTS[k].label} (${Math.round(pct * 100)}%)`)
    }
    if (low.length) tips.push({ id: 'micros-low', tone: 'warn', title: `Low on ${low.length === 1 ? low[0].replace(/ \(.*/, '') : `${low.length} micronutrients`}`,
      body: `7-day average vs target: ${low.slice(0, 5).join(', ')}. Packaged foods often don't list vitamins, so some gaps may only be missing data.` })
    if (high.length) tips.push({ id: 'micros-high', tone: 'warn', title: `Over the limit on ${high.join(', ').toLowerCase()}`, body: 'Your 7-day average is above the daily limit. Check labels on packaged and restaurant foods.' })
    if (!low.length && !high.length) tips.push({ id: 'micros', tone: 'good', title: 'Micronutrients look good', body: 'Every nutrient you track averaged at least 70% of target this week.' })
  }
  return tips
}
