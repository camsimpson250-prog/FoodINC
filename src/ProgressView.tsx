import { useMemo, useState } from 'react'
import GoalEditor from './GoalEditor'
import { coach, trendRate, weightTrend, type Tip } from './coach'
import { dailyTargets, showRate, showWeight, todayLocal, weightIn } from './logic'
import type { Entry, Goal, Profile, WeightLog } from './types'

interface Props { profile: Profile; weights: WeightLog; entries: Entry[]; onGoal: (g: Goal) => void; onWeight: (date: string, kg: number | null) => void }

export function TipCard({ tip, onAction }: { tip: Tip; onAction?: (adjustKcal: number) => void }) {
  return (
    <div className={`tip ${tip.tone}`}>
      <b>{tip.title}</b>
      <p>{tip.body}</p>
      {tip.action && onAction && <button className="ghost" onClick={() => onAction(tip.action!.adjustKcal)}>{tip.action.label}</button>}
    </div>
  )
}

const RANGES = [['30', 30], ['90', 90], ['All', 0]] as const

function Chart({ profile, weights, days }: { profile: Profile; weights: WeightLog; days: number }) {
  const all = weightTrend(weights)
  const pts = days ? all.slice(-days) : all
  if (pts.length < 2) return <p className="muted small">Log a few more weigh-ins to see your trend.</p>
  const u = profile.units
  const vals = pts.flatMap((p) => (p.kg != null ? [p.kg, p.trend] : [p.trend])).map((v) => weightIn(v, u))
  const goal = profile.goal.targetKg != null ? weightIn(profile.goal.targetKg, u) : null
  let lo = Math.min(...vals), hi = Math.max(...vals)
  if (goal != null && goal > lo - (hi - lo) && goal < hi + (hi - lo)) { lo = Math.min(lo, goal); hi = Math.max(hi, goal) }
  const pad = Math.max(0.5, (hi - lo) * 0.12)
  lo -= pad; hi += pad
  const W = 340, H = 170, L = 34
  const x = (i: number) => L + (i / (pts.length - 1)) * (W - L - 6)
  const y = (v: number) => 8 + (1 - (weightIn(v, u) - lo) / (hi - lo)) * (H - 26)
  const yv = (v: number) => 8 + (1 - (v - lo) / (hi - lo)) * (H - 26)
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad]
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.trend).toFixed(1)}`).join('')
  const fmtDate = (d: string) => new Date(d + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Weight trend chart">
      {ticks.map((v) => <g key={v}><line x1={L} x2={W - 6} y1={yv(v)} y2={yv(v)} className="grid" /><text x={L - 4} y={yv(v) + 4} className="tick" textAnchor="end">{Math.round(v)}</text></g>)}
      {goal != null && goal >= lo && goal <= hi && <><line x1={L} x2={W - 6} y1={yv(goal)} y2={yv(goal)} className="goalline" /><text x={W - 8} y={yv(goal) - 4} className="tick" textAnchor="end">goal</text></>}
      {pts.map((p, i) => p.kg != null && <circle key={p.date} cx={x(i)} cy={y(p.kg)} r="2.6" className="dot" />)}
      <path d={line} className="trendline" />
      <text x={L} y={H - 4} className="tick">{fmtDate(pts[0].date)}</text>
      <text x={W - 6} y={H - 4} className="tick" textAnchor="end">{fmtDate(pts.at(-1)!.date)}</text>
    </svg>
  )
}

export default function ProgressView({ profile, weights, entries, onGoal, onWeight }: Props) {
  const [editing, setEditing] = useState(false)
  const [range, setRange] = useState(90)
  const [showAll, setShowAll] = useState(false)
  const u = profile.units
  const g = profile.goal
  const t = dailyTargets(profile, weights)
  const tips = useMemo(() => coach(profile, weights, entries), [profile, weights, entries])
  const trend = weightTrend(weights)
  const now = trend.at(-1)?.trend
  const rate = trendRate(trend)
  const log = Object.entries(weights).sort((a, b) => b[0].localeCompare(a[0]))

  return (
    <section>
      <div className="dayhead"><h1>Progress</h1></div>
      <div className="card">
        <div className="lifthead">
          <div>
            <p className="lbl">Goal</p>
            <h2>{g.type === 'maintain' ? 'Maintain weight' : `${g.type === 'lose' ? 'Lose' : 'Gain'} ${showRate(g.rateKg, u)}`}</h2>
            <p className="small muted">{t ? `${t.kcal.toLocaleString()} kcal · ${t.values.protein} g protein · ${t.values.carbs} g carbs · ${t.values.fat} g fat` : 'Add a weight to get targets'}
              {g.targetKg ? ` · goal ${showWeight(g.targetKg, u)}` : ''}</p>
          </div>
          <button className="ghost" onClick={() => setEditing(true)}>Edit</button>
        </div>
      </div>

      <h2 className="sub">Feedback</h2>
      {tips.map((tip) => <TipCard key={tip.id} tip={tip} onAction={(adjustKcal) => onGoal({ ...g, adjustKcal })} />)}

      <div className="card">
        <div className="lifthead">
          <h2>Weight</h2>
          <div className="seg">{RANGES.map(([l, d]) => <button key={l} className={range === d ? 'on' : ''} onClick={() => setRange(d)}>{l}</button>)}</div>
        </div>
        {now != null && <p className="muted small">Trend {showWeight(now, u)}{Number.isFinite(rate) ? ` · ${rate < 0 ? '−' : '+'}${showRate(Math.abs(rate), u)}` : ''}</p>}
        <Chart profile={profile} weights={weights} days={range} />
        <p className="small muted">Dots are weigh-ins. The line is your smoothed trend, which ignores day-to-day water swings.</p>
        <ul className="wlog">
          {(showAll ? log : log.slice(0, 7)).map(([d, kg]) => (
            <li key={d}><span>{d === todayLocal() ? 'Today' : new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
              <span className="num">{showWeight(kg, u)}</span>
              <button className="x" aria-label="Delete weigh-in" onClick={() => onWeight(d, null)}>×</button></li>
          ))}
        </ul>
        {log.length > 7 && !showAll && <button className="ghost" onClick={() => setShowAll(true)}>Show all {log.length}</button>}
      </div>
      {editing && <GoalEditor profile={profile} weights={weights} onClose={() => setEditing(false)} onSave={(ng) => { onGoal(ng); setEditing(false) }} />}
    </section>
  )
}
