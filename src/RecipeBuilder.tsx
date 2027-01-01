import { useEffect, useMemo, useState } from 'react'
import AmountPicker from './AmountPicker'
import { foodDetails, searchFoods } from './foodapi'
import { amountLabel, gramsFor, memoryKey, parseRecipe, resolveAll, type Draft, type Item, type Line, type Resolved } from './ingredients'
import { rid } from './logic'
import { fmt, scale, sum } from './nutrients'
import type { Food, SavedMeal } from './types'

type Row = Item & Partial<Pick<Draft, 'line' | 'check' | 'alts'>>
type Missing = Extract<Resolved, { ok: false }>
interface Props { initial?: SavedMeal; localFoods: Food[]; meals: SavedMeal[]; onSave: (m: SavedMeal) => void; onCancel: () => void; startPasting?: boolean; submitLabel?: string }

const look = { search: searchFoods, details: foodDetails }
const WHY = { amount: 'No amount given, so not counted', food: 'No match found', offline: "Couldn't look this up" }

/** Build a recipe from ingredients with amounts, typed one by one or pasted as a list; saved as a meal with a serving count. */
export default function RecipeBuilder({ initial, localFoods, meals, onSave, onCancel, startPasting, submitLabel = 'Save recipe' }: Props) {
  const [name, setName] = useState(initial?.name ?? '')
  const [servings, setServings] = useState(String(initial?.servings ?? (startPasting ? '' : 1)))
  const [items, setItems] = useState<Row[]>(initial?.items ?? [])
  const [missing, setMissing] = useState<Missing[]>([])
  const [pasting, setPasting] = useState(!!startPasting)
  const [text, setText] = useState('')
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null)
  const [note, setNote] = useState('')
  const [adding, setAdding] = useState(false)
  // What a picked food is for: replacing an item, filling in a missing line, or (null) a new ingredient.
  const [target, setTarget] = useState<{ swap: number } | { miss: number } | null>(null)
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
  const line: Line | undefined = target ? ('swap' in target ? items[target.swap]?.line : missing[target.miss]?.line) : undefined
  const stop = () => { setPicked(null); setEditIdx(null); setAdding(false); setTarget(null); setQ('') }

  const match = async (lines: Line[]) => {
    setProgress({ done: 0, of: lines.length })
    const res = await resolveAll(lines, look, meals, localFoods, (done) => setProgress({ done, of: lines.length }))
    setItems((x) => [...x, ...res.flatMap((r) => (r.ok ? [r.item] : []))])
    setMissing((x) => [...x, ...res.filter((r): r is Missing => !r.ok)])
    setProgress(null)
  }
  const paste = async () => {
    const r = parseRecipe(text)
    if (!r.lines.length) { setNote("That doesn't look like a list of ingredients. Try one per line, like 2 lb ground beef."); return }
    setNote('')
    if (r.name && !name.trim()) setName(r.name)
    if (r.servings && !initial) setServings(String(r.servings))
    await match(r.lines)
    setPasting(false); setText('')
  }
  const retry = () => { const again = missing.filter((m) => m.why === 'offline').map((m) => m.line); setMissing(missing.filter((m) => m.why !== 'offline')); match(again) }

  const put = (row: Row) => {
    if (target && 'swap' in target) setItems(items.map((x, k) => (k === target.swap ? row : x)))
    else setItems([...items, row])
    if (target && 'miss' in target) setMissing(missing.filter((_, k) => k !== target.miss))
    stop()
  }
  const choose = async (f: Food) => {
    if (!line) { if (target && 'swap' in target) { const old = items[target.swap]; if (f.source !== 'custom') return put({ food: f, g: old.g, amount: `${Math.round(old.g)} g`, q: old.q }) } setPicked(f); return }
    // The list already said how much, so a swap only needs the new food.
    let food = f
    if (f.source === 'usda' && !f.servings.length) { setBusy(true); const d = (await foodDetails(f.id).catch(() => []))[0]; setBusy(false); if (d?.servings.length) food = { ...f, servings: d.servings } }
    const g = gramsFor(line, food)
    if (!g) { setPicked(food); return }
    put({ food, g: g.g, amount: amountLabel(line, g.g), q: memoryKey(line), line, check: g.guess })
  }

  if (picked || editIdx != null) {
    const row = editIdx != null ? items[editIdx] : undefined
    return <AmountPicker key={picked?.id ?? editIdx} food={picked ?? row!.food} initialG={row?.g} submitLabel={row ? 'Update' : 'Add ingredient'}
      hint={row?.line ? `From your list: ${row.line.raw}` : undefined}
      onSwap={row ? () => { setTarget({ swap: editIdx! }); setQ(row.line?.name ?? ''); setEditIdx(null); setAdding(true) } : undefined}
      onCancel={() => { setPicked(null); setEditIdx(null) }}
      onDone={(g, amount) => {
        if (row) { setItems(items.map((x, k) => (k === editIdx ? { ...x, g, amount, check: undefined } : x))); stop() }
        else put({ food: picked!, g, amount, ...(line && { q: memoryKey(line), line }) })
      }} />
  }

  if (adding) {
    const alts = (target && 'swap' in target && items[target.swap]?.alts) || []
    const seen = new Set<string>()
    const list = [...local, ...(q.trim() === (line?.name ?? '') ? alts : []), ...results].filter((f) => !seen.has(f.id) && seen.add(f.id))
    return (
      <div className="pform">
        <div className="lifthead"><h3>{target ? 'Choose the right food' : 'Add ingredient'}</h3><button className="ghost x" onClick={stop}>Back</button></div>
        {line && <p className="small muted">From your list: {line.raw}</p>}
        <input type="search" placeholder="e.g. 2% milk, greek yogurt, blueberries" value={q} onChange={(e) => setQ(e.target.value)} autoFocus enterKeyHint="search" />
        {busy && <p className="muted">Searching…</p>}
        <ul className="foodlist">
          {list.map((f) => (
            <li key={f.id}><button onClick={() => choose(f)}>
              <span className="fname">{f.name}{f.brand && <small> · {f.brand}</small>}</span>
              <small>{fmt(f.per100.kcal, 'kcal')} kcal / 100 g</small>
            </button></li>
          ))}
        </ul>
      </div>
    )
  }

  if (pasting || progress) return (
    <div className="pform">
      <label><span>Paste or dictate your ingredients</span>
        <textarea rows={9} value={text} disabled={!!progress} onChange={(e) => setText(e.target.value)} placeholder={'2 lb ground beef\n1 can black beans\n1 large onion, chopped\n2 tbsp chili powder'} />
      </label>
      {note && <p className="warn">{note}</p>}
      <p className="small muted" role="status">{progress ? `Finding foods: ${progress.done} of ${progress.of}…` : 'You can check and fix every match next.'}</p>
      <div className="addrow">
        <button className="ghost" disabled={!!progress} onClick={() => setPasting(false)}>{startPasting && !items.length ? 'Add one by one' : 'Back'}</button>
        <button className="primary grow" disabled={!text.trim() || !!progress} onClick={paste}>Find foods</button>
      </div>
    </div>
  )

  return (
    <div className="pform">
      <label><span>Recipe name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Turkey chili" /></label>
      <span className="lbl">Ingredients</span>
      {items.length ? (
        <ul className="ideas">
          {items.map((i, k) => (
            <li key={k}>
              <button className="ingr" onClick={() => setEditIdx(k)}>
                <span className="fname">{i.food.name}</span>
                <small>{i.amount} · {fmt(scale(i.food.per100, i.g).kcal, 'kcal')} kcal</small>
                {i.line && <small>From: {i.line.raw}</small>}
                {i.check && <small className="check-note">Check: {i.check}</small>}
              </button>
              <button className="x" aria-label={`Remove ${i.food.name}`} onClick={() => setItems(items.filter((_, j) => j !== k))}>×</button>
            </li>
          ))}
        </ul>
      ) : <p className="small muted">Paste a whole list, or add each ingredient with its amount, like 1 cup milk or 150 g yogurt.</p>}
      {missing.length > 0 && (
        <div>
          <span className="lbl">Not counted yet</span>
          <ul className="ideas">
            {missing.map((m, k) => (
              <li key={k}>
                <button className="ingr" onClick={() => { setTarget({ miss: k }); setQ(m.line.name); setAdding(true) }}><span className="fname">{m.line.raw}</span><small>{WHY[m.why]}. Tap to add it.</small></button>
                <button className="x" aria-label={`Skip ${m.line.raw}`} onClick={() => setMissing(missing.filter((_, j) => j !== k))}>×</button>
              </li>
            ))}
          </ul>
          {missing.some((m) => m.why === 'offline') && <button className="ghost" onClick={retry}>Try those again</button>}
        </div>
      )}
      <div className="addrow">
        <button className="ghost" onClick={() => setAdding(true)}>+ Add ingredient</button>
        <button className="ghost" onClick={() => setPasting(true)}>Paste a list</button>
      </div>
      <label><span>Makes how many servings?</span><input inputMode="numeric" value={servings} onChange={(e) => setServings(e.target.value)} placeholder="6" /></label>
      {items.length > 0 && (
        <div className="macros">
          <span><b>{fmt((n.kcal ?? 0) / s, 'kcal')}</b> kcal</span><span><b>{fmt((n.protein ?? 0) / s, 'g')}</b> protein</span>
          <span><b>{fmt((n.carbs ?? 0) / s, 'g')}</b> carbs</span><span><b>{fmt((n.fat ?? 0) / s, 'g')}</b> fat</span>
        </div>
      )}
      {items.length > 0 && <p className="small muted">{s > 1 ? 'Per serving.' : 'Whole recipe.'} Micronutrients from every ingredient are included too.</p>}
      <div className="addrow">
        <button className="ghost" onClick={onCancel}>Cancel</button>
        <button className="primary grow" disabled={!name.trim() || !items.length || !(Number(servings) >= 1)}
          onClick={() => onSave({ id: initial?.id ?? rid(), name: name.trim(), items: items.map(({ food, g, amount, q }) => ({ food, g, amount, ...(q && { q }) })), servings: s, updated: Date.now() })}>{submitLabel}</button>
      </div>
      {items.length > 0 && (!name.trim() || !(Number(servings) >= 1)) && <p className="small muted">Add {[!name.trim() && 'a name', !(Number(servings) >= 1) && 'how many servings it makes'].filter(Boolean).join(' and ')} to save.</p>}
    </div>
  )
}
