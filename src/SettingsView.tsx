import type { User } from 'firebase/auth'
import ProfileForm from './ProfileForm'
import { latestWeight, todayLocal } from './logic'
import type { Profile, WeightLog } from './types'
import { DEFAULT_MICROS, MICROS, NUTRIENTS, type NutrientKey } from './nutrients'

interface Props { profile: Profile; weights: WeightLog; user: User | null; cloud: boolean; onSave: (p: Profile, kg: number) => void; onProfile: (p: Profile) => void; onSignOut: () => void }

export default function SettingsView({ profile, weights, user, cloud, onSave, onProfile, onSignOut }: Props) {
  const latest = latestWeight(weights)
  const groups = [...new Set(MICROS.map((k) => (NUTRIENTS[k] as { group: string }).group))]
  const toggle = (k: NutrientKey) => {
    const on = profile.micros.includes(k)
    onProfile({ ...profile, micros: on ? profile.micros.filter((x) => x !== k) : MICROS.filter((x) => x === k || profile.micros.includes(x)) })
  }
  return (
    <section>
      <h1>Setup</h1>
      <div className="card">
        <h2>Your details</h2>
        <ProfileForm key={JSON.stringify(profile)} profile={profile} weightKg={latest?.kg ?? null} submitLabel="Save" onSave={onSave} />
      </div>
      <div className="card">
        <h2>Micronutrients to track</h2>
        <p className="small muted">Tap to turn on or off. Checked ones ({profile.micros.length} of {MICROS.length}) show on your Today screen with your daily target.</p>
        {groups.map((g) => (
          <div key={g}>
            <p className="sub small muted">{g}</p>
            <div className="chips">
              {MICROS.filter((k) => (NUTRIENTS[k] as { group: string }).group === g).map((k) => (
                <button key={k} className={`chip ${profile.micros.includes(k) ? 'sel' : ''}`} aria-pressed={profile.micros.includes(k)} onClick={() => toggle(k)}>{profile.micros.includes(k) ? '✓ ' : ''}{NUTRIENTS[k].label}</button>
              ))}
            </div>
          </div>
        ))}
        <div className="addrow">
          <button className="ghost" onClick={() => onProfile({ ...profile, micros: [...MICROS] })}>All</button>
          <button className="ghost" onClick={() => onProfile({ ...profile, micros: DEFAULT_MICROS })}>Defaults</button>
          <button className="ghost" onClick={() => onProfile({ ...profile, micros: [] })}>None</button>
        </div>
      </div>
      <div className="card">
        <h2>Account</h2>
        {cloud && user ? (
          <><p className="muted">Signed in as {user.email}</p><button className="ghost" onClick={onSignOut}>Sign out</button></>
        ) : (
          <p className="muted">Saved on this device only.</p>
        )}
      </div>
      <p className="small muted">Today is {todayLocal()}. Estimates use the Mifflin-St Jeor equation. Not medical advice.</p>
    </section>
  )
}
