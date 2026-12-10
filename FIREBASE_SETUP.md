# PowerGrade — Firebase setup (optional Google sign-in + test sync)

Firebase is **optional**. Until the steps below are done, the app behaves
exactly as before: fully offline, no login, nothing uploaded. Even after
setup, login is never required — every feature works signed-out, and sync
runs in the background only. Only **real** tests sync; demo/seed data is
never uploaded.

## Go-live checklist

1. **Create the Firebase project** (Firebase Console, user's Google account):
   - Add a **Web app** to the project and copy its `firebaseConfig` object.
   - Authentication → Sign-in method → enable **Google**.
   - Firestore Database → create database (production mode).
2. **Paste the config** into `src/lib/firebaseConfig.js`, replacing
   `export const firebaseConfig = null` with the real object (the file shows
   the exact shape). The web config is not a secret; access is controlled
   by security rules.
3. **Deploy the security rules**: Firestore → Rules → paste the contents of
   `firestore.rules` (repo root) → Publish. Rules restrict each user to
   `users/{their-uid}/tests/*` only.
4. **Authorize the demo domains** (critical — Google sign-in popups fail
   with `auth/unauthorized-domain` otherwise):
   Authentication → Settings → **Authorized domains** → add every origin
   the app is opened from, for example:
   - `localhost` (already authorized by default)
   - the PC's LAN IP / hostname used for the :8080 demo serve
     (note: Firebase authorized domains are hostnames — a raw LAN IP may
     be rejected by the console; if so, use the Tailscale hostname below)
   - the Tailscale MagicDNS hostname of the PC (e.g. `ranahamzapc.<tailnet>.ts.net`)
   - `powergrade-app.ai.studio` (published AI Studio copy), if sign-in is
     wanted there too
5. **Rebuild + re-serve** the app (`npm run build`) and test sign-in once
   on the exact device/origin used for the demo.

## How sync behaves

- Signed out / offline / Firebase unconfigured: tests save on-device only,
  exactly as today. No prompts, no login wall.
- Signed in + online: each new real test uploads to
  `users/{uid}/tests/{testId}` in the background, including its real sweep
  `points` and honest `source` flag. Tests saved earlier while signed out
  are queued on sign-in.
- Offline while signed in: tests queue in localStorage
  (`powergrade.syncQueue.v1`) and flush automatically when back online.
  Home shows "N tests will sync when online" / "Synced".
- Sync failures never block or crash a test; the queue simply retries on
  the next sign-in, save, or reconnect.
- Deleting a test on-device does not currently delete the cloud copy
  (deliberate: no destructive sync before the hackathon).

## Files

- `src/lib/firebaseConfig.js` — the single place the config lives.
- `src/lib/firebase.js` — lazy-loaded auth + sync engine (inert when
  unconfigured; the `firebase` package is code-split out of first paint).
- `src/components/AccountSync.jsx` — Home card (invisible until configured).
- `firestore.rules` — security rules to paste into the console.
