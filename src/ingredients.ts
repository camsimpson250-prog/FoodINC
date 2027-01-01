// Turns a pasted or dictated ingredient list into foods with gram amounts. Rules only, no AI.
import { parseQty } from './logic'
import type { Food, SavedMeal } from './types'

export interface Line {
  raw: string
  name: string // what to search for, e.g. "ground beef 93%"
  qty: number | null // null: no amount given ("salt to taste")
  unit: Unit | null // null: a count ("2 onions")
  size?: 'small' | 'medium' | 'large'
  packG?: number // "1 (15 oz) can": grams in each can
  drained?: boolean
  prep?: string // chopped, shredded…: picks the right cup weight
  amount: string // shown in the app
}
export interface ParsedRecipe { name?: string; servings?: number; lines: Line[] }

/* ---------- units ---------- */
const WEIGHT = { g: 1, kg: 1000, mg: 0.001, oz: 28.349523125, lb: 453.59237 } as const
const VOLUME = { ml: 1, l: 1000, tsp: 4.92892, tbsp: 14.78676, floz: 29.57353, cup: 236.588, pint: 473.176, quart: 946.353, gallon: 3785.41 } as const
const PIECE = ['can', 'jar', 'package', 'bag', 'box', 'bottle', 'clove', 'stick', 'slice', 'stalk', 'head', 'bunch', 'ear', 'fillet', 'pinch', 'dash', 'handful', 'scoop', 'sprig', 'leaf', 'packet', 'cube', 'serving', 'strip', 'link', 'drizzle'] as const
export type Unit = keyof typeof WEIGHT | keyof typeof VOLUME | (typeof PIECE)[number]
const isWeight = (u: Unit | null): u is keyof typeof WEIGHT => u != null && u in WEIGHT
const isVolume = (u: Unit | null): u is keyof typeof VOLUME => u != null && u in VOLUME

const UNIT_WORDS: Record<string, Unit> = {
  g: 'g', gr: 'g', gram: 'g', grams: 'g', kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg', mg: 'mg',
  oz: 'oz', ozs: 'oz', ounce: 'oz', ounces: 'oz', lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
  ml: 'ml', milliliter: 'ml', milliliters: 'ml', l: 'l', liter: 'l', liters: 'l', litre: 'l', litres: 'l',
  tsp: 'tsp', tsps: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp', tbsp: 'tbsp', tbsps: 'tbsp', tbs: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp',
  cup: 'cup', cups: 'cup', c: 'cup', pint: 'pint', pints: 'pint', pt: 'pint', quart: 'quart', quarts: 'quart', qt: 'quart', gallon: 'gallon', gallons: 'gallon',
  tin: 'can', tins: 'can', pkg: 'package', pkgs: 'package', pack: 'package', packs: 'package', leaves: 'leaf', stalks: 'stalk', rib: 'stalk', ribs: 'stalk', pinches: 'pinch', dashes: 'dash', bunches: 'bunch', boxes: 'box', filet: 'fillet', filets: 'fillet',
}
for (const p of PIECE) { UNIT_WORDS[p] ??= p; UNIT_WORDS[`${p}s`] ??= p }

const NUM = String.raw`(?:\d+\s+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?\s*[¼½¾⅓⅔⅕⅛⅙⅐]?|\.\d+|[¼½¾⅓⅔⅕⅛⅙⅐])`
const SPOKEN: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12' }
const UNITS_RE = Object.keys(UNIT_WORDS).filter((w) => w.length > 1).join('|')

/** "two pounds", "half a cup", "a can", "2 and a half cups" -> digits. */
function spokenNumbers(s: string): string {
  return s
    .replace(new RegExp(`\\b(${Object.keys(SPOKEN).join('|')})\\b(?!-)`, 'gi'), (w) => SPOKEN[w.toLowerCase()])
    .replace(/\b(\d+) and (?:a|1) half\b/gi, '$1.5')
    .replace(/\bhalf (?:a |an |of an? )?dozen\b/gi, '6').replace(/\b(?:a |1 )?dozen\b/gi, '12')
    .replace(new RegExp(`\\b(?:a |an |1 )?half (?:a |an |of an? )?(?=\\w)(?!and\\b)`, 'gi'), '1/2 ')
    .replace(new RegExp(`\\b(?:a |1 )?quarter (?=(?:${UNITS_RE})\\b)`, 'gi'), '1/4 ')
    .replace(new RegExp(`\\b(\\d+) (${UNITS_RE}) and 1/2 `, 'gi'), '$1.5 $2 ')
    .replace(new RegExp(`\\b(?:an?|another) (?=(?:(?:${UNITS_RE})|large|medium|small|\\d)\\b)`, 'gi'), '1 ')
    .replace(/^(?:an?) (?=\w)/i, '1 ')
}

/* ---------- words ---------- */
const PREP = new Set('chopped diced minced sliced shredded grated crushed cubed peeled drained rinsed thawed melted softened divided packed heaping level finely roughly coarsely thinly freshly fresh cut trimmed seeded cored halved quartered crumbled beaten sifted toasted washed cleaned deveined optional organic about approximately approx of the some extra more plus room temperature cold warm hot ripe uncooked pieces chunks bite-sized bite sized into for serving garnish topping taste needed as desired to your favorite choice good quality store-bought homemade leftover undrained with liquid and a few any kind'.split(' '))
const ADJ = new Set('boneless skinless bone-in skin-on lean extra-lean large medium small dry dried raw cooked frozen canned low-sodium reduced-fat low-fat fat-free nonfat unsalted salted plain whole'.split(' '))
const CUP_PREP = /\b(chopped|diced|sliced|shredded|grated|cubed|crumbled)\b/i

const words = (s: string) => s.toLowerCase().split(/\s+/).filter(Boolean)
const isPrepOnly = (s: string) => words(s.replace(/[^\w\s-]/g, ' ')).every((w) => PREP.has(w) || ADJ.has(w) || /^\d|inch/.test(w))

/* ---------- parsing ---------- */
function parseLine(raw: string): Line | null {
  let s = spokenNumbers(raw.replace(/[–—]/g, '-').replace(/⁄/g, '/').trim())
  // Fat ratios: "93/7 ground beef", "93% lean".
  let pct = ''
  s = s.replace(/\b(\d{2})\s*\/\s*(\d{1,2})\b/, (m, a, b) => { if (Number(a) + Number(b) !== 100) return m; pct = `${a}%`; return ' ' })
    .replace(/\b(\d{1,2})\s*(?:%|percent)/i, (_, a) => { pct = `${a}%`; return ' ' }).replace(/\s+/g, ' ').trim()
  const unitAt = (t: string) => { const m = t.match(/^\s*([a-z]+)\b\.?/i); if (/^\s*(?:fl\.?|fluid) (?:oz|ounces?)\b/i.test(t)) return { u: 'floz' as Unit, len: t.match(/^\s*(?:fl\.?|fluid) (?:oz|ounces?)\b\.?/i)![0].length }
    if (!m) return null
    const u = m[1] === 'T' ? 'tbsp' : m[1] === 't' ? 'tsp' : UNIT_WORDS[m[1].toLowerCase()]
    return u ? { u: u as Unit, len: m[0].length } : null }

  let qty: number | null = null, unit: Unit | null = null, packG: number | undefined, size: Line['size'], amount = ''
  const m = s.match(new RegExp(`^(${NUM})(?:\\s*(?:-|to|or)\\s*(${NUM}))?`, 'i'))
  if (m) {
    const a = parseQty(m[1]), b = m[2] ? parseQty(m[2]) : NaN
    qty = Number.isFinite(b) && b > a ? (a + b) / 2 : a // a range counts as its middle
    if (!Number.isFinite(qty) || !(qty > 0)) qty = null
    s = s.slice(m[0].length)
    // Pack size: "(15 oz) can", "15-oz can", "x 400 g tins"
    const pack = s.match(new RegExp(`^\\s*(?:x\\s*)?\\(?\\s*(${NUM})\\s*-?\\s*(${UNITS_RE}|g|l)\\b\\.?\\s*\\)?`, 'i'))
    if (pack) {
      const u = UNIT_WORDS[pack[2].toLowerCase()], v = parseQty(pack[1])
      if (isWeight(u)) packG = v * WEIGHT[u]
      else if (isVolume(u)) packG = v * VOLUME[u]
      if (packG) s = s.slice(pack[0].length)
    }
    const sz = () => { const z = s.match(/^[\s-]*(extra[- ]large|large|medium|small|big)\b/i); if (z) { size = /large|big/i.test(z[1]) ? 'large' : (z[1].toLowerCase() as Line['size']); s = s.slice(z[0].length) } }
    sz()
    const u = unitAt(s.replace(/^-/, ' '))
    if (u) { unit = u.u; s = s.slice(u.len) }
    sz()
    // "1 can (15 oz) beans", "1 cup plus 2 tbsp flour"
    const after = s.match(new RegExp(`^\\s*\\(?\\s*(${NUM})\\s*-?\\s*(${UNITS_RE}|g)\\b\\.?\\s*(?:each)?\\s*\\)?`, 'i'))
    if (after && !packG && unit && !isWeight(unit) && !isVolume(unit)) {
      const w = UNIT_WORDS[after[2].toLowerCase()]
      if (isWeight(w)) { packG = parseQty(after[1]) * WEIGHT[w]; s = s.slice(after[0].length) }
    }
    const plus = s.match(new RegExp(`^\\s*(?:plus|\\+|and)\\s*(${NUM})\\s*(${UNITS_RE})\\b`, 'i'))
    if (plus && qty != null) {
      const w = UNIT_WORDS[plus[2].toLowerCase()], v = parseQty(plus[1])
      if (isVolume(unit) && isVolume(w)) { qty += (v * VOLUME[w]) / VOLUME[unit]; s = s.slice(plus[0].length) }
      else if (isWeight(unit) && isWeight(w)) { qty += (v * WEIGHT[w]) / WEIGHT[unit]; s = s.slice(plus[0].length) }
    }
    if (qty != null) amount = [showQty(qty), size, packG ? `(${Math.round(packG)} g)` : '', plural(unit, qty)].filter(Boolean).join(' ') || ''
  } else {
    const u = /^(?:a )?(pinch|dash|handful|drizzle)\b/i.exec(s)
    if (u) { qty = 1; unit = u[1].toLowerCase() as Unit; s = s.slice(u[0].length); amount = `1 ${unit}` }
  }
  const drained = /\bdrained\b/i.test(raw) && !/\bundrained\b/i.test(raw)
  const prep = raw.match(CUP_PREP)?.[1].toLowerCase()
  // Trailing amount: "ground beef - 2 lb", "Ground beef 2 lb"
  if (qty == null) {
    const t = s.match(new RegExp(`^(.*?[a-z)])[\\s:,-]+(${NUM})\\s*(${UNITS_RE}|g|l)\\b\\.?\\s*$`, 'i')) ?? s.match(new RegExp(`^(.*?[a-z)])\\s*(?:[x×:]|\\s-)\\s*(${NUM})()\\s*$`, 'i'))
    if (t) { const q = parseQty(t[2]); if (q > 0) { qty = q; unit = t[3] ? UNIT_WORDS[t[3].toLowerCase()] : null; s = t[1]; amount = [showQty(q), plural(unit, q)].filter(Boolean).join(' ') } }
  }
  s = s.replace(/\([^)]*\)?/g, ' ').replace(/[*•"“”]/g, ' ')
  // Keep text up to the first comma that follows a real noun ("boneless, skinless chicken breast, cubed").
  const keep: string[] = []
  for (const part of s.split(/[,;]|\s-\s/)) { keep.push(part); if (!isPrepOnly(part)) break }
  const name = words(keep.join(' ').replace(/\s+(?:or|such as|like|plus)\s.*$/i, '').replace(/\bto taste\b|\bas needed\b|\bcut (?:in|into)\b.*$|\bfor (?:serving|garnish|topping|frying|the)\b.*$/gi, ' ').replace(/[^\p{L}\d\s%'&-]/gu, ' '))
    .filter((w) => !PREP.has(w) && !/^\d+$|^-+$/.test(w)).join(' ')
  if (!/[a-z]{2}/i.test(name)) return null
  return { raw: raw.trim(), name: pct ? `${name} ${pct}` : name, qty, unit, ...(size && { size }), ...(packG && { packG }), ...(drained && { drained }), ...(prep && { prep }), amount: amount || 'no amount' }
}

const plural = (u: Unit | null, q: number) => (u === 'floz' ? 'fl oz' : u && q > 1 && !isWeight(u) && !['ml', 'l', 'tsp', 'tbsp'].includes(u) ? (u === 'leaf' ? 'leaves' : /(ch|sh|x)$/.test(u) ? `${u}es` : `${u}s`) : u)
const showQty = (q: number) => {
  for (const [v, t] of [[1 / 4, '¼'], [1 / 3, '⅓'], [1 / 2, '½'], [2 / 3, '⅔'], [3 / 4, '¾']] as const) {
    const w = Math.floor(q + 1e-6)
    if (Math.abs(q - w - v) < 0.006) return `${w || ''}${t}`
  }
  return String(+q.toFixed(2))
}

const STOP = /^(?:directions|instructions|method|steps|preparation|how to make(?: it)?|nutrition(?: facts| info(?:rmation)?)?|notes?)\b\s*:?\s*$/i
const HEADER = /^(?:ingredients?)\b\s*(?:list)?\s*:?\s*$/i

export function parseRecipe(text: string): ParsedRecipe {
  const out: ParsedRecipe = { lines: [] }
  let rows = text.replace(/\r/g, '').replace(/\u00a0/g, ' ').split('\n').map((r) => r.replace(/^[\s\-–—*•·▢□☐◦▪✓✔]+|^\s*\[[ x]?\]\s*/gi, '').replace(/^\d+[.)]\s+(?=\S)/, '').trim()).filter(Boolean)
  const start = rows.findIndex((r) => HEADER.test(r))
  const before = start > 0 ? rows.slice(0, start) : []
  const servingsIn = (r: string) => {
    const m = spokenNumbers(r).match(/^(?:serves|servings?|yields?|makes)\b\D{0,12}(\d+)(?:\s*(?:-|to)\s*\d+)?\s*(?:servings?|people|portions?|bowls?)?\.?$/i) ?? spokenNumbers(r).match(/^(\d+)\s+(?:servings|portions)$/i)
    return m ? Number(m[1]) : undefined
  }
  for (const r of before) { const n = servingsIn(r); if (n) out.servings ??= n; else if (!out.name && r.length < 70) out.name = r }
  if (start >= 0) rows = rows.slice(start + 1)
  const single = rows.length === 1
  for (const row of rows) {
    if (STOP.test(row)) break
    const n = servingsIn(row)
    if (n) { out.servings ??= n; continue }
    if (/:\s*$/.test(row) || HEADER.test(row)) continue // "For the sauce:"
    for (const part of split(row.replace(/^ingredients?\s*:\s*/i, ''), single)) { const l = parseLine(part); if (l) out.lines.push(l) }
  }
  return out
}

/** One line can hold several ingredients: "2 lb beef, 1 can beans and 1 onion", or dictation with no commas at all. */
function split(row: string, single: boolean): string[] {
  // Commas inside parentheses never separate ingredients.
  const s = spokenNumbers(row.replace(/\([^)]*\)/g, (p) => p.replace(/,/g, ' ')))
  const next = `(?=${NUM}\\s*(?!-?\\s*(?:inch|%|percent|minutes?|degrees))\\(?[a-z\\d])`
  let parts = s.split(new RegExp(`\\s*[,;]\\s*(?:and\\s+)?${next}|\\s+and\\s+${next}|[;]\\s*`, 'i'))
  if (single) {
    parts = parts.flatMap((p) => {
      const out: string[] = []
      for (const seg of p.split(/,\s*(?:and\s+)?/)) { if (out.length && (isPrepOnly(seg) || isPrepOnly(words(out[out.length - 1]).filter((w) => !UNIT_WORDS[w]).join(' ')) || /^(?:cut|or|such)\b/i.test(seg))) out[out.length - 1] += `, ${seg}`; else out.push(seg) }
      return out
    })
    // Dictation: a new number after a food name starts the next ingredient.
    parts = parts.flatMap((p) => {
      const out: string[] = []
      let cur = ''
      for (const w of p.split(/\s+/)) {
        const named = words(cur.replace(/\([^)]*\)?/g, ' ')).some((x) => /^[a-z]{2}/.test(x) && !UNIT_WORDS[x] && !PREP.has(x) && !ADJ.has(x))
        if (named && /^[\d¼½¾⅓⅔]/.test(w) && !/%|inch|^\d{2}\/\d{1,2}$/.test(w) && !/\($|\b(?:into|to|or)$/.test(cur)) { out.push(cur.replace(/\s+and$/i, '')); cur = w } else cur = cur ? `${cur} ${w}` : w
      }
      return [...out, cur]
    })
  }
  return parts.map((p) => p.trim()).filter(Boolean)
}

/* ---------- matching ---------- */
const stem = (w: string) => (w.length > 3 ? w.replace(/ies$/, 'y').replace(/(tomato|potato)es$/, '$1').replace(/(ch|sh|x|ss)es$/, '$1').replace(/([^s])s$/, '$1') : w)
const toks = (s: string) => [...new Set(s.toLowerCase().replace(/boneless,? skinless|skinless,? boneless/g, 'boneless skinless').split(/[^\p{L}\d%]+/u).filter((w) => w && !['and', 'with', 'of', 'the', 'in', 'or', 'for', 'a'].includes(w)).map(stem))]
// Words that don't change what the food is, so they aren't held against a match.
const NEUTRAL = new Set(['raw', 'fresh', 'mature', 'seed', 'all', 'type', 'commercial', 'grade', 'a', 'large', 'enriched', 'whole', 'table', 'spice', 'regular', 'variety', 'nfs', 'includ', 'food', 'usda', 'distribution', 'program', 's', 'lean', 'meat', 'only', 'fat', 'plain', 'year', 'round', 'average', 'broiler', 'fryer', 'long', 'grain', 'salad', 'cooking', 'red', 'ripe', 'added', 'sodium', 'fluid', 'cultured'])
const JUNK = /babyfood|infant|restaurant|fast foods?|snacks?|candies|industrial|imitation|substitute|dehydrated|lunchmeat|mix\b|frozen meal|dessert|by-product|0% moisture/i
const BRANDED_CAPS = /^[A-Z][A-Z'& ]{4,}[,A-Z]/

/** How well a database food fits an ingredient. Higher is better; under 0.5 is a poor match. */
export function score(line: Pick<Line, 'name' | 'unit' | 'drained'>, f: Food): number {
  if (f.per100.kcal == null) return -1
  const q = toks(line.name), n = toks(f.name)
  const hit = q.filter((t) => n.includes(t)).length / (q.length || 1)
  const head = toks(f.name.split(',')[0])
  const extra = n.filter((t) => !q.includes(t) && !NEUTRAL.has(t)).length
  let s = hit - Math.min(0.5, extra * 0.07)
  if (head.every((t) => q.includes(t) || t === 'spice')) s += 0.15 // the food itself, not a dish that contains it
  else if (!head.some((t) => q.includes(t))) s -= 0.3
  if (JUNK.test(f.name) || BRANDED_CAPS.test(f.name)) s -= 0.4
  const cooked = /\b(cooked|roasted|boiled|fried|braised|broiled|sauteed|stewed|baked|toasted)\b/i.test(f.name) && !/uncooked/i.test(f.name)
  const wantCooked = /\b(cooked|roasted|boiled|fried|leftover|rotisserie)\b/i.test(line.name)
  if (cooked !== wantCooked) s -= 0.15
  const canned = /\bcanned\b/i.test(f.name)
  const wantCan = line.unit === 'can' || /canned/.test(line.name)
  s += canned === wantCan ? (canned ? 0.2 : 0) : wantCan ? -0.1 : -0.2
  if (/\b(dried|powder|flour|juice|sprouted|skin only)\b/i.test(f.name) && !/\b(dried|powder|flour|juice)\b/i.test(line.name)) s -= 0.3
  if (/without salt|no salt|low sodium|unsalted/i.test(f.name)) s -= 0.03
  if (f.brand) s -= 0.25
  return s
}

interface Staple {
  re: RegExp
  id?: string // USDA entry to use instead of searching
  each?: number; small?: number; large?: number // grams for one
  cup?: number
  can?: number // usable grams in a typical can, or in a package/jar/box/bag when that's how it's sold
  drainedId?: string // entry for "drained" cans, about 60% of the can's weight
  net?: number // the entry is drained weight: this share of the printed can size
  units?: Partial<Record<Unit, number>>
  note?: string // shown so the person can correct an assumption
}
const U = (n: number) => `usda:${n}`
/**
 * Everyday ingredients where a plain search picks an odd entry ("milk" finds sheep milk) or where
 * a count needs a typical weight. Ids were checked against FoodData Central. First match wins.
 */
export const STAPLES: Staple[] = [
  { re: /^(?!.*%)(?:(?:extra[- ])?lean )?(?:ground|minced) beef$|^hamburger(?: meat)?$|^(?:beef )?mince$/, id: U(174036), note: 'Assumed 80% lean' },
  { re: /^(?!.*(ground|rotisserie|cooked|broth|stock|thigh|sausage|wing|drum)).*chicken(?: breasts?)?(?: halves| tenders?| tenderloins?)?$/, id: U(171077), each: 200, small: 150, large: 260, note: 'Assumed boneless, skinless breast' },
  { re: /^(?!.*(ground|rotisserie|cooked)).*chicken thighs?$/, id: U(2646171), each: 110, note: 'Assumed boneless, skinless' },
  { re: /rotisserie chicken|cooked chicken|shredded chicken/, id: U(171477), cup: 140, each: 600 },
  { re: /^(?!.*turkey).*bacon$/, id: U(168277), units: { slice: 28, strip: 28 } },
  { re: /^(?!.*(turkey|chicken)).*italian sausages?$/, id: U(171631), each: 112, units: { link: 112 } },
  { re: /^(?!.*cooked).*shrimps?$/, id: U(175179), each: 12 },
  { re: /^(?!.*(smoked|canned|cooked)).*salmon(?: fillets?)?$/, id: U(175167), each: 170, units: { fillet: 170 } },
  { re: /tuna$/, id: U(334194), can: 113, net: 0.8 },
  { re: /black beans?$/, id: U(175238), drainedId: U(2644285), can: 425 },
  { re: /kidney beans?$|^chili beans$/, id: U(173741), drainedId: U(174285), can: 425 },
  { re: /pinto beans?$/, id: U(174286), net: 0.6, can: 255 },
  { re: /chickpeas?$|garbanzo(?: beans?)?$/, id: U(175206), drainedId: U(173800), can: 425 },
  { re: /(?:white|cannellini|great northern|navy) beans?$/, id: U(175204), can: 425 },
  { re: /^(?:canned )?(?:sweet |yellow |whole kernel )*corn(?: kernels)?$/, id: U(169214), net: 0.65, can: 276, cup: 165, units: { ear: 100 } },
  { re: /frozen (?:sweet |yellow )*corn|corn.*frozen/, id: U(169214), cup: 165, can: 340 },
  { re: /coconut milk$/, id: U(170173), can: 400, cup: 226 },
  { re: /crushed tomatoes$/, id: U(170501), can: 794, cup: 245 },
  { re: /tomato paste$/, id: U(2685580), can: 170, cup: 262 },
  { re: /tomato sauce$/, can: 425, cup: 245 },
  { re: /(?:marinara|spaghetti|pasta) sauce$|^marinara$/, id: U(171192), can: 680, cup: 257 },
  { re: /^(?:red |brown |green |dry )*lentils?$/, id: U(172420), cup: 192, can: 454 },
  { re: /(?:green onions?|scallions?|spring onions?)$/, id: U(170005), each: 15, cup: 100, units: { bunch: 100, stalk: 15 } },
  { re: /^(?:yellow |white |sweet |brown )?onions?$/, id: U(170000), each: 110, small: 70, large: 150, cup: 160 },
  { re: /^(?!.*(powder|green|soup|ring)).*onions?$/, each: 110, small: 70, large: 150, cup: 160 },
  { re: /^(?!.*(powder|salt|bread)).*garlic(?: cloves?)?$/, id: U(169230), each: 3, cup: 136, units: { clove: 3, head: 40 } },
  { re: /^shallots?$/, each: 25, cup: 160 },
  { re: /^(?!.*(black|white|cayenne|jala|flake|powder)).*(?:bell |red |green |yellow |orange )peppers?$/, each: 119, small: 74, large: 164, cup: 149 },
  { re: /jalape(?:n|ñ)os?(?: peppers?)?$/, id: U(168576), each: 14, cup: 90 },
  { re: /^(?!.*(juice|cake)).*carrots?$/, each: 61, small: 50, large: 72, cup: 128 },
  { re: /^celery$/, each: 40, cup: 101, units: { stalk: 40, bunch: 400 } },
  { re: /sweet potato(?:es)?$|^yams?$/, id: U(168482), each: 130, large: 180, cup: 133 },
  { re: /^(?:russet |red |yukon gold |gold |baby |white |yellow )*potato(?:es)?$/, id: U(170026), each: 213, small: 170, large: 369, cup: 150 },
  { re: /^(?:cherry|grape) tomato(?:es)?$/, id: U(321360), each: 12, cup: 149 },
  { re: /^(?:roma |plum |beefsteak |vine )*tomato(?:es)?$/, id: U(170457), each: 123, small: 91, large: 182, cup: 180 },
  { re: /broccoli(?: florets)?$/, id: U(170379), each: 400, cup: 91, units: { head: 400 } },
  { re: /^cauliflower(?: florets)?$/, each: 575, cup: 107, units: { head: 575 } },
  { re: /^(?:baby )?spinach$/, id: U(168462), cup: 30, can: 283, units: { handful: 30, bunch: 340 } },
  { re: /zucchinis?$/, id: U(169291), each: 196, small: 118, large: 323, cup: 124 },
  { re: /^(?:white |button |cremini |baby bella )*mushrooms?$/, id: U(169251), each: 18, cup: 70, can: 227 },
  { re: /^(?:green )?cabbage$/, each: 900, cup: 89, units: { head: 900 } },
  { re: /(?:romaine|lettuce)$/, id: U(169247), each: 400, cup: 47, units: { head: 400, leaf: 10 } },
  { re: /cucumbers?$/, id: U(168409), each: 300, cup: 104 },
  { re: /^(?:frozen |green )*peas$/, id: U(170016), cup: 134, can: 340 },
  { re: /^ginger(?: root)?$/, cup: 96, each: 30 },
  { re: /(?:cilantro|coriander)(?: leaves)?$/, id: U(169997), cup: 16, units: { bunch: 80, handful: 8, sprig: 2 } },
  { re: /^avocados?$/, each: 150, cup: 150 },
  { re: /^(?:lemon|lime)s?$/, each: 65 },
  { re: /^(?:cooked|steamed|leftover) (?:white |jasmine |basmati )*rice$/, id: U(168878), cup: 158 },
  { re: /^(?:cooked) brown rice$/, id: U(169704), cup: 202 },
  { re: /^(?:white |jasmine |basmati |long-grain )*rice$/, id: U(168877), cup: 185, can: 907, note: 'Counted as dry rice' },
  { re: /^brown rice$/, id: U(169703), cup: 185, note: 'Counted as dry rice' },
  { re: /^(?!.*(cooked|whole|egg|sauce)).*(?:spaghetti|pasta|penne|rotini|macaroni|elbows?|linguine|fettuccine|rigatoni|farfalle|noodles)(?: noodles| pasta)?$/, id: U(169736), cup: 100, can: 454, note: 'Counted as dry pasta' },
  { re: /^(?:rolled |old[- ]fashioned |quick )*(?:oats|oatmeal)$/, id: U(173904), cup: 81 },
  { re: /^(?:all[- ]purpose |white |plain )*flour$/, id: U(168894), cup: 125 },
  { re: /^whole milk$|^vitamin d milk$/, id: U(171265), cup: 244 },
  { re: /^(?:skim|nonfat|fat[- ]free) milk$/, id: U(171269), cup: 245 },
  { re: /^(?:2% |reduced[- ]fat )?milk(?: 2%)?$/, id: U(171267), cup: 244, note: 'Assumed 2% milk' },
  { re: /^(?:unsalted |salted )?butter$/, id: U(173410), cup: 227, units: { stick: 113 } },
  { re: /mozzarella(?: cheese)?$/, id: U(170900), cup: 113, units: { stick: 28 } },
  { re: /cheddar(?: cheese)?$/, id: U(173414), cup: 113, units: { slice: 21 } },
  { re: /^(?:mexican |taco )?(?:blend |cheese blend)?cheese$|^mexican (?:blend|cheese).*$/, id: U(173414), cup: 113, units: { slice: 21 }, note: 'Counted as cheddar' },
  { re: /^parmesan(?: cheese)?$/, cup: 100 },
  { re: /cream cheese$/, id: U(173418), cup: 232, can: 227 },
  { re: /^sour cream$/, cup: 230 },
  { re: /^(?:plain |nonfat )*greek yogurt$/, id: U(330137), cup: 245, can: 170, note: 'Assumed plain nonfat' },
  { re: /^eggs?$/, id: U(171287), each: 50, small: 38, large: 50, cup: 243 },
  { re: /^egg whites?$/, id: U(172183), each: 33, cup: 243 },
  { re: /^egg yolks?$/, each: 17, cup: 243 },
  { re: /^(?:white |granulated |cane )*sugar$/, id: U(169655), cup: 200 },
  { re: /^brown sugar$/, cup: 220 }, { re: /^honey$/, cup: 339 }, { re: /^maple syrup$/, cup: 315 },
  { re: /(?:olive oil|evoo)$/, id: U(171413), cup: 216, units: { drizzle: 9 } },
  { re: /^(?:vegetable |canola |cooking |neutral |avocado |coconut |sesame )+oil$|^oil$/, id: U(172336), cup: 218, units: { drizzle: 9 } },
  { re: /mayo(?:nnaise)?$/, id: U(171009), cup: 220 },
  { re: /^(?!.*(balsamic|red wine)).*vinegar$/, id: U(173469), cup: 239 },
  { re: /(?:low[- ]sodium |reduced[- ]sodium )+(?:chicken|vegetable|beef|bone) (?:broth|stock)$/, id: U(172888), cup: 240, can: 411 },
  { re: /beef (?:bone )?(?:broth|stock)$/, id: U(171538), cup: 240, can: 411 },
  { re: /(?:broth|stock)$/, id: U(174536), cup: 240, can: 411 },
  { re: /^bouillon(?: cubes?)?$/, id: U(171563), each: 4, units: { cube: 4 } },
  { re: /low[- ]sodium soy sauce$/, id: U(172473), cup: 255 }, { re: /soy sauce$/, id: U(174277), cup: 255 },
  { re: /^(?:red )?salsa$/, id: U(174524), cup: 259, can: 454 },
  { re: /^(?:ketchup|catsup)$/, id: U(168556), cup: 240 },
  { re: /tofu$/, id: U(172475), can: 397, cup: 252 },
  { re: /^(?:flour|wheat) tortillas?$|^tortillas?$/, each: 49 }, { re: /^corn tortillas?$/, each: 26 },
  { re: /^bread$|bread slices?$/, each: 28, units: { slice: 28 } },
  { re: /^(?:hamburger |hot dog |burger )?buns?$/, each: 50 },
  { re: /^bananas?$/, each: 118 },
  // Seasonings: small amounts, so the weight per teaspoon matters most.
  { re: /salt$/, id: U(173468), cup: 292, units: { pinch: 0.4, dash: 0.4 } },
  { re: /^(?:(?:ground |black )*pepper|peppercorns?)$/, id: U(170931), cup: 110 },
  { re: /chili powder$/, id: U(171319), cup: 128 },
  { re: /^(?:taco|chili|fajita) seasoning(?: mix)?$/, id: U(171319), cup: 128, units: { packet: 28, package: 28 }, note: 'Counted as chili powder' },
  { re: /cumin$/, id: U(170923), cup: 100 }, { re: /paprika$/, id: U(171329), cup: 110 }, { re: /oregano$/, id: U(171328), cup: 48 },
  { re: /garlic powder$/, id: U(171325), cup: 149 }, { re: /onion powder$/, id: U(171327), cup: 115 }, { re: /cinnamon$/, id: U(171320), cup: 125 },
  { re: /cayenne(?: pepper)?$|red pepper flakes$|^chili flakes$/, id: U(170932), cup: 86 }, { re: /^(?:dried )?(?:basil|italian seasoning)$/, id: U(171317), cup: 34 },
  { re: /thyme$/, id: U(170938), cup: 48 }, { re: /baking powder$/, id: U(172803), cup: 221 }, { re: /baking soda$/, id: U(175040), cup: 221 },
]
export const stapleFor = (name: string) => STAPLES.find((s) => s.re.test(name.toLowerCase()))

/* ---------- amounts to grams ---------- */
const LIQUID = /\b(water|broth|stock|juice|milk|wine|beer|vinegar|sauce|cream|yogurt|kefir|soup|salsa|syrup|drink)\b/i
const SPICY = /\b(spices?|seasoning|dried|powder|ground|herb|flakes)\b/i

/** Grams for a labeled household portion on the food itself, e.g. "1 cup, chopped (160 g)". */
function labeled(f: Food, units: string, prefer?: string): number | null {
  const found = f.servings.map((s) => ({ s, m: s.label.match(new RegExp(`^(${NUM})?\\s*(?:${units})\\b`, 'i')) })).filter((x) => x.m)
  const pick = (prefer && found.find((x) => x.s.label.toLowerCase().includes(prefer.slice(0, 5)))) || found[0]
  if (!pick) return null
  const n = pick.m![1] ? parseQty(pick.m![1]) : 1
  return n > 0 ? pick.s.g / n : null
}

export interface Grams { g: number; guess?: string }

/** How many grams an ingredient line means for a given food. `guess` says what was assumed when it isn't certain. */
export function gramsFor(l: Line, f: Food): Grams | null {
  if (l.qty == null) return null
  const st = stapleFor(l.name)
  const { qty, unit } = l
  // Custom foods may have no real weight, so only servings make sense for them.
  if (f.source === 'custom' && !f.id.startsWith('lib:') && f.servings[0])
    return unit == null || unit === 'serving' || unit === 'scoop' ? { g: qty * f.servings[0].g } : { g: f.servings[0].g, guess: `Counted as ${f.servings[0].label}` }
  if (isWeight(unit)) return { g: qty * WEIGHT[unit] }
  const wantDrained = /drained/i.test(f.name)
  const share = wantDrained ? st?.net ?? (st?.drainedId ? 0.6 : 1) : 1
  if (l.packG) return { g: qty * l.packG * share }
  if (isVolume(unit)) {
    const ml = qty * VOLUME[unit]
    for (const [u, label] of [['cup', 'cups?'], ['tbsp', 'tbsps?|tablespoons?'], ['tsp', 'tsps?|teaspoons?'], ['floz', 'fl\\.? oz']] as const) {
      // A label that names how it's cut ("1 cup, shredded") is best; otherwise typical weights beat an odd first label ("1 cup, melted").
      const exact = l.prep && f.servings.some((s) => s.label.toLowerCase().includes(l.prep!.slice(0, 5)))
      const g = st?.cup && !(u === 'cup' && exact) ? null : labeled(f, label, l.prep)
      if (g) return { g: (ml / VOLUME[u]) * g }
    }
    if (st?.cup) return { g: (ml / VOLUME.cup) * st.cup }
    if (LIQUID.test(f.name) || LIQUID.test(l.name)) return { g: ml }
    if (SPICY.test(f.name)) return { g: ml * 0.5 }
    return { g: ml * 0.6, guess: `Guessed the weight of ${l.amount}` }
  }
  if (unit != null && st?.units?.[unit]) return { g: qty * st.units[unit]! }
  if (unit === 'pinch' || unit === 'dash') return { g: qty * 0.3 }
  if (unit === 'can' || unit === 'jar' || unit === 'package' || unit === 'bag' || unit === 'box' || unit === 'bottle' || unit === 'packet') {
    const size = st?.can ? (wantDrained && st.drainedId ? st.can * 0.6 : st.can) : unit === 'can' ? 411 : 340
    return { g: qty * size, guess: `Assumed ${Math.round(size)} g per ${unit}` }
  }
  if (unit != null && unit !== 'serving') {
    const g = labeled(f, `${unit}(?:s|es)?`)
    if (g) return { g: qty * g }
  }
  const size = l.size ?? 'medium'
  const own = labeled(f, l.size ? l.size : '(?:medium|large|whole)')
  if (unit == null || unit === 'serving') {
    if (st?.each) return { g: qty * ((size !== 'medium' && st[size]) || st.each) }
    if (own) return { g: qty * own }
    if (f.servings[0]) return { g: qty * f.servings[0].g, guess: `Counted as ${f.servings[0].label}` }
  }
  return { g: qty * (st?.each ?? f.servings[0]?.g ?? 100), guess: `Guessed the weight of ${l.amount}` }
}

/* ---------- putting it together ---------- */
export interface Item { food: Food; g: number; amount: string; q?: string }
export interface Draft extends Item { line: Line; check?: string; alts: Food[] }
export interface Lookup { search: (q: string) => Promise<Food[]>; details: (id: string) => Promise<Food[]> }
export type Resolved = { ok: true; item: Draft } | { ok: false; line: Line; why: 'amount' | 'food' | 'offline' }

const slim = (f: Food): Food => ({ id: f.id, name: f.name, ...(f.brand && { brand: f.brand }), source: f.source, per100: f.per100, servings: f.servings })
export const amountLabel = (l: Line, g: number) => (isWeight(l.unit) ? l.amount : `${l.amount.replace(/ \(\d+ g\)/, '')} (${g < 10 ? +g.toFixed(1) : Math.round(g)} g)`)

/** What this person picked for the same ingredient before, from their saved recipes. */
export function remembered(name: string, meals: SavedMeal[]): Food | undefined {
  for (const m of [...meals].sort((a, b) => b.updated - a.updated)) { const hit = m.items.find((i) => i.q === name); if (hit) return hit.food }
}

export async function resolveLine(line: Line, look: Lookup, meals: SavedMeal[], mine: Food[]): Promise<Resolved> {
  if (line.qty == null) return { ok: false, line, why: 'amount' }
  const st = stapleFor(line.name)
  const key = toks(line.name).sort().join(' ')
  // Canned and not canned are different foods, so memory keeps them apart.
  let food = remembered(memoryKey(line), meals) ?? mine.find((f) => toks(f.name).sort().join(' ') === key && (f.source !== 'custom' || line.unit == null || line.unit === 'serving' || line.unit === 'scoop'))
  let note: string | undefined
  let alts: Food[] = []
  try {
    if (!food) {
      const canned = line.unit === 'can' || /canned/i.test(line.name)
      const id = st && (line.drained || !st.id ? st.drainedId ?? st.id : st.id)
      // Bean entries above are canned; without a can they mean dry beans.
      const skip = !!st?.drainedId && !canned
      if (id && !skip) { food = (await look.details(id))[0]; if (food) note = st?.note }
    }
    if (!food) {
      const canned = line.unit === 'can' && !/canned/i.test(line.name)
      const rank = (list: Food[]) => list.map((f) => ({ f, s: score(line, f) })).sort((a, b) => b.s - a.s)
      let r = rank(await look.search(canned ? `canned ${line.name}` : line.name))
      const last = line.name.split(' ').slice(-2).join(' ')
      if ((r[0]?.s ?? 0) < 0.5 && last !== line.name) r = [...r, ...rank(await look.search(last))].sort((a, b) => b.s - a.s)
      if (!r.length || r[0].s < 0.2) return { ok: false, line, why: 'food' }
      food = r[0].f
      if (r[0].s < 0.7) note = 'Not a close match'
      alts = r.slice(1, 7).map((x) => slim(x.f))
      if (food.source === 'usda' && !food.servings.length && !isWeight(line.unit)) {
        const d = (await look.details(food.id).catch(() => []))[0]
        if (d) food = { ...food, servings: d.servings }
      }
    }
  } catch { return { ok: false, line, why: 'offline' } }
  const g = gramsFor(line, food)!
  return { ok: true, item: { line, food: slim(food), g: g.g, amount: amountLabel(line, g.g), q: memoryKey(line), alts, ...((note || g.guess) && { check: [note, g.guess].filter(Boolean).join('. ') }) } }
}
export const memoryKey = (l: Line) => `${l.unit === 'can' && !/canned/i.test(l.name) ? 'canned ' : ''}${l.name}${l.drained ? ' drained' : ''}`

/** Look up every line, a few at a time, reporting progress. */
export async function resolveAll(lines: Line[], look: Lookup, meals: SavedMeal[], mine: Food[], onProgress?: (done: number) => void): Promise<Resolved[]> {
  const out: Resolved[] = []
  let next = 0, done = 0
  await Promise.all(Array.from({ length: Math.min(4, lines.length) }, async () => {
    while (next < lines.length) { const i = next++; out[i] = await resolveLine(lines[i], look, meals, mine); onProgress?.(++done) }
  }))
  return out
}
