import { useEffect, useMemo, useState } from 'react'
import AmountPicker from './AmountPicker'
import CustomFoodForm from './CustomFoodForm'
import Scanner from './Scanner'
import RecipeBuilder from './RecipeBuilder'
import { lookupBarcode, searchFoods } from './foodapi'
import { fmt } from './nutrients'
import { batchFood, isBatchFood, servingsText, showServings } from './leftovers'
import type { Batch, Entry, Food, Meal, SavedMeal } from './types'
import { scale, sum } from './nutrients'
import type { Suggestion } from './recommend'
import { MEAL_LABEL } from './types'

type Mode = 'search' | 'scan' | 'meals' | 'ideas' | 'recent' | 'mine' | 'create'
interface Props { meal: Meal; entries: Entry[]; foods: Food[]; onAdd: (food: Food, g: number, amount: string, days: number) => void; onSaveFood: (f: Food) => void; onDeleteFood: (id: string) => void; onClose: () => void; ideas: Suggestion[]; meals: SavedMeal[]; onAddMeal: (m: SavedMeal, mult: number, label: string) => void; onDeleteMeal: (id: string) => void; onSaveMeal: (m: SavedMeal) => void; shelf: Shelf; onOpenBatch: (id: string) => void; onCook: (m: SavedMeal) => void }
export type Shelf = { batch: Batch; left: number }[]

function FoodList({ foods, onPick, onEdit }: { foods: Food[]; onPick: (f: Food) => void; onEdit?: (f: Food) => void }) {
  return (
    <ul className="foodlist">
      {foods.map((f) => {
        const s = f.servings[0]
        const kcal = s ? ((f.per100.kcal ?? 0) * s.g) / 100 : f.per100.kcal
        return (
          <li key={f.id}>
            <button onClick={() => onPick(f)}>
              <span className="fname">{f.name}{f.brand && <small> · {f.brand}</small>}</span>
              <small>{fmt(kcal, 'kcal')} kcal / {s ? s.label : '100 g'}</small>
            </button>
            {onEdit && <button className="x" onClick={() => onEdit(f)}>Edit</button>}
          </li>
        )
      })}
    </ul>
  )
}

/** Portion choices: servings for recipes, else half to double. */
function portions(m: SavedMeal): [number, string][] {
  const s = m.servings ?? 1
  const opts: [number, string][] = [[0.5 / s, '½ serving'], [1 / s, '1 serving'], [1.5 / s, '1½ servings'], [2 / s, '2 servings'], [1, `All ${s} servings`]]
  if (s > 1) return opts.filter(([x]) => x <= 1)
  return [[0.5, 'Half'], [1, 'Full'], [1.5, '1.5×'], [2, '2×']]
}

export default function AddFood({ meal, entries, foods, onAdd, onSaveFood, onDeleteFood, onClose, ideas, meals, onAddMeal, onDeleteMeal, onSaveMeal, shelf, onOpenBatch, onCook }: Props) {
  const [editIdx, setEditIdx] = useState<number | null>(null)
  const [createKind, setCreateKind] = useState<'food' | 'recipe'>('food')
  const [editRecipe, setEditRecipe] = useState<SavedMeal | null>(null)
  const [openMeal, setOpenMeal] = useState<SavedMeal | null>(null)
  const [mult, setMult] = useState(1)
  const [mode, setMode] = useState<Mode>('search')
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Food[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [picked, setPicked] = useState<Food | null>(null)
  const [editing, setEditing] = useState<Food | null>(null)

  // Recent: most recently logged distinct foods.
  const recent = useMemo(() => {
    const seen = new Set<string>()
    const out: Food[] = []
    for (const e of [...entries].sort((a, b) => b.at - a.at)) if (!seen.has(e.food.id) && !isBatchFood(e.food)) { seen.add(e.food.id); out.push(e.food) }
    return out.slice(0, 40)
  }, [entries])
  const mine = useMemo(() => [...foods].sort((a, b) => a.name.localeCompare(b.name)), [foods])

  useEffect(() => {
    const term = q.trim()
    if (mode !== 'search' || term.length < 2) { setResults(null); setMsg(''); return }
    let live = true
    const t = setTimeout(() => {
      setBusy(true)
      searchFoods(term)
        .then((r) => { if (!live) return; setResults(r); setMsg(r.length ? '' : 'No matches. Try fewer words, or create your own food.') })
        .catch(() => live && setMsg('Search is unavailable right now. Try again in a moment.'))
        .finally(() => live && setBusy(false))
    }, 450)
    return () => { live = false; clearTimeout(t) }
  }, [q, mode])

  // Your own and recent foods that match, shown above database results.
  const local = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (t.length < 2) return []
    const seen = new Set<string>()
    return [...shelf.map((x) => batchFood(x.batch)), ...mine, ...recent].filter((f) => !seen.has(f.id) && seen.add(f.id) && `${f.name} ${f.brand ?? ''}`.toLowerCase().includes(t)).slice(0, 5)
  }, [q, mine, recent, shelf])

  const scanned = async (code: string) => {
    setBusy(true); setMsg('')
    try {
      const r = await lookupBarcode(code)
      if (r[0]) setPicked(r[0])
      else { setMsg(`Barcode ${code} isn't in the food databases yet. Add it as your own food.`); setMode('create') }
    } catch { setMsg('Lookup failed. Check your connection and try again.'); setMode('search') }
    finally { setBusy(false) }
  }

  const body = () => {
    if (picked) return <AmountPicker food={picked} submitLabel={`Add to ${MEAL_LABEL[meal].toLowerCase()}`} allowSpread onCancel={() => setPicked(null)} onDone={(g, amount, days) => { onAdd(picked, g, amount, days); onClose() }} />
    if (editRecipe || (mode === 'create' && createKind === 'recipe' && !editing)) return (
      <>
        {!editRecipe && <div className="seg goalseg two-seg"><button onClick={() => setCreateKind('food')}>Single food</button><button className="on">Recipe</button></div>}
        <RecipeBuilder key={editRecipe?.id ?? 'new'} initial={editRecipe ?? undefined} localFoods={[...mine, ...recent]} meals={meals}
          onCancel={() => { if (editRecipe) { setEditRecipe(null); setMode('meals') } else setCreateKind('food') }}
          onSave={(m) => { onSaveMeal(m); setEditRecipe(null); setMode('meals'); setOpenMeal(m); setMult(1 / (m.servings ?? 1)) }} />
      </>
    )
    if (mode === 'create' || editing) return (
      <>
        {!editing && <div className="seg goalseg two-seg"><button className="on">Single food</button><button onClick={() => setCreateKind('recipe')}>Recipe</button></div>}
        {msg && <p className="warn">{msg}</p>}
        <CustomFoodForm key={editing?.id ?? 'new'} initial={editing ?? undefined} onCancel={() => { setEditing(null); setMode(editing ? 'mine' : 'search') }} onSave={(f) => { onSaveFood(f); setEditing(null); setMode('mine'); setPicked(f) }} />
        {editing && <button className="ghost wide" onClick={() => { onDeleteFood(editing.id); setEditing(null); setMode('mine') }}>Delete this food</button>}
      </>
    )
    if (mode === 'scan') return busy ? <p className="muted">Looking up…</p> : <Scanner onCode={scanned} />
    if (mode === 'meals') {
      if (openMeal) {
        const saved = meals.find((m) => m.id === openMeal.id)
        const changed = JSON.stringify(saved?.items) !== JSON.stringify(openMeal.items)
        if (editIdx != null) {
          const it = openMeal.items[editIdx]
          return <AmountPicker food={it.food} initialG={it.g} submitLabel="Update" onCancel={() => setEditIdx(null)}
            onDone={(g, amount) => { setOpenMeal({ ...openMeal, items: openMeal.items.map((x, k) => (k === editIdx ? { ...x, g, amount } : x)) }); setEditIdx(null) }} />
        }
        const n = sum(openMeal.items.map((i) => scale(i.food.per100, i.g * mult)))
        return (
          <div className="amount">
            <h3>{openMeal.name}</h3>
            <p className="small muted">Tap an ingredient to change its amount.</p>
            <ul className="ideas">{openMeal.items.map((i, k) => (
              <li key={k}>
                <button className="ingr" onClick={() => setEditIdx(k)}>
                  <span className="fname">{i.food.name}</span>
                  <small>{i.amount} · {fmt(scale(i.food.per100, i.g).kcal, 'kcal')} kcal{openMeal.servings && openMeal.servings > 1 ? ' (whole recipe)' : ''}</small>
                </button>
                <button className="x" aria-label={`Remove ${i.food.name}`} disabled={openMeal.items.length === 1}
                  onClick={() => setOpenMeal({ ...openMeal, items: openMeal.items.filter((_, j) => j !== k) })}>×</button>
              </li>
            ))}</ul>
            <div className="chips">{portions(openMeal).map(([m, l]) => <button key={l} className={`chip ${Math.abs(mult - m) < 1e-9 ? 'sel' : ''}`} onClick={() => setMult(m)}>{l}</button>)}</div>
            <div className="macros">
              <span><b>{fmt(n.kcal, 'kcal')}</b> kcal</span><span><b>{fmt(n.protein, 'g')}</b> protein</span><span><b>{fmt(n.carbs, 'g')}</b> carbs</span><span><b>{fmt(n.fat, 'g')}</b> fat</span>
            </div>
            <div className="addrow">
              <button className="ghost" onClick={() => setOpenMeal(null)}>Back</button>
              <button className="primary grow" onClick={() => { onAddMeal(openMeal, mult, portions(openMeal).find(([m]) => Math.abs(m - mult) < 1e-9)?.[1] ?? `${mult}×`); onClose() }}>Add to {MEAL_LABEL[meal].toLowerCase()}</button>
            </div>
            {changed && <button className="ghost wide" onClick={() => onSaveMeal({ ...openMeal, updated: Date.now() })}>Save these changes to the meal</button>}
            {changed && <p className="small muted">Without saving, changes only apply to this log.</p>}
            {openMeal.servings != null && openMeal.servings > 1 && <button className="ghost wide" onClick={() => onCook(openMeal)}>Just cooked it? Keep {servingsText(openMeal.servings)} as leftovers</button>}
            {openMeal.servings != null && <button className="ghost wide" onClick={() => { setEditRecipe(openMeal); setOpenMeal(null) }}>Edit recipe</button>}
            <button className="ghost wide danger" onClick={() => { onDeleteMeal(openMeal.id); setOpenMeal(null) }}>Delete saved meal</button>
          </div>
        )
      }
      return meals.length || shelf.length ? (<>
        {shelf.length > 0 && <>
          <p className="sub small muted">Leftovers</p>
          <ul className="foodlist">{shelf.map(({ batch, left }) => <li key={batch.id}><button onClick={() => onOpenBatch(batch.id)}><span className="fname">{batch.name}</span><small>{showServings(left)} left · {fmt((batch.total.kcal ?? 0) / batch.servings, 'kcal')} kcal per serving</small></button></li>)}</ul>
          {meals.length > 0 && <p className="sub small muted">Saved</p>}
        </>}
        <ul className="foodlist">
          {[...meals].sort((a, b) => b.updated - a.updated).map((m) => (
            <li key={m.id}><button onClick={() => { setOpenMeal(m); setMult(1 / (m.servings ?? 1)); setEditIdx(null) }}>
              <span className="fname">{m.name}</span>
              <small>{m.servings != null ? 'Recipe · ' : ''}{m.items.length} item{m.items.length === 1 ? '' : 's'} · {fmt((sum(m.items.map((i) => scale(i.food.per100, i.g))).kcal ?? 0) / (m.servings ?? 1), 'kcal')} kcal{m.servings && m.servings > 1 ? ' per serving' : ''}</small>
            </button></li>
          ))}
        </ul>
      </>) : <p className="muted">No saved meals yet. After you log a meal, tap "Save meal" under it, or build a recipe under Create.</p>
    }
    if (mode === 'ideas') return ideas.length ? (
      <ul className="foodlist">
        {ideas.map((x) => (
          <li key={x.food.id}><button onClick={() => setPicked(x.food)}>
            <span className="fname">{x.food.name}</span>
            <small>{x.label} · {fmt(x.n.kcal, 'kcal')} kcal · {x.why}</small>
          </button></li>
        ))}
      </ul>
    ) : <p className="muted">You've hit your targets for this day. Nice work.</p>
    if (mode === 'recent') return recent.length ? <FoodList foods={recent} onPick={setPicked} /> : <p className="muted">Foods you log will show up here.</p>
    if (mode === 'mine') return mine.length ? <FoodList foods={mine} onPick={setPicked} onEdit={setEditing} /> : <p className="muted">No custom foods yet. Use Create to add one.</p>
    return (
      <>
        <input type="search" placeholder="Search foods, e.g. greek yogurt" value={q} onChange={(e) => setQ(e.target.value)} autoFocus enterKeyHint="search" />
        {msg && <p className="warn">{msg}</p>}
        {local.length > 0 && <><p className="sub small muted">Yours</p><FoodList foods={local} onPick={setPicked} /></>}
        {busy && <p className="muted">Searching…</p>}
        {results && results.length > 0 && <><p className="sub small muted">Database</p><FoodList foods={results} onPick={setPicked} /></>}
        {!q && recent.length > 0 && <><p className="sub small muted">Recent</p><FoodList foods={recent.slice(0, 8)} onPick={setPicked} /></>}
      </>
    )
  }

  const MODES: [Mode, string][] = [['search', 'Search'], ['scan', 'Scan'], ['meals', 'Meals'], ['ideas', 'Ideas'], ['recent', 'Recent'], ['mine', 'My foods'], ['create', 'Create']]
  return (
    <div className="sheet" role="dialog" aria-modal="true">
      <div className="sheethead">
        <h2>Add to {MEAL_LABEL[meal]}</h2>
        <button className="ghost x" onClick={onClose}>Close</button>
      </div>
      {!picked && !editing && (
        <div className="modes">{MODES.map(([m, l]) => <button key={m} className={mode === m ? 'on' : ''} onClick={() => { setMode(m); setMsg('') }}>{l}</button>)}</div>
      )}
      <div className="sheetbody">{body()}</div>
    </div>
  )
}
