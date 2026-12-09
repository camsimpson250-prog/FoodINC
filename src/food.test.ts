import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeFdc, normalizeOff } from '../api/food.ts'
import { dailyReference, defaultMacros, scale, sum, withEnergy } from './nutrients.ts'

test('USDA search result maps nutrients and servings', () => {
  const f = normalizeFdc({
    fdcId: 123, description: 'BANANAS, RAW', dataType: 'SR Legacy',
    foodNutrients: [
      { nutrientId: 1008, unitName: 'KCAL', value: 89 }, { nutrientId: 1003, unitName: 'G', value: 1.09 },
      { nutrientId: 1005, unitName: 'G', value: 22.8 }, { nutrientId: 1004, unitName: 'G', value: 0.33 },
      { nutrientId: 1092, unitName: 'MG', value: 358 }, { nutrientId: 1162, unitName: 'MG', value: 8.7 },
      { nutrientId: 1063, unitName: 'G', value: 12.2 },
    ],
    foodMeasures: [{ disseminationText: '1 medium (7" to 7-7/8" long)', gramWeight: 118 }, { disseminationText: 'Quantity not specified', gramWeight: 100 }],
  })
  assert.equal(f.id, 'usda:123')
  assert.equal(f.name, 'Bananas, Raw')
  assert.deepEqual(f.per100, { kcal: 89, protein: 1.09, carbs: 22.8, fat: 0.33, potassium: 358, vitC: 8.7, sugar: 12.2 })
  assert.deepEqual(f.servings, [{ label: '1 medium (7" to 7-7/8" long) (118 g)', g: 118 }])
})

test('USDA foundation foods fall back to Atwater energy and skip kJ', () => {
  const f = normalizeFdc({ fdcId: 1, description: 'Eggs', foodNutrients: [{ nutrientId: 1008, unitName: 'kJ', value: 600 }, { nutrientId: 2047, unitName: 'KCAL', value: 143 }] })
  assert.equal(f.per100.kcal, 143)
})

test('USDA branded serving uses household text', () => {
  const f = normalizeFdc({ fdcId: 2, description: 'GREEK YOGURT', brandOwner: 'ACME', servingSize: 170, servingSizeUnit: 'g', householdServingFullText: '1 container', foodNutrients: [] })
  assert.deepEqual(f.servings, [{ label: '1 container (170 g)', g: 170 }])
  assert.equal(f.brand, 'Acme')
})

test('Open Food Facts converts grams to mg and µg', () => {
  const f = normalizeOff({ product_name: 'Hazelnut spread', brands: 'Brand A, Brand B', serving_quantity: 15, serving_size: '15 g',
    nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, sodium_100g: 0.0428, 'vitamin-d_100g': 0.0000025, calcium_100g: 0.108 } }, '3017624010701')!
  assert.equal(f.per100.kcal, 539)
  assert.ok(Math.abs(f.per100.sodium! - 42.8) < 1e-9)
  assert.ok(Math.abs(f.per100.vitD! - 2.5) < 1e-9)
  assert.ok(Math.abs(f.per100.calcium! - 108) < 1e-9)
  assert.equal(f.brand, 'Brand A')
  assert.deepEqual(f.servings, [{ label: '15 g', g: 15 }])
})

test('Open Food Facts falls back to kJ and salt', () => {
  const f = normalizeOff({ product_name: 'Crackers', nutriments: { energy_100g: 1841, salt_100g: 1.5 } }, '1')!
  assert.equal(Math.round(f.per100.kcal!), 440)
  assert.equal(f.per100.sodium, 600)
})

test('scale and sum', () => {
  const n = sum([scale({ kcal: 200, protein: 10 }, 50), scale({ kcal: 100, fat: 5 }, 200)])
  assert.deepEqual(n, { kcal: 300, protein: 5, fat: 10 })
  assert.equal(withEnergy({ protein: 10, carbs: 10, fat: 10 }).kcal, 170)
})

test('targets', () => {
  assert.deepEqual(defaultMacros(2500, 80), { protein: 128, fat: 83, carbs: 310 })
  const f = dailyReference('female', 30, 2000)
  assert.equal(f.iron, 18)
  assert.equal(f.fiber, 28)
  assert.equal(dailyReference('female', 55, 2000).iron, 8)
})

test('USDA full record portions become servings', () => {
  const f = normalizeFdc({ fdcId: 9, description: 'Bananas, raw', foodPortions: [
    { amount: 1, modifier: 'medium (7" to 7-7/8" long)', gramWeight: 118, measureUnit: { name: 'undetermined' } },
    { amount: 1, portionDescription: '1 cup, sliced', gramWeight: 150, measureUnit: { name: 'cup' } },
  ] })
  assert.deepEqual(f.servings.map((s) => s.label), ['1 medium (7" to 7-7/8" long) (118 g)', '1 cup, sliced (150 g)'])
})

import { barcodeVariants, upcEtoA } from '../api/food.ts'
test('barcode variants cover UPC-A, EAN-13, GTIN-14 and UPC-E', () => {
  assert.deepEqual(barcodeVariants('011110503688'), ['011110503688', '0011110503688', '00011110503688'])
  assert.ok(barcodeVariants('0011110503688').includes('011110503688'))
  assert.equal(upcEtoA('04252614'), '042100005264')
  assert.ok(barcodeVariants('04252614').includes('042100005264'))
})
