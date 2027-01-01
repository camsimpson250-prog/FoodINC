import { test } from 'node:test'
import assert from 'node:assert/strict'
import { activeBatches, batchEntry, batchFood, newBatch, servingsLeft, showServings, weighPot } from './leftovers.ts'
import { scale } from './nutrients.ts'
import { copies, lastMeal, repeatDates } from './repeat.ts'
import type { Entry, SavedMeal } from './types.ts'

const meal: SavedMeal = { id: 'm', name: 'Chili', servings: 6, updated: 0, items: [
  { food: { id: 'a', name: 'Beef', source: 'usda', servings: [], per100: { kcal: 250, iron: 2 } }, g: 900, amount: '2 lb' },
  { food: { id: 'b', name: 'Beans', source: 'usda', servings: [], per100: { kcal: 90 } }, g: 900, amount: '2 cans' }] }
const kcal = (e: Entry) => scale(e.food.per100, e.g).kcal!
const b = newBatch(meal, 6, '2027-01-01', 'x')
const near = (a: number, c: number) => assert.ok(Math.abs(a - c) < 1e-6, `${a} vs ${c}`)

test('servings count down from the log, and come back when an entry goes', () => {
  const e1 = batchEntry(b, 1, '2027-01-01', 'dinner', '1'), e2 = batchEntry(b, 1.5, '2027-01-02', 'lunch', '2')
  near(kcal(e1), 510)
  near(servingsLeft(b, [e1, e2]), 3.5)
  near(servingsLeft(b, [e2]), 4.5)
  const all = Array.from({ length: 6 }, (_, i) => batchEntry(b, 1, '2027-01-01', 'dinner', String(i)))
  assert.equal(servingsLeft(b, all), 0)
  assert.equal(activeBatches([b], all).length, 0)
  assert.equal(activeBatches([{ ...b, done: true }], []).length, 0)
})

test('weighing the pot after some was eaten keeps totals right', () => {
  const eaten = [batchEntry(b, 2, '2027-01-01', 'dinner', '1')]
  const w = weighPot(b, eaten, 1000) // 4 of 6 servings left weigh 1000 g
  near(w.cookedG!, 1500)
  near(servingsLeft(w, eaten), 4)
  const f = batchFood(w)
  near(scale(f.per100, 1500).kcal!, 3060)
  const plate = batchEntry(w, 400 / 250, '2027-01-02', 'lunch', '2')
  near(plate.g, 400)
  near(kcal(plate), 816)
  near(servingsLeft(w, [...eaten, plate]), 2.4)
  // Weighing again accounts for both.
  near(weighPot(w, [...eaten, plate], 600).cookedG!, 1500)
})

test('servings text', () => assert.deepEqual([4, 2.5, 0.5, 1.75, 2.4].map(showServings), ['4', '2½', '½', '1¾', '2.4']))

test('repeat on weekdays, skipping days that already have the food', () => {
  // 2027-01-02 is a Saturday
  const days = repeatDates('2027-01-02', [0, 1, 2, 3, 4], 1)
  assert.deepEqual(days, ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'])
  assert.equal(repeatDates('2027-01-02', [0, 6], 2).length, 4)
  const src = batchEntry(b, 1, '2027-01-01', 'lunch', '1')
  const has = { ...src, id: '9', date: '2027-01-05' }
  const out = copies([src], days, 'lunch', [src, has], 'grp')
  assert.deepEqual(out.map((e) => e.date), days.filter((d) => d !== '2027-01-05'))
  assert.equal(new Set(out.map((e) => e.id)).size, 4)
  assert.ok(out.every((e) => e.repeat === 'grp'))
  near(servingsLeft(b, [src, has, ...out]), 0)
})

test('last meal looks back up to a week', () => {
  const e = batchEntry(b, 1, '2027-01-01', 'lunch', '1')
  assert.equal(lastMeal([e], '2027-01-04', 'lunch')?.date, '2027-01-01')
  assert.equal(lastMeal([e], '2027-01-04', 'dinner'), null)
  assert.equal(lastMeal([e], '2027-01-09', 'lunch'), null)
})
