# ParkIt - 3D Daily Precision Parking

**ParkIt** is a 3D Three.js precision parking time-trial game with a built-in **Reddit Devvit Web** Node/Express + Redis backend.

## Features
- **Deterministic Daily Challenges (`YYYY-MM-DD` UTC)**: Same Daily Car Lot and Daily Truck Dock for every player each day, with rotating lighting themes and daily streak tracking.
- **Car & Truck+Trailer Modes**: Ackermann steering cars across 6 practice lots and articulated semi-truck + trailer fifth-wheel physics across 4 freight yards.
- **Time-Attack Scoring**: Live drive timer with flat `+5s` per bump penalty applied at finish, alignment accuracy grade (`0-100%`), and personal-best Ghost Replays.
- **Garage & Economy**: Earn coins from speed, clean driving, and alignment to unlock and equip distinct 3D car, truck cab, and trailer models with a live 3D showroom preview.
- **Reddit Devvit Web Backend (`src/server/`)**:
  - Hosted natively on Reddit via `devvit.json` + Redis (`@devvit/web/server`).
  - Persists Daily Leaderboards (`Sorted Sets`), player coins, owned/equipped skins, streaks, practice records, and Ghost Replays, plus native Reddit scorecard comments and moderator post creation.

## Local Development
```bash
npm install
npm run dev          # Starts client + local Express/Redis API at http://localhost:5173
npm run build        # Builds dist/client and dist/server/index.cjs
```

## Deploying to Reddit (Devvit Web)
```bash
npx devvit login
npm run build
npx devvit upload
npx devvit playtest <your-test-subreddit>
```
