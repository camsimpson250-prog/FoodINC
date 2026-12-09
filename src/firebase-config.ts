// Firebase web config. These values are public by design; access is protected by firestore.rules.
// VITE_LOCAL_ONLY=1 runs without sign-in (data stays in this browser), handy for local testing.
export const firebaseConfig: Record<string, string> | null = import.meta.env.VITE_LOCAL_ONLY ? null : {
  apiKey: 'AIzaSyB_rH7ehINshyluNVamxLljzZpje5nxeJk',
  // Sign-in runs through this app's own domain (see vercel.json) so it works in iOS Safari and the installed app.
  authDomain: location.hostname.endsWith('vercel.app') ? location.host : 'foodinc-9b23b.firebaseapp.com',
  projectId: 'foodinc-9b23b',
  storageBucket: 'foodinc-9b23b.firebasestorage.app',
  messagingSenderId: '106044944036',
  appId: '1:106044944036:web:dda1ad0ab8f19060130031',
}
