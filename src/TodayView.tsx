import { useState } from 'react'
import { ACTIVITY, latestWeight, maintenance, showWeight, todayLocal, weightFrom, weightIn } from './logic'
import type { Profile, WeightLog } from './types'

interface Props { profile: Profile; weights: WeightLog; onWeight: (date: string, kg: number | null) => void }

export default function TodayView({ profile, weights, onWeight }: Props) {
  const today = todayLocal()
  const latest = latestWeight(weights)
  const tdee = latest ? maintenance(profile, latest.kg) : NaN
  const u = profile.units
  const [wt, setWt] = useState(weights[today] ? String(weightIn(weights[today], u)) : '')
  const date = new Date(today + 'T12:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })

  return (
    <section>
      <div className="dayhead"><div><p className="muted">{date}</p><h1>Today</h1></div></div>
      <div className="card hero">
        <p className="lbl">Maintenance</p>
        <p><span className="big">{Number.isFinite(tdee) ? tdee.toLocaleString() : '—'}</span> <span className="muted">kcal / day</span></p>
        <p className="small muted">Based on {latest ? showWeight(latest.kg, u) : 'no weight'} and {ACTIVITY[profile.activity].label.toLowerCase()}. Updates as you log weight.</p>
      </div>
      <div className="card">
        <h2>Morning weight</h2>
        <form className="addrow" onSubmit={(e) => { e.preventDefault(); const v = Number(wt); if (v > 0) onWeight(today, weightFrom(v, u)) }}>
          <input inputMode="decimal" value={wt} onChange={(e) => setWt(e.target.value)} placeholder={u === 'imperial' ? 'lb' : 'kg'} />
          <button className="primary">{weights[today] ? 'Update' : 'Log'}</button>
        </form>
        {weights[today] != null && <p className="small muted">Logged {showWeight(weights[today], u)} today.</p>}
      </div>
      <div className="empty">
        <h3>Coming next</h3>
        <p className="muted">Food logging with search and barcode scanning, plus your calorie, macro and micronutrient targets, will show up here.</p>
      </div>
    </section>
  )
}
