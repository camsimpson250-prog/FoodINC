import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gramsFor, parseRecipe, resolveAll, resolveLine, score, STAPLES, stapleFor, type Lookup } from './ingredients.ts'
import type { Food } from './types.ts'

const food = (id: string, name: string, kcal: number, servings: [string, number][] = [], extra: Partial<Food> = {}): Food =>
  ({ id, name, source: 'usda', per100: { kcal }, servings: servings.map(([label, g]) => ({ label, g })), ...extra })
const brief = (t: string) => parseRecipe(t).lines.map((l) => [l.name, l.qty, l.unit])
const near = (a: number | undefined, b: number, tol = 1) => assert.ok(a != null && Math.abs(a - b) <= tol, `${a} vs ${b}`)

test('reads a pasted recipe: title, servings, bullets, section headers, and stops at directions', () => {
  const r = parseRecipe('Weeknight Chili\nServes 6\n\nIngredients:\n- 2 lb ground beef (93/7)\n• 1 (15 oz) can black beans, drained and rinsed\nFor the topping:\n1 cup shredded cheddar cheese\nInstructions\n1. Brown 2 lb beef')
  assert.equal(r.name, 'Weeknight Chili')
  assert.equal(r.servings, 6)
  assert.deepEqual(r.lines.map((l) => l.name), ['ground beef 93%', 'black beans', 'cheddar cheese'])
  near(r.lines[1].packG, 425)
  assert.equal(r.lines[1].drained, true)
  assert.equal(r.lines[2].prep, 'shredded')
})

test('reads amounts: fractions, ranges, mixed units, spoken numbers, trailing amounts', () => {
  assert.deepEqual(brief('1 1/2 cups milk\n½ tsp salt\n2-4 tbsp chili powder\nGround turkey - 2 lb\na pinch of cayenne\n200g spaghetti\n2 eggs'), [
    ['milk', 1.5, 'cup'], ['salt', 0.5, 'tsp'], ['chili powder', 3, 'tbsp'], ['ground turkey', 2, 'lb'], ['cayenne', 1, 'pinch'], ['spaghetti', 200, 'g'], ['eggs', 2, null]])
  near(parseRecipe('1 cup plus 2 tbsp flour').lines[0].qty!, 1.125, 0.001)
  assert.deepEqual(brief('half a pound of bacon\na dozen eggs\n2 and a half cups rice'), [['bacon', 0.5, 'lb'], ['eggs', 12, null], ['rice', 2.5, 'cup']])
})

test('splits one line with commas, and dictation without any', () => {
  assert.deepEqual(brief('2 lb ground beef, 1 can black beans, 1 onion, chopped, salt'), [['ground beef', 2, 'lb'], ['black beans', 1, 'can'], ['onion', 1, null], ['salt', null, null]])
  assert.deepEqual(brief('two pounds ground beef one can of black beans a large onion three cloves of garlic and half a cup of sour cream'),
    [['ground beef', 2, 'lb'], ['black beans', 1, 'can'], ['onion', 1, null], ['garlic', 3, 'clove'], ['sour cream', 0.5, 'cup']])
  assert.deepEqual(brief('1 lb boneless, skinless chicken breasts, cut into 1 inch cubes'), [['boneless skinless chicken breasts', 1, 'lb']])
})

test('grams: weights, cans, cups, counts, and what was assumed', () => {
  const g = (t: string, f: Food) => gramsFor(parseRecipe(t).lines[0], f)
  near(g('2 lb ground beef', food('b', 'Beef', 254))?.g, 907)
  near(g('2 14.5-oz cans diced tomatoes', food('t', 'Tomatoes, canned', 18))?.g, 822)
  near(g('1 (15 oz) can black beans, drained', food('k', 'Beans, black, canned, drained and rinsed', 118))?.g, 255)
  near(g('1 cup shredded cheddar cheese', food('c', 'Cheese, cheddar', 403, [['1 cup, melted (244 g)', 244], ['1 cup, shredded (113 g)', 113]]))?.g, 113)
  near(g('1 cup cheddar cheese', food('c', 'Cheese, cheddar', 403, [['1 cup, melted (244 g)', 244]]))?.g, 113)
  near(g('1 large onion', food('o', 'Onions, raw', 40))?.g, 150)
  near(g('3 cloves garlic', food('g', 'Garlic, raw', 149))?.g, 9)
  near(g('1 cup beef broth', food('x', 'Soup, beef broth', 7))?.g, 240)
  assert.match(g('1 can hominy', food('h', 'Hominy, canned', 72))!.guess!, /Assumed/)
  assert.equal(g('salt to taste', food('s', 'Salt', 0)), null)
  // A custom food may have no real weight, so a cup of it can't be worked out.
  assert.ok(g('1 cup protein mix', food('m', 'Protein mix', 120, [['1 scoop', 100]], { source: 'custom' }))!.guess)
})

test('scoring prefers the plain food over dishes, powders and brands', () => {
  const l = { name: 'yellow onion', unit: null }
  const best = (name: string, unit: 'can' | null, list: Food[]) => list.map((f) => [score({ name, unit }, f), f.name] as const).sort((a, b) => b[0] - a[0])[0][1]
  assert.ok(score(l, food('1', 'Onions, yellow, raw', 38)) > score(l, food('2', 'Onions, yellow, sauteed', 123)))
  assert.equal(best('kidney beans', 'can', [food('1', 'Beans, kidney, red, mature seeds, raw', 337), food('2', 'Beans, kidney, all types, mature seeds, canned', 84), food('3', 'Beans, liquid from stewed kidney beans', 47)]), 'Beans, kidney, all types, mature seeds, canned')
  assert.equal(best('ground beef 93%', null, [food('1', 'Beef, ground, 80% lean meat / 20% fat, raw', 254), food('2', 'Beef, ground, 93% lean meat / 7% fat, raw', 152), food('3', 'ON THE BORDER, soft taco with ground beef', 229)]), 'Beef, ground, 93% lean meat / 7% fat, raw')
})

test('staples: everyday names hit the right rule and specific names are left alone', () => {
  const id = (n: string) => stapleFor(n)?.id
  assert.equal(id('ground beef'), 'usda:174036')
  assert.equal(id('ground beef 93%'), undefined)
  assert.equal(id('boneless skinless chicken breasts'), 'usda:171077')
  assert.equal(id('chicken broth'), 'usda:174536')
  assert.equal(id('ground chicken'), undefined)
  for (const n of ['almond milk', 'chicken sausage', 'chicken noodle soup', 'onion powder mix', 'garlic bread', 'rice vinegar noodles soup', 'chicken wings']) assert.equal(id(n), undefined, n)
  assert.ok(STAPLES.every((s) => !s.id || /^usda:\d+$/.test(s.id)))
})

test('resolving: uses the pinned food, remembers a correction, and reports what it could not do', async () => {
  const calls: string[] = []
  const look: Lookup = {
    search: async (q) => { calls.push(q); if (q === 'dragonfruit') throw new Error('down'); return q === 'leeks' ? [food('usda:9', 'Leeks, raw', 61)] : [] },
    details: async (id) => { calls.push(id); return [food(id, id === 'usda:174036' ? 'Beef, ground, 80% lean' : 'Leeks, raw', 254, id === 'usda:9' ? [['1 medium (89 g)', 89]] : [])] },
  }
  const lines = parseRecipe('2 lb ground beef\n2 leeks\nsalt to taste\n1 cup xyzzy\n1 dragonfruit').lines
  const r = await resolveAll(lines, look, [], [])
  assert.ok(r[0].ok && r[0].item.check?.includes('80%'))
  assert.ok(r[1].ok && r[1].item.g === 178)
  assert.deepEqual(r.slice(2).map((x) => !x.ok && x.why), ['amount', 'food', 'offline'])
  const mine = food('usda:77', 'Beef, grass-fed, ground, raw', 198)
  calls.length = 0
  const again = await resolveLine(lines[0], look, [{ id: 'm', name: 'Chili', updated: 1, servings: 4, items: [{ food: mine, g: 907, amount: '2 lb', q: 'ground beef' }] }], [])
  assert.ok(again.ok && again.item.food.id === 'usda:77')
  assert.equal(calls.length, 0)
})
