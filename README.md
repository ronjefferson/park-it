# ParkIt - 3D Daily Precision Parking

**ParkIt** is a 3D Three.js precision parking time-trial game with a built-in **Reddit Devvit Web** Node/Express + Redis backend.

## Features
- **Deterministic Daily Challenges (`YYYY-MM-DD` UTC)**: Same Daily Car and Daily Truck challenge for every player each day across a 61-day shuffled cycle, with 3 attempts max per vehicle, best-score tracking, and separate Daily & Total Cumulative Points leaderboards.
- **122 Fixed Levels + Free Roam**: 61 Car levels (`Level 1a`–`61a`) + Downtown City Free Roam and 61 Truck levels (`Level 1b`–`61b`) + Harbor Port Free Roam with Ackermann steering and fifth-wheel trailer physics.
- **Per-Level Points & Economy**: Scores each run (`50–1,000 pts`) from time vs par, parking alignment quality, and clean driving (`+5s` bump penalty), awarding coins to unlock 3D car, truck cab, and trailer models in the Garage showroom.
- **Reddit Devvit Web Native**: Expanded Mode fullscreen focus on PC & Mobile (`@devvit/web/client`), Redis persistence (`@devvit/web/server`), native Reddit scorecard comments, and moderator post creation.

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
