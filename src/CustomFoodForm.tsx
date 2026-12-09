import { useState } from 'react'
import { MICROS, NUTRIENTS, type NutrientKey, type Nutrients } from './nutrients'
import { rid } from './logic'
import type { Food } from './types'

interface Props { initial?: Food; onSave: (f: Food) => void; onCancel: () => void }

const MAIN: NutrientKey[] = ['kcal', 'protein', 'carbs', 'fat']

/** Custom foods are entered per serving. Stored per 100 g when the serving weight is known, else per "100 units" of a 100-unit serving. */
export default function CustomFoodForm({ initial, onSave, onCancel }: Props) {
  const s0 = initial?.servings[0]
  const [name, setName] = useState(initial?.name ?? '')
  const [brand, setBrand] = useState(initial?.brand ?? '')
  const [label, setLabel] = useState(s0?.label ?? '1 serving')
  const [grams, setGrams] = useState(s0 && s0.g !== 100 ? String(s0.g) : '')
  const base = s0?.g ?? 100
  const [vals, setVals] = useState<Record<string, string>>(() => {
    const o: Record<string, string> = {}
    if (initial) for (const [k, v] of Object.entries(initial.per100)) o[k] = String(Math.round(((v as number) * base) / 100 * 100) / 100)
    return o
  })
  const set = (k: string, v: string) => setVals({ ...vals, [k]: v })

  const save = () => {
    const g = Number(grams) > 0 ? Number(grams) : 100
    const per100: Nutrients = {}
    for (const [k, v] of Object.entries(vals)) if (v.trim() !== '' && Number.isFinite(Number(v))) per100[k as NutrientKey] = (Number(v) * 100) / g
    onSave({ id: initial?.id ?? `custom:${rid()}`, name: name.trim(), brand: brand.trim() || undefined, source: 'custom', per100, servings: [{ label: label.trim() || '1 serving', g }], updated: Date.now() })
  }

  const field = (k: NutrientKey) => (
    <label key={k}><span>{NUTRIENTS[k].label}{NUTRIENTS[k].unit !== 'kcal' && <span className="hint"> ({NUTRIENTS[k].unit})</span>}</span>
      <input inputMode="decimal" value={vals[k] ?? ''} onChange={(e) => set(k, e.target.value)} />
    </label>
  )

  return (
    <form className="pform" onSubmit={(e) => { e.preventDefault(); if (name.trim()) save() }}>
      <label>Name<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Mom's chili" /></label>
      <label><span>Brand<span className="hint"> (optional)</span></span><input value={brand} onChange={(e) => setBrand(e.target.value)} /></label>
      <div className="two">
        <label>Serving<input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="1 bowl" /></label>
        <label><span>Weight (g)<span className="hint"> optional</span></span><input inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} /></label>
      </div>
      <p className="small muted">Nutrition for one serving:</p>
      <div className="grid4">{MAIN.map(field)}</div>
      <details className="mods"><summary>Vitamins, minerals and more</summary><div className="grid3">{MICROS.map(field)}</div></details>
      <div className="addrow">
        <button type="button" className="ghost" onClick={onCancel}>Cancel</button>
        <button className="primary grow" disabled={!name.trim()}>Save food</button>
      </div>
    </form>
  )
}
