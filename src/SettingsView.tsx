import type { User } from 'firebase/auth'
import ProfileForm from './ProfileForm'
import { latestWeight, todayLocal } from './logic'
import type { Profile, WeightLog } from './types'

interface Props { profile: Profile; weights: WeightLog; user: User | null; cloud: boolean; onSave: (p: Profile, kg: number) => void; onSignOut: () => void }

export default function SettingsView({ profile, weights, user, cloud, onSave, onSignOut }: Props) {
  const latest = latestWeight(weights)
  return (
    <section>
      <h1>Setup</h1>
      <div className="card">
        <h2>Your details</h2>
        <ProfileForm key={JSON.stringify(profile)} profile={profile} weightKg={latest?.kg ?? null} submitLabel="Save" onSave={onSave} />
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
