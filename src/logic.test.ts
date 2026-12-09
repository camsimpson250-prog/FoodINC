import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ageOn, bmr, cmToFtIn, ftInToCm, latestWeight, lbToKg, maintenance, parseQty } from './logic.ts'

test('age counts birthdays', () => {
  assert.equal(ageOn('2000-12-09', '2026-12-08'), 25)
  assert.equal(ageOn('2000-12-09', '2026-12-09'), 26)
  assert.ok(Number.isNaN(ageOn('', '2026-12-09')))
})

test('Mifflin-St Jeor matches reference values', () => {
  // 80 kg, 180 cm, 30 y male: 800 + 1125 - 150 + 5 = 1780
  assert.equal(bmr('male', 80, 180, 30), 1780)
  // 60 kg, 165 cm, 25 y female: 600 + 1031.25 - 125 - 161 = 1345.25
  assert.equal(bmr('female', 60, 165, 25), 1345.25)
})

test('maintenance applies activity and rounds to 10', () => {
  const p = { sex: 'male' as const, heightCm: 180, activity: 'moderate' as const, born: '1996-01-01' }
  assert.equal(maintenance(p, 80, '2026-06-01'), 2760) // 1780 * 1.55 = 2759
  assert.ok(Number.isNaN(maintenance({ ...p, heightCm: 0 }, 80)))
})

test('unit conversions round-trip', () => {
  assert.deepEqual(cmToFtIn(ftInToCm(5, 11)), { ft: 5, inch: 11 })
  assert.ok(Math.abs(lbToKg(200) - 90.718) < 0.001)
})

test('latest weight ignores future entries', () => {
  const log = { '2026-12-01': 80, '2026-12-05': 79.5, '2026-12-10': 79 }
  assert.deepEqual(latestWeight(log, '2026-12-08'), { date: '2026-12-05', kg: 79.5 })
  assert.equal(latestWeight({}, '2026-12-08'), null)
})

test('parses fractions and mixed numbers', () => {
  assert.equal(parseQty('2'), 2)
  assert.equal(parseQty('1.5'), 1.5)
  assert.equal(parseQty('1,5'), 1.5)
  assert.equal(parseQty('.5'), 0.5)
  assert.equal(parseQty('2/7'), 2 / 7)
  assert.equal(parseQty(' 1 1/2 '), 1.5)
  assert.equal(parseQty('1½'), 1.5)
  assert.equal(parseQty('¾'), 0.75)
  assert.ok(Number.isNaN(parseQty('1/0')))
  assert.ok(Number.isNaN(parseQty('abc')))
  assert.ok(Number.isNaN(parseQty('')))
})
