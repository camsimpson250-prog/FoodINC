import { useState } from 'react'
import { dateLabel } from './dates'
import { batchEntry, batchFood, batchG, newBatch, servingsText, showServings, weighPot } from './leftovers'
import { parseQty, rid, todayLocal } from './logic'
import { fmt, scale } from './nutrients'
import RecipeBuilder from './RecipeBuilder'
import { MEAL_LABEL, MEALS, type Batch, type Entry, type Food, type Meal, type SavedMeal, type Units } from './types'

const WT = { g: 1, oz: 28.349523125, lb: 453.59237 }
type Wt = keyof typeof WT

/** Number plus g / oz / lb. */
function WeightInput({ label, value, unit, onValue, onUnit, autoFocus }: { label: string; value: string; unit: Wt; onValue: (v: string) => void; onUnit: (u: Wt) => void; autoFocus?: boolean }) {
  return (
    <label><span>{label}</span>
      <div className="addrow wt">
        <input inputMode="decimal" value={value} onChange={(e) => onValue(e.target.value)} autoFocus={autoFocus} autoComplete="off" />
        <select aria-label="Unit" value={unit} onChange={(e) => onUnit(e.target.value as Wt)}>{(Object.keys(WT) as Wt[]).map((u) => <option key={u}>{u}</option>)}</select>
      </div>
    </label>
  )
}
const lower = (s: string) => (/day$/i.test(s) ? s.toLowerCase() : s)
const toG = (v: string, u: Wt) => { const n = parseQty(v); return n > 0 ? n * WT[u] : 0 }

interface SheetProps {
  batch: Batch; left: number; entries: Entry[]; date: string; meal: Meal; units: Units
  onLog: (e: Entry) => void; onSave: (b: Batch) => void; onDone: () => void; onClose: () => void
}

/** One batch on the shelf: log a portion by serving or by weight, weigh the pot, or finish it. */
export default function BatchSheet({ batch, left, entries, date, meal: meal0, units, onLog, onSave, onDone, onClose }: SheetProps) {
  const [meal, setMeal] = useState(meal0)
  const [n, setN] = useState(Math.min(1, left))
  const [plate, setPlate] = useState('')
  const [unit, setUnit] = useState<Wt>(units === 'metric' ? 'g' : 'oz')
  const [weighing, setWeighing] = useState(false)
  const [pot, setPot] = useState('')
  const [empty, setEmpty] = useState('')
  const [potUnit, setPotUnit] = useState<Wt>(units === 'metric' ? 'g' : 'lb')
  const food = batchFood(batch)
  const perG = food.servings[0].g
  const plateG = toG(plate, unit)
  const servings = plateG ? plateG / perG : n
  const over = servings > left + 0.02
  const nut = scale(food.per100, perG * servings)
  const chips = [0.5, 1, 1.5, 2, 3].filter((x) => x < left - 0.02)
  const net = toG(pot, potUnit) - toG(empty, potUnit)
  const leftG = (batchG(batch) * left) / batch.servings

  return (
    <div className="sheet" role="dialog" aria-modal="true">
      <div className="sheethead"><h2>{batch.name}</h2><button className="ghost x" onClick={onClose}>Close</button></div>
      <div className="sheetbody pform">
        <p className="muted">{showServings(left)} of {showServings(batch.servings)} servings left · cooked {lower(dateLabel(batch.date))}{batch.cookedG ? ` · ${Math.round(leftG)} g in the pot` : ''}</p>
        {weighing ? (
          <>
            <WeightInput label="Weight of the pot with what's in it now" value={pot} unit={potUnit} onValue={setPot} onUnit={setPotUnit} autoFocus />
            <WeightInput label="Weight of the empty pot (leave blank if you zeroed the scale)" value={empty} unit={potUnit} onValue={setEmpty} onUnit={setPotUnit} />
            {net > 0 && <p className="small muted">{Math.round(net)} g of food, so a serving is about {Math.round(net / left)} g.</p>}
            {pot && net <= 0 && <p className="warn">The empty pot can't weigh more than the full one.</p>}
            <div className="addrow">
              <button className="ghost" onClick={() => setWeighing(false)}>Back</button>
              <button className="primary grow" disabled={!(net > 0)} onClick={() => { onSave(weighPot(batch, entries, net)); setWeighing(false); setPlate('') }}>Save weight</button>
            </div>
          </>
        ) : (
          <>
            <div>
              <span className="lbl">How much?</span>
              <div className="chips">
                {chips.map((x) => <button key={x} className={`chip ${!plateG && n === x ? 'sel' : ''}`} onClick={() => { setN(x); setPlate('') }}>{servingsText(x)}</button>)}
                <button className={`chip ${!plateG && n === left ? 'sel' : ''}`} onClick={() => { setN(left); setPlate('') }}>{left <= 1 ? `The last ${showServings(left)}` : `All ${showServings(left)}`}</button>
              </div>
            </div>
            {batch.cookedG
              ? <WeightInput label="Or weigh your portion" value={plate} unit={unit} onValue={setPlate} onUnit={setUnit} />
              : <button className="ghost" onClick={() => setWeighing(true)}>Weigh the pot for uneven portions</button>}
            {plateG > 0 && !over && <p className="small muted">That's {servingsText(servings)}.</p>}
            {over && <p className="warn">That's more than what's left. It will be logged, and the batch will be finished.</p>}
            <div>
              <span className="lbl">Meal{date === todayLocal() ? '' : ` on ${dateLabel(date)}`}</span>
              <div className="chips">{MEALS.map((m) => <button key={m} className={`chip ${meal === m ? 'sel' : ''}`} onClick={() => setMeal(m)}>{MEAL_LABEL[m]}</button>)}</div>
            </div>
            <div className="macros">
              <span><b>{fmt(nut.kcal, 'kcal')}</b> kcal</span><span><b>{fmt(nut.protein, 'g')}</b> protein</span><span><b>{fmt(nut.carbs, 'g')}</b> carbs</span><span><b>{fmt(nut.fat, 'g')}</b> fat</span>
            </div>
            <button className="primary wide" onClick={() => { onLog(batchEntry(batch, servings, date, meal, `${date}-${rid()}`, plateG ? `${plate} ${unit}` : undefined)); onClose() }}>Log to {MEAL_LABEL[meal].toLowerCase()}</button>
            {batch.cookedG && <button className="ghost wide" onClick={() => setWeighing(true)}>Weigh the pot again</button>}
            <button className="ghost wide danger" onClick={onDone}>Finished or thrown out</button>
          </>
        )}
      </div>
    </div>
  )
}

interface CookProps { meals: SavedMeal[]; localFoods: Food[]; onSaveMeal: (m: SavedMeal) => void; onCook: (b: Batch) => void; onClose: () => void }

/** Put a batch on the shelf: paste or build a new recipe, or cook a saved one again. */
export function CookSheet({ meals, localFoods, onSaveMeal, onCook, onClose }: CookProps) {
  const recipes = meals.filter((m) => m.servings != null).sort((a, b) => b.updated - a.updated)
  const [fresh, setFresh] = useState(recipes.length === 0)
  const [pick, setPick] = useState<SavedMeal | null>(null)
  const [count, setCount] = useState('')
  const c = Math.round(Number(count))
  const cook = (m: SavedMeal, servings: number) => onCook(newBatch(m, servings, todayLocal(), rid()))
  return (
    <div className="sheet" role="dialog" aria-modal="true">
      <div className="sheethead"><h2>Cook a batch</h2><button className="ghost x" onClick={onClose}>Close</button></div>
      <div className="sheetbody">
        {fresh ? (
          <RecipeBuilder localFoods={localFoods} meals={meals} startPasting submitLabel="Save to leftovers" onCancel={() => (recipes.length ? setFresh(false) : onClose())}
            onSave={(m) => { onSaveMeal(m); cook(m, m.servings ?? 1) }} />
        ) : pick ? (
          <div className="pform">
            <h3>{pick.name}</h3>
            <label><span>How many servings did you make?</span><input inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} /></label>
            <p className="small muted">Uses the amounts saved in the recipe. Changed something this time? Edit the recipe first, under Log, Add food, Meals.</p>
            <div className="addrow"><button className="ghost" onClick={() => setPick(null)}>Back</button><button className="primary grow" disabled={!(c >= 1)} onClick={() => cook(pick, c)}>Add to leftovers</button></div>
          </div>
        ) : (
          <>
            <button className="primary wide" onClick={() => setFresh(true)}>New recipe</button>
            <p className="sub small muted">Or cook one again</p>
            <ul className="foodlist">{recipes.map((m) => <li key={m.id}><button onClick={() => { setPick(m); setCount(String(m.servings ?? 1)) }}><span className="fname">{m.name}</span><small>{m.items.length} ingredient{m.items.length === 1 ? '' : 's'} · makes {m.servings}</small></button></li>)}</ul>
          </>
        )}
      </div>
    </div>
  )
}
