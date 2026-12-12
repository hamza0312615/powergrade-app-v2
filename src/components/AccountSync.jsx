import React, { useEffect, useState } from 'react'
import {
  getFirebaseState, onFirebaseStateChange, initFirebaseAuth,
  signInWithGoogle, signOutUser, queueExistingRealTests,
} from '../lib/firebase.js'
import { loadHistory } from '../lib/storage.js'
import { useLang } from '../lib/i18n.jsx'

// Optional account + cloud sync card (Home, below the main content).
// Renders NOTHING while Firebase is unconfigured, so the demo looks and
// behaves exactly as before until a real config is pasted in.
// Login is never required: every feature works signed-out and offline.
export default function AccountSync() {
  const { t } = useLang()
  const [fb, setFb] = useState(getFirebaseState)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    initFirebaseAuth()
    return onFirebaseStateChange(setFb)
  }, [])

  if (fb.status === 'unconfigured') return null

  const signedIn = fb.status === 'signed-in'
  const syncLabel = !signedIn
    ? t('Signed out — tests save on this phone only')
    : fb.syncState === 'syncing'
      ? t('Syncing tests…')
      : fb.pendingCount > 0
        ? t(fb.pendingCount === 1 ? '{n} test will sync when online' : '{n} tests will sync when online', { n: fb.pendingCount })
        : t('Synced')

  const handleSignIn = async () => {
    setBusy(true)
    try {
      await signInWithGoogle()
      // Tests saved while signed out join the sync queue too.
      queueExistingRealTests(loadHistory())
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">{t('ACCOUNT & CLOUD SYNC')}</p>
          <p className="text-[13.5px] font-semibold text-navy mt-1 truncate">
            {signedIn ? (fb.user.displayName || fb.user.email || t('Signed in')) : t('Optional — app works fully without it')}
          </p>
          <p className="text-[12px] text-warmgrey mt-0.5">{syncLabel}</p>
        </div>
        {signedIn ? (
          <button
            onClick={() => signOutUser()}
            className="shrink-0 py-2.5 px-4 rounded-full border-2 border-[#F0E2C4] text-navy text-[13px] font-bold"
          >
            {t('Sign out')}
          </button>
        ) : (
          <button
            onClick={handleSignIn}
            disabled={busy}
            className="shrink-0 py-2.5 px-4 rounded-full btn-amber text-[13px] shadow-warmSm disabled:opacity-60"
          >
            {busy ? t('Opening…') : t('Sign in with Google')}
          </button>
        )}
      </div>
      {fb.error && (
        <p className="text-[12px] font-semibold text-amber-text mt-2.5" role="alert">{t(fb.error)}</p>
      )}
    </section>
  )
}
