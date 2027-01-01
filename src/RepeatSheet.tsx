import { useState } from 'react'
import { dateLabel } from './dates'
import { isBatchFood, servingsLeft, showServings, usedBy } from './leftovers'
import { rid, shiftDate, todayLocal } from './logic'
import { fmt, scale } from './nutrients'
import { copies, repeatDates, WEEKDAYS } from './repeat'
import { MEAL_LABEL, type Batch, type Entry, type Meal } from './types'

interface Props { items: Entry[]; meal: Meal; date: string; entries: Entry[]; batches: Batch[]; onSave: (list: Entry[]) => void; onClose: () => void }

/** Repeat a logged meal on chosen weekdays. Each day is a normal entry, so any day can be skipped or changed. */
export default function RepeatSheet({ items, meal, date, entries, batches, onSave, onClose }: Props) {
  const [on, setOn] = useState(items.map((e) => e.id))
  const [days, setDays] = useState([0, 1, 2, 3, 4])
  const [weeks, setWeeks] = useState(1)
  const t = todayLocal()
  const next = shiftDate(date, 1)
  const start = next < t ? t : next
  const dates = repeatDates(start, days, weeks)
  const chosen = items.filter((e) => on.includes(e.id))
  const list = copies(chosen, dates, meal, entries, rid())
  const count = new Set(list.map((e) => e.date)).size
  const name = MEAL_LABEL[meal].toLowerCase()
  const same = (a: number[]) => a.length === days.length && a.every((d) => days.includes(d))
  // Repeating leftovers can ask for more than the pot holds.
  const short = chosen.filter((e) => isBatchFood(e.food)).flatMap((e) => {
    const b = batches.find((x) => `batch:${x.id}` === e.food.id)
    if (!b) return []
    const left = servingsLeft(b, entries), need = list.reduce((a, x) => a + usedBy(x, b.id), 0) * b.servings
    return need > left + 0.02 ? [`${b.name} has ${showServings(left)} left and this uses ${showServings(need)}.`] : []
  })
  return (
    <div className="sheet" role="dialog" aria-modal="true">
      <div className="sheethead"><h2>Repeat {name}</h2><button className="ghost x" onClick={onClose}>Close</button></div>
      <div className="sheetbody pform">
        <ul className="checklist">
          {items.map((e) => (
            <li key={e.id}><label className="check">
              <input type="checkbox" checked={on.includes(e.id)} onChange={() => setOn(on.includes(e.id) ? on.filter((x) => x !== e.id) : [...on, e.id])} />
              <span><span className="fname">{e.food.name}</span><small>{e.amount} · {fmt(scale(e.food.per100, e.g).kcal, 'kcal')} kcal</small></span>
            </label></li>
          ))}
        </ul>
        <div>
          <span className="lbl">On these days</span>
          <div className="chips">
            <button className={`chip ${same([0, 1, 2, 3, 4]) ? 'sel' : ''}`} onClick={() => setDays([0, 1, 2, 3, 4])}>Weekdays</button>
            <button className={`chip ${days.length === 7 ? 'sel' : ''}`} onClick={() => setDays([0, 1, 2, 3, 4, 5, 6])}>Every day</button>
          </div>
          <div className="weekdays">{WEEKDAYS.map((d, i) => <button key={d} aria-pressed={days.includes(i)} className={`chip ${days.includes(i) ? 'sel' : ''}`} onClick={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i])}>{d}</button>)}</div>
        </div>
        <div>
          <span className="lbl">For</span>
          <div className="chips">{[1, 2, 4].map((w) => <button key={w} className={`chip ${weeks === w ? 'sel' : ''}`} onClick={() => setWeeks(w)}>{w === 1 ? 'The next 7 days' : `${w} weeks`}</button>)}</div>
        </div>
        <p className="muted">{count ? `Adds ${name} on ${count} day${count === 1 ? '' : 's'}, ${dateLabel(list[0].date)}${count > 1 ? ` through ${dateLabel(list[list.length - 1].date)}` : ''}.` : dates.length && chosen.length ? 'Those days already have this meal.' : 'Pick at least one food and one day.'} You can skip any day in the log.</p>
        {short.map((s) => <p key={s} className="warn">{s}</p>)}
        <button className="primary wide" disabled={!count} onClick={() => { onSave(list); onClose() }}>Repeat on {count} day{count === 1 ? '' : 's'}</button>
      </div>
    </div>
  )
}
