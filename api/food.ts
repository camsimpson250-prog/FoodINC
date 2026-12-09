// Food lookup proxy. GET /api/food?q=chicken breast  or  /api/food?barcode=0123456789012
// Normalizes USDA FoodData Central and Open Food Facts into one shape (nutrients per 100 g).
import type { Nutrients, NutrientKey } from '../src/nutrients'

export interface Serving { label: string; g: number }
export interface FoundFood { id: string; name: string; brand?: string; source: 'usda' | 'off'; per100: Nutrients; servings: Serving[] }

/* ---------- USDA FoodData Central ---------- */
// FDC nutrient ids -> our keys. Values in FDC are already in our units (g, mg, µg, kcal).
const FDC: Record<number, NutrientKey> = {
  1008: 'kcal', 1003: 'protein', 1005: 'carbs', 1004: 'fat', 1079: 'fiber', 2000: 'sugar', 1258: 'satFat', 1253: 'cholesterol',
  1093: 'sodium', 1092: 'potassium', 1087: 'calcium', 1089: 'iron', 1090: 'magnesium', 1091: 'phosphorus', 1095: 'zinc', 1098: 'copper',
  1101: 'manganese', 1103: 'selenium', 1106: 'vitA', 1162: 'vitC', 1114: 'vitD', 1109: 'vitE', 1185: 'vitK', 1165: 'thiamin',
  1166: 'riboflavin', 1167: 'niacin', 1170: 'pantothenic', 1175: 'vitB6', 1190: 'folate', 1178: 'vitB12', 1180: 'choline',
}
// Fallbacks used only when the main id is missing.
const FDC_ALT: Record<number, NutrientKey> = { 2047: 'kcal', 2048: 'kcal', 1063: 'sugar', 1177: 'folate', 1050: 'carbs' }

interface FdcNutrient { nutrientId?: number; value?: number; unitName?: string; nutrient?: { id: number; unitName?: string }; amount?: number }
interface FdcMeasure { disseminationText?: string; gramWeight?: number }
interface FdcPortion { amount?: number; modifier?: string; portionDescription?: string; gramWeight?: number; measureUnit?: { name?: string } }
interface FdcFood {
  fdcId: number; description: string; brandOwner?: string; brandName?: string; dataType?: string
  servingSize?: number; servingSizeUnit?: string; householdServingFullText?: string
  foodNutrients?: FdcNutrient[]; foodMeasures?: FdcMeasure[]; foodPortions?: FdcPortion[]
}

const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s(-])\S/g, (c) => c.toUpperCase()) : s)

export function normalizeFdc(f: FdcFood): FoundFood {
  const per100: Nutrients = {}
  const alt: Nutrients = {}
  for (const n of f.foodNutrients ?? []) {
    const id = n.nutrientId ?? n.nutrient?.id
    const v = n.value ?? n.amount
    const unit = (n.unitName ?? n.nutrient?.unitName ?? '').toLowerCase()
    if (id == null || v == null || !Number.isFinite(v)) continue
    if (id === 1008 && unit === 'kj') continue
    if (FDC[id]) per100[FDC[id]] = v
    else if (FDC_ALT[id] && alt[FDC_ALT[id]] == null) alt[FDC_ALT[id]] = v
  }
  for (const k of Object.keys(alt) as NutrientKey[]) if (per100[k] == null) per100[k] = alt[k]
  const servings: Serving[] = []
  const unit = (f.servingSizeUnit ?? '').toLowerCase()
  if (f.servingSize && (unit === 'g' || unit === 'grm' || unit === 'ml' || unit === 'mlt')) {
    const label = f.householdServingFullText ? `${f.householdServingFullText} (${Math.round(f.servingSize)} ${unit.startsWith('m') ? 'ml' : 'g'})` : `1 serving (${Math.round(f.servingSize)} g)`
    servings.push({ label, g: f.servingSize })
  }
  for (const m of f.foodMeasures ?? []) {
    if (m.gramWeight && m.disseminationText && !/^quantity not specified$/i.test(m.disseminationText) && servings.length < 6)
      servings.push({ label: `${m.disseminationText} (${Math.round(m.gramWeight)} g)`, g: m.gramWeight })
  }
  for (const p of f.foodPortions ?? []) {
    if (!p.gramWeight || servings.length >= 10) continue
    const unit = p.measureUnit?.name && p.measureUnit.name !== 'undetermined' ? p.measureUnit.name : ''
    const text = p.portionDescription && !/not specified/i.test(p.portionDescription) ? p.portionDescription : [p.amount, unit, p.modifier].filter(Boolean).join(' ')
    if (text) servings.push({ label: `${text} (${Math.round(p.gramWeight)} g)`, g: p.gramWeight })
  }
  const brand = f.brandName || f.brandOwner
  return { id: `usda:${f.fdcId}`, name: titleCase(f.description), brand: brand ? titleCase(brand) : undefined, source: 'usda', per100, servings }
}

/* ---------- Open Food Facts ---------- */
// OFF stores *_100g values in grams (energy in kcal). Multiply to get our units.
const OFF: [string, NutrientKey, number][] = [
  ['energy-kcal', 'kcal', 1], ['proteins', 'protein', 1], ['carbohydrates', 'carbs', 1], ['fat', 'fat', 1], ['fiber', 'fiber', 1],
  ['sugars', 'sugar', 1], ['saturated-fat', 'satFat', 1], ['cholesterol', 'cholesterol', 1e3], ['sodium', 'sodium', 1e3],
  ['potassium', 'potassium', 1e3], ['calcium', 'calcium', 1e3], ['iron', 'iron', 1e3], ['magnesium', 'magnesium', 1e3],
  ['phosphorus', 'phosphorus', 1e3], ['zinc', 'zinc', 1e3], ['copper', 'copper', 1e3], ['manganese', 'manganese', 1e3],
  ['selenium', 'selenium', 1e6], ['vitamin-a', 'vitA', 1e6], ['vitamin-c', 'vitC', 1e3], ['vitamin-d', 'vitD', 1e6],
  ['vitamin-e', 'vitE', 1e3], ['vitamin-k', 'vitK', 1e6], ['vitamin-b1', 'thiamin', 1e3], ['vitamin-b2', 'riboflavin', 1e3],
  ['vitamin-pp', 'niacin', 1e3], ['pantothenic-acid', 'pantothenic', 1e3], ['vitamin-b6', 'vitB6', 1e3], ['vitamin-b9', 'folate', 1e6],
  ['vitamin-b12', 'vitB12', 1e6], ['choline', 'choline', 1e3],
]

interface OffProduct { code?: string; product_name?: string; product_name_en?: string; brands?: string; serving_size?: string; serving_quantity?: number | string; nutriments?: Record<string, number | string> }

export function normalizeOff(p: OffProduct, code: string): FoundFood | null {
  const n = p.nutriments ?? {}
  const per100: Nutrients = {}
  for (const [key, ours, mult] of OFF) {
    const v = Number(n[`${key}_100g`])
    if (n[`${key}_100g`] !== undefined && n[`${key}_100g`] !== '' && Number.isFinite(v)) per100[ours] = v * mult
  }
  if (per100.kcal == null && Number.isFinite(Number(n['energy_100g']))) per100.kcal = Number(n['energy_100g']) / 4.184 // kJ
  if (per100.sodium == null && Number.isFinite(Number(n['salt_100g']))) per100.sodium = (Number(n['salt_100g']) * 1000) / 2.5
  const name = p.product_name_en || p.product_name
  if (!name && per100.kcal == null) return null
  const servings: Serving[] = []
  const sq = Number(p.serving_quantity)
  if (sq > 0) servings.push({ label: p.serving_size ? `${p.serving_size}` : `1 serving (${Math.round(sq)} g)`, g: sq })
  const brand = p.brands?.split(',')[0]?.trim()
  return { id: `off:${code}`, name: name || `Barcode ${code}`, brand: brand || undefined, source: 'off', per100, servings }
}

/* ---------- handler ---------- */
const json = (body: unknown, status = 200, cache = 86400) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': `public, s-maxage=${cache}, stale-while-revalidate=604800` } })

const FDC_KEY = () => process.env.FDC_API_KEY || 'DEMO_KEY'

async function searchFdc(q: string, extra = ''): Promise<FoundFood[]> {
  const url = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${FDC_KEY()}&query=${encodeURIComponent(q)}&pageSize=25${extra}`
  const r = await fetch(url)
  if (!r.ok) throw new Error(`USDA ${r.status}`)
  const data = (await r.json()) as { foods?: FdcFood[] }
  return (data.foods ?? []).map(normalizeFdc).filter((f) => f.per100.kcal != null || f.per100.protein != null)
}

export async function GET(request: Request): Promise<Response> {
  const u = new URL(request.url)
  const q = (u.searchParams.get('q') ?? '').trim().slice(0, 100)
  const barcode = (u.searchParams.get('barcode') ?? '').replace(/\D/g, '').slice(0, 14)
  const fdcId = (u.searchParams.get('id') ?? '').replace(/^usda:/, '').replace(/\D/g, '').slice(0, 12)
  try {
    if (fdcId) {
      // Full record, for household portions ("1 medium", "1 cup") that search results leave out.
      const r = await fetch(`https://api.nal.usda.gov/fdc/v1/food/${fdcId}?api_key=${FDC_KEY()}`)
      if (!r.ok) return json({ foods: [] }, 200, 3600)
      return json({ foods: [normalizeFdc((await r.json()) as FdcFood)] }, 200, 604800)
    }
    if (barcode.length >= 8) {
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=code,product_name,product_name_en,brands,serving_size,serving_quantity,nutriments`, { headers: { 'user-agent': 'FoodINC/1.0 (personal nutrition tracker)' } })
      if (r.ok) {
        const d = (await r.json()) as { status?: number; product?: OffProduct }
        const f = d.status === 1 && d.product ? normalizeOff(d.product, barcode) : null
        if (f) return json({ foods: [f] })
      }
      // Not in Open Food Facts: USDA's branded foods are searchable by UPC.
      const usda = await searchFdc(barcode, '&dataType=Branded').catch(() => [])
      return json({ foods: usda.slice(0, 3) }, 200, usda.length ? 86400 : 3600)
    }
    if (q.length < 2) return json({ foods: [] }, 200, 60)
    // Whole foods first (Foundation / SR Legacy), then branded products.
    const [whole, branded] = await Promise.all([
      searchFdc(q, '&dataType=Foundation,SR%20Legacy').catch(() => []),
      searchFdc(q, '&dataType=Branded').catch(() => []),
    ])
    return json({ foods: [...whole.slice(0, 15), ...branded.slice(0, 15)] })
  } catch (e) {
    return json({ error: String(e) }, 502, 0)
  }
}
