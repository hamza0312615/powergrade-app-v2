// ============================================================
//  FIREBASE CONFIG — paste the real config here to go live.
// ============================================================
//  Until a real config is pasted below, Firebase is OFF and the
//  app behaves exactly as it did before (fully offline, no
//  login, nothing uploaded). See FIREBASE_SETUP.md.
//
//  To go live, replace `null` with the config object from
//  Firebase Console > Project settings > Your apps > Web app:
//
//  export const firebaseConfig = {
//    apiKey: '...',
//    authDomain: 'your-project.firebaseapp.com',
//    projectId: 'your-project',
//    storageBucket: 'your-project.appspot.com',
//    messagingSenderId: '...',
//    appId: '...',
//  }
//
//  This web config is not a secret — access is controlled by
//  Firestore security rules (see firestore.rules), not by
//  hiding these values.
// ============================================================

export const firebaseConfig = {
  apiKey: 'AIzaSyDfFrXkLzHpERmJ0fmpO9BCkSH7wLh-g2U',
  authDomain: 'powergrade-b3982.firebaseapp.com',
  projectId: 'powergrade-b3982',
  storageBucket: 'powergrade-b3982.firebasestorage.app',
  messagingSenderId: '129699971541',
  appId: '1:129699971541:web:ce1af8225941d661d6fd5c',
}

export const isFirebaseConfigured = Boolean(
  firebaseConfig && firebaseConfig.apiKey && firebaseConfig.projectId,
)
