import { useState } from 'react'
import { dailyTargets, goalDelta, latestWeight, rateOptions, showRate, weightFrom, weightIn } from './logic'
import { NUTRIENTS, type NutrientKey } from './nutrients'
import type { Goal, GoalType, Profile, WeightLog } from './types'

interface Props { profile: Profile; weights: WeightLog; onSave: (g: Goal) => void; onClose: () => void }

const n = (s?: string) => (s == null || s.trim() === '' || !Number.isFinite(Number(s)) ? undefined : Number(s))

export default function GoalEditor({ profile, weights, onSave, onClose }: Props) {
  const g0 = profile.goal
  const u = profile.units
  const kg = latestWeight(weights)?.kg ?? 80
  const [type, setType] = useState<GoalType>(g0.type)
  const [rate, setRate] = useState(g0.rateKg)
  const [target, setTarget] = useState(g0.targetKg ? String(weightIn(g0.targetKg, u)) : '')
  const [mac, setMac] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(g0.macros ?? {}).map(([k, v]) => [k, String(v)])))
  const [mic, setMic] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(g0.micros ?? {}).map(([k, v]) => [k, String(v)])))

  const opts = rateOptions(type, kg, u)
  const r = type === 'maintain' || !opts.length ? 0 : rate === 0 ? (opts[1] ?? opts[0]) : opts.reduce((best, o) => (Math.abs(o - rate) < Math.abs(best - rate) ? o : best), opts[1] ?? opts[0] ?? 0)
  const draft: Goal = {
    type, rateKg: r, adjustKcal: g0.adjustKcal,
    targetKg: type !== 'maintain' && n(target) ? weightFrom(n(target)!, u) : undefined,
    macros: { protein: n(mac.protein), carbs: n(mac.carbs), fat: n(mac.fat) },
    micros: Object.fromEntries(Object.entries(mic).map(([k, v]) => [k, n(v)]).filter(([, v]) => v != null)),
  }
  const t = dailyTargets({ ...profile, goal: draft }, weights)
  const auto = dailyTargets({ ...profile, goal: { ...draft, macros: {}, micros: {} } }, weights)
  const macroKcal = t ? (t.values.protein ?? 0) * 4 + (t.values.carbs ?? 0) * 4 + (t.values.fat ?? 0) * 9 : 0
  const weeks = draft.targetKg && r ? Math.abs(kg - draft.targetKg) / r : 0
  const wrongWay = draft.targetKg != null && ((type === 'lose' && draft.targetKg >= kg) || (type === 'gain' && draft.targetKg <= kg))

  return (
    <div className="sheet" role="dialog" aria-modal="true">
      <div className="sheethead"><h2>Your goal</h2><button className="ghost x" onClick={onClose}>Close</button></div>
      <div className="sheetbody pform">
        <div className="seg goalseg">
          {(['lose', 'maintain', 'gain'] as GoalType[]).map((x) => (
            <button key={x} className={type === x ? 'on' : ''} onClick={() => setType(x)}>{x === 'lose' ? 'Lose' : x === 'gain' ? 'Gain' : 'Maintain'}</button>
          ))}
        </div>
        {type !== 'maintain' && (
          <>
            <span className="lbl">Pace</span>
            <div className="chips">
              {opts.map((o) => <button key={o} className={`chip ${o === r ? 'sel' : ''}`} onClick={() => setRate(o)}>{showRate(o, u).replace(' / week', '/wk')}</button>)}
            </div>
            <p className="small muted">{goalDelta(draft) > 0 ? '+' : ''}{goalDelta(draft)} kcal a day vs maintenance. {type === 'lose' ? 'Faster than about 1% of body weight a week isn\'t offered.' : 'Slower gains keep more of it muscle.'}</p>
            <label><span>Goal weight ({u === 'imperial' ? 'lb' : 'kg'}) <span className="hint">optional</span></span>
              <input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
            </label>
            {wrongWay ? <p className="warn">That goal weight is on the wrong side of your current weight.</p>
              : weeks > 0 && <p className="small muted">About {Math.ceil(weeks)} weeks at this pace.</p>}
          </>
        )}
        {t && (
          <div className="est">
            <span className="big">{t.kcal.toLocaleString()}</span> <span>calories a day</span>
            <p className="small muted">Maintenance {t.maintenance.toLocaleString()}{g0.adjustKcal ? ` (adjusted ${g0.adjustKcal > 0 ? '+' : ''}${g0.adjustKcal} from your weigh-ins)` : ''}</p>
          </div>
        )}
        <h3 className="sub">Macros (g per day)</h3>
        <p className="small muted">Leave blank to use the suggestion. If you set protein or fat, carbs fill the rest of your calories.</p>
        <div className="grid3">
          {(['protein', 'carbs', 'fat'] as const).map((k) => (
            <label key={k}><span>{NUTRIENTS[k].label}</span><input inputMode="decimal" value={mac[k] ?? ''} placeholder={String(auto?.values[k] ?? '')} onChange={(e) => setMac({ ...mac, [k]: e.target.value })} /></label>
          ))}
        </div>
        {t && Math.abs(macroKcal - t.kcal) > 100 && <p className="warn">These macros add up to {Math.round(macroKcal).toLocaleString()} kcal, not {t.kcal.toLocaleString()}.</p>}
        {profile.micros.length > 0 && (
          <>
            <h3 className="sub">Micronutrient targets</h3>
            <p className="small muted">Defaults are the US daily recommendations for you. Change any you want to aim higher or lower on.</p>
            <div className="grid3">
              {profile.micros.map((k: NutrientKey) => (
                <label key={k}><span>{NUTRIENTS[k].label} <span className="hint">({NUTRIENTS[k].unit})</span></span>
                  <input inputMode="decimal" value={mic[k] ?? ''} placeholder={String(+(auto?.values[k] ?? 0).toFixed(2))} onChange={(e) => setMic({ ...mic, [k]: e.target.value })} />
                </label>
              ))}
            </div>
          </>
        )}
        {g0.adjustKcal ? <button className="ghost" onClick={() => onSave({ ...draft, adjustKcal: 0 })}>Reset maintenance to the formula estimate</button> : null}
        <button className="primary wide" disabled={wrongWay} onClick={() => onSave(draft)}>Save goal</button>
      </div>
    </div>
  )
}
