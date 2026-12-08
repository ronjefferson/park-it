# ParkIt Architecture

ParkIt is a 3D precision parking time-trial game built with **Three.js**, **Vite**, and **Express**, packaged for **Reddit Devvit Web** (`@devvit/web`). All 3D geometry, procedural textures, UI styling, and Web Audio sound effects are generated locally at runtime with zero external media assets or third-party CDN requests.

---

## 1. High-Level System Overview

```mermaid
flowchart LR
  subgraph Client["Client (dist/client - Three.js + Vanilla JS)"]
    Main["src/main.js\nGame Loop, UI & Input"]
    Physics["src/physics.js\nAckermann & Trailer SAT"]
    Levels["src/levels.js + levelPack.js\n122 Fixed Levels + Free Roam"]
    Daily["src/daily.js\n61-Day Shuffled Daily Bag"]
    Scene["src/scene.js + biomes.js + lowpoly.js\n3D Renderer & DataTextures"]
    Shop["src/shop.js + shopPreview.js\nCosmetics & 3D Showroom"]
    Audio["src/audio.js\nBubbly UI & Gameplay SFX"]
    Comm["src/community.js\nAPI Adapter + localStorage"]
  end

  subgraph Server["Server (dist/server/index.cjs - Express)"]
    Entry["src/server/index.js\nDevvit Server Entry"]
    App["src/server/app.js\nREST API & Devvit Triggers"]
    Store["src/server/storage.js\nRedis Schema & Authoritative Validation"]
    LocalRedis["src/server/localRedis.js\nLocal Dev JSON-Backed Redis"]
  end

  Main --> Physics
  Main --> Levels
  Main --> Daily
  Main --> Scene
  Main --> Shop
  Main --> Audio
  Main --> Comm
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
| `index.html` | Application shell, Main Menu, Featured Daily Maps, Live 3D Map Explorer HUD, In-Game HUD, and Modals (Settings, Levels, Leaderboard, Shop, Victory). |
| `devvit.json` | Reddit Devvit Web manifest (`dist/client`, `dist/server/index.cjs`, Redis/Reddit permissions, moderator post menu item, `onAppInstall` trigger). |
| `vite.config.js` | Client build configuration (`dist/client`) and local backend middleware mounting `createParkItApp` + `LocalRedisStore` onto both `vite` dev and `vite preview`. |
| `vite.server.config.js` | Server SSR bundle configuration compiling `src/server/index.js` into a standalone CommonJS artifact (`dist/server/index.cjs`, Node 22 target). |
| `src/main.js` | `ParkItGame` controller: lifecycle, `requestAnimationFrame` simulation loop, HUD updates, menu breadcrumbs, Featured Daily 3D snapshots, Live 3D Map Explorer, modal flows, and keyboard/touch/mouse input. |
| `src/physics.js` | Vehicle specs (`CAR_SPEC`, `TRUCK_SPEC`), Ackermann steering & articulated fifth-wheel trailer kinematics (`stepVehiclePhysics`, `syncTrailerPose`), 2D OBB/SAT collision detection (`getOBBCorners`, `testOBBCollision`), parking evaluation (`evaluateParking`), and ghost frame interpolation (`sampleGhostPose`). |
| `src/levels.js` | Handcrafted starter Car (6) and Truck (4) levels, Free Roam world generators (`createFreeRoamLevel`, `createTruckFreeRoamLevel`), `CAR_LEVELS` / `TRUCK_LEVELS` / `MODES` exports, and OBB collider precomputation (`buildLevelColliders`). |
| `src/levelPack.js` | Deterministic expansion of starter levels into **61 fixed Car levels (`Level 1a`–`Level 61a`)** across 12 layout blueprints and **61 fixed Truck levels (`Level 1b`–`Level 61b`)** across 10 layout blueprints, with OBB/boundary integrity enforcement. |
| `src/daily.js` | UTC day indexing, lighting themes (`DAILY_THEMES`), biomes (`BIOMES`), seeded PRNG (`createSeededRng`), and independent 61-day Fisher-Yates shuffled daily cycle bags (`getDailyFixedLevel`, `generateDailyLevel`). |
| `src/scene.js` | `GameScene`: Three.js scene management, lighting/shadows, vehicle & trailer mesh builders (`buildShopPreviewMesh`), shared parking bay line rendering, traffic cones, tire marks, ghost meshes, camera follow/orbit/free-explore controls, and synchronous 3D level overview capture (`captureCurrentLevelOverview`). |
| `src/biomes.js` | Biome environment generators (`suburb`, `city`, `rural`, `industrial`, `coastal`) and Harbor Port / Downtown Free Roam world scenery (ships, STS cranes, chain-link fences, buildings, road markings, vegetation). |
| `src/lowpoly.js` | Procedural low-poly geometry helpers and mobile-safe procedural texture generators converted via `canvasToDataTexture()` into `THREE.DataTexture`. |
| `src/stylized.js` | Lofted vehicle body geometry (`createSculptedLoft`), flush window/fascia panels (`createFlushPanelsGeo`), and stylized tapered box helpers. |
| `src/audio.js` | `SoundEngine`: zero-asset Web Audio API synthesizer for Minnaert-style bubbly UI interaction sounds (`playUiPop`), truck pneumatic air-brake stop/go hiss (`playAirBrake`), bump thuds (`playBump`), wheel ticks (`playTurnTick`), and victory chimes (`playVictory`). |
| `src/shop.js` | Cosmetic catalogs (`CAR_SKINS`, `TRUCK_SKINS`, `TRAILER_SKINS`), per-level point scoring (`calculateLevelPoints`, `MAX_DAILY_ATTEMPTS = 3`), coin reward calculation (`calculateCoinReward`), and local economy persistence. |
| `src/devvitMode.js` | Reddit Devvit Web Expanded Mode (`requestExpandedMode`, `exitExpandedMode`, `getWebViewMode`) adapter with pending-launch handoff across inline-to-expanded transitions and browser Fullscreen fallback outside Reddit. |
| `src/shopPreview.js` | `ShopPreviewStage`: interactive 360° 3D showroom turntable and synchronous cached PNG card thumbnail capture reusing the showroom `WebGLRenderer`. |
| `src/community.js` | Client persistence & Reddit Devvit API adapter (`/api/*`), offline `localStorage` fallback, seeded daily rivals, ghost storage, and scorecard sharing. |
| `src/style.css` | Sharp-cornered polygonal blueprint UI theme, responsive desktop/mobile HUD, modals, and Featured Daily Maps / 3D Explorer layouts. |
| `src/server/index.js` | Production Devvit Web server entrypoint binding `@devvit/web/server` (`redis`, `reddit`, `context`) into `createParkItApp`. |
| `src/server/app.js` | Express application factory exposing all `/api/*` and `/internal/*` endpoints. |
| `src/server/storage.js` | Authoritative Redis data access for player profiles, daily leaderboards, practice records, shop loadouts, and ghost replays. |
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
- **Truck & Trailer (`TRUCK_SPEC`)**: Tractor cab (`2.34m × 5.8m`) coupled via fifth-wheel kingpin (`hitchOffset = -2.15m`) to an `8.4m` trailer (`kingpinToAxle = 6.5m`, max jackknife `1.32 rad`, `6.4 m/s` forward, `3.6 m/s` reverse). `syncTrailerPose` enforces exact geometric hitch coupling every tick.
- **Collisions & Scoring**:
  - Static colliders (`parkedCars`, `islands`, `cityBlocks`, `pillars`, `lamps`) are precomputed as 2D OBBs via `buildLevelColliders` and tested with Separating Axis Theorem (`testOBBCollision`).
  - Dynamic traffic cones tip and slide when hit (`pad = 0.38m`).
  - Each bump adds a `+5s` penalty applied at finish (`totalTime = rawTime + bumps * 5`).
  - `calculateLevelPoints` computes a 50–1,000 point score per run from base completion (`300`), speed vs par (`40–400`), parking alignment quality (`0–200`), and clean-run bonus / bump penalty (`+100` clean or `-35` per bump).
  - Daily challenges enforce a **3-attempt cap per UTC day** independently for Daily Car and Daily Truck, keeping each player's highest score across attempts and accumulating the daily best into separate cumulative Car and Truck point totals (`totals.car`, `totals.truck`).
  - `evaluateParking` verifies position, heading (supporting `parallel`, `anyDirection`, or front-out reverse), and low speed held for `0.55s` (`PARK_HOLD_REQUIRED`).

### 3.3 Fixed Level Pack & Daily Rotation (`src/levels.js`, `src/levelPack.js`, `src/daily.js`)
- **Practice / Campaign Pack**:
  - **61 Car levels** (`Level 1a`–`Level 61a`): 6 handcrafted starter lots + 55 deterministic levels spanning 12 layout blueprints (`twin_aisle`, `curb_parallel`, `angled_mall`, `pillar_deck`, `switchback_alley`, `courtyard_chicane`, `hairpin_median`, `split_gate`, `diagonal_plaza`, `pocket_endcap`, `serpentine_cones`, `double_parallel`).
  - **61 Truck levels** (`Level 1b`–`Level 61b`): 4 handcrafted starter yards + 57 deterministic levels spanning 10 layout blueprints (`straight_alley`, `sight_side_90`, `blind_side_90`, `curb_freight`, `sawtooth_45`, `corner_l_dock`, `terminal_loop`, `dual_row_stop`, `cone_corridor`, `split_yard`).
  - **2 Free Roam Maps**: `Downtown City` (Car, 8 open spots) and `Harbor Port Terminal` (Truck, 6 port/warehouse bays).
  - Every level runs through `enforceLevelIntegrity` to guarantee clear spawn poses, target poses, approach corridors, and non-overlapping obstacles.
- **Daily Challenge Shuffled Bag**:
  - `getShuffledCycleDeck` generates a deterministic UTC-seeded Fisher-Yates permutation of `[0..60]` per 61-day cycle independently for `car` and `truck`.
  - Every level appears once per 61-day cycle before any level repeats, with boundary checking so day 61 and day 62 never repeat back-to-back.
  - `generateDailyLevel` deep-clones the selected fixed level and applies today's lighting theme (`Morning Sun`, `Golden Hour`, `Night Shift`, `Stormy Plaza`) and rival handles on neighboring parked vehicles.

### 3.4 UI Flow & Audio (`src/main.js`, `src/audio.js`, `index.html`, `src/style.css`)
- **Menu Hierarchy**:
  - Above the fold: `ParkIt` logo, primary menu (`Play`, `Shop`, `Leaderboard`, `Settings`), clickable breadcrumb drilldown (`Home / Play / Practice / Car|Truck`), and a chevron-down scroll cue.
  - Below the fold: `#menu-featured-daily` showing live-rendered 3D snapshots of today's Daily Car and Daily Truck levels with `View` (opens full-screen interactive `#map-explorer-hud` with 360° orbit, pan, zoom, `Top View` toggle, live Car/Truck switch, and direct `Play`) and direct `Play Daily Car` / `Play Daily Truck` buttons.
  - In-game Level Selector (`#levels-modal`): scoped strictly to the active vehicle type (`Car` or `Truck`), displaying its Free Roam map + all 61 levels with `All / Easy / Medium / Hard / Pro` filters.
- **Audio (`src/audio.js`)**:
  - No continuous engine drones; Web Audio produces bubbly liquid UI interaction pops (`primary`, `click`, `tab`, `back`, `hover`), truck stop/go pneumatic air-brake hiss, layered chassis+noise bump thuds, and bubbly victory chimes, controlled via Settings -> Sound (`UI and gameplay effects`).

---

## 4. Backend API & Redis Persistence (`src/server/*`)

### Endpoints
| Method & Path | Purpose |
| --- | --- |
| `GET /api/health` | Runtime discovery (`devvit` vs `local`) and active UTC `todayKey`. |
| `GET /api/bootstrap` | Loads Reddit username, wallet/cosmetics (`economy`), streak, practice records, today's daily progress (attempts & best score), cumulative Car/Truck `totals`, and top rival handles. |
| `GET /api/daily/leaderboard` | Fetches daily points-ranked leaderboard (`mode`, `date`, `limit`) and current player rank. |
| `GET /api/total/leaderboard` | Fetches cumulative points-ranked leaderboard (`mode`, `limit`) separately for `car` and `truck`. |
| `POST /api/daily/attempt` | Records an aborted mid-run daily attempt toward the 3-attempt daily cap. |
| `POST /api/daily/submit` | Authoritatively validates run time/bumps/alignment, enforces the 3-attempt daily cap, scores level points, updates daily best and cumulative Car/Truck point totals, saves personal-best ghost, advances streak, and awards coins. |
| `POST /api/practice/submit` | Validates against `MODES[modeId].levels` (`1..61`), saves best time/stars/ghost, and awards coins. |
| `POST /api/shop/equip` | Purchases (enforcing coin balance) or equips an owned cosmetic in `car`, `truck`, or `trailer` category. |
| `GET /api/ghost` | Fetches player's saved compact ghost keyframes for `stageKey`. |
| `POST /api/daily/share` | Posts plain-text scorecard as a Reddit comment on the active post (`USER` scope with `APP` fallback; client falls back to clipboard outside Reddit). |
| `POST /internal/on-app-install` | Devvit trigger creating the initial playable ParkIt post on subreddit installation. |
| `POST /internal/menu/post-create` | Moderator menu action creating a new ParkIt daily post. |

### Redis Key Schema (`PREFIX = parkit:v1`)
- `parkit:v1:user:<userId>` (Hash): `username`, `coins`, `owned`, `equipped`, `streak`, `records`, `daily`, `totals`.
- `parkit:v1:lbpts:<modeId>:<dateKey>` (Sorted Set, 45d TTL): member = `userId`, score = negated points + time tie-breaker (highest points ranks `#1`).
- `parkit:v1:lbptsmeta:<modeId>:<dateKey>` (Hash, 45d TTL): field = `userId`, value = JSON run metadata (`points`, `totalTime`, `bumps`, `alignPct`, `attemptsUsed`).
- `parkit:v1:total:<modeId>` (Sorted Set): member = `userId`, score = `-totalPoints` (separate cumulative boards for `car` and `truck`).
- `parkit:v1:totalmeta:<modeId>` (Hash): field = `userId`, value = JSON cumulative metadata (`username`, `totalPoints`, `daysPlayed`).
- `parkit:v1:ghost:<stageKey>:<userId>` (String, 30d TTL): JSON array of quantized `[t, x, z, heading, trailerHeading?]` frames (max 600 frames).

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
