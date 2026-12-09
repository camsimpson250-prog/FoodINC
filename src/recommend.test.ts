import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mealIdea, scoreServing, suggest } from './recommend.ts'
import { CURATED } from './data/foods.ts'

const targets = { kcal: 2400, protein: 180, carbs: 240, fat: 80, fiber: 34, vitC: 90, iron: 8, sodium: 2300 }

test('curated foods have sane calories (4/4/9 within 25%)', () => {
  for (const f of CURATED) {
    const n = f.per100
    const est = 4 * (n.protein ?? 0) + 4 * (n.carbs ?? 0) + 9 * (n.fat ?? 0)
    assert.ok(Math.abs(est - n.kcal!) < Math.max(10, n.kcal! * 0.25), `${f.name}: ${n.kcal} vs ${Math.round(est)}`)
  }
})

test('low on protein suggests protein foods first', () => {
  const s = suggest({ targets, eaten: { kcal: 1200, protein: 40, carbs: 150, fat: 40, fiber: 25, vitC: 100, iron: 8 }, micros: ['fiber', 'vitC', 'iron'] })
  assert.ok(['protein', 'legume', 'dairy'].includes(s[0].role!), s[0].food.name)
  assert.match(s[0].why, /protein/)
})

test('low on vitamin C suggests fruit or veg', () => {
  const s = suggest({ targets, eaten: { kcal: 2000, protein: 180, carbs: 230, fat: 75, fiber: 30, vitC: 5, iron: 8 }, micros: ['vitC'] })
  assert.ok(['fruit', 'veg'].includes(s[0].role!), s[0].food.name)
})

test('no calories left pushes toward light foods', () => {
  const need = { targets, eaten: { kcal: 2380, protein: 100 }, micros: [] }
  const nuts = scoreServing({ kcal: 160, protein: 6, fat: 14 }, need).score
  const whites = scoreServing({ kcal: 52, protein: 11 }, need).score
  assert.ok(whites > nuts)
})

test('meal idea fits remaining calories', () => {
  const need = { targets, eaten: { kcal: 1500, protein: 90, carbs: 120, fat: 50 }, micros: ['vitC'] as never[] }
  const m = mealIdea(need)!
  const kcal = m.reduce((a, s) => a + (s.n.kcal ?? 0), 0)
  assert.ok(m.length >= 2 && kcal <= 900, `${kcal}`)
  assert.equal(m[0].role, 'protein')
  assert.equal(mealIdea({ ...need, eaten: { kcal: 2300 } }), null)
})
