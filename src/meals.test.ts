import { test } from 'node:test'
import assert from 'node:assert/strict'
import { recipeFood } from './meals.ts'
import { scale } from './nutrients.ts'

test('recipe becomes one food with per-serving size', () => {
  const f = recipeFood({ id: 'r', name: 'Smoothie', updated: 0, servings: 2, items: [
    { food: { id: 'm', name: 'Milk', source: 'custom', servings: [], per100: { kcal: 50, protein: 3.3, calcium: 120 } }, g: 244, amount: '1 cup' },
    { food: { id: 'b', name: 'Berries', source: 'custom', servings: [], per100: { kcal: 57, vitC: 9.7 } }, g: 148, amount: '1 cup' },
  ] })
  assert.equal(f.servings[0].g, 196)
  const one = scale(f.per100, f.servings[0].g)
  assert.ok(Math.abs(one.kcal! - (122 + 84.36) / 2) < 1e-6)
  assert.ok(Math.abs(one.calcium! - 146.4) < 1e-6)
  assert.equal(f.servings[1].label, 'whole recipe (2 servings)')
})
