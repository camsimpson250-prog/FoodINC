import { useMemo, useState } from 'react'
import AddFood, { type Shelf } from './AddFood'
import AmountPicker from './AmountPicker'
import SaveMeal from './SaveMeal'
import RepeatSheet from './RepeatSheet'
import { dateLabel } from './dates'
import { copies, lastMeal } from './repeat'
import { recipeFood } from './meals'
import { rid, shiftDate, todayLocal } from './logic'
import { fmt, scale, sum } from './nutrients'
import { MEAL_LABEL, MEALS, type Batch, type Entry, type Food, type Meal, type SavedMeal } from './types'
import type { Suggestion } from './recommend'

interface Props {
  date: string; onDate: (d: string) => void
  entries: Entry[]; foods: Food[]
  onSave: (e: Entry) => void; onDelete: (id: string) => void
  onSaveFood: (f: Food) => void; onDeleteFood: (id: string) => void
  ideasFor: (date: string) => Suggestion[]
  meals: SavedMeal[]; onSaveMeal: (m: SavedMeal) => void; onDeleteMeal: (id: string) => void
  batches: Batch[]; shelf: Shelf; onOpenBatch: (id: string, date: string, meal: Meal) => void; onCook: (m: SavedMeal, date: string, meal: Meal) => void
  notify: (text: string, undo: () => void) => void
}

/** How far ahead repeated meals can be seen and changed. */
const AHEAD = 29

export const defaultMeal = (): Meal => { const h = new Date().getHours(); return h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 21 ? 'dinner' : 'snack' }

export default function LogView({ date, onDate, entries, foods, onSave, onDelete, onSaveFood, onDeleteFood, ideasFor, meals, onSaveMeal, onDeleteMeal, batches, shelf, onOpenBatch, onCook, notify }: Props) {
  const [saving, setSaving] = useState<Meal | null>(null)
  const [repeating, setRepeating] = useState<Meal | null>(null)
  const [adding, setAdding] = useState<Meal | null>(null)
  const [edit, setEdit] = useState<Entry | null>(null)
  const today = todayLocal()
  const maxDate = shiftDate(today, AHEAD)
  const day = useMemo(() => entries.filter((e) => e.date === date).sort((a, b) => a.at - b.at), [entries, date])
  const total = sum(day.map((e) => scale(e.food.per100, e.g)))
  // All days of a spread meal (or just this entry).
  const group = (e: Entry) => (e.spread ? entries.filter((x) => x.spread?.group === e.spread!.group) : [e])

  const addAll = (list: Entry[], text: string) => { list.forEach(onSave); notify(text, () => list.forEach((e) => onDelete(e.id))) }
  const removeAll = (list: Entry[], text: string) => { list.forEach((e) => onDelete(e.id)); notify(text, () => list.forEach(onSave)) }

  return (
    <section>
      <div className="dayhead">
        <div className="daytitle"><h1>{dateLabel(date)}</h1><span className="daycount">{fmt(total.kcal ?? 0, 'kcal')} kcal</span></div>
        <div className="dayctl">
          <button className="ghost" onClick={() => onDate(shiftDate(date, -1))} aria-label="Previous day"><svg viewBox="0 0 24 24" aria-hidden><path d="M15 5l-7 7 7 7" /></svg></button>
          <input type="date" value={date} max={maxDate} onChange={(e) => e.target.value && onDate(e.target.value)} />
          <button className="ghost" onClick={() => onDate(shiftDate(date, 1))} disabled={date >= maxDate} aria-label="Next day"><svg viewBox="0 0 24 24" aria-hidden><path d="M9 5l7 7-7 7" /></svg></button>
        </div>
      </div>
      {date > today && <p className="small muted">Planned. These count once the day comes.</p>}
      <p className="muted">{fmt(total.protein ?? 0, 'g')} protein · {fmt(total.carbs ?? 0, 'g')} carbs · {fmt(total.fat ?? 0, 'g')} fat</p>
      {MEALS.map((m) => {
        const list = day.filter((e) => e.meal === m)
        const kcal = sum(list.map((e) => scale(e.food.per100, e.g))).kcal ?? 0
        const now = date === today && m === defaultMeal() // the red card: the meal you're most likely logging
        const prev = list.length ? null : lastMeal(entries, date, m)
        return (
          <div className={`meal ${now ? 'ember' : ''}`} key={m}>
            <div className="mealhead"><h2>{MEAL_LABEL[m]}</h2><span className="kcal">{list.length ? `${fmt(kcal, 'kcal')} kcal` : ''}</span></div>
            <ul className="entries">
              {list.map((e) => {
                const n = scale(e.food.per100, e.g)
                return (
                  <li key={e.id}>
                    <button className="entry-open" onClick={() => setEdit(e)}>
                      <span className="fname">{e.food.name}</span>
                      <small>{e.spread && <span className="tag">day {e.spread.part}/{e.spread.of}</span>}{e.repeat && <span className="tag">repeats</span>}{e.amount} · {fmt(n.protein, 'g')} P · {fmt(n.carbs, 'g')} C · {fmt(n.fat, 'g')} F</small>
                    </button>
                    <span className="kcal">{fmt(n.kcal, 'kcal')}</span>
                  </li>
                )
              })}
            </ul>
            <div className="mealfoot">
              <button className={now ? 'go' : 'addfood'} onClick={() => setAdding(m)}>{now ? 'Add food' : '+ Add food'}</button>
              {list.length > 0 && (
                <span className="mealacts">
                  {date >= today && list.some((e) => e.repeat) && <button className="savemeal" onClick={() => removeAll(list.filter((e) => e.repeat), `Skipped ${MEAL_LABEL[m].toLowerCase()} ${date === today ? 'today' : `on ${dateLabel(date)}`}.`)}>Skip</button>}
                  <button className="savemeal" onClick={() => setRepeating(m)}>Repeat</button>
                  <button className="savemeal" onClick={() => setSaving(m)}>Save meal</button>
                </span>
              )}
              {prev && <button className="savemeal" onClick={() => addAll(copies(prev.items, [date], m, entries), `Copied ${prev.items.length} food${prev.items.length === 1 ? '' : 's'}.`)}>Copy {prev.date === shiftDate(today, -1) ? 'yesterday' : new Date(prev.date + 'T12:00').toLocaleDateString(undefined, { weekday: 'long' })}'s {MEAL_LABEL[m].toLowerCase()}</button>}
            </div>
          </div>
        )
      })}
      {adding && (
        <AddFood meal={adding} entries={entries} foods={foods} ideas={ideasFor(date)} meals={meals} onDeleteMeal={onDeleteMeal} onSaveMeal={onSaveMeal}
          shelf={shelf} onOpenBatch={(id) => { setAdding(null); onOpenBatch(id, date, adding) }} onCook={(m) => { setAdding(null); onCook(m, date, adding) }}
          onAddMeal={(sm, mult, label) => {
            // A recipe logs as one line (its own food); a saved meal logs each food.
            if (sm.servings != null) {
              const food = recipeFood(sm)
              return onSave({ id: `${date}-${rid()}`, date, meal: adding, food, g: food.servings[0].g * mult * (sm.servings ?? 1), amount: label, at: Date.now() })
            }
            sm.items.forEach((i, k) => onSave({ id: `${date}-${rid()}`, date, meal: adding, food: i.food, g: i.g * mult, amount: mult === 1 ? i.amount : `${label} · ${i.amount}`, at: Date.now() + k }))
          }} onClose={() => setAdding(null)} onSaveFood={onSaveFood} onDeleteFood={onDeleteFood}
          onAdd={(food, g, amount, days) => {
            if (days <= 1) return onSave({ id: `${date}-${rid()}`, date, meal: adding, food, g, amount, at: Date.now() })
            const group = rid()
            for (let i = 0; i < days; i++) {
              const d = shiftDate(date, i)
              onSave({ id: `${d}-${rid()}`, date: d, meal: adding, food, g: g / days, amount: `${amount} ÷ ${days}`, at: Date.now() + i, spread: { group, part: i + 1, of: days } })
            }
          }} />
      )}
      {saving && <SaveMeal items={day.filter((e) => e.meal === saving)} defaultName={`My ${MEAL_LABEL[saving].toLowerCase()}`} onSave={onSaveMeal} onClose={() => setSaving(null)} />}
      {repeating && <RepeatSheet items={day.filter((e) => e.meal === repeating)} meal={repeating} date={date} entries={entries} batches={batches} onSave={(l) => { const n = new Set(l.map((e) => e.date)).size; addAll(l, `Added to ${n} day${n === 1 ? '' : 's'}.`) }} onClose={() => setRepeating(null)} />}
      {edit && (
        <div className="sheet" role="dialog" aria-modal="true">
          <div className="sheethead"><h2>Edit entry</h2><button className="ghost x" onClick={() => setEdit(null)}>Close</button></div>
          <div className="sheetbody">
            {edit.spread && <p className="small muted">Day {edit.spread.part} of {edit.spread.of} of a spread meal. Changes apply to all {edit.spread.of} days.</p>}
            <AmountPicker food={edit.food} initialG={edit.g} submitLabel="Save" onCancel={() => setEdit(null)} onDone={(g, amount) => {
              for (const e of group(edit)) onSave({ ...e, g, amount: edit.spread ? `${amount} per day` : amount })
              setEdit(null)
            }} />
            <div className="chips">
              {MEALS.filter((m) => m !== edit.meal).map((m) => <button key={m} className="chip" onClick={() => { for (const e of group(edit)) onSave({ ...e, meal: m }); setEdit(null) }}>Move to {MEAL_LABEL[m]}</button>)}
            </div>
            {edit.spread && <button className="ghost wide" onClick={() => { onDelete(edit.id); setEdit(null) }}>Remove from this day only</button>}
            {edit.repeat && entries.some((e) => e.repeat === edit.repeat && e.food.id === edit.food.id && e.date > edit.date) && (
              <button className="ghost wide" onClick={() => { removeAll(entries.filter((e) => e.repeat === edit.repeat && e.food.id === edit.food.id && e.date >= edit.date), 'Removed from this day on.'); setEdit(null) }}>Remove from this day and later</button>
            )}
            <button className="ghost wide danger" onClick={() => { for (const e of group(edit)) onDelete(e.id); setEdit(null) }}>{edit.spread ? `Remove from all ${group(edit).length} days` : edit.repeat ? 'Remove from this day only' : 'Remove from log'}</button>
          </div>
        </div>
      )}
    </section>
  )
}
