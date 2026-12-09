import { useState } from 'react'
import { Bar } from './Bars'
import { coach } from './coach'
import { TipCard } from './ProgressView'
import { dailyTargets, latestWeight, showWeight, todayLocal, weightFrom, weightIn } from './logic'
import { fmt, scale, sum } from './nutrients'
import type { Entry, Profile, WeightLog } from './types'

interface Props { profile: Profile; weights: WeightLog; entries: Entry[]; onWeight: (date: string, kg: number | null) => void; onLog: () => void; onProgress: () => void }

export default function TodayView({ profile, weights, entries, onWeight, onLog, onProgress }: Props) {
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
      <div className="dayhead nowrap"><div><p className="muted">{date}</p><h1>Today</h1></div><button className="primary" onClick={onLog}>+ Log food</button></div>
      <div className="card hero cal">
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
      <div className="card">
        <h2>Morning weight</h2>
        <form className="addrow" onSubmit={(e) => { e.preventDefault(); const v = Number(wt); if (v > 0) onWeight(today, weightFrom(v, u)) }}>
          <input inputMode="decimal" value={wt} onChange={(e) => setWt(e.target.value)} placeholder={u === 'imperial' ? 'lb' : 'kg'} />
          <button className="primary">{weights[today] ? 'Update' : 'Log'}</button>
        </form>
        {latest && <p className="small muted">{latest.date === today ? 'Logged' : `Last logged ${latest.date}:`} {showWeight(latest.kg, u)}</p>}
      </div>
    </section>
  )
}
