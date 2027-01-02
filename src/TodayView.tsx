import { useState } from 'react'
import { Bar } from './Bars'
import { coach } from './coach'
import { TipCard } from './ProgressView'
import { servingsText, showServings } from './leftovers'
import type { Shelf } from './AddFood'
import type { Suggestion } from './recommend'
import { dailyTargets, latestWeight, showWeight, todayLocal, weightFrom, weightIn } from './logic'
import { fmt, scale, sum } from './nutrients'
import type { Entry, Profile, WeightLog } from './types'

interface Props { profile: Profile; weights: WeightLog; entries: Entry[]; onWeight: (date: string, kg: number | null) => void; onLog: () => void; onProgress: () => void; ideas: Suggestion[]; plate: Suggestion[] | null; onAdd: (s: Suggestion[]) => void; shelf: Shelf; onLogBatch: (id: string) => void; onOpenBatch: (id: string) => void; onCook: () => void }

export default function TodayView({ profile, weights, entries, onWeight, onLog, onProgress, ideas, plate, onAdd, shelf, onLogBatch, onOpenBatch, onCook }: Props) {
  const [added, setAdded] = useState<string[]>([])
  const add = (key: string, s: Suggestion[]) => { onAdd(s); setAdded([...added, key]) }
  const today = todayLocal()
  const u = profile.units
  const t = dailyTargets(profile, weights)
  const eaten = sum(entries.filter((e) => e.date === today).map((e) => scale(e.food.per100, e.g)))
  const kcal = eaten.kcal ?? 0
  const left = t ? t.kcal - kcal : NaN
  const [wt, setWt] = useState(weights[today] ? String(weightIn(weights[today], u)) : '')
  const latest = latestWeight(weights)
  const date = new Date(today + 'T12:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
  const ring = t ? Math.min(1, kcal / t.kcal) : 0
  // Headline feedback: the most important warning, else the first tip.
  const tips = coach(profile, weights, entries)
  const top = tips.find((x) => x.tone === 'warn') ?? tips[0]
  const goalLabel = profile.goal.type === 'maintain' ? 'maintenance' : profile.goal.type === 'lose' ? 'goal: lose' : 'goal: gain'

  return (
    <section>
      <div className="dayhead"><h1>Today</h1><p className="muted">{date}</p></div>
      <div className="card ember hero">
       <div className="cal">
        <svg viewBox="0 0 120 120" className="ring" aria-hidden="true">
          <circle cx="60" cy="60" r="50" className="ring-bg" />
          <circle cx="60" cy="60" r="50" className={`ring-fg ${left < 0 ? 'over' : ''}`} strokeDasharray={`${ring * 314.16} 314.16`} transform="rotate(-90 60 60)" />
        </svg>
        <div>
          <p className="lbl">{Number.isFinite(left) ? (left >= 0 ? 'Calories left' : 'Calories over') : 'Calories'}</p>
          <p className="big">{Number.isFinite(left) ? Math.abs(Math.round(left)).toLocaleString() : fmt(kcal, 'kcal')}</p>
          <p className="small muted">{fmt(kcal, 'kcal')} eaten of {t ? t.kcal.toLocaleString() : '—'} ({goalLabel})</p>
        </div>
       </div>
       <button className="go" onClick={onLog}>Log food</button>
      </div>
      <div className="card">
        <div className="mealhead"><h2>Leftovers</h2><button className="addbatch" onClick={onCook}>+ Cook a batch</button></div>
        {shelf.length ? (
          <ul className="ideas">
            {shelf.map(({ batch, left }) => (
              <li key={batch.id}>
                <button className="ingr" onClick={() => onOpenBatch(batch.id)}>
                  <span className="fname">{batch.name}</span>
                  <small>{showServings(left)} left · {fmt((batch.total.kcal ?? 0) / batch.servings, 'kcal')} kcal · {fmt((batch.total.protein ?? 0) / batch.servings, 'g')} protein each{batch.date !== today && ` · cooked ${new Date(batch.date + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' })}`}</small>
                </button>
                <button className="logone" aria-label={`Log ${servingsText(Math.min(1, left))} of ${batch.name}`} onClick={() => onLogBatch(batch.id)}>Log {showServings(Math.min(1, left))}</button>
              </li>
            ))}
          </ul>
        ) : <p className="small muted">Cooking for a few days? Paste the recipe once, then log each serving from here in one tap.</p>}
      </div>
      {top && <button className="tiplink" onClick={onProgress}><TipCard tip={top} /></button>}
      {t && (
        <div className="card">
          <h2>Macros</h2>
          {(['protein', 'carbs', 'fat'] as const).map((k) => <Bar key={k} k={k} eaten={eaten} target={t.values} />)}
        </div>
      )}
      {t && profile.micros.length > 0 && (
        <div className="card">
          <h2>Micronutrients</h2>
          {profile.micros.map((k) => <Bar key={k} k={k} eaten={eaten} target={t.values} />)}
          <p className="small muted">Pick which ones show here in Setup. Totals only count foods that list that nutrient.</p>
        </div>
      )}
      {(ideas.length > 0 || plate) && (
        <div className="card">
          <h2>Ideas for the rest of today</h2>
          <p className="small muted">Foods that best fill what you have left. Tap + to log a serving.</p>
          {plate && (
            <div className="plate">
              <div>
                <b>Plate idea</b>
                <p>{plate.map((x) => x.food.name.replace(/,.*$/, '')).join(' + ')}</p>
                <small className="muted">{Math.round(plate.reduce((a, x) => a + (x.n.kcal ?? 0), 0))} kcal · {Math.round(plate.reduce((a, x) => a + (x.n.protein ?? 0), 0))} g protein</small>
              </div>
              <button className="ghost" disabled={added.includes('plate')} onClick={() => add('plate', plate)}>{added.includes('plate') ? 'Added' : 'Add all'}</button>
            </div>
          )}
          <ul className="ideas">
            {ideas.map((x) => (
              <li key={x.food.id}>
                <div>
                  <span className="fname">{x.food.name}</span>
                  <small>{x.label} · {fmt(x.n.kcal, 'kcal')} kcal · {fmt(x.n.protein, 'g')} protein</small>
                  <small className="why">{x.why}</small>
                </div>
                <button className="ghost" aria-label={`Add ${x.food.name}`} disabled={added.includes(x.food.id)} onClick={() => add(x.food.id, [x])}>{added.includes(x.food.id) ? '✓' : '+'}</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="card">
        <h2>Morning weight</h2>
        <form className="addrow" onSubmit={(e) => { e.preventDefault(); const v = Number(wt); if (v > 0) onWeight(today, weightFrom(v, u)) }}>
          <input inputMode="decimal" value={wt} onChange={(e) => setWt(e.target.value)} placeholder={u === 'imperial' ? 'lb' : 'kg'} />
          <button className="ghost">{weights[today] ? 'Update' : 'Log'}</button>
        </form>
        {latest && <p className="small muted">{latest.date === today ? 'Logged' : `Last logged ${latest.date}:`} {showWeight(latest.kg, u)}</p>}
      </div>
    </section>
  )
}
