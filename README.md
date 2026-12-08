# ParkIt — 3D Daily Precision Parking

**ParkIt** is a bite-sized 3D precision parking daily game built natively for Reddit with **Devvit Web**, **Three.js**, **Express**, and **Devvit Redis**. All 3D models, procedural textures, environments, and Web Audio sound effects are generated in code with zero external media assets.

## How to Play
1. **Daily Challenges (Car & Truck)**:
   - Every UTC day brings a fresh **Daily Car** challenge (from a 55-map shuffled cycle) and a fresh **Daily Truck & Trailer** challenge (from a 57-map shuffled cycle) — completely separate from Practice so everyone on Reddit plays the same fresh maps each day.
   - Preview today's maps in the interactive **3D Map Explorer** before driving, check the parking tip (**Backward parking** or **Forward or backward parking**), and pull smoothly into the glowing parking spot.
   - You have **3 attempts max per day** for Daily Car and **3 attempts max per day** for Daily Truck. Your **best score** counts.
2. **Scoring (50–1,000 pts)**:
   - Every run is scored transparently from **Finish (+300)** + **Time vs Target (+40 to +400)** + **Parking Alignment (0 to +200)** + **Bumps (+100 clean bonus or -35 per hit, plus a +5s time penalty per bump)**.
   - Best daily scores accumulate into separate **Car** and **Truck** cumulative totals.
3. **Leaderboards & Ghost Replays**:
   - Compete on 4 live Redis leaderboards: **Daily Challenge (Car / Truck)** and **Total Points (Car / Truck)**, and race against your own personal-best ghost replay.
4. **Practice Mode (Dedicated Levels + Free Roam)**:
   - Sharpen your skills on **6 dedicated Car Practice Lots** and **4 dedicated Truck & Trailer Practice Docks** (separate from the Daily Challenge pool), or cruise freely in **Downtown City** (Car) and **Harbor Port** (Truck & Trailer) Free Roam.
5. **Garage & Shop**:
   - Earn coins from Daily Challenges and Practice runs to unlock **6 Cars**, **5 Truck Cabs**, and **5 Trailers** with an interactive 360° 3D showroom preview.

## Controls
- **Desktop**: `W`/`S` or `↑`/`↓` Forward/Reverse, `A`/`D` or `←`/`→` Steer, `Space` Brake, `Drag` or `Q`/`E` Orbit Camera, `C` Reset Camera, `R` Restart, `O` Settings.
- **Mobile / Touch**: On-screen **Arrows** (default) or **Steering Wheel** (switchable in Settings, with Auto or Sticky wheel return), Forward / Backward / Brake pedals, 1-finger drag to orbit camera, pinch to zoom.

## Reddit Devvit Web Integration
- **Inline & Expanded Mode**: Clean non-scrolling inline launch card inside the Reddit feed that transitions smoothly into full-screen Expanded Mode on play (PC & Mobile).
- **Authoritative Devvit Redis Persistence**: Per-user isolated profiles (`coins`, `owned`/`equipped` vehicles, streaks, practice records, daily attempts, ghost replays, and daily/cumulative sorted-set leaderboards) with server-side run/trajectory verification, rate limiting, and daily practice coin caps.
- **Verified Reddit Score Sharing**: Clicking **Share Score** posts a server-generated scorecard comment as the user (`runAs: 'USER'`) with rate limiting (and clipboard fallback outside Reddit).
- **Moderator Menu Action**: Subreddit moderators can create new ParkIt posts via `Create ParkIt Post`.

## Local Development & Deployment
```powershell
npm install
npm run dev       # Local Vite dev server + JSON-backed local Redis API
npm run build     # Builds dist/client and dist/server/index.cjs
npm run preview   # Preview production build locally with API middleware

npx devvit login
npm run devvit:upload
npx devvit install r/<your-test-subreddit>
```

For full technical details on the rendering pipeline, vehicle physics, level pools, API endpoints, and Redis schema, see [ARCHITECTURE.md](./ARCHITECTURE.md).
