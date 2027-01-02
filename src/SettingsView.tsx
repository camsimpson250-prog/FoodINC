import type { User } from 'firebase/auth'
import ProfileForm from './ProfileForm'
import { latestWeight, todayLocal } from './logic'
import { useState } from 'react'
import type { Entry, Food, Profile, WeightLog } from './types'
import { aiSummary, dailyCSV, download, entriesCSV, toJSON } from './exportdata'
import { DEFAULT_MICROS, MICROS, NUTRIENTS, type NutrientKey } from './nutrients'

interface Props { profile: Profile; weights: WeightLog; user: User | null; cloud: boolean; onSave: (p: Profile, kg: number) => void; onProfile: (p: Profile) => void; onSignOut: () => void; entries: Entry[]; foods: Food[] }

export default function SettingsView({ profile, weights, user, cloud, onSave, onProfile, onSignOut, entries, foods }: Props) {
  const [copied, setCopied] = useState('')
  const data = { profile, weights, entries, foods }
  const stamp = todayLocal()
  const copySummary = async () => {
    const text = aiSummary(data)
    try { await navigator.clipboard.writeText(text); setCopied('Copied. Paste it into ChatGPT, Claude or any AI chat.') }
    catch { download(`foodinc-summary-${stamp}.md`, text, 'text/markdown'); setCopied('Saved as a file instead (copy was blocked).') }
  }
  const share = async () => {
    const url = location.origin
    try { if (navigator.share) await navigator.share({ title: 'FoodINC', text: 'Track calories, macros and micronutrients with me on FoodINC', url }); else { await navigator.clipboard.writeText(url); setCopied('Link copied.') } } catch { /* cancelled */ }
  }
  const latest = latestWeight(weights)
  const groups = [...new Set(MICROS.map((k) => (NUTRIENTS[k] as { group: string }).group))]
  const toggle = (k: NutrientKey) => {
    const on = profile.micros.includes(k)
    onProfile({ ...profile, micros: on ? profile.micros.filter((x) => x !== k) : MICROS.filter((x) => x === k || profile.micros.includes(x)) })
  }
  return (
    <section>
      <div className="dayhead"><h1>Setup</h1></div>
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
        <h2>Your data</h2>
        <p className="small muted">Get advice from the AI of your choice: copy a summary of your last 2 weeks (targets, daily totals, weight, most-eaten foods) and paste it into a chat.</p>
        <button className="ghost wide" onClick={copySummary}>Copy Summary</button>
        {copied && <p className="small muted">{copied}</p>}
        <div className="addrow">
          <button className="ghost" onClick={() => download(`foodinc-daily-${stamp}.csv`, dailyCSV(data), 'text/csv')}>Daily totals (CSV)</button>
          <button className="ghost" onClick={() => download(`foodinc-foods-${stamp}.csv`, entriesCSV(data), 'text/csv')}>Food log (CSV)</button>
          <button className="ghost" onClick={() => download(`foodinc-backup-${stamp}.json`, toJSON(data), 'application/json')}>Everything (JSON)</button>
        </div>
        <p className="small muted">Exports include your last 120 days of food logs and all weigh-ins.</p>
      </div>
      <div className="card">
        <h2>Invite friends</h2>
        <p className="small muted">Send them the link. They sign in with Google and get their own private log. On iPhone, Share → Add to Home Screen installs it like an app.</p>
        <button className="ghost" onClick={share}>Share FoodINC</button>
      </div>
      <div className="card">
        <h2>Account</h2>
        {cloud && user ? (
          <><p className="muted">Signed in as {user.email}</p><button className="ghost" onClick={onSignOut}>Sign out</button></>
        ) : (
          <p className="muted">Saved on this device only.</p>
        )}
      </div>
      <p className="small muted">Calorie estimates use the Mifflin-St Jeor equation. Daily targets follow US dietary reference intakes. Not medical advice.</p>
    </section>
  )
}
