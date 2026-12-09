import { useEffect, useMemo, useState } from 'react'
import AmountPicker from './AmountPicker'
import { searchFoods } from './foodapi'
import { rid } from './logic'
import { fmt, scale, sum } from './nutrients'
import type { Food, SavedMeal } from './types'

interface Item { food: Food; g: number; amount: string }
interface Props { initial?: SavedMeal; localFoods: Food[]; onSave: (m: SavedMeal) => void; onCancel: () => void }

/** Build a recipe from ingredients with amounts; saved as a meal with a serving count. */
export default function RecipeBuilder({ initial, localFoods, onSave, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? '')
  const [servings, setServings] = useState(String(initial?.servings ?? 1))
  const [items, setItems] = useState<Item[]>(initial?.items ?? [])
  const [adding, setAdding] = useState(false)
  const [editIdx, setEditIdx] = useState<number | null>(null)
  const [picked, setPicked] = useState<Food | null>(null)
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Food[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const term = q.trim()
    if (!adding || term.length < 2) { setResults([]); return }
    let live = true
    const t = setTimeout(() => { setBusy(true); searchFoods(term).then((r) => live && setResults(r)).catch(() => live && setResults([])).finally(() => live && setBusy(false)) }, 450)
    return () => { live = false; clearTimeout(t) }
  }, [q, adding])

  const local = useMemo(() => {
    const t = q.trim().toLowerCase()
    return t.length < 2 ? [] : localFoods.filter((f) => `${f.name} ${f.brand ?? ''}`.toLowerCase().includes(t)).slice(0, 5)
  }, [q, localFoods])

  const n = sum(items.map((i) => scale(i.food.per100, i.g)))
  const s = Math.max(1, Math.round(Number(servings) || 1))

  if (picked || editIdx != null) {
    const food = picked ?? items[editIdx!].food
    return <AmountPicker food={food} initialG={editIdx != null ? items[editIdx].g : undefined} submitLabel={editIdx != null ? 'Update' : 'Add ingredient'}
      onCancel={() => { setPicked(null); setEditIdx(null) }}
      onDone={(g, amount) => {
        if (editIdx != null) setItems(items.map((x, k) => (k === editIdx ? { ...x, g, amount } : x)))
        else setItems([...items, { food, g, amount }])
        setPicked(null); setEditIdx(null); setAdding(false); setQ('')
      }} />
  }

  if (adding) {
    const list = [...local, ...results.filter((r) => !local.some((l) => l.id === r.id))]
    return (
      <div className="pform">
        <div className="lifthead"><h3>Add ingredient</h3><button className="ghost x" onClick={() => setAdding(false)}>Back</button></div>
        <input type="search" placeholder="e.g. 2% milk, greek yogurt, blueberries" value={q} onChange={(e) => setQ(e.target.value)} autoFocus enterKeyHint="search" />
        {busy && <p className="muted">Searching…</p>}
        <ul className="foodlist">
          {list.map((f) => (
            <li key={f.id}><button onClick={() => setPicked(f)}>
              <span className="fname">{f.name}{f.brand && <small> · {f.brand}</small>}</span>
              <small>{fmt(f.per100.kcal, 'kcal')} kcal / 100 g</small>
            </button></li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    <div className="pform">
      <label><span>Recipe name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Berry protein smoothie" /></label>
      <span className="lbl">Ingredients</span>
      {items.length ? (
        <ul className="ideas">
          {items.map((i, k) => (
            <li key={k}>
              <button className="ingr" onClick={() => setEditIdx(k)}>
                <span className="fname">{i.food.name}</span>
                <small>{i.amount} · {fmt(scale(i.food.per100, i.g).kcal, 'kcal')} kcal</small>
              </button>
              <button className="x" aria-label={`Remove ${i.food.name}`} onClick={() => setItems(items.filter((_, j) => j !== k))}>×</button>
            </li>
          ))}
        </ul>
      ) : <p className="small muted">Add each ingredient with its amount, like 1 cup milk or 150 g yogurt.</p>}
      <button className="ghost" onClick={() => setAdding(true)}>+ Add ingredient</button>
      <label><span>Makes how many servings?</span><input inputMode="numeric" value={servings} onChange={(e) => setServings(e.target.value)} /></label>
      {items.length > 0 && (
        <div className="macros">
          <span><b>{fmt((n.kcal ?? 0) / s, 'kcal')}</b> kcal</span><span><b>{fmt((n.protein ?? 0) / s, 'g')}</b> protein</span>
          <span><b>{fmt((n.carbs ?? 0) / s, 'g')}</b> carbs</span><span><b>{fmt((n.fat ?? 0) / s, 'g')}</b> fat</span>
        </div>
      )}
      {items.length > 0 && <p className="small muted">{s > 1 ? 'Per serving.' : 'Whole recipe.'} Micronutrients from every ingredient are included too.</p>}
      <div className="addrow">
        <button className="ghost" onClick={onCancel}>Cancel</button>
        <button className="primary grow" disabled={!name.trim() || !items.length}
          onClick={() => onSave({ id: initial?.id ?? rid(), name: name.trim(), items, servings: s, updated: Date.now() })}>Save recipe</button>
      </div>
    </div>
  )
}
