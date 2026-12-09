import { useEffect, useState } from 'react'
import type { User } from 'firebase/auth'
import { cloudAvailable, cloudStore, localStore, signIn, signOutUser, watchUser, type Snapshot, type Store } from './store'
import { emptyProfile, type Profile } from './types'
import { latestWeight, todayLocal } from './logic'
import ProfileForm from './ProfileForm'
import TodayView from './TodayView'
import SettingsView from './SettingsView'

type Tab = 'today' | 'log' | 'progress' | 'setup'
const TABS: [Tab, string][] = [['today', 'Today'], ['log', 'Log'], ['progress', 'Progress'], ['setup', 'Setup']]

export default function App() {
  const cloud = cloudAvailable()
  const [user, setUser] = useState<User | null | undefined>(cloud ? undefined : null)
  const [store, setStore] = useState<Store | null>(cloud ? null : localStore())
  const [snap, setSnap] = useState<Snapshot>({ profile: emptyProfile(), weights: {}, pending: false })
  const [loaded, setLoaded] = useState(false)
  const [tab, setTab] = useState<Tab>('today')
  const [online, setOnline] = useState(navigator.onLine)

  useEffect(() => watchUser((u) => { setUser(u); setStore(u ? cloudStore(u.uid) : cloud ? null : localStore()) }), [cloud])
  useEffect(() => {
    if (!store) return
    setLoaded(false)
    return store.subscribe((s) => { setSnap(s); setLoaded(true) })
  }, [store])
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    addEventListener('online', on); addEventListener('offline', off)
    return () => { removeEventListener('online', on); removeEventListener('offline', off) }
  }, [])

  const saveProfile = (p: Profile, kg: number) => {
    store?.saveProfile(p)
    const latest = latestWeight(snap.weights)
    if (!latest || Math.abs(latest.kg - kg) > 0.05) store?.saveWeight(todayLocal(), kg)
  }

  if (cloud && user === undefined) return <div className="splash">Loading…</div>
  if (cloud && !user)
    return (
      <main className="signin">
        <h1 className="brand">FoodINC</h1>
        <p>Calories, macros and micronutrients, tracked against your goals.</p>
        <button className="primary" onClick={() => signIn().catch((e) => alert(String(e)))}>Sign in with Google</button>
      </main>
    )
  if (!loaded) return <div className="splash">Loading…</div>

  if (!snap.profile.onboarded)
    return (
      <main className="onboard">
        <h1 className="brand">FoodINC</h1>
        <p className="muted">A few details to estimate how many calories you burn in a day.</p>
        <ProfileForm profile={snap.profile} weightKg={latestWeight(snap.weights)?.kg ?? null} submitLabel="Get started" onSave={saveProfile} />
      </main>
    )

  const status = !store ? '' : store.mode === 'local' ? 'Saved on this device only' : !online ? 'Offline: will sync' : snap.pending ? 'Saving…' : 'Synced'

  return (
    <div className="app">
      <header className="top">
        <span className="brand">FoodINC</span>
        <span className={`status ${online ? '' : 'off'}`}>{status}</span>
      </header>
      <main className="view">
        {tab === 'today' && <TodayView profile={snap.profile} weights={snap.weights} onWeight={(d, kg) => store?.saveWeight(d, kg)} />}
        {tab === 'log' && <section><h1>Log</h1><div className="empty"><p className="muted">Food search, barcode scanning and custom foods arrive in the next step.</p></div></section>}
        {tab === 'progress' && <section><h1>Progress</h1><div className="empty"><p className="muted">Goals, weight trend and feedback arrive in step 3.</p></div></section>}
        {tab === 'setup' && <SettingsView profile={snap.profile} weights={snap.weights} user={user ?? null} cloud={cloud} onSave={saveProfile} onSignOut={() => signOutUser()} />}
      </main>
      <nav className="tabs">
        {TABS.map(([t, label]) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{label}</button>)}
      </nav>
    </div>
  )
}
