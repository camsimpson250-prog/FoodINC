import { initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth'
import { collection, deleteDoc, doc, initializeFirestore, onSnapshot, persistentLocalCache, persistentMultipleTabManager, setDoc, type Firestore } from 'firebase/firestore'
import { firebaseConfig } from './firebase-config'
import { emptyProfile, type Profile, type WeightLog } from './types'

export interface Snapshot { profile: Profile; weights: WeightLog; pending: boolean }
export type Listener = (s: Snapshot) => void

export interface Store {
  mode: 'cloud' | 'local'
  subscribe(cb: Listener): () => void
  saveProfile(p: Profile): void
  saveWeight(date: string, kg: number | null): void
}

/* ---------- local (no Firebase config) ---------- */
const LKEY = 'foodinc-v1'
function readLocal(): { profile: Profile; weights: WeightLog } {
  try {
    const v = JSON.parse(localStorage.getItem(LKEY) || '')
    return { profile: { ...emptyProfile(), ...v.profile }, weights: v.weights ?? {} }
  } catch {
    return { profile: emptyProfile(), weights: {} }
  }
}

export function localStore(): Store {
  let state = readLocal()
  const subs = new Set<Listener>()
  const snap = () => ({ ...state, pending: false })
  const emit = () => {
    try { localStorage.setItem(LKEY, JSON.stringify(state)) } catch { /* storage full or blocked */ }
    subs.forEach((cb) => cb(snap()))
  }
  return {
    mode: 'local',
    subscribe(cb) { subs.add(cb); cb(snap()); return () => subs.delete(cb) },
    saveProfile(p) { state = { ...state, profile: p }; emit() },
    saveWeight(date, kg) { const w = { ...state.weights }; if (kg == null) delete w[date]; else w[date] = kg; state = { ...state, weights: w }; emit() },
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
  const report = (e: unknown) => console.error('Save failed', e)
  return {
    mode: 'cloud',
    subscribe(cb) {
      let profile = emptyProfile()
      let weights: WeightLog = {}
      let pending = false
      const emit = () => cb({ profile, weights, pending })
      const u1 = onSnapshot(pdoc, { includeMetadataChanges: true }, (s) => {
        profile = { ...emptyProfile(), ...(s.data() as Partial<Profile> | undefined) }
        pending = s.metadata.hasPendingWrites
        emit()
      }, report)
      const u2 = onSnapshot(wcol, (s) => {
        weights = Object.fromEntries(s.docs.map((d) => [d.id, (d.data() as { kg: number }).kg]))
        emit()
      }, report)
      return () => { u1(); u2() }
    },
    // Writes are not awaited: offline they queue on the device and sync later.
    saveProfile(p) { setDoc(pdoc, clean(p)).catch(report) },
    saveWeight(date, kg) { (kg == null ? deleteDoc(doc(wcol, date)) : setDoc(doc(wcol, date), { kg })).catch(report) },
  }
}
