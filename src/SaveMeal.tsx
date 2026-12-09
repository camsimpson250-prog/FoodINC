import { useState } from 'react'
import { rid } from './logic'
import { fmt, scale, sum } from './nutrients'
import type { Entry, SavedMeal } from './types'

interface Props { items: Entry[]; defaultName: string; onSave: (m: SavedMeal) => void; onClose: () => void }

/** Save some or all foods from a logged meal so they can be logged again in one tap. */
export default function SaveMeal({ items, defaultName, onSave, onClose }: Props) {
  const [name, setName] = useState(defaultName)
  const [on, setOn] = useState<string[]>(items.map((e) => e.id))
  const chosen = items.filter((e) => on.includes(e.id))
  const n = sum(chosen.map((e) => scale(e.food.per100, e.g)))
  return (
    <div className="sheet" role="dialog" aria-modal="true">
      <div className="sheethead"><h2>Save meal</h2><button className="ghost x" onClick={onClose}>Close</button></div>
      <div className="sheetbody pform">
        <label><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></label>
        <p className="small muted">Uncheck anything you don't want in the saved meal.</p>
        <ul className="checklist">
          {items.map((e) => (
            <li key={e.id}>
              <label className="check">
                <input type="checkbox" checked={on.includes(e.id)} onChange={() => setOn(on.includes(e.id) ? on.filter((x) => x !== e.id) : [...on, e.id])} />
                <span><span className="fname">{e.food.name}</span><small>{e.amount} · {fmt(scale(e.food.per100, e.g).kcal, 'kcal')} kcal</small></span>
              </label>
            </li>
          ))}
        </ul>
        <p className="muted">{chosen.length} item{chosen.length === 1 ? '' : 's'} · {fmt(n.kcal ?? 0, 'kcal')} kcal · {fmt(n.protein ?? 0, 'g')} protein</p>
        <button className="primary wide" disabled={!name.trim() || !chosen.length}
          onClick={() => { onSave({ id: rid(), name: name.trim(), items: chosen.map((e) => ({ food: e.food, g: e.g, amount: e.amount.replace(/ ÷ \d+$| per day$/, '') })), updated: Date.now() }); onClose() }}>
          Save meal
        </button>
      </div>
    </div>
  )
}
