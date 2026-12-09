import { useEffect, useMemo, useState } from 'react'
import AmountPicker from './AmountPicker'
import CustomFoodForm from './CustomFoodForm'
import Scanner from './Scanner'
import { lookupBarcode, searchFoods } from './foodapi'
import { fmt } from './nutrients'
import type { Entry, Food, Meal } from './types'
import type { Suggestion } from './recommend'
import { MEAL_LABEL } from './types'

type Mode = 'search' | 'scan' | 'ideas' | 'recent' | 'mine' | 'create'
interface Props { meal: Meal; entries: Entry[]; foods: Food[]; onAdd: (food: Food, g: number, amount: string, days: number) => void; onSaveFood: (f: Food) => void; onDeleteFood: (id: string) => void; onClose: () => void; ideas: Suggestion[] }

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

export default function AddFood({ meal, entries, foods, onAdd, onSaveFood, onDeleteFood, onClose, ideas }: Props) {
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
    for (const e of [...entries].sort((a, b) => b.at - a.at)) if (!seen.has(e.food.id)) { seen.add(e.food.id); out.push(e.food) }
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
    return [...mine, ...recent].filter((f) => !seen.has(f.id) && seen.add(f.id) && `${f.name} ${f.brand ?? ''}`.toLowerCase().includes(t)).slice(0, 5)
  }, [q, mine, recent])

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
    if (mode === 'create' || editing) return (
      <>
        {msg && <p className="warn">{msg}</p>}
        <CustomFoodForm key={editing?.id ?? 'new'} initial={editing ?? undefined} onCancel={() => { setEditing(null); setMode(editing ? 'mine' : 'search') }} onSave={(f) => { onSaveFood(f); setEditing(null); setMode('mine'); setPicked(f) }} />
        {editing && <button className="ghost wide" onClick={() => { onDeleteFood(editing.id); setEditing(null); setMode('mine') }}>Delete this food</button>}
      </>
    )
    if (mode === 'scan') return busy ? <p className="muted">Looking up…</p> : <Scanner onCode={scanned} />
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

  const MODES: [Mode, string][] = [['search', 'Search'], ['scan', 'Scan'], ['ideas', 'Ideas'], ['recent', 'Recent'], ['mine', 'My foods'], ['create', 'Create']]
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
