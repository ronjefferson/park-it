<div align="center">

# 🅿️ ParkIt — 3D Daily Precision Parking

**A bite-sized 3D precision parking daily game built natively for Reddit.**

![Reddit Devvit](https://img.shields.io/badge/Reddit_Devvit_Web-FF4500?style=for-the-badge&logo=reddit&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=threedotjs&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Express](https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white)
![Redis](https://img.shields.io/badge/Devvit_Redis-DC382D?style=for-the-badge&logo=redis&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![WebGL](https://img.shields.io/badge/WebGL-990000?style=for-the-badge&logo=webgl&logoColor=white)

*Zero external 3D models, textures, or audio files — everything is procedurally generated in code.*

</div>

---

## 🎮 How to Play

1. **Daily Challenges (Car & Truck)**
   - Every UTC day brings a fresh **Daily Car** map (from a **55-map** shuffled cycle) and a fresh **Daily Truck & Trailer** map (from a **57-map** shuffled cycle) — completely separate from Practice so everyone on Reddit plays the same fresh maps each day.
   - Inspect today's layout in the interactive **3D Map Explorer** before driving, check the parking tip (**Backward parking** or **Forward or backward parking**), and pull smoothly into the glowing parking spot.
   - You get **3 attempts max per day** for Daily Car and **3 attempts max per day** for Daily Truck. Your **best score** counts.
2. **Transparent Scoring (`50–1,000 pts`)**
   - **Finish**: `+300`
   - **Time vs Target**: `+40` to `+400`
   - **Parking Alignment**: `0` to `+200`
   - **Bumps**: `+100` clean bonus, or `-35` per hit (plus a `+5s` time penalty per bump)
   - Best daily scores accumulate into separate **Car** and **Truck** cumulative totals.
3. **Leaderboards & Ghost Replays**
   - Compete on **4 live Redis leaderboards**: **Daily Challenge (Car / Truck)** and **Total Points (Car / Truck)**, and race against your own personal-best ghost replay.
4. **Practice Mode & Free Roam**
   - Sharpen your skills on **6 dedicated Car Practice Lots** and **4 dedicated Truck & Trailer Practice Docks** (never mixed into the Daily pool — **122 total levels** across Practice and Daily), or cruise freely in **Downtown City** (Car) and **Harbor Port** (Truck & Trailer) Free Roam.
5. **Garage & 3D Showroom**
   - Earn coins from Daily Challenges and Practice runs to unlock **6 Cars**, **5 Truck Cabs**, and **5 Trailers**, all previewable on an interactive 360° 3D turntable.

---

## 🕹️ Controls

| Platform | Drive / Steer | Camera & Actions |
| --- | --- | --- |
| **Desktop** | `W`/`S` or `↑`/`↓` Forward/Reverse · `A`/`D` or `←`/`→` Steer · `Space` Brake | `Drag` or `Q`/`E` Orbit · `C` Reset Camera · `R` Restart · `O` Settings |
| **Mobile / Touch** | On-screen **Arrows** (default) or **Steering Wheel** (Auto / Sticky return in Settings) · Forward / Backward / Brake pedals | `1-finger drag` Orbit · `Pinch` Zoom |

---

## 🧱 Tech Stack

| Layer | Technology | Role |
| --- | --- | --- |
| **Platform** | ![Devvit](https://img.shields.io/badge/Devvit_Web-FF4500?style=flat-square&logo=reddit&logoColor=white) | Native Reddit interactive post runtime, Inline & Expanded Mode, user auth, and score sharing |
| **3D & Physics** | ![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=threedotjs&logoColor=white) ![WebGL](https://img.shields.io/badge/WebGL-990000?style=flat-square&logo=webgl&logoColor=white) | Procedural low-poly 3D worlds, `DataTexture` mobile-safe materials, Ackermann car & fifth-wheel trailer physics, 2D OBB/SAT collisions |
| **UI & Audio** | ![JavaScript](https://img.shields.io/badge/Vanilla_JS-F7DF1E?style=flat-square&logo=javascript&logoColor=black) ![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white) ![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white) | Responsive desktop/mobile HUD, modals, and zero-asset Web Audio API sound synthesis |
| **Backend** | ![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white) ![Express](https://img.shields.io/badge/Express_5-000000?style=flat-square&logo=express&logoColor=white) ![Redis](https://img.shields.io/badge/Devvit_Redis-DC382D?style=flat-square&logo=redis&logoColor=white) | Authoritative run & ghost trajectory validation, rate limiting, sorted-set leaderboards, and user-isolated profiles |
| **Build Tool** | ![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white) | Client + SSR CommonJS server bundling (`dist/client` & `dist/server/index.cjs`) with local JSON-backed Redis dev server |

---

## 🤖 Reddit Devvit Web Integration

- **Inline & Expanded Mode**: Clean non-scrolling inline launch card inside the Reddit feed that transitions smoothly into full-screen Expanded Mode on play (PC & Mobile).
- **Authoritative Devvit Redis Persistence**: Per-user isolated profiles (`coins`, `owned`/`equipped` vehicles, streaks, practice records, daily attempts, ghost replays, and daily/cumulative sorted-set leaderboards) with server-side run/trajectory verification, rate limiting, and daily practice coin caps.
- **Verified Reddit Score Sharing**: Clicking **Share Score** posts a server-generated scorecard comment as the user (`runAs: 'USER'`) with rate limiting (and clipboard fallback outside Reddit).
- **Moderator Menu Action**: Subreddit moderators can create new ParkIt posts via `Create ParkIt Post`.

---

## 🚀 Local Development & Deployment

```powershell
# Install dependencies
npm install

# Local Vite dev server + JSON-backed local Redis API
npm run dev

# Build client (dist/client) and Devvit server (dist/server/index.cjs)
npm run build

# Preview production build locally with API middleware
npm run preview

# Upload to Reddit Devvit & install on a test subreddit
npx devvit login
npm run devvit:upload
npx devvit install r/<your-test-subreddit>
```

---

## 📖 Architecture

For full technical details on the rendering pipeline, vehicle physics, level pools, API endpoints, and Redis schema, see [ARCHITECTURE.md](./ARCHITECTURE.md).
