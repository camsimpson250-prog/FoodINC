import { useState } from 'react'
import { ACTIVITY, ageOn, cmToFtIn, ftInToCm, maintenance, todayLocal, weightFrom, weightIn } from './logic'
import type { Activity, Profile, Units } from './types'

interface Props {
  profile: Profile
  weightKg: number | null
  submitLabel: string
  onSave: (p: Profile, weightKg: number) => void
}

const num = (s: string) => (s.trim() === '' ? NaN : Number(s))

export default function ProfileForm({ profile, weightKg, submitLabel, onSave }: Props) {
  const [units, setUnits] = useState<Units>(profile.units)
  const [sex, setSex] = useState(profile.sex)
  const [born, setBorn] = useState(profile.born)
  const [activity, setActivity] = useState<Activity>(profile.activity)
  const fi = profile.heightCm > 0 ? cmToFtIn(profile.heightCm) : null
  const [ft, setFt] = useState(fi ? String(fi.ft) : '')
  const [inch, setInch] = useState(fi ? String(fi.inch) : '')
  const [cm, setCm] = useState(profile.heightCm > 0 ? String(Math.round(profile.heightCm)) : '')
  const [wt, setWt] = useState(weightKg ? String(weightIn(weightKg, profile.units)) : '')

  const heightCm = units === 'imperial' ? (num(ft) >= 0 && num(inch || '0') >= 0 ? ftInToCm(num(ft), num(inch || '0')) : NaN) : num(cm)
  const kg = weightFrom(num(wt), units)
  const age = ageOn(born)
  const errors: string[] = []
  if (!(age >= 13 && age <= 100)) errors.push('birth date')
  if (!(heightCm >= 120 && heightCm <= 230)) errors.push('height')
  if (!(kg >= 30 && kg <= 300)) errors.push('weight')
  const next: Profile = { ...profile, onboarded: true, units, sex, born, activity, heightCm: Math.round(heightCm * 10) / 10 }
  const est = errors.length ? NaN : maintenance(next, kg)

  // Switching units converts what's already typed so nothing is lost.
  const switchUnits = (u: Units) => {
    if (u === units) return
    if (Number.isFinite(heightCm) && heightCm > 0) {
      const f = cmToFtIn(heightCm)
      setFt(String(f.ft)); setInch(String(f.inch)); setCm(String(Math.round(heightCm)))
    }
    if (kg > 0) setWt(String(weightIn(kg, u)))
    setUnits(u)
  }

  return (
    <form className="pform" onSubmit={(e) => { e.preventDefault(); if (!errors.length) onSave(next, kg) }}>
      <div className="row">
        <span className="lbl">Units</span>
        <div className="seg">
          <button type="button" className={units === 'imperial' ? 'on' : ''} onClick={() => switchUnits('imperial')}>lb / ft</button>
          <button type="button" className={units === 'metric' ? 'on' : ''} onClick={() => switchUnits('metric')}>kg / cm</button>
        </div>
      </div>
      <div className="row">
        <span className="lbl">Sex</span>
        <div className="seg">
          <button type="button" className={sex === 'male' ? 'on' : ''} onClick={() => setSex('male')}>Male</button>
          <button type="button" className={sex === 'female' ? 'on' : ''} onClick={() => setSex('female')}>Female</button>
        </div>
      </div>
      <label><span>Birth date{age > 0 && <span className="hint"> · age {age}</span>}</span>
        <input type="date" value={born} max={todayLocal()} onChange={(e) => setBorn(e.target.value)} />
      </label>
      {units === 'imperial' ? (
        <div className="two">
          <label>Height (ft)<input inputMode="numeric" value={ft} onChange={(e) => setFt(e.target.value)} placeholder="5" /></label>
          <label>(in)<input inputMode="numeric" value={inch} onChange={(e) => setInch(e.target.value)} placeholder="10" /></label>
        </div>
      ) : (
        <label>Height (cm)<input inputMode="decimal" value={cm} onChange={(e) => setCm(e.target.value)} placeholder="178" /></label>
      )}
      <label>Current weight ({units === 'imperial' ? 'lb' : 'kg'})
        <input inputMode="decimal" value={wt} onChange={(e) => setWt(e.target.value)} placeholder={units === 'imperial' ? '180' : '82'} />
      </label>
      <fieldset className="acts">
        <legend className="lbl">Activity level</legend>
        {(Object.keys(ACTIVITY) as Activity[]).map((a) => (
          <button type="button" key={a} className={`act ${activity === a ? 'on' : ''}`} onClick={() => setActivity(a)}>
            <b>{ACTIVITY[a].label}</b><span>{ACTIVITY[a].note}</span>
          </button>
        ))}
      </fieldset>
      <div className="est">
        {Number.isFinite(est)
          ? <><span className="big">{est.toLocaleString()}</span> <span>calories a day to maintain your weight</span></>
          : <span className="muted">Fill in {errors.join(', ')} to see your maintenance calories.</span>}
      </div>
      <button className="primary wide" disabled={errors.length > 0}>{submitLabel}</button>
    </form>
  )
}
