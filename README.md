# FoodINC

Track calories, macros and micronutrients against your goals. Installable PWA, phone-first.

## Run locally

    npm install
    npm run dev
    npm test

Without a Firebase config (`src/firebase-config.ts`) the app saves to this device only.

## Stack

- React + Vite, installable as a PWA (vite-plugin-pwa), same look as ProgOVLD
- Firebase Auth (Google sign-in) and Firestore with offline persistence
- `firestore.rules`: each user reads and writes only `users/{uid}/...`
- Maintenance calories: Mifflin-St Jeor x activity factor (`src/logic.ts`)
