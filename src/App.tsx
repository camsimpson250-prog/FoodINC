import { useEffect, useMemo, useState } from 'react'
import type { User } from 'firebase/auth'
import { cloudAvailable, cloudStore, emptySnapshot, localStore, signIn, signOutUser, watchUser, type Snapshot, type Store } from './store'
import { MEAL_LABEL, type Batch, type Food, type Meal, type Profile } from './types'
import { dailyTargets, latestWeight, rid, todayLocal } from './logic'
import { mealIdea, suggest, type Need } from './recommend'
import { scale, sum } from './nutrients'
import { activeBatches, batchEntry, isBatchFood, newBatch, servingsText } from './leftovers'
import BatchSheet, { CookSheet } from './BatchSheet'
import LogViewDefault, { defaultMeal } from './LogView'
import ProfileForm from './ProfileForm'
import TodayView from './TodayView'
import SettingsView from './SettingsView'
import ProgressView from './ProgressView'

type Tab = 'today' | 'log' | 'progress' | 'setup'
const TABS: [Tab, string, string][] = [
  ['today', 'Today', 'M12 3a9 9 0 1 0 9 9M12 3v9h9'],
  ['log', 'Log', 'M6 3v6a2.5 2.5 0 0 0 5 0V3M8.5 11.5V21M17.5 21v-7H15V7c0-2.5 1-4 2.5-4z'],
  ['progress', 'Progress', 'M3 17l6-6 4 4 8-9M15 6h6v6'],
  ['setup', 'Setup', 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5v5M8 14.5v5'],
]

export default function App() {
  const cloud = cloudAvailable()
  const [user, setUser] = useState<User | null | undefined>(cloud ? undefined : null)
  const [store, setStore] = useState<Store | null>(cloud ? null : localStore())
  const [snap, setSnap] = useState<Snapshot>(emptySnapshot)
  const [loaded, setLoaded] = useState(false)
  const [tab, setTab] = useState<Tab>('today')
  const [online, setOnline] = useState(navigator.onLine)
  const [logDate, setLogDate] = useState(todayLocal)
  const [cooking, setCooking] = useState(false)
  const [open, setOpen] = useState<{ id: string; date: string; meal: Meal } | null>(null)
  const [toast, setToast] = useState<{ text: string; undo: () => void } | null>(null)
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 7000); return () => clearTimeout(t) }, [toast])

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
    for (const e of [...snap.entries].sort((a, b) => b.at - a.at)) if (!m.has(e.food.id) && !isBatchFood(e.food) && e.food.servings.length) m.set(e.food.id, e.food)
    return [...m.values()].slice(0, 30)
  }, [snap.entries])
  const ideasFor = (date: string) => { const n = needFor(date); return n ? suggest(n, recentFoods, 6) : [] }
  const todayNeed = needFor(todayLocal())
  const addIdeas = (list: { food: Food; g: number; label: string }[]) => {
    const date = todayLocal()
    const meal = defaultMeal()
    list.forEach((x, i) => store?.saveEntry({ id: `${date}-${rid()}`, date, meal, food: { id: x.food.id, name: x.food.name, brand: x.food.brand, source: x.food.source, per100: x.food.per100, servings: x.food.servings }, g: x.g, amount: `1 × ${x.label}`, at: Date.now() + i }))
  }

  const shelf = useMemo(() => activeBatches(snap.batches, snap.entries), [snap.batches, snap.entries])
  const notify = (text: string, undo: () => void) => setToast({ text, undo })
  const cook = (b: Batch, date = todayLocal(), meal = defaultMeal()) => { store?.saveBatch(b); setCooking(false); setOpen({ id: b.id, date, meal }) }
  const logBatch = (id: string) => {
    const x = shelf.find((s) => s.batch.id === id)
    if (!x) return
    const date = todayLocal(), meal = defaultMeal(), n = Math.min(1, x.left)
    const e = batchEntry(x.batch, n, date, meal, `${date}-${rid()}`)
    store?.saveEntry(e)
    notify(`Logged ${servingsText(n)} of ${x.batch.name} to ${MEAL_LABEL[meal].toLowerCase()}.`, () => store?.deleteEntry(e.id))
  }
  const opened = open && shelf.find((s) => s.batch.id === open.id)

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

  const status = !store ? '' : store.mode === 'local' ? 'Saved on this device only' : !online ? 'Offline: will sync' : snap.pending ? 'Saving…' : ''

  return (
    <div className="app">
      <header className="top">
        <span className="brand">FoodINC</span>
        <span className={`status ${online ? '' : 'off'}`}>{status}</span>
      </header>
      <main className="view" key={tab}>
        {tab === 'today' && <TodayView profile={snap.profile} weights={snap.weights} entries={snap.entries} onWeight={(d, kg) => store?.saveWeight(d, kg)} onLog={() => { setLogDate(todayLocal()); setTab('log') }} onProgress={() => setTab('progress')} ideas={todayNeed ? suggest(todayNeed, recentFoods, 4) : []} plate={todayNeed ? mealIdea(todayNeed) : null} onAdd={addIdeas}
          shelf={shelf} onLogBatch={logBatch} onOpenBatch={(id) => setOpen({ id, date: todayLocal(), meal: defaultMeal() })} onCook={() => setCooking(true)} />}
        {tab === 'log' && <LogViewDefault date={logDate} onDate={setLogDate} entries={snap.entries} foods={snap.foods} onSave={(e) => store?.saveEntry(e)} onDelete={(id) => store?.deleteEntry(id)} onSaveFood={(f) => store?.saveFood(f)} onDeleteFood={(id) => store?.deleteFood(id)} ideasFor={ideasFor} meals={snap.meals} onSaveMeal={(m) => store?.saveMeal(m)} onDeleteMeal={(id) => store?.deleteMeal(id)}
          batches={snap.batches} shelf={shelf} notify={notify} onOpenBatch={(id, date, meal) => setOpen({ id, date, meal })} onCook={(m, date, meal) => cook(newBatch(m, m.servings ?? 1, date, rid()), date, meal)} />}
        {tab === 'progress' && <ProgressView profile={snap.profile} weights={snap.weights} entries={snap.entries} onGoal={(goal) => store?.saveProfile({ ...snap.profile, goal })} onWeight={(d, kg) => store?.saveWeight(d, kg)} />}
        {tab === 'setup' && <SettingsView profile={snap.profile} weights={snap.weights} user={user ?? null} cloud={cloud} onSave={saveProfile} onProfile={(p) => store?.saveProfile(p)} entries={snap.entries} foods={snap.foods} onSignOut={() => signOutUser()} />}
      </main>
      {cooking && <CookSheet meals={snap.meals} localFoods={[...snap.foods, ...recentFoods]} onSaveMeal={(m) => store?.saveMeal(m)} onCook={(b) => cook(b)} onClose={() => setCooking(false)} />}
      {open && opened && (
        <BatchSheet key={open.id} batch={opened.batch} left={opened.left} entries={snap.entries} date={open.date} meal={open.meal} units={snap.profile.units} onClose={() => setOpen(null)}
          onLog={(e) => { store?.saveEntry(e); notify(`Logged ${opened.batch.name} to ${MEAL_LABEL[e.meal].toLowerCase()}.`, () => store?.deleteEntry(e.id)) }}
          onSave={(b) => store?.saveBatch(b)}
          onDone={() => { const b = opened.batch; store?.saveBatch({ ...b, done: true }); setOpen(null); notify(`${b.name} is off the shelf.`, () => store?.saveBatch(b)) }} />
      )}
      {toast && <div className="toast" role="status"><span>{toast.text}</span><button onClick={() => { toast.undo(); setToast(null) }}>Undo</button></div>}
      <nav className="tabs">
        {TABS.map(([t, label, icon]) => <button key={t} className={tab === t ? 'on' : ''} aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)}><svg viewBox="0 0 24 24" aria-hidden><path d={icon} /></svg>{label}</button>)}
      </nav>
    </div>
  )
}
