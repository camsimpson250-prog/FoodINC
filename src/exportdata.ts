// Data export: full JSON backup, daily CSV, and a plain-text summary to paste into any AI chat.
import { dayTotals, trendRate, weightTrend } from './coach'
import { ACTIVITY, ageOn, dailyTargets, shiftDate, showRate, showWeight, todayLocal, weightIn } from './logic'
import { KEYS, NUTRIENTS, fmt, type NutrientKey } from './nutrients'
import type { Entry, Food, Profile, WeightLog } from './types'

export interface ExportData { profile: Profile; weights: WeightLog; entries: Entry[]; foods: Food[] }

export function toJSON(d: ExportData): string {
  return JSON.stringify({ app: 'FoodINC', exported: new Date().toISOString(), note: 'Nutrients are per 100 g of each food; entries list grams eaten.', ...d }, null, 2)
}

const csvCell = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }

/** Leaves out meals planned for days that haven't come yet. */
const eaten = (entries: Entry[]) => { const t = todayLocal(); return entries.filter((e) => e.date <= t) }

/** One row per day: weight and totals for every nutrient. */
export function dailyCSV(d: ExportData): string {
  const totals = dayTotals(eaten(d.entries))
  const dates = [...new Set([...totals.keys(), ...Object.keys(d.weights)])].sort()
  const wUnit = d.profile.units === 'imperial' ? 'lb' : 'kg'
  const head = ['date', `weight_${wUnit}`, ...KEYS.map((k) => `${k}_${NUTRIENTS[k].unit.replace('µ', 'u')}`)]
  const rows = dates.map((date) => {
    const t = totals.get(date) ?? {}
    return [date, d.weights[date] != null ? weightIn(d.weights[date], d.profile.units) : '', ...KEYS.map((k) => (t[k] != null ? +t[k]!.toFixed(2) : ''))]
  })
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n')
}

/** Every logged food, one row each. */
export function entriesCSV(d: ExportData): string {
  const head = ['date', 'meal', 'food', 'brand', 'amount', 'grams', 'kcal', 'protein_g', 'carbs_g', 'fat_g']
  const rows = eaten(d.entries).sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at).map((e) => {
    const f = (k: NutrientKey) => (e.food.per100[k] != null ? +((e.food.per100[k]! * e.g) / 100).toFixed(1) : '')
    return [e.date, e.meal, e.food.name, e.food.brand ?? '', e.amount, Math.round(e.g), f('kcal'), f('protein'), f('carbs'), f('fat')]
  })
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n')
}

/** A readable summary of the last `days` days, written so an AI assistant can give advice from it. */
export function aiSummary(d: ExportData, days = 14, today = todayLocal()): string {
  const p = d.profile
  const u = p.units
  const t = dailyTargets(p, d.weights, today)
  const g = p.goal
  const trend = weightTrend(d.weights, today)
  const rate = trendRate(trend)
  const totals = dayTotals(d.entries)
  const lines: string[] = []
  lines.push('Here is my nutrition data from my tracking app (FoodINC). Please review it and give me specific, practical suggestions for meals and foods that would help me reach my goals, and point out anything I should change.', '')
  lines.push('## About me')
  lines.push(`- ${p.sex}, age ${ageOn(p.born, today)}, height ${u === 'imperial' ? `${Math.floor(p.heightCm / 2.54 / 12)} ft ${Math.round((p.heightCm / 2.54) % 12)} in` : `${Math.round(p.heightCm)} cm`}`)
  lines.push(`- Activity: ${ACTIVITY[p.activity].label.toLowerCase()} (${ACTIVITY[p.activity].note.toLowerCase()})`)
  if (trend.length) lines.push(`- Weight trend: ${showWeight(trend.at(-1)!.trend, u)}${Number.isFinite(rate) ? `, changing ${rate < 0 ? '−' : '+'}${showRate(Math.abs(rate), u)}` : ''}`)
  lines.push(`- Goal: ${g.type === 'maintain' ? 'maintain weight' : `${g.type} ${showRate(g.rateKg, u)}`}${g.targetKg ? `, goal weight ${showWeight(g.targetKg, u)}` : ''}`)
  if (t) {
    lines.push('', '## Daily targets')
    lines.push(`- Calories ${t.kcal} (estimated maintenance ${t.maintenance})`)
    lines.push(`- Protein ${t.values.protein} g, carbs ${t.values.carbs} g, fat ${t.values.fat} g`)
    if (p.micros.length) lines.push(`- Micronutrients I track: ${p.micros.map((k) => `${NUTRIENTS[k].label} ${fmt(t.values[k], NUTRIENTS[k].unit)}${'limit' in NUTRIENTS[k] ? ' max' : ''}`).join(', ')}`)
  }
  lines.push('', `## Last ${days} days (daily totals)`)
  const cols: NutrientKey[] = ['kcal', 'protein', 'carbs', 'fat', ...p.micros.filter((k) => !['kcal', 'protein', 'carbs', 'fat'].includes(k))]
  lines.push(`| date | weight | ${cols.map((k) => `${NUTRIENTS[k].label} (${NUTRIENTS[k].unit})`).join(' | ')} |`)
  lines.push(`|${' --- |'.repeat(cols.length + 2)}`)
  for (let i = days; i >= 1; i--) {
    const date = shiftDate(today, -i)
    const n = totals.get(date)
    const w = d.weights[date]
    if (!n && w == null) continue
    const cells = n ? cols.map((k) => (n[k] != null ? fmt(n[k], '').trim() : '0')) : ['not logged', ...cols.slice(1).map(() => '')]
    lines.push(`| ${date} | ${w != null ? weightIn(w, u) : ''} | ${cells.join(' | ')} |`)
  }
  // Most-logged foods give the AI a sense of what this person actually eats.
  const count = new Map<string, number>()
  for (const e of eaten(d.entries)) if (e.date >= shiftDate(today, -days)) count.set(e.food.name, (count.get(e.food.name) ?? 0) + 1)
  const top = [...count].sort((a, b) => b[1] - a[1]).slice(0, 15)
  if (top.length) lines.push('', '## Foods I eat most', ...top.map(([n, c]) => `- ${n} (${c}×)`))
  lines.push('', 'Note: totals only include nutrients that my logged foods list, so some vitamins and minerals may be under-counted.')
  return lines.join('\n')
}

export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
