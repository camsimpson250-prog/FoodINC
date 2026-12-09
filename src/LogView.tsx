import { useMemo, useState } from 'react'
import AddFood from './AddFood'
import AmountPicker from './AmountPicker'
import { rid, shiftDate, todayLocal } from './logic'
import { fmt, scale, sum } from './nutrients'
import { MEAL_LABEL, MEALS, type Entry, type Food, type Meal } from './types'
import type { Suggestion } from './recommend'

interface Props {
  date: string; onDate: (d: string) => void
  entries: Entry[]; foods: Food[]
  onSave: (e: Entry) => void; onDelete: (id: string) => void
  onSaveFood: (f: Food) => void; onDeleteFood: (id: string) => void
  ideasFor: (date: string) => Suggestion[]
}

export const dateLabel = (d: string) => {
  const t = todayLocal()
  if (d === t) return 'Today'
  if (d === shiftDate(t, -1)) return 'Yesterday'
  return new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

export const defaultMeal = (): Meal => { const h = new Date().getHours(); return h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 21 ? 'dinner' : 'snack' }

export default function LogView({ date, onDate, entries, foods, onSave, onDelete, onSaveFood, onDeleteFood, ideasFor }: Props) {
  const [adding, setAdding] = useState<Meal | null>(null)
  const [edit, setEdit] = useState<Entry | null>(null)
  const day = useMemo(() => entries.filter((e) => e.date === date).sort((a, b) => a.at - b.at), [entries, date])
  const total = sum(day.map((e) => scale(e.food.per100, e.g)))

  return (
    <section>
      <div className="dayhead">
        <h1>{dateLabel(date)}</h1>
        <div className="dayctl">
          <button className="ghost" onClick={() => onDate(shiftDate(date, -1))} aria-label="Previous day">‹</button>
          <input type="date" value={date} max={todayLocal()} onChange={(e) => e.target.value && onDate(e.target.value)} />
          <button className="ghost" onClick={() => onDate(shiftDate(date, 1))} disabled={date >= todayLocal()} aria-label="Next day">›</button>
        </div>
      </div>
      <p className="muted">{fmt(total.kcal ?? 0, 'kcal')} kcal · {fmt(total.protein ?? 0, 'g')} protein · {fmt(total.carbs ?? 0, 'g')} carbs · {fmt(total.fat ?? 0, 'g')} fat</p>
      {MEALS.map((m) => {
        const list = day.filter((e) => e.meal === m)
        const kcal = sum(list.map((e) => scale(e.food.per100, e.g))).kcal ?? 0
        return (
          <div className="meal" key={m}>
            <div className="mealhead"><h2>{MEAL_LABEL[m]}</h2><span className="muted">{list.length ? `${fmt(kcal, 'kcal')} kcal` : ''}</span></div>
            <ul className="entries">
              {list.map((e) => {
                const n = scale(e.food.per100, e.g)
                return (
                  <li key={e.id}>
                    <button className="entry-open" onClick={() => setEdit(e)}>
                      <span className="fname">{e.food.name}</span>
                      <small>{e.amount} · {fmt(n.protein, 'g')} P · {fmt(n.carbs, 'g')} C · {fmt(n.fat, 'g')} F</small>
                    </button>
                    <span className="kcal">{fmt(n.kcal, 'kcal')}</span>
                  </li>
                )
              })}
            </ul>
            <button className="addfood" onClick={() => setAdding(m)}>+ Add food</button>
          </div>
        )
      })}
      {adding && (
        <AddFood meal={adding} entries={entries} foods={foods} ideas={ideasFor(date)} onClose={() => setAdding(null)} onSaveFood={onSaveFood} onDeleteFood={onDeleteFood}
          onAdd={(food, g, amount) => onSave({ id: `${date}-${rid()}`, date, meal: adding, food, g, amount, at: Date.now() })} />
      )}
      {edit && (
        <div className="sheet" role="dialog" aria-modal="true">
          <div className="sheethead"><h2>Edit entry</h2><button className="ghost x" onClick={() => setEdit(null)}>Close</button></div>
          <div className="sheetbody">
            <AmountPicker food={edit.food} initialG={edit.g} submitLabel="Save" onCancel={() => setEdit(null)} onDone={(g, amount) => { onSave({ ...edit, g, amount }); setEdit(null) }} />
            <div className="chips">
              {MEALS.filter((m) => m !== edit.meal).map((m) => <button key={m} className="chip" onClick={() => { onSave({ ...edit, meal: m }); setEdit(null) }}>Move to {MEAL_LABEL[m]}</button>)}
            </div>
            <button className="ghost wide danger" onClick={() => { onDelete(edit.id); setEdit(null) }}>Remove from log</button>
          </div>
        </div>
      )}
    </section>
  )
}
