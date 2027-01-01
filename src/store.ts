import { initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth'
import { collection, deleteDoc, doc, initializeFirestore, onSnapshot, persistentLocalCache, persistentMultipleTabManager, query, setDoc, where, type Firestore } from 'firebase/firestore'
import { firebaseConfig } from './firebase-config'
import { emptyProfile, type Batch, type Entry, type Food, type Profile, type SavedMeal, type WeightLog } from './types'

export interface Snapshot { profile: Profile; weights: WeightLog; entries: Entry[]; foods: Food[]; meals: SavedMeal[]; batches: Batch[]; pending: boolean }
export type Listener = (s: Snapshot) => void

export interface Store {
  mode: 'cloud' | 'local'
  subscribe(cb: Listener): () => void
  saveProfile(p: Profile): void
  saveWeight(date: string, kg: number | null): void
  saveEntry(e: Entry): void
  deleteEntry(id: string): void
  saveFood(f: Food): void
  deleteFood(id: string): void
  saveMeal(m: SavedMeal): void
  deleteMeal(id: string): void
  saveBatch(b: Batch): void
  deleteBatch(id: string): void
}

export const emptySnapshot = (): Snapshot => ({ profile: emptyProfile(), weights: {}, entries: [], foods: [], meals: [], batches: [], pending: false })
const fixProfile = (p?: Partial<Profile>): Profile => ({ ...emptyProfile(), ...p })
// Firestore ids can't contain '/'.
const docId = (id: string) => id.replace(/\//g, '_')

/** How far back food entries are loaded (enough for weekly and monthly trends). */
export const HISTORY_DAYS = 120
const since = () => new Date(Date.now() - HISTORY_DAYS * 864e5).toISOString().slice(0, 10)

/* ---------- local (no Firebase config) ---------- */
const LKEY = 'foodinc-v1'
interface Local { profile: Profile; weights: WeightLog; entries: Record<string, Entry>; foods: Record<string, Food>; meals: Record<string, SavedMeal>; batches: Record<string, Batch> }
function readLocal(): Local {
  try {
    const v = JSON.parse(localStorage.getItem(LKEY) || '')
    return { profile: fixProfile(v.profile), weights: v.weights ?? {}, entries: v.entries ?? {}, foods: v.foods ?? {}, meals: v.meals ?? {}, batches: v.batches ?? {} }
  } catch {
    return { profile: emptyProfile(), weights: {}, entries: {}, foods: {}, meals: {}, batches: {} }
  }
}

export function localStore(): Store {
  let s = readLocal()
  const subs = new Set<Listener>()
  const snap = (): Snapshot => ({ profile: s.profile, weights: s.weights, entries: Object.values(s.entries), foods: Object.values(s.foods), meals: Object.values(s.meals), batches: Object.values(s.batches), pending: false })
  const emit = () => {
    try { localStorage.setItem(LKEY, JSON.stringify(s)) } catch { /* storage full or blocked */ }
    subs.forEach((cb) => cb(snap()))
  }
  const without = <T,>(r: Record<string, T>, id: string) => { const c = { ...r }; delete c[id]; return c }
  return {
    mode: 'local',
    subscribe(cb) { subs.add(cb); cb(snap()); return () => subs.delete(cb) },
    saveProfile(p) { s = { ...s, profile: p }; emit() },
    saveWeight(date, kg) { s = { ...s, weights: kg == null ? without(s.weights, date) : { ...s.weights, [date]: kg } }; emit() },
    saveEntry(e) { s = { ...s, entries: { ...s.entries, [e.id]: e } }; emit() },
    deleteEntry(id) { s = { ...s, entries: without(s.entries, id) }; emit() },
    saveFood(f) { s = { ...s, foods: { ...s.foods, [f.id]: f } }; emit() },
    deleteFood(id) { s = { ...s, foods: without(s.foods, id) }; emit() },
    saveMeal(m) { s = { ...s, meals: { ...s.meals, [m.id]: m } }; emit() },
    deleteMeal(id) { s = { ...s, meals: without(s.meals, id) }; emit() },
    saveBatch(b) { s = { ...s, batches: { ...s.batches, [b.id]: b } }; emit() },
    deleteBatch(id) { s = { ...s, batches: without(s.batches, id) }; emit() },
  }
}

/* ---------- Firebase ---------- */
let fb: { db: Firestore; auth: ReturnType<typeof getAuth> } | null = null
function firebase() {
  if (!firebaseConfig) return null
  if (!fb) {
    const app = initializeApp(firebaseConfig)
    const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
    fb = { db, auth: getAuth(app) }
  }
  return fb
}

export const cloudAvailable = () => firebaseConfig != null

export function watchUser(cb: (u: User | null) => void) {
  const f = firebase()
  if (!f) { cb(null); return () => {} }
  return onAuthStateChanged(f.auth, cb)
}

export async function signIn() {
  const f = firebase()
  if (!f) return
  const provider = new GoogleAuthProvider()
  try {
    await signInWithPopup(f.auth, provider)
  } catch (e: unknown) {
    const code = (e as { code?: string }).code
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-environment') await signInWithRedirect(f.auth, provider)
    else throw e
  }
}

export const signOutUser = () => { const f = firebase(); return f ? signOut(f.auth) : Promise.resolve() }

const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) // Firestore rejects undefined

export function cloudStore(uid: string): Store {
  const { db } = firebase()!
  const pdoc = doc(db, 'users', uid, 'meta', 'profile')
  const wcol = collection(db, 'users', uid, 'weights')
  const ecol = collection(db, 'users', uid, 'entries')
  const fcol = collection(db, 'users', uid, 'foods')
  const mcol = collection(db, 'users', uid, 'meals')
  const bcol = collection(db, 'users', uid, 'batches')
  const report = (e: unknown) => console.error('Save failed', e)
  return {
    mode: 'cloud',
    subscribe(cb) {
      const s = emptySnapshot()
      const pend = { p: false, e: false }
      const emit = () => cb({ ...s, pending: pend.p || pend.e })
      const unsubs = [
        onSnapshot(pdoc, { includeMetadataChanges: true }, (d) => { s.profile = fixProfile(d.data() as Partial<Profile> | undefined); pend.p = d.metadata.hasPendingWrites; emit() }, report),
        onSnapshot(wcol, (q) => { s.weights = Object.fromEntries(q.docs.map((d) => [d.id, (d.data() as { kg: number }).kg])); emit() }, report),
        onSnapshot(query(ecol, where('date', '>=', since())), { includeMetadataChanges: true }, (q) => { s.entries = q.docs.map((d) => d.data() as Entry); pend.e = q.metadata.hasPendingWrites; emit() }, report),
        onSnapshot(fcol, (q) => { s.foods = q.docs.map((d) => d.data() as Food); emit() }, report),
        onSnapshot(mcol, (q) => { s.meals = q.docs.map((d) => d.data() as SavedMeal); emit() }, report),
        onSnapshot(bcol, (q) => { s.batches = q.docs.map((d) => d.data() as Batch); emit() }, report),
      ]
      return () => unsubs.forEach((u) => u())
    },
    // Writes are not awaited: offline they queue on the device and sync later.
    saveProfile(p) { setDoc(pdoc, clean(p)).catch(report) },
    saveWeight(date, kg) { (kg == null ? deleteDoc(doc(wcol, date)) : setDoc(doc(wcol, date), { kg })).catch(report) },
    saveEntry(e) { setDoc(doc(ecol, docId(e.id)), clean(e)).catch(report) },
    deleteEntry(id) { deleteDoc(doc(ecol, docId(id))).catch(report) },
    saveFood(f) { setDoc(doc(fcol, docId(f.id)), clean(f)).catch(report) },
    deleteFood(id) { deleteDoc(doc(fcol, docId(id))).catch(report) },
    saveMeal(m) { setDoc(doc(mcol, m.id), clean(m)).catch(report) },
    deleteMeal(id) { deleteDoc(doc(mcol, id)).catch(report) },
    saveBatch(b) { setDoc(doc(bcol, b.id), clean(b)).catch(report) },
    deleteBatch(id) { deleteDoc(doc(bcol, id)).catch(report) },
  }
}
