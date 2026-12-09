# FoodINC

Track calories, macros and micronutrients against your goals. Installable PWA, phone-first. Live at https://foodinc.vercel.app

## Features

- Onboarding estimates maintenance calories (Mifflin-St Jeor × activity), imperial/metric toggle
- Food logging by meal: USDA search, camera barcode scan (Open Food Facts, then USDA), recents, custom foods
- Today dashboard: calories left, macros, and the micronutrients each person chooses to track
- Goals: lose / maintain / gain at realistic paces, goal weight, macro and micro target overrides
- Progress: smoothed weight trend, weekly rate, rule-based feedback (pace, intake, protein, micros, consistency) that can learn a corrected maintenance from weigh-ins
- Suggestions: foods and a simple plate that fill what's left today (`src/recommend.ts`, built-in list in `src/data/foods.ts` plus your recent foods)
- Export: copy a 2-week summary for any AI chat, daily totals CSV, food log CSV, full JSON

## Run locally

    npm install
    npm run dev
    npm test

`VITE_LOCAL_ONLY=1 npm run dev` skips sign-in and saves to the browser only. `/api/food` is a Vercel function; locally, food search needs `vercel dev`.

## Stack

- React + Vite PWA (vite-plugin-pwa), same look as ProgOVLD
- Firebase Auth (Google) and Firestore with offline persistence; `firestore.rules` limits each user to `users/{uid}/...`
- `api/food.ts`: USDA FoodData Central (key in Vercel env `FDC_API_KEY`) and Open Food Facts, normalized to nutrients per 100 g
