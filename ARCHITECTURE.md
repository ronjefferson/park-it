# ParkIt Architecture

ParkIt is a 3D precision parking daily game built with **Three.js**, **Vite**, and **Express**, packaged for **Reddit Devvit Web** (`@devvit/web`). All 3D geometry, procedural textures, UI styling, and Web Audio sound effects are generated locally at runtime with zero external media assets or third-party CDN requests.

---

## 1. High-Level System Overview

```mermaid
flowchart LR
  subgraph Client["Client (dist/client - Three.js + Vanilla JS)"]
    Main["src/main.js\nGame Loop, UI & Input"]
    Physics["src/physics.js\nAckermann & Trailer SAT"]
    Levels["src/levels.js + levelPack.js\nPractice (6+4), Daily (55+57) & Free Roam"]
    Daily["src/daily.js\nShuffled UTC Daily Bags"]
    Scene["src/scene.js + biomes.js + lowpoly.js\n3D Renderer & DataTextures"]
    Shop["src/shop.js + shopPreview.js\nCosmetics & 3D Showroom"]
    Audio["src/audio.js\nWeb Audio Synthesizer"]
    Comm["src/community.js\nAPI Adapter + User-Scoped Cache"]
    DevvitMode["src/devvitMode.js\nInline & Expanded Mode Handoff"]
  end

  subgraph Server["Server (dist/server/index.cjs - Express)"]
    Entry["src/server/index.js\nDevvit Server Entry"]
    App["src/server/app.js\nREST API & Devvit Triggers"]
    Store["src/server/storage.js\nRedis Schema, Anti-Cheat & Rate Limits"]
    LocalRedis["src/server/localRedis.js\nLocal Dev JSON-Backed Redis"]
  end

  Main --> Physics
  Main --> Levels
  Main --> Daily
  Main --> Scene
  Main --> Shop
  Main --> Audio
  Main --> Comm
  Main --> DevvitMode
  Comm -->|"/api/*"| App
  Entry --> App
  App --> Store
  Store -->|"Production"| Redis[("Devvit Redis")]
  Store -->|"Local Vite Dev/Preview"| LocalRedis
```

---

## 2. Repository Layout

| Path | Role |
| --- | --- |
| `index.html` | Application shell, Main Menu (Home / Play / Practice drilldown), Featured Daily Maps, Live 3D Map Explorer HUD, In-Game HUD (desktop & mobile controls), and Modals (Settings, Practice Levels, Leaderboard, Shop, Victory). |
| `devvit.json` | Reddit Devvit Web manifest (`dist/client`, `dist/server/index.cjs`, Redis & user-scoped Reddit permissions, `Create ParkIt Post` moderator menu item, `onAppInstall` trigger). |
| `vite.config.js` | Client build configuration (`dist/client`) and local backend middleware mounting `createParkItApp` + `LocalRedisStore` onto both `vite` dev and `vite preview`. |
| `vite.server.config.js` | Server SSR bundle configuration compiling `src/server/index.js` into a standalone CommonJS artifact (`dist/server/index.cjs`, Node 22 target). |
| `src/main.js` | `ParkItGame` controller: lifecycle, `requestAnimationFrame` simulation loop, HUD updates, menu breadcrumbs, inline/expanded launch handoff, Featured Daily 3D snapshots, Live 3D Map Explorer, modal flows, and keyboard/touch/mouse input. |
| `src/physics.js` | Vehicle specs (`CAR_SPEC`, `TRUCK_SPEC`), Ackermann steering & articulated fifth-wheel trailer kinematics (`stepVehiclePhysics`, `syncTrailerPose`), 2D OBB/SAT collision detection (`getOBBCorners`, `testOBBCollision`), parking evaluation (`evaluateParking`), and ghost frame interpolation (`sampleGhostPose`). |
| `src/levels.js` | Handcrafted starter Car (6) and Truck (4) levels, Free Roam world generators (`createFreeRoamLevel`, `createTruckFreeRoamLevel`), separate `PRACTICE_*` and `DAILY_*` level exports, `MODES` config, and OBB collider precomputation (`buildLevelColliders`). |
| `src/levelPack.js` | Builders for dedicated Practice packs (`buildPracticeCarLevels`, `buildPracticeTruckLevels`) and deterministic Daily Challenge pools: **55 Daily Car levels (`Level 1a`–`Level 55a`)** across 12 layout blueprints and **57 Daily Truck levels (`Level 1b`–`Level 57b`)** across 10 layout blueprints, with OBB/boundary integrity enforcement. |
| `src/daily.js` | UTC day indexing, weekly-deck lighting themes (`DAILY_THEMES`), biomes (`BIOMES`), seeded PRNG (`createSeededRng`), and independent Fisher-Yates shuffled daily cycle bags (`getDailyFixedLevel`, `generateDailyLevel`). |
| `src/scene.js` | `GameScene`: Three.js scene management, lighting/shadows, vehicle & trailer mesh builders (`buildShopPreviewMesh`), shared parking bay line rendering, traffic cones, tire marks, ghost meshes, camera follow/orbit/free-explore controls, and synchronous 3D level overview capture (`captureCurrentLevelOverview`). |
| `src/biomes.js` | Biome environment generators (`suburb`, `city`, `rural`, `industrial`, `coastal`) and Harbor Port / Downtown Free Roam world scenery (ships, STS cranes, chain-link fences, buildings, road markings, vegetation). |
| `src/lowpoly.js` | Procedural low-poly geometry helpers and mobile-safe procedural texture generators converted via `canvasToDataTexture()` into `THREE.DataTexture`. |
| `src/stylized.js` | Lofted vehicle body geometry (`createSculptedLoft`), flush window/fascia panels (`createFlushPanelsGeo`), and stylized tapered box helpers. |
| `src/audio.js` | `SoundEngine`: zero-asset Web Audio API synthesizer for bubbly UI interaction pops (`playUiPop`), truck pneumatic air-brake stop/go hiss (`playAirBrake`), bump thuds (`playBump`), steering ticks (`playTurnTick`), and victory chimes (`playVictory`). |
| `src/shop.js` | Cosmetic catalogs (`CAR_SKINS` [6], `TRUCK_SKINS` [5], `TRAILER_SKINS` [5]), per-level point scoring (`calculateLevelPoints`, `MAX_DAILY_ATTEMPTS = 3`), coin reward calculation (`calculateCoinReward`), and local/server economy syncing (`applyServerEconomy`). |
| `src/devvitMode.js` | Reddit Devvit Web inline detection (`isDevvitInline`) and Expanded Mode (`requestExpandedMode`, `exitExpandedMode`, `getWebViewMode`) adapter with pending-launch handoff across inline-to-expanded transitions and browser Fullscreen fallback outside Reddit. |
| `src/shopPreview.js` | `ShopPreviewStage`: interactive 360° 3D showroom turntable and synchronous cached PNG card thumbnail capture reusing the showroom `WebGLRenderer`. |
| `src/community.js` | Client persistence & Reddit Devvit API adapter (`/api/*`), user-isolated `localStorage` caching (`clearAllCachedPlayerData` on user switch), seeded daily rivals, ghost storage, and server-verified scorecard sharing. |
| `src/style.css` | Sharp-cornered polygonal blueprint UI theme, inline feed card layout (`.devvit-inline`), responsive desktop/mobile HUD, modals, and Featured Daily Maps / 3D Explorer layouts. |
| `src/server/index.js` | Production Devvit Web server entrypoint binding `@devvit/web/server` (`redis`, `reddit`, `context`) into `createParkItApp`. |
| `src/server/app.js` | Express application factory exposing all `/api/*` (with `no-store` cache headers) and `/internal/*` endpoints. |
| `src/server/storage.js` | Authoritative Redis data access, physical minimum time & ghost trajectory validation, rate limiting, daily practice coin caps, server-built share scorecards, leaderboards, and ghost replays. |
| `src/server/localRedis.js` | Minimal Redis-compatible store backed by `.parkit-local-db.json` for local development without Redis. |

---

## 3. Core Subsystems

### 3.1 Coordinate System & 3D Rendering (`src/scene.js`, `src/biomes.js`, `src/lowpoly.js`)
- **World Space**: Right-handed `XZ` ground plane centered at `(0, 0)` with `Y` up.
  - `heading = 0` faces `+Z` (South), `Math.PI` faces `-Z` (North), `+Math.PI / 2` faces `+X` (East), `-Math.PI / 2` faces `-X` (West).
- **Mobile WebGL & Texture Safety**:
  - All procedural textures in `src/lowpoly.js`, `src/biomes.js`, and `src/scene.js` are converted from offscreen `<canvas>` surfaces into row-flipped `THREE.DataTexture` instances (`canvasToDataTexture`), releasing DOM canvas backing stores immediately.
  - Power-of-two texture dimensions, clamped anisotropy (`configureTextureCaps`), UV-scaled shared geometry (`createTiledPlaneGeo`), and `webglcontextrestored` recovery prevent black/dropped textures on mobile Safari/WKWebView and Android WebView.
  - **Minimal WebGL Contexts**: Featured Daily Map 3D previews are captured synchronously from the existing `GameScene` renderer (`captureCurrentLevelOverview`), and Shop card thumbnails are captured synchronously from `ShopPreviewStage`'s existing showroom renderer—avoiding extra offscreen WebGL contexts.
- **Surface & Bay Line Rules**:
  - `rural` biome levels render textured dirt pavement (`surface: 'dirt'`); all other biomes render dark asphalt (`surface: 'asphalt'`).
  - Adjacent stalls in any car parking row automatically share a single interior divider line.

### 3.2 Vehicle Physics & Evaluation (`src/physics.js`)
- **Car (`CAR_SPEC`)**: Compact coupe (`1.92m × 4.24m`, wheelbase `2.62m`, max steer `0.47 rad`, `10.5 m/s` forward, `6.2 m/s` reverse).
- **Truck & Trailer (`TRUCK_SPEC`)**: Tractor cab (`2.34m × 5.8m`, wheelbase `3.75m`, max steer `0.50 rad`) coupled via fifth-wheel kingpin (`hitchOffset = -2.15m`) to an `8.4m` trailer (`kingpinToAxle = 6.5m`, max jackknife `1.32 rad`, `6.4 m/s` forward, `3.6 m/s` reverse). `syncTrailerPose` enforces exact geometric hitch coupling every tick.
- **Collisions & Scoring**:
  - Static colliders (`parkedCars`, `islands`, `cityBlocks`, `pillars`, `lamps`) are precomputed as 2D OBBs via `buildLevelColliders` and tested with Separating Axis Theorem (`testOBBCollision`).
  - Dynamic traffic cones tip and slide when hit (`pad = 0.38m`).
  - Each bump adds a `+5s` penalty applied at finish (`totalTime = rawTime + bumps * 5`).
  - `calculateLevelPoints` computes a 50–1,000 point score per run from base completion (`300`), speed vs target (`40–400`), parking alignment quality (`0–200`), and clean-run bonus / bump penalty (`+100` clean or `-35` per bump, floored at `-150`).
  - Daily challenges enforce a **3-attempt cap per UTC day** independently for Daily Car and Daily Truck, keeping each player's highest score across attempts and accumulating the daily best into separate cumulative Car and Truck point totals (`totals.car`, `totals.truck`).
  - `evaluateParking` verifies position, heading (supporting `parallel`, `anyDirection`, or reverse/front-out parking), and low speed held for `0.55s` (`PARK_HOLD_REQUIRED`).

### 3.3 Dedicated Practice Packs & Daily Challenge Rotation (`src/levels.js`, `src/levelPack.js`, `src/daily.js`)
Practice and Daily Challenge pools are **strictly separated** so Practice never spoils upcoming Daily maps:
- **Practice Mode (`MODES`)**:
  - **6 Car Practice Lots** (`PRACTICE_CAR_LEVELS`): `Sunny Bay`, `Curbside Parallel`, `Tight Aisle`, `Courtyard Bend`, `Twin Aisles`, and `Valet Master`.
  - **4 Truck & Trailer Practice Docks** (`PRACTICE_TRUCK_LEVELS`): `Open Freight Yard`, `Curbside Freight`, `Corner Depot`, and `Logistics Terminal`.
  - **2 Free Roam Maps**: `Downtown City` (Car, 8 open spots) and `Harbor Port Terminal` (Truck, 6 port/warehouse bays).
- **Daily Challenge Pools & Shuffled Bags**:
  - **55 Daily Car levels** (`DAILY_CAR_LEVELS`, `Level 1a`–`Level 55a`) spanning 12 layout blueprints (`twin_aisle`, `curb_parallel`, `angled_mall`, `pillar_deck`, `switchback_alley`, `courtyard_chicane`, `hairpin_median`, `split_gate`, `diagonal_plaza`, `pocket_endcap`, `serpentine_cones`, `double_parallel`).
  - **57 Daily Truck levels** (`DAILY_TRUCK_LEVELS`, `Level 1b`–`Level 57b`) spanning 10 layout blueprints (`straight_alley`, `sight_side_90`, `blind_side_90`, `curb_freight`, `sawtooth_45`, `corner_l_dock`, `terminal_loop`, `dual_row_stop`, `cone_corridor`, `split_yard`).
  - Every generated Daily level runs through `enforceLevelIntegrity` to guarantee clear spawn poses, target poses, approach corridors, and non-overlapping obstacles.
  - `getShuffledCycleDeck` generates independent UTC-seeded Fisher-Yates permutations (`55`-day cycle for Car, `57`-day cycle for Truck) with boundary checks so consecutive cycles never repeat the same level back-to-back.
  - `generateDailyLevel` clones the selected level, attaches explicit parking-direction metadata (`parkingRule`: `'either'` or `'backward'`) and tip text, applies today's weekly-deck lighting theme (`Morning Sun`, `Golden Hour`, `Night Shift`, `Stormy Plaza`), and stamps rival usernames onto neighboring parked cars.

### 3.4 UI Flow, Devvit Modes & Audio (`src/main.js`, `src/devvitMode.js`, `src/audio.js`, `index.html`)
- **Inline vs. Expanded Mode**:
  - Inside a Reddit feed (`isDevvitInline()`), `body.devvit-inline` renders a clean, non-scrolling launch card. Selecting any gameplay action or modal triggers `requestExpandedMode` and resumes the intended destination via pending-launch handoff (`consumePendingLaunch`).
- **Menu Hierarchy**:
  - Above the fold: `ParkIt` logo, primary actions (`Play`, `Shop`, `Leaderboard`, `Settings`), clickable breadcrumb drilldown (`Home / Play / Daily Challenge|Practice / Car|Truck`), and a scroll cue down to today's Daily Challenges.
  - Below the fold (expanded/web view): `#menu-featured-daily` showing live-rendered 3D snapshots, difficulty, parking tip, and progress for today's Daily Car and Daily Truck challenges, with `View` (full-screen interactive `#map-explorer-hud` supporting 360° orbit, pan, zoom, `Top View` toggle, live Car/Truck switch, and direct `Play`) and direct `Play Daily Car` / `Play Daily Truck` buttons.
  - Practice Level Selector (`#levels-modal`): scoped to the active vehicle type (`Car Practice` = 6 lots + Downtown City Free Roam; `Truck Practice` = 4 docks + Harbor Port Free Roam).
- **Audio (`src/audio.js`)**:
  - No continuous engine drones; Web Audio synthesizes bubbly UI interaction pops (`primary`, `click`, `tab`, `back`, `hover`), truck stop/go pneumatic air-brake hiss, steering ticks, layered low-end + pink-noise bump thuds, and bubbly victory chimes, toggled via Settings → Sound.

---

## 4. Backend API & Redis Persistence (`src/server/*`)

All `/api/*` responses include `Cache-Control: no-store, no-cache, must-revalidate, private` and `Pragma: no-cache` headers so user profiles and scores are never cached across Reddit accounts.

### Endpoints
| Method & Path | Purpose |
| --- | --- |
| `GET /api/health` | Runtime discovery (`devvit` vs `local`) and active UTC `todayKey`. |
| `GET /api/bootstrap` | Resolves current Reddit user (`userId`, `username`) and returns `economy`, `streak`, practice `records`, today's `dailyResults` (Car & Truck), cumulative `totals`, and `topRivals`. |
| `GET /api/daily/leaderboard` | Fetches daily points-ranked leaderboard (`mode`, `date`, `limit`) and current player rank. |
| `GET /api/total/leaderboard` | Fetches cumulative points-ranked leaderboard (`mode`, `limit`) separately for `car` and `truck`. |
| `POST /api/daily/attempt` | Records an aborted mid-run daily attempt toward the 3-attempt daily cap. |
| `POST /api/daily/submit` | Validates physical minimum time, ghost trajectory, bumps, and alignment; enforces the 3-attempt daily cap; computes authoritative points; updates daily best, cumulative Car/Truck point totals, streak, coins, and personal-best ghost. |
| `POST /api/practice/submit` | Rate-limited (`4s` cooldown); validates against `MODES[modeId].levels` (`1..6` Car, `1..4` Truck), physical minimum time, and ghost trajectory; saves best time/points/ghost and awards coins up to the `1,500` coins/UTC day practice cap. |
| `POST /api/shop/equip` | Purchases (enforcing server-side coin balance) or equips an owned cosmetic in `car`, `truck`, or `trailer` category. |
| `GET /api/ghost` | Fetches player's saved compact ghost keyframes for `stageKey`. |
| `POST /api/daily/share` | Builds a server-verified scorecard from stored Redis results (`buildServerShareScorecard`), enforces a `60s` share cooldown, and posts as a Reddit comment (`runAs: 'USER'`; returns `fallback: 'clipboard'` with formatted text outside Reddit). |
| `POST /internal/on-app-install` | Devvit trigger creating the initial playable ParkIt post (`ParkIt - Daily Parking Challenge`) on subreddit installation. |
| `POST /internal/menu/post-create` | Moderator menu action creating a new ParkIt post and navigating to it. |

### Redis Key Schema (`PREFIX = parkit:v1`)
- `parkit:v1:user:<userId>` (Hash): `username`, `coins`, `owned`, `equipped`, `streak`, `records`, `daily`, `totals`.
- `parkit:v1:lbpts:<modeId>:<dateKey>` (Sorted Set, 45d TTL): member = `userId`, score = negated points + time tie-breaker (highest points ranks `#1`).
- `parkit:v1:lbptsmeta:<modeId>:<dateKey>` (Hash, 45d TTL): field = `userId`, value = JSON run metadata (`username`, `points`, `pointsBreakdown`, `totalTime`, `bumps`, `alignPct`, `attemptsUsed`).
- `parkit:v1:total:<modeId>` (Sorted Set): member = `userId`, score = `-totalPoints` (separate cumulative boards for `car` and `truck`).
- `parkit:v1:totalmeta:<modeId>` (Hash): field = `userId`, value = JSON cumulative metadata (`username`, `totalPoints`, `daysPlayed`).
- `parkit:v1:ghost:<stageKey>:<userId>` (String, 30d TTL): JSON array of quantized `[t, x, z, heading, trailerHeading?]` frames (max 600 frames).
- `parkit:v1:rl:<bucket>:<userId>` (String, short TTL): per-user rate limit locks (`practice` = `4s`, `share` = `60s`).
- `parkit:v1:pcoins:<userId>:<dateKey>` (String, 48h TTL): tracks practice coins earned on a UTC day against the `1,500`-coin daily cap.

---

## 5. Build, Verification & Deployment

```powershell
# Local development with hot reload + local JSON-backed Redis API
npm run dev

# Production build (dist/client + dist/server/index.cjs)
npm run build

# Preview built production bundle locally with API middleware
npm run preview

# Reddit Devvit Web upload & subreddit installation
npx devvit login
npm run devvit:upload
npx devvit install r/<your-subreddit>
```
