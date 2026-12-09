import { fmt, NUTRIENTS, type NutrientKey, type Nutrients } from './nutrients'

/** One progress row: eaten vs target. Limits (sodium, sugar…) turn red when exceeded. */
export function Bar({ k, eaten, target }: { k: NutrientKey; eaten: Nutrients; target: Nutrients }) {
  const d = NUTRIENTS[k]
  const v = eaten[k] ?? 0
  const t = target[k]
  const pct = t ? Math.min(100, (v / t) * 100) : 0
  const limit = 'limit' in d && d.limit
  const state = !t ? '' : limit ? (v > t ? 'over' : 'ok') : v >= t ? 'done' : ''
  return (
    <div className={`bar ${state}`}>
      <div className="barlabel"><span>{d.label}</span><span className="num">{fmt(v, d.unit)}{t ? <span className="muted"> / {fmt(t, d.unit)}{limit ? ' max' : ''}</span> : null}</span></div>
      <div className="track"><div className="fill" style={{ width: `${pct}%` }} /></div>
    </div>
  )
}
