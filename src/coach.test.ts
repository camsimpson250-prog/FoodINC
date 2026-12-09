import { test } from 'node:test'
import assert from 'node:assert/strict'
import { coach, trendRate, weightTrend } from './coach.ts'
import { dailyTargets, goalDelta, rateOptions, shiftDate } from './logic.ts'
import { emptyProfile, type Entry, type Profile } from './types.ts'

const TODAY = '2026-12-08'
const base: Profile = { ...emptyProfile(), onboarded: true, sex: 'male', born: '1996-01-01', heightCm: 180, activity: 'moderate', units: 'imperial' }

// n days of weights ending yesterday, changing kgPerWeek.
const weights = (n: number, start: number, kgPerWeek: number) =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [shiftDate(TODAY, -n + i), start + (kgPerWeek / 7) * i]))
// One entry per day for the last 7 days with given kcal and protein (per 100 g, 100 g eaten).
const eats = (kcal: number, protein: number, days = 7, extra = {}): Entry[] =>
  Array.from({ length: days }, (_, i) => ({ id: String(i), date: shiftDate(TODAY, -7 + i), meal: 'lunch', g: 100, amount: '', at: i,
    food: { id: 'f', name: 'f', source: 'custom', servings: [], per100: { kcal, protein, ...extra } } }))

test('goal delta and rate options', () => {
  assert.equal(goalDelta({ type: 'lose', rateKg: 0.5 }), -550)
  assert.equal(goalDelta({ type: 'gain', rateKg: 0.25 }), 280)
  // 60 kg person: 1% = 0.6 kg/week, so 1.5 and 2 lb/week aren't offered.
  assert.deepEqual(rateOptions('lose', 60, 'imperial').map((r) => +(r / 0.45359237).toFixed(2)), [0.25, 0.5, 0.75, 1])
  assert.equal(rateOptions('gain', 100, 'metric').at(-1), 0.5)
})

test('targets follow goal and overrides', () => {
  const p = { ...base, goal: { type: 'lose' as const, rateKg: 0.5, macros: { protein: 200 } } }
  const t = dailyTargets(p, { [TODAY]: 80 }, TODAY)!
  assert.equal(t.maintenance, 2760)
  assert.equal(t.kcal, 2210)
  assert.equal(t.values.protein, 200)
  assert.equal(t.values.carbs, Math.round((2210 - 800 - (t.values.fat ?? 0) * 9) / 4))
})

test('trend smooths and measures rate', () => {
  const tr = weightTrend(weights(28, 90, -0.5), shiftDate(TODAY, -1))
  assert.equal(tr.length, 28)
  const r = trendRate(tr)
  assert.ok(r < -0.35 && r > -0.6, `rate ${r}`)
  assert.ok(Number.isNaN(trendRate(weightTrend(weights(5, 90, -1), TODAY))))
})

test('asks for logging and weigh-ins when data is thin', () => {
  const ids = coach(base, { [TODAY]: 80 }, [], TODAY).map((t) => t.id)
  assert.deepEqual(ids, ['logging', 'weigh'])
})

test('on pace when trend matches goal', () => {
  const p = { ...base, goal: { type: 'lose' as const, rateKg: 0.5 } }
  const w = weights(28, 82, -0.5)
  const t = dailyTargets(p, w, TODAY)!
  const tips = coach(p, w, eats(t.kcal, 180), TODAY)
  assert.equal(tips.find((x) => x.id === 'pace')?.tone, 'good')
  assert.equal(tips.find((x) => x.id === 'protein')?.tone, 'good')
})

test('slow loss while eating on target suggests a new maintenance', () => {
  const p = { ...base, goal: { type: 'lose' as const, rateKg: 0.5 } }
  const w = weights(28, 82, 0) // not losing at all
  const t = dailyTargets(p, w, TODAY)!
  const tip = coach(p, w, eats(t.kcal, 180), TODAY).find((x) => x.id === 'pace')!
  assert.equal(tip.title, 'Progress is slower than planned')
  assert.ok(tip.action, 'offers to update maintenance')
  assert.ok(Math.abs(t.kcal - (t.maintenance + tip.action!.adjustKcal)) < 30, 'new maintenance ≈ what they ate')
})

test('eating over target is called out', () => {
  const p = { ...base, goal: { type: 'lose' as const, rateKg: 0.5 } }
  const w = weights(28, 82, 0)
  const t = dailyTargets(p, w, TODAY)!
  const tip = coach(p, w, eats(t.kcal + 400, 180), TODAY).find((x) => x.id === 'pace')!
  assert.match(tip.title, /over target/)
})

test('micronutrient gaps and limits', () => {
  const p = { ...base, micros: ['iron', 'sodium'] as Profile['micros'] }
  const tips = coach(p, { [TODAY]: 80 }, eats(2700, 150, 7, { iron: 2, sodium: 4000 }), TODAY)
  assert.match(tips.find((x) => x.id === 'micros-low')!.title, /Iron/)
  assert.match(tips.find((x) => x.id === 'micros-high')!.title, /sodium/)
})

test('goal weight reached', () => {
  const p = { ...base, goal: { type: 'lose' as const, rateKg: 0.5, targetKg: 80 } }
  const tips = coach(p, weights(28, 81, -0.5), [], TODAY)
  assert.equal(tips.find((x) => x.id === 'reached')?.tone, 'good')
})
