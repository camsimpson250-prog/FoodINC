import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aiSummary, dailyCSV, entriesCSV } from './exportdata.ts'
import { emptyProfile, type Entry } from './types.ts'

const profile = { ...emptyProfile(), onboarded: true, born: '1996-01-01', heightCm: 180, goal: { type: 'lose' as const, rateKg: 0.45 } }
const entries: Entry[] = [{ id: '1', date: '2026-12-07', meal: 'lunch', g: 200, amount: '1 cup', at: 1, food: { id: 'x', name: 'Rice, "white"', source: 'usda', servings: [], per100: { kcal: 130, protein: 2.7 } } }]
const d = { profile, weights: { '2026-12-06': 80, '2026-12-07': 79.8 }, entries, foods: [] }

test('daily CSV has weight in chosen units and totals', () => {
  const lines = dailyCSV(d).split('\n')
  assert.match(lines[0], /^date,weight_lb,kcal_kcal,protein_g/)
  assert.equal(lines.length, 3)
  assert.match(lines[2], /^2026-12-07,175.9,260,5.4,/)
})

test('entries CSV escapes quotes', () => {
  assert.match(entriesCSV(d).split('\n')[1], /"Rice, ""white"""/)
})

test('AI summary includes goal, targets and days', () => {
  const s = aiSummary(d, 14, '2026-12-08')
  assert.match(s, /Goal: lose 0\.99 lb \/ week/)
  assert.match(s, /Calories \d+/)
  assert.match(s, /\| 2026-12-07 \| 175\.9 \| 260 \|/)
  assert.match(s, /\| 2026-12-06 \| 176\.4 \| not logged/)
  assert.match(s, /Rice, "white" \(1×\)/)
})
