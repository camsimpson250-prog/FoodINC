import { useEffect, useMemo, useState } from 'react'
import type { User } from 'firebase/auth'
import { cloudAvailable, cloudStore, emptySnapshot, localStore, signIn, signOutUser, watchUser, type Snapshot, type Store } from './store'
import type { Food, Profile } from './types'
import { dailyTargets, latestWeight, rid, todayLocal } from './logic'
import { mealIdea, suggest, type Need } from './recommend'
import { scale, sum } from './nutrients'
import LogViewDefault, { defaultMeal } from './LogView'
import ProfileForm from './ProfileForm'
import TodayView from './TodayView'
import SettingsView from './SettingsView'
import ProgressView from './ProgressView'

type Tab = 'today' | 'log' | 'progress' | 'setup'
const TABS: [Tab, string][] = [['today', 'Today'], ['log', 'Log'], ['progress', 'Progress'], ['setup', 'Setup']]

export default function App() {
  const cloud = cloudAvailable()
  const [user, setUser] = useState<User | null | undefined>(cloud ? undefined : null)
  const [store, setStore] = useState<Store | null>(cloud ? null : localStore())
  const [snap, setSnap] = useState<Snapshot>(emptySnapshot)
  const [loaded, setLoaded] = useState(false)
  const [tab, setTab] = useState<Tab>('today')
  const [online, setOnline] = useState(navigator.onLine)
  const [logDate, setLogDate] = useState(todayLocal)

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

  // Suggestions: today's remaining targets, using built-in foods plus this person's own recent foods.
  const needFor = (date: string): Need | null => {
    const t = dailyTargets(snap.profile, snap.weights, date)
    if (!t) return null
    const eaten = sum(snap.entries.filter((e) => e.date === date).map((e) => scale(e.food.per100, e.g)))
    return { targets: t.values, eaten, micros: snap.profile.micros }
  }
  const recentFoods = useMemo(() => {
    const m = new Map<string, Food>()
    for (const e of [...snap.entries].sort((a, b) => b.at - a.at)) if (!m.has(e.food.id) && e.food.servings.length) m.set(e.food.id, e.food)
    return [...m.values()].slice(0, 30)
  }, [snap.entries])
  const ideasFor = (date: string) => { const n = needFor(date); return n ? suggest(n, recentFoods, 6) : [] }
  const todayNeed = needFor(todayLocal())
  const addIdeas = (list: { food: Food; g: number; label: string }[]) => {
    const date = todayLocal()
    const meal = defaultMeal()
    list.forEach((x, i) => store?.saveEntry({ id: `${date}-${rid()}`, date, meal, food: { id: x.food.id, name: x.food.name, brand: x.food.brand, source: x.food.source, per100: x.food.per100, servings: x.food.servings }, g: x.g, amount: `1 × ${x.label}`, at: Date.now() + i }))
  }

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
        {tab === 'today' && <TodayView profile={snap.profile} weights={snap.weights} entries={snap.entries} onWeight={(d, kg) => store?.saveWeight(d, kg)} onLog={() => { setLogDate(todayLocal()); setTab('log') }} onProgress={() => setTab('progress')} ideas={todayNeed ? suggest(todayNeed, recentFoods, 4) : []} plate={todayNeed ? mealIdea(todayNeed) : null} onAdd={addIdeas} />}
        {tab === 'log' && <LogViewDefault date={logDate} onDate={setLogDate} entries={snap.entries} foods={snap.foods} onSave={(e) => store?.saveEntry(e)} onDelete={(id) => store?.deleteEntry(id)} onSaveFood={(f) => store?.saveFood(f)} onDeleteFood={(id) => store?.deleteFood(id)} ideasFor={ideasFor} meals={snap.meals} onSaveMeal={(m) => store?.saveMeal(m)} onDeleteMeal={(id) => store?.deleteMeal(id)} />}
        {tab === 'progress' && <ProgressView profile={snap.profile} weights={snap.weights} entries={snap.entries} onGoal={(goal) => store?.saveProfile({ ...snap.profile, goal })} onWeight={(d, kg) => store?.saveWeight(d, kg)} />}
        {tab === 'setup' && <SettingsView profile={snap.profile} weights={snap.weights} user={user ?? null} cloud={cloud} onSave={saveProfile} onProfile={(p) => store?.saveProfile(p)} entries={snap.entries} foods={snap.foods} onSignOut={() => signOutUser()} />}
      </main>
      <nav className="tabs">
        {TABS.map(([t, label]) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{label}</button>)}
      </nav>
    </div>
  )
}
