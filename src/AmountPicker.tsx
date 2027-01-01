import { useEffect, useState } from 'react'
import { foodDetails } from './foodapi'
import { parseQty } from './logic'
import { fmt, scale } from './nutrients'
import type { Food } from './types'

interface Props { food: Food; initialG?: number; submitLabel: string; onDone: (g: number, amount: string, days: number) => void; onCancel: () => void; allowSpread?: boolean; hint?: string; onSwap?: () => void }

const SPREAD = [1, 2, 3, 4, 5, 7]

const OZ = 28.349523125

export default function AmountPicker({ food: given, initialG, submitLabel, onDone, onCancel, allowSpread, hint, onSwap }: Props) {
  const [days, setDays] = useState(1)
  const [food, setFood] = useState(given)
  // USDA search results lack household portions; fetch them once and keep the rest of the picker as is.
  useEffect(() => {
    if (given.source !== 'usda' || given.servings.length || initialG != null) return
    let live = true
    foodDetails(given.id).then(([d]) => { if (live && d?.servings.length) { setFood({ ...given, servings: d.servings }); setSel(0); setQty('1') } }).catch(() => {})
    return () => { live = false }
  }, [given, initialG])
  const opts = [...food.servings, ...(food.source === 'custom' && !food.id.startsWith('lib:') ? [] : [{ label: 'grams', g: 1 }, { label: 'oz', g: OZ }])]
  const [sel, setSel] = useState(0)
  const [qty, setQty] = useState(initialG != null ? String(+(initialG / opts[0].g).toFixed(opts[0].g === 1 ? 0 : 2)) : opts[0].g === 1 ? '100' : '1')
  const s = opts[sel]
  const q = parseQty(qty)
  const g = (Number.isFinite(q) ? q : 0) * s.g
  const n = scale(food.per100, g / days)
  const unitLabel = s.label === 'grams' ? 'g' : s.label === 'oz' ? 'oz' : null
  const amount = unitLabel ? `${qty} ${unitLabel}` : `${qty} × ${s.label}`

  const pick = (i: number) => {
    // Keep the same amount of food when switching units.
    const ns = opts[i]
    if (g > 0) setQty(String(+(g / ns.g).toFixed(ns.g === 1 ? 0 : 2)))
    setSel(i)
  }

  return (
    <div className="amount">
      <h3>{food.name}</h3>
      {hint && <p className="small muted">{hint}</p>}
      {food.brand && <p className="small muted">{food.brand}</p>}
      <div className="addrow">
        <input className="short" inputMode="text" autoComplete="off" placeholder="1, 1.5, 2/7" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus />
        <select value={sel} onChange={(e) => pick(Number(e.target.value))}>
          {opts.map((o, i) => <option key={i} value={i}>{o.label}</option>)}
        </select>
      </div>
      {allowSpread && (
        <div className="spread">
          <span className="lbl">Spread over</span>
          <div className="chips">
            {SPREAD.map((d) => <button key={d} className={`chip ${days === d ? 'sel' : ''}`} onClick={() => setDays(d)}>{d === 1 ? 'Just today' : d === 7 ? 'A week' : `${d} days`}</button>)}
          </div>
          {days > 1 && <p className="small muted">For batch cooking or a weekly meal: logs 1/{days} of this on each day, starting with this day. Numbers below are per day.</p>}
        </div>
      )}
      <div className="macros">
        <span><b>{fmt(n.kcal, 'kcal')}</b> kcal</span>
        <span><b>{fmt(n.protein, 'g')}</b> protein</span>
        <span><b>{fmt(n.carbs, 'g')}</b> carbs</span>
        <span><b>{fmt(n.fat, 'g')}</b> fat</span>
      </div>
      {food.source !== 'custom' && <p className="small muted">{Math.round(g)} g{days > 1 ? ` total, ${Math.round(g / days)} g a day` : ''} · {food.source === 'usda' ? 'USDA FoodData Central' : 'Open Food Facts'}</p>}
      <div className="addrow">
        <button className="ghost" onClick={onCancel}>Back</button>
        <button className="primary grow" disabled={!(g > 0)} onClick={() => onDone(g, amount, days)}>{days > 1 ? `${submitLabel} for ${days} days` : submitLabel}</button>
      </div>
      {onSwap && <button className="ghost wide" onClick={onSwap}>Wrong food? Choose another</button>}
    </div>
  )
}
