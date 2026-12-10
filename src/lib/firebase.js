// Optional Firebase: Google sign-in + Firestore test sync.
//
// Hard rules (hackathon demo safety):
//  - Login is OPTIONAL. The app works 100% signed-out and offline.
//  - With no real config (see firebaseConfig.js) this module is inert:
//    nothing loads, nothing uploads, UI shows nothing.
//  - The firebase package itself is lazy-loaded (dynamic import) only
//    when configured, so the demo bundle/first paint is unaffected
//    while Firebase is off.
//  - Sync is background-only. Every failure is caught; a sync problem
//    can never block, crash, or delay a test flow.
//  - Only REAL tests sync. Demo/seed records are never uploaded.
//  - Offline tests queue in localStorage and sync when signed in +
//    online again.

import { firebaseConfig, isFirebaseConfigured } from './firebaseConfig.js'

const QUEUE_KEY = 'powergrade.syncQueue.v1'
const SYNCED_KEY = 'powergrade.syncedIds.v1'

// status: 'unconfigured' | 'signed-out' | 'signed-in'
// syncState: 'idle' | 'syncing' | 'synced' | 'pending'
let state = {
  status: isFirebaseConfigured ? 'signed-out' : 'unconfigured',
  user: null, // { uid, displayName, email }
  syncState: 'idle',
  pendingCount: 0,
  error: null,
}
const listeners = new Set()

function emit() {
  for (const fn of listeners) {
    try { fn(state) } catch { /* listener errors never break sync */ }
  }
}
function setState(patch) {
  state = { ...state, ...patch }
  emit()
}

export function getFirebaseState() { return state }
export function onFirebaseStateChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

// ---------- local queue ----------
function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    const parsed = raw ? JSON.parse(raw) : fallback
    return parsed ?? fallback
  } catch { return fallback }
}
function writeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* full/blocked: sync simply retries later */ }
}
const loadQueue = () => {
  const q = readJson(QUEUE_KEY, [])
  return Array.isArray(q) ? q.filter((r) => r && typeof r.id === 'string') : []
}
const loadSyncedIds = () => {
  const s = readJson(SYNCED_KEY, [])
  return new Set(Array.isArray(s) ? s : [])
}

function refreshPending() {
  const n = loadQueue().length
  setState({
    pendingCount: n,
    syncState: state.status === 'signed-in'
      ? (n > 0 ? 'pending' : (state.syncState === 'syncing' ? 'syncing' : 'synced'))
      : state.syncState,
  })
}

// Firestore rejects undefined values; strip them (and functions) deeply.
function sanitize(value) {
  if (Array.isArray(value)) return value.map(sanitize)
  if (value && typeof value === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined && typeof v !== 'function') out[k] = sanitize(v)
    }
    return out
  }
  return value
}

const isRealTest = (r) => r && !r.demo && r.source !== 'demo'

// Queue a saved test for background sync. Called from storage.addTest.
// Fire-and-forget: never throws, never blocks.
export function queueTestForSync(record) {
  try {
    if (!isFirebaseConfigured || !isRealTest(record)) return
    const synced = loadSyncedIds()
    if (synced.has(record.id)) return
    const queue = loadQueue()
    if (!queue.some((r) => r.id === record.id)) {
      queue.push(sanitize(record))
      writeJson(QUEUE_KEY, queue)
    }
    refreshPending()
    flushQueue()
  } catch { /* sync must never break saving a test */ }
}

// Queue every real local test not yet synced (e.g. right after sign-in,
// so tests done while signed out still reach the cloud).
export function queueExistingRealTests(history) {
  try {
    if (!isFirebaseConfigured || !Array.isArray(history)) return
    for (const record of history) queueTestForSync(record)
  } catch { /* background only */ }
}

// ---------- lazy firebase ----------
let fbPromise = null
function loadFirebase() {
  if (!isFirebaseConfigured) return Promise.resolve(null)
  if (!fbPromise) {
    fbPromise = (async () => {
      const [{ initializeApp }, authMod, fsMod] = await Promise.all([
        import('firebase/app'),
        import('firebase/auth'),
        import('firebase/firestore'),
      ])
      const app = initializeApp(firebaseConfig)
      return { app, auth: authMod.getAuth(app), db: fsMod.getFirestore(app), authMod, fsMod }
    })().catch((err) => {
      fbPromise = null
      setState({ error: 'Cloud sync unavailable right now. Tests still save on this phone.' })
      throw err
    })
  }
  return fbPromise
}

let flushing = false
async function flushQueue() {
  if (flushing || !isFirebaseConfigured || state.status !== 'signed-in' || !state.user) return
  const queue = loadQueue()
  if (queue.length === 0) { refreshPending(); return }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setState({ syncState: 'pending', pendingCount: queue.length })
    return
  }
  flushing = true
  setState({ syncState: 'syncing', pendingCount: queue.length })
  try {
    const fb = await loadFirebase()
    if (!fb) return
    const uid = state.user.uid
    const synced = loadSyncedIds()
    const remaining = []
    for (const record of queue) {
      try {
        const ref = fb.fsMod.doc(fb.db, 'users', uid, 'tests', record.id)
        await fb.fsMod.setDoc(ref, {
          ...sanitize(record),
          source: record.source || 'box', // honest source, never relabelled
          demo: false,
          syncedAt: fb.fsMod.serverTimestamp(),
        }, { merge: true })
        synced.add(record.id)
      } catch {
        remaining.push(record) // keep for next online/sign-in flush
      }
    }
    writeJson(QUEUE_KEY, remaining)
    writeJson(SYNCED_KEY, [...synced])
    setState({
      pendingCount: remaining.length,
      syncState: remaining.length > 0 ? 'pending' : 'synced',
      error: remaining.length > 0 ? 'Some tests will sync when you are back online.' : null,
    })
  } catch {
    setState({ syncState: 'pending', pendingCount: loadQueue().length })
  } finally {
    flushing = false
  }
}

// ---------- auth ----------
let authStarted = false
export function initFirebaseAuth() {
  if (!isFirebaseConfigured || authStarted) return
  authStarted = true
  loadFirebase()
    .then((fb) => {
      if (!fb) return
      fb.authMod.onAuthStateChanged(fb.auth, (user) => {
        if (user) {
          setState({
            status: 'signed-in',
            user: { uid: user.uid, displayName: user.displayName, email: user.email },
            error: null,
          })
          flushQueue()
        } else {
          setState({ status: 'signed-out', user: null, syncState: 'idle' })
          refreshPending()
        }
      })
    })
    .catch(() => { /* error already surfaced in state; app continues offline */ })

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => flushQueue())
  }
}

export async function signInWithGoogle() {
  if (!isFirebaseConfigured) return
  setState({ error: null })
  try {
    const fb = await loadFirebase()
    if (!fb) return
    const provider = new fb.authMod.GoogleAuthProvider()
    await fb.authMod.signInWithPopup(fb.auth, provider)
    // onAuthStateChanged updates state + flushes the queue.
  } catch (err) {
    const code = err && err.code ? String(err.code) : ''
    setState({
      error: code.includes('popup-closed') || code.includes('cancelled')
        ? 'Sign-in cancelled. The app works fully without it.'
        : code.includes('unauthorized-domain')
          ? 'This web address is not yet authorized for sign-in (see FIREBASE_SETUP.md). The app works fully without it.'
          : 'Sign-in did not complete. The app works fully without it.',
    })
  }
}

export async function signOutUser() {
  if (!isFirebaseConfigured) return
  try {
    const fb = await loadFirebase()
    if (fb) await fb.authMod.signOut(fb.auth)
  } catch { /* signing out must never break the app */ }
}
