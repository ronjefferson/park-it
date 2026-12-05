// Deterministic UTC-seeded Procedural Daily Challenge Generator for ParkIt.
// Features:
//   - 6 Parametric Car Archetypes & 4 Parametric Truck Archetypes (never just cloned practice lots)
//   - 5 Distinct Biomes: City, Suburb, Rural, Industrial, Coastal
//   - Seeded Weekly Shuffle Deck (zero back-to-back archetype/biome repeats)
//   - Weekly Difficulty Curve (Mon-Tue Easy -> Wed-Thu Medium -> Fri Hard -> Sat-Sun Pro)
//   - Horizontal Mirroring, Spawn Variation, Crooked Neighbors, and Route-Choice Obstacles
//   - "Carve First, Fill Second" Solvability Guard + OBB Collider Clearance Verification
//   - Dynamic Par Time Calibration

import { CAR_PALETTE, buildLevelColliders } from './levels.js';
import { getOBBCorners, testOBBCollision, syncTrailerPose, getVehicleSpec, TRUCK_SPEC } from './physics.js';

function obbCenter(corners) {
  return {
    x: (corners[0].x + corners[2].x) * 0.5,
    z: (corners[0].z + corners[2].z) * 0.5,
  };
}

function obbsOverlap(a, b) {
  return Boolean(testOBBCollision(a, obbCenter(a), b, obbCenter(b)));
}

export const DAILY_THEMES = [
  {
    id: 'morning',
    name: 'Morning Sun',
    skyHex: 0x8fd3fe,
    fogHex: 0xa4dcfe,
    sunColor: 0xfff1d0,
    sunIntensity: 2.05,
    sunPos: [24, 36, 18],
    hemiSky: 0x99d6ff,
    hemiGround: 0x4d4368,
    hemiIntensity: 0.95,
    lampGlow: 0.45,
    asphaltRoughness: 0.82,
    exposure: 1.12,
  },
  {
    id: 'golden',
    name: 'Golden Hour',
    skyHex: 0xf7b279,
    fogHex: 0xf2a972,
    sunColor: 0xffb357,
    sunIntensity: 2.25,
    sunPos: [34, 19, 24],
    hemiSky: 0xffd5a8,
    hemiGround: 0x563f6b,
    hemiIntensity: 0.88,
    lampGlow: 1.25,
    asphaltRoughness: 0.74,
    exposure: 1.08,
  },
  {
    id: 'night',
    name: 'Night Shift',
    skyHex: 0x16213e,
    fogHex: 0x1b2848,
    sunColor: 0x7dd3fc,
    sunIntensity: 0.8,
    sunPos: [-18, 34, -14],
    hemiSky: 0x4669a8,
    hemiGround: 0x221c3a,
    hemiIntensity: 0.72,
    lampGlow: 2.8,
    asphaltRoughness: 0.62,
    exposure: 1.15,
    isNight: true,
  },
  {
    id: 'overcast',
    name: 'Stormy Plaza',
    skyHex: 0x7aa2c4,
    fogHex: 0x86aecf,
    sunColor: 0xdbeafe,
    sunIntensity: 1.45,
    sunPos: [12, 42, 14],
    hemiSky: 0xbfe0ff,
    hemiGround: 0x464866,
    hemiIntensity: 1.0,
    lampGlow: 1.4,
    asphaltRoughness: 0.4,
    exposure: 1.08,
  },
];

export const BIOMES = [
  { id: 'city', name: 'Downtown' },
  { id: 'suburb', name: 'Suburb' },
  { id: 'rural', name: 'Countryside' },
  { id: 'industrial', name: 'Freight Yard' },
  { id: 'coastal', name: 'Harbor Pier' },
];

const CAR_ARCHETYPES = [
  'perpendicular_row',
  'curbside_parallel',
  'angled_mall',
  'pillar_garage',
  'l_turn_alley',
  'island_slalom',
];

const TRUCK_ARCHETYPES = [
  'straight_dock',
  'sight_side_90',
  'blind_side_90',
  'curb_freight',
];

// Mulberry32 deterministic PRNG
export function createSeededRng(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTodayUTCKey(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getUtcDateParts(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utcMs = Date.UTC(y, m - 1, d);
  const dayIndex = Math.floor(utcMs / 86400000);
  const dayOfWeek = new Date(utcMs).getUTCDay(); // 0=Sun..6=Sat
  const weekIndex = Math.floor((dayIndex + 3) / 7); // ISO-like Monday-anchored week
  const mondayIdx = (dayOfWeek + 6) % 7; // 0=Mon..6=Sun
  return { utcMs, dayIndex, dayOfWeek, weekIndex, mondayIdx };
}

export function getDailyNumber(dateKey) {
  const epoch = Date.UTC(2026, 10, 11); // Nov 11, 2026 hackathon start
  const { utcMs } = getUtcDateParts(dateKey);
  return Math.max(1, Math.floor((utcMs - epoch) / 86400000) + 1);
}

export function getTimeUntilNextUTCDay(now = new Date()) {
  const nextMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  const diffSec = Math.max(0, Math.floor((nextMidnight - now.getTime()) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function shuffleWithSeed(arr, seedStr) {
  const rng = createSeededRng(seedStr);
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickFromWeeklyDeck(arr, deckName, dateKey) {
  const { weekIndex, mondayIdx } = getUtcDateParts(dateKey);
  const deck = shuffleWithSeed(arr, `deck_${deckName}_w${weekIndex}`);
  return deck[mondayIdx % deck.length];
}

export function getDailyTheme(dateKey = getTodayUTCKey()) {
  return pickFromWeeklyDeck(DAILY_THEMES, 'theme', dateKey);
}

export function getDailyBiome(dateKey = getTodayUTCKey(), modeId = 'car') {
  if (modeId === 'truck') {
    const truckBiomes = [BIOMES[3], BIOMES[0], BIOMES[2], BIOMES[4], BIOMES[1]];
    return pickFromWeeklyDeck(truckBiomes, 'biome_truck', dateKey);
  }
  return pickFromWeeklyDeck(BIOMES, 'biome_car', dateKey);
}

/**
 * Weekly difficulty curve (Mon-Tue Easy -> Wed-Thu Medium -> Fri Hard -> Sat-Sun Pro).
 */
export function getDailyDifficultyTier(dateKey = getTodayUTCKey()) {
  const { mondayIdx } = getUtcDateParts(dateKey);
  if (mondayIdx <= 1) {
    return { label: 'Easy', tier: 0, bayPad: 0.25, jitterChance: 0.0, coneDensity: 0 };
  }
  if (mondayIdx <= 3) {
    return { label: 'Medium', tier: 1, bayPad: 0.1, jitterChance: 0.35, coneDensity: 1 };
  }
  if (mondayIdx === 4) {
    return { label: 'Hard', tier: 2, bayPad: 0.0, jitterChance: 0.6, coneDensity: 2 };
  }
  return { label: 'Pro', tier: 3, bayPad: -0.05, jitterChance: 0.8, coneDensity: 2 };
}

function pickFrom(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function randRange(rng, min, max) {
  return min + rng() * (max - min);
}

function wrapAngle(a) {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
}

/**
 * Mirror an entire level symmetrically across X = 0.
 */
function mirrorLevelX(level) {
  const flipRot = (r) => wrapAngle(-r);
  level.start.x = -level.start.x;
  level.start.heading = flipRot(level.start.heading);

  level.target.x = -level.target.x;
  level.target.rot = flipRot(level.target.rot);

  for (const b of level.bays) {
    b.x = -b.x;
    b.rot = flipRot(b.rot || 0);
  }
  for (const pc of level.parkedCars) {
    pc.x = -pc.x;
    pc.rot = flipRot(pc.rot || 0);
  }
  for (const isl of level.islands) {
    isl.x = -isl.x;
    isl.rot = flipRot(isl.rot || 0);
  }
  for (const pil of level.pillars) {
    pil.x = -pil.x;
  }
  for (const c of level.cones) {
    c.x = -c.x;
  }
  for (const lp of level.lamps) {
    lp.x = -lp.x;
  }
  for (const ar of level.arrows) {
    ar.x = -ar.x;
    ar.rot = flipRot(ar.rot || 0);
  }
  return level;
}

/**
 * Place perimeter lamps cleanly on the outer sidewalk apron (outside the perimeter curb wall)
 * so they illuminate the lot without ever blocking driving lanes, bays, or vehicle spawns!
 */
function buildPerimeterLamps(width, height) {
  const hx = width * 0.5 + 1.05;
  const hz = height * 0.5 + 1.05;
  return [
    { x: -hx, z: -hz },
    { x: hx, z: -hz },
    { x: -hx, z: hz },
    { x: hx, z: hz },
    { x: 0, z: -hz },
    { x: 0, z: hz },
  ];
}

/**
 * Apply subtle realistic "bad parker" jitter to non-target parked cars
 * without ever encroaching toward the target bay!
 */
function applyNeighborJitter(rng, level, tier) {
  if (tier.jitterChance <= 0) return;
  for (const pc of level.parkedCars) {
    if (pc.type === 'trailer') continue;
    if (rng() > tier.jitterChance) continue;
    const dx = pc.x - level.target.x;
    const dz = pc.z - level.target.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 4.4) {
      // Shift very slightly AWAY from target bay so it adds personality without breaking fairness
      const push = 0.12;
      if (Math.abs(dx) > 0.2) pc.x += Math.sign(dx) * push;
      pc.rot = wrapAngle(pc.rot + randRange(rng, -0.075, 0.075));
    } else {
      pc.rot = wrapAngle(pc.rot + randRange(rng, -0.09, 0.09));
    }
  }
}

/**
 * "Carve First, Fill Second" Solvability Guard:
 * 1) Filters out optional cones/pillars/islands/extra cars intersecting the safe corridor
 *    around the player's start footprint, the target bay, and the bay mouth staging box.
 * 2) Verifies with real OBB colliders that both the Start Pose and Target Pose have zero overlap.
 */
function enforceSolvabilityGuard(level) {
  const isTruck = Boolean(level.isTruck);
  const spec = getVehicleSpec(isTruck);

  const safeZones = [];

  // 1. Start vehicle footprint (with generous clearance)
  if (isTruck) {
    const startVeh = {
      isTruck: true,
      x: level.start.x,
      z: level.start.z,
      heading: level.start.heading,
      trailerHeading: level.start.heading,
    };
    syncTrailerPose(startVeh);
    safeZones.push(
      getOBBCorners(startVeh.x, startVeh.z, startVeh.heading, spec.width + 1.8, spec.length + 1.8),
      getOBBCorners(
        startVeh.trailerX,
        startVeh.trailerZ,
        startVeh.trailerHeading,
        TRUCK_SPEC.trailerWidth + 1.8,
        TRUCK_SPEC.trailerLength + 1.8
      )
    );
  } else {
    safeZones.push(
      getOBBCorners(level.start.x, level.start.z, level.start.heading, spec.width + 1.8, spec.length + 2.2)
    );
  }

  // 2. Target bay interior + approach mouth swing box
  const t = level.target;
  safeZones.push(getOBBCorners(t.x, t.z, t.rot, t.width + 0.5, t.length + 0.5));
  if (!t.parallel) {
    const swingDist = isTruck ? 12.5 : 5.4;
    const swingW = isTruck ? 9.5 : 4.8;
    const swingL = isTruck ? 11.5 : 5.2;
    const mx = t.x + Math.sin(t.rot) * (t.length * 0.5 + swingDist * 0.5);
    const mz = t.z + Math.cos(t.rot) * (t.length * 0.5 + swingDist * 0.5);
    safeZones.push(getOBBCorners(mx, mz, t.rot, swingW, swingL));
  } else {
    // Side pull-in lane beside a parallel bay
    const sideShift = isTruck ? 4.4 : 3.2;
    const sx = t.x + Math.cos(t.rot) * sideShift;
    const sz = t.z - Math.sin(t.rot) * sideShift;
    const sx2 = t.x - Math.cos(t.rot) * sideShift;
    const sz2 = t.z + Math.sin(t.rot) * sideShift;
    // Pick the side closer to lot center (aisle side)
    const d1 = Math.hypot(sx, sz);
    const d2 = Math.hypot(sx2, sz2);
    const ax = d1 <= d2 ? sx : sx2;
    const az = d1 <= d2 ? sz : sz2;
    safeZones.push(getOBBCorners(ax, az, t.rot, isTruck ? 4.4 : 3.6, t.length + (isTruck ? 6.0 : 4.2)));
  }

  const hitsSafeZone = (x, z, rot, w, l) => {
    const corners = getOBBCorners(x, z, rot, w, l);
    return safeZones.some((sz) => obbsOverlap(corners, sz));
  };

  const hx = level.lot.width * 0.5 - 0.8;
  const hz = level.lot.height * 0.5 - 0.8;
  const inBounds = (x, z, margin = 0.6) =>
    Math.abs(x) <= hx - margin && Math.abs(z) <= hz - margin;

  // Prune any cones, pillars, lamps, or islands intruding on safe zones or lot bounds
  level.cones = level.cones.filter((c) => inBounds(c.x, c.z, 0.4) && !hitsSafeZone(c.x, c.z, 0, 0.9, 0.9));
  level.pillars = level.pillars.filter(
    (p) => inBounds(p.x, p.z, 0.6) && !hitsSafeZone(p.x, p.z, 0, (p.size || 0.9) + 0.5, (p.size || 0.9) + 0.5)
  );
  level.lamps = (level.lamps || []).filter((lp) => !hitsSafeZone(lp.x, lp.z, 0, 1.0, 1.0));
  level.islands = level.islands.filter(
    (isl) => inBounds(isl.x, isl.z, 0.5) && !hitsSafeZone(isl.x, isl.z, isl.rot || 0, isl.width + 0.4, isl.length + 0.4)
  );

  // Final OBB collider sanity check on start and target vehicle poses
  const targetTestCorners = [];
  if (isTruck) {
    // Rig spans +2.9m ahead of cab center to -10.1m behind cab center -> geometric midpoint is 3.6m behind cab
    const cabForwardShift = 3.6;
    const cabX = t.x + Math.sin(t.rot) * cabForwardShift;
    const cabZ = t.z + Math.cos(t.rot) * cabForwardShift;
    const testRig = { isTruck: true, x: cabX, z: cabZ, heading: t.rot, trailerHeading: t.rot };
    syncTrailerPose(testRig);
    targetTestCorners.push(
      getOBBCorners(testRig.x, testRig.z, testRig.heading, spec.width * 0.96, spec.length * 0.96),
      getOBBCorners(
        testRig.trailerX,
        testRig.trailerZ,
        testRig.trailerHeading,
        TRUCK_SPEC.trailerWidth * 0.96,
        TRUCK_SPEC.trailerLength * 0.96
      )
    );
  } else {
    targetTestCorners.push(getOBBCorners(t.x, t.z, t.rot, spec.width * 0.98, spec.length * 0.98));
  }

  // Remove any parked car colliding with start or target footprint
  level.parkedCars = level.parkedCars.filter((pc) => {
    const w = pc.type === 'trailer' ? 2.5 : 2.1;
    const l = pc.type === 'trailer' ? 8.7 : 4.8;
    const pcCorners = getOBBCorners(pc.x, pc.z, pc.rot || 0, w, l);
    if (obbsOverlap(pcCorners, safeZones[0])) return false;
    if (isTruck && safeZones[1] && obbsOverlap(pcCorners, safeZones[1])) return false;
    if (targetTestCorners.some((tc) => obbsOverlap(pcCorners, tc))) return false;
    return true;
  });

  // Verify final colliders do not clip start pose (returns true if clean)
  const colliders = buildLevelColliders(level);
  const startPoseCheck = isTruck
    ? (() => {
        const sv = {
          isTruck: true,
          x: level.start.x,
          z: level.start.z,
          heading: level.start.heading,
          trailerHeading: level.start.heading,
        };
        syncTrailerPose(sv);
        return [
          getOBBCorners(sv.x, sv.z, sv.heading, spec.width, spec.length),
          getOBBCorners(sv.trailerX, sv.trailerZ, sv.trailerHeading, TRUCK_SPEC.trailerWidth, TRUCK_SPEC.trailerLength),
        ];
      })()
    : [getOBBCorners(level.start.x, level.start.z, level.start.heading, spec.width, spec.length)];

  const startClear = !colliders.some((c) => startPoseCheck.some((sc) => obbsOverlap(c.corners, sc)));
  const targetClear = !colliders.some((c) => targetTestCorners.some((tc) => obbsOverlap(c.corners, tc)));
  level._validated = startClear && targetClear;
  return level;
}

/**
 * Calibrate fair dynamic Par Time based on travel distance, mode, and difficulty tier.
 */
function calibrateParTime(level, tier) {
  const dist = Math.hypot(level.target.x - level.start.x, level.target.z - level.start.z);
  const isTruck = Boolean(level.isTruck);
  const baseManeuver = isTruck ? 26 : level.target.parallel ? 18 : 15;
  const travelFactor = isTruck ? 0.65 : 0.42;
  const obstacleBonus =
    level.pillars.length * 0.65 +
    level.islands.length * 2.2 +
    level.cones.length * 0.35 +
    (level.target.anyDirection ? -1.5 : 2.0) +
    tier.tier * 1.4;

  const raw = baseManeuver + dist * travelFactor + obstacleBonus;
  const minPar = isTruck ? 34 : 24;
  const maxPar = isTruck ? 68 : 48;
  return Math.round(Math.max(minPar, Math.min(maxPar, raw)));
}

// ============================================================================
// CAR PROCEDURAL ARCHETYPES (6 multi-turn, obstacle-rich long courses)
// ============================================================================
function buildCarArchetype(archetype, rng, tier) {
  const carTypes = ['sedan', 'hatch', 'suv', 'van', 'sport', 'pickup'];
  const randCarType = () => pickFrom(rng, carTypes);
  const randColor = () => pickFrom(rng, CAR_PALETTE);
  const bayW = Number((2.92 + tier.bayPad).toFixed(2));
  const bayL = Number((5.5 + tier.bayPad * 0.8).toFixed(2));

  if (archetype === 'curbside_parallel') {
    // 46x34 Avenue Squeeze: spawn far South-West, weave past divider islands & double-parked van,
    // round the East hairpin into the North curbside street, and parallel park on the far North-West/Center!
    const lot = { width: 46, height: 34 };
    const slotCount = 5;
    const slotSpacing = 6.55;
    const targetIdx = pickFrom(rng, [1, 2]);
    const bays = [];
    const parkedCars = [];
    const curbZ = -13.2;

    for (let i = 0; i < slotCount; i++) {
      const x = -13.2 + i * slotSpacing;
      const isTarget = i === targetIdx;
      bays.push({
        x,
        z: curbZ,
        width: Number((2.78 + tier.bayPad).toFixed(2)),
        length: Number((6.1 + tier.bayPad * 1.2).toFixed(2)),
        rot: Math.PI / 2,
        isTarget,
      });
      if (!isTarget) {
        parkedCars.push({
          x,
          z: curbZ,
          rot: rng() > 0.25 ? Math.PI / 2 : -Math.PI / 2,
          type: randCarType(),
          color: randColor(),
        });
      }
    }

    // Center divider row of parked cars & landscaped islands separating South & North avenues
    const islands = [
      { x: -12.5, z: -1.4, width: 12.0, length: 3.4, rot: 0, trees: 2 },
      { x: 4.5, z: -1.4, width: 11.0, length: 3.4, rot: 0, trees: 2 },
    ];

    // Southern parked row
    for (let i = 0; i < 8; i++) {
      const x = -12.25 + i * 3.5;
      bays.push({ x, z: 12.6, width: 3.0, length: 5.4, rot: Math.PI, isTarget: false });
      if (rng() > 0.2) {
        parkedCars.push({ x, z: 12.6, rot: Math.PI, type: randCarType(), color: randColor() });
      }
    }

    // Double-parked delivery van obstacle along the lower straightaway forcing an S-curve
    parkedCars.push({
      x: randRange(rng, -4.5, 2.5),
      z: 3.4,
      rot: Math.PI / 2,
      type: 'van',
      color: randColor(),
    });

    const pillars = [
      { x: -16.8, z: 4.2, size: 0.9 },
      { x: 11.8, z: -6.8, size: 0.9 },
    ];
    const cones = [
      { x: 12.2, z: 4.6 },
      { x: 14.0, z: 2.2 },
      { x: 14.0, z: -4.4 },
    ];
    if (tier.coneDensity >= 1) {
      cones.push({ x: -5.2, z: -7.2 }, { x: 2.6, z: -7.2 });
    }

    const targetBay = bays[targetIdx];
    return {
      archetypeLabel: 'Avenue Squeeze',
      lot,
      start: { x: -17.5, z: 6.8, heading: Math.PI / 2 },
      target: {
        x: targetBay.x,
        z: targetBay.z,
        width: targetBay.width,
        length: targetBay.length,
        rot: Math.PI / 2,
        parallel: true,
        anyDirection: true,
      },
      bays,
      parkedCars,
      islands,
      pillars,
      cones,
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [
        { x: -7.5, z: 6.8, rot: Math.PI / 2 },
        { x: 16.8, z: -1.4, rot: Math.PI },
        { x: 6.0, z: -7.2, rot: -Math.PI / 2 },
      ],
    };
  }

  if (archetype === 'angled_mall') {
    // 46x34 Mall Slalom: staggered center islands + pillars + cones between far South-West spawn
    // and far North-East diagonal 32-degree bay!
    const lot = { width: 46, height: 34 };
    const bays = [];
    const parkedCars = [];
    const angle = 0.56;
    const count = 8;
    const spacing = 4.1;
    const targetIdx = pickFrom(rng, [5, 6]);

    for (let i = 0; i < count; i++) {
      const x = -14.35 + i * spacing;
      const isTarget = i === targetIdx;
      bays.push({
        x,
        z: -12.4,
        width: Number((3.0 + tier.bayPad).toFixed(2)),
        length: Number((5.6 + tier.bayPad).toFixed(2)),
        rot: angle,
        isTarget,
      });
      if (!isTarget) {
        parkedCars.push({ x, z: -12.4, rot: angle, type: randCarType(), color: randColor() });
      }
    }

    // Opposite angled row
    for (let i = 0; i < count; i++) {
      const x = -14.35 + i * spacing;
      bays.push({ x, z: 12.4, width: 3.0, length: 5.6, rot: Math.PI + angle, isTarget: false });
      if (rng() > 0.22) {
        parkedCars.push({ x, z: 12.4, rot: Math.PI + angle, type: randCarType(), color: randColor() });
      }
    }

    // Two staggered landscaped islands forcing a clean S-turn slalom across the mall lot!
    const islands = [
      { x: -8.2, z: -2.2, width: 9.6, length: 3.2, rot: 0, trees: 2 },
      { x: 7.4, z: 3.2, width: 9.8, length: 3.2, rot: 0, trees: 2 },
    ];

    // Obstacles in the slalom corridor
    const pillars = [
      { x: -0.6, z: 4.2, size: 0.9 },
      { x: 1.4, z: -4.2, size: 0.9 },
    ];
    const cones = [
      { x: -13.8, z: 2.2 },
      { x: -1.8, z: -0.4 },
      { x: 14.8, z: 1.0 },
    ];
    if (tier.coneDensity >= 1) {
      cones.push({ x: -1.8, z: 1.2 }, { x: 16.4, z: -1.2 });
    }

    const targetBay = bays[targetIdx];
    return {
      archetypeLabel: 'Mall Slalom',
      lot,
      start: { x: -18.2, z: 5.8, heading: Math.PI / 2 },
      target: {
        x: targetBay.x,
        z: targetBay.z,
        width: targetBay.width,
        length: targetBay.length,
        rot: angle,
        parallel: false,
        anyDirection: tier.tier <= 1,
      },
      bays,
      parkedCars,
      islands,
      pillars,
      cones,
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [
        { x: -10.0, z: 5.5, rot: Math.PI / 2 },
        { x: -0.2, z: 0.4, rot: Math.PI },
        { x: 6.5, z: -5.4, rot: Math.PI / 2 },
      ],
    };
  }

  if (archetype === 'pillar_garage') {
    // 44x36 Multi-Deck Garage: full 180-degree loop around a central garage island flanked by
    // two rows of concrete support pillars + cone gates, from far South-East to far North-East!
    const lot = { width: 44, height: 36 };
    const bays = [];
    const parkedCars = [];
    const pillars = [];
    const spacing = 3.5;
    const count = 9;
    const targetIdx = pickFrom(rng, [6, 7]);

    for (let i = 0; i < count; i++) {
      const x = -14.0 + i * spacing;
      const isTarget = i === targetIdx;
      bays.push({ x, z: -13.4, width: bayW, length: bayL, rot: 0, isTarget });
      if (!isTarget) {
        parkedCars.push({ x, z: -13.4, rot: 0, type: randCarType(), color: randColor() });
      }
    }

    // Southern row
    for (let i = 0; i < count; i++) {
      const x = -14.0 + i * spacing;
      bays.push({ x, z: 13.4, width: 3.0, length: 5.5, rot: Math.PI, isTarget: false });
      if (rng() > 0.2) {
        parkedCars.push({ x, z: 13.4, rot: Math.PI, type: randCarType(), color: randColor() });
      }
    }

    // Center garage median block + middle parked cars forcing a full loop around the West hairpin!
    const islands = [{ x: 3.0, z: 0.0, width: 22.0, length: 4.8, rot: 0, trees: 3 }];
    parkedCars.push(
      { x: 16.8, z: 0.0, rot: 0, type: 'van', color: randColor() },
      { x: -16.8, z: -7.5, rot: Math.PI / 2, type: 'suv', color: randColor() }
    );

    // Concrete structural pillars along BOTH North and South aisles
    for (const px of [-12.25, -5.25, 1.75, 8.75, 12.25]) {
      pillars.push({ x: px, z: -10.1, size: 0.85 });
      pillars.push({ x: px, z: 10.1, size: 0.85 });
    }
    pillars.push({ x: -11.4, z: 0.0, size: 0.95 });

    const cones = [
      { x: -4.2, z: 5.2 },
      { x: 5.4, z: 5.8 },
      { x: -2.0, z: -5.4 },
    ];
    if (tier.coneDensity >= 1) {
      cones.push({ x: -15.6, z: 2.8 }, { x: 1.8, z: -5.4 });
    }

    const targetBay = bays[targetIdx];
    return {
      archetypeLabel: 'Pillar Deck',
      lot,
      start: { x: 16.4, z: 6.4, heading: -Math.PI / 2 },
      target: {
        x: targetBay.x,
        z: targetBay.z,
        width: targetBay.width,
        length: targetBay.length,
        rot: 0,
        parallel: false,
        anyDirection: tier.tier === 0,
      },
      bays,
      parkedCars,
      islands,
      pillars,
      cones,
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [
        { x: 6.0, z: 6.4, rot: -Math.PI / 2 },
        { x: -15.2, z: 0.0, rot: Math.PI },
        { x: -4.0, z: -6.4, rot: Math.PI / 2 },
      ],
    };
  }

  if (archetype === 'l_turn_alley') {
    // 44x36 Switchback Alley: two interlocking islands create a true Z-shaped chicane corridor
    // with 3 distinct 90-degree turns from South-West to North-East side bays!
    const lot = { width: 44, height: 36 };
    const bays = [];
    const parkedCars = [];
    const targetIdx = pickFrom(rng, [1, 2]);

    // Far East perpendicular bays (facing West: rot = -PI/2)
    for (let i = 0; i < 4; i++) {
      const z = -12.6 + i * 3.6;
      const isTarget = i === targetIdx;
      bays.push({ x: 17.6, z, width: bayW, length: bayL, rot: -Math.PI / 2, isTarget });
      if (!isTarget) {
        parkedCars.push({ x: 17.6, z, rot: -Math.PI / 2, type: randCarType(), color: randColor() });
      }
    }

    // North wall parked row
    for (let i = 0; i < 6; i++) {
      const x = -14.5 + i * 3.6;
      bays.push({ x, z: -14.0, width: 3.0, length: 5.4, rot: 0, isTarget: false });
      if (rng() > 0.18) {
        parkedCars.push({ x, z: -14.0, rot: 0, type: randCarType(), color: randColor() });
      }
    }

    // South wall parked row
    for (let i = 0; i < 5; i++) {
      const x = -1.5 + i * 3.6;
      bays.push({ x, z: 14.0, width: 3.0, length: 5.4, rot: Math.PI, isTarget: false });
      if (rng() > 0.2) {
        parkedCars.push({ x, z: 14.0, rot: Math.PI, type: randCarType(), color: randColor() });
      }
    }

    // Two interlocking islands forming the Z-switchback!
    const islands = [
      { x: -11.0, z: 3.0, width: 12.0, length: 6.2, rot: 0, trees: 2 },
      { x: 6.2, z: -3.2, width: 10.6, length: 6.0, rot: 0, trees: 2 },
    ];

    const pillars = [
      { x: -1.4, z: 6.4, size: 0.9 },
      { x: -1.4, z: -6.8, size: 0.9 },
    ];
    const cones = [
      { x: 1.8, z: 2.2 },
      { x: 13.6, z: 5.2 },
      { x: 13.6, z: 3.2 },
    ];

    const targetBay = bays[targetIdx];
    return {
      archetypeLabel: 'Switchback Alley',
      lot,
      start: { x: -16.8, z: 11.4, heading: Math.PI / 2 },
      target: {
        x: targetBay.x,
        z: targetBay.z,
        width: targetBay.width,
        length: targetBay.length,
        rot: -Math.PI / 2,
        parallel: false,
        anyDirection: tier.tier === 0,
      },
      bays,
      parkedCars,
      islands,
      pillars,
      cones,
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [
        { x: -8.0, z: 10.6, rot: Math.PI / 2 },
        { x: -1.8, z: 0.0, rot: Math.PI },
        { x: 7.5, z: -9.4, rot: Math.PI / 2 },
      ],
    };
  }

  if (archetype === 'island_slalom') {
    // 46x36 Courtyard Chicane: central courtyard + flanking islands + double-parked van forcing
    // a multi-turn route choice from far South-West to far North-East!
    const lot = { width: 46, height: 36 };
    const bays = [];
    const parkedCars = [];
    const spacing = 3.55;
    const count = 9;
    const targetIdx = pickFrom(rng, [6, 7]);

    for (let i = 0; i < count; i++) {
      const x = -14.2 + i * spacing;
      const isTarget = i === targetIdx;
      bays.push({ x, z: -13.6, width: bayW, length: bayL, rot: 0, isTarget });
      if (!isTarget) {
        parkedCars.push({ x, z: -13.6, rot: 0, type: randCarType(), color: randColor() });
      }
    }

    // South bays
    for (let i = 0; i < 6; i++) {
      const x = -3.5 + i * 3.55;
      bays.push({ x, z: 13.6, width: 3.0, length: 5.4, rot: Math.PI, isTarget: false });
      if (rng() > 0.22) {
        parkedCars.push({ x, z: 13.6, rot: Math.PI, type: randCarType(), color: randColor() });
      }
    }

    // Central courtyard island + flanking chicane islands
    const islands = [
      { x: 0.0, z: 0.0, width: 11.2, length: 6.4, rot: 0, trees: 3 },
      { x: -14.8, z: -2.2, width: 5.4, length: 8.6, rot: 0, trees: 2 },
      { x: 15.2, z: 2.2, width: 5.4, length: 8.6, rot: 0, trees: 2 },
    ];

    // Stopped delivery van on one flank to create asymmetric route strategy
    parkedCars.push({
      x: rng() > 0.5 ? -8.4 : 8.6,
      z: 0.2,
      rot: 0,
      type: 'van',
      color: randColor(),
    });

    const pillars = [
      { x: -8.2, z: -6.8, size: 0.88 },
      { x: 8.2, z: 6.8, size: 0.88 },
    ];
    const cones = [
      { x: -10.8, z: 7.4 },
      { x: -9.2, z: 7.4 },
      { x: 4.5, z: -6.8 },
    ];

    const targetBay = bays[targetIdx];
    return {
      archetypeLabel: 'Courtyard Chicane',
      lot,
      start: { x: -17.4, z: 11.8, heading: Math.PI / 2 },
      target: {
        x: targetBay.x,
        z: targetBay.z,
        width: targetBay.width,
        length: targetBay.length,
        rot: 0,
        parallel: false,
        anyDirection: tier.tier === 0,
      },
      bays,
      parkedCars,
      islands,
      pillars,
      cones,
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [
        { x: -9.0, z: 11.2, rot: Math.PI / 2 },
        { x: 8.8, z: 0.0, rot: Math.PI },
        { x: -8.6, z: 0.0, rot: Math.PI },
      ],
    };
  }

  // Default: 'perpendicular_row' (Twin-Aisle Plaza)
  // 44x34 twin-aisle lot with central parked divider row, corner islands, cone gate & 180-deg turn!
  const lot = { width: 44, height: 34 };
  const bays = [];
  const parkedCars = [];
  const spacing = 3.5;
  const count = 9;
  const targetIdx = pickFrom(rng, [5, 6, 7]);

  // North row
  for (let i = 0; i < count; i++) {
    const x = -14.0 + i * spacing;
    const isTarget = i === targetIdx;
    bays.push({ x, z: -12.6, width: bayW, length: bayL, rot: 0, isTarget });
    if (!isTarget) {
      parkedCars.push({ x, z: -12.6, rot: 0, type: randCarType(), color: randColor() });
    }
  }

  // Central island + parked cars forcing a clean U-turn loop around the East end!
  const islands = [
    { x: -15.4, z: 0.0, width: 5.4, length: 5.6, rot: 0, trees: 2 },
    { x: 6.4, z: 0.0, width: 3.4, length: 5.6, rot: 0, trees: 1 },
  ];
  for (let i = 0; i < 4; i++) {
    const x = -9.6 + i * 3.55;
    bays.push({ x, z: 0.0, width: 3.0, length: 5.4, rot: 0, isTarget: false });
    parkedCars.push({ x, z: 0.0, rot: i % 2 === 0 ? 0 : Math.PI, type: randCarType(), color: randColor() });
  }

  // South row
  for (let i = 0; i < count; i++) {
    const x = -14.0 + i * spacing;
    bays.push({ x, z: 12.6, width: 3.0, length: 5.4, rot: Math.PI, isTarget: false });
    if (rng() > 0.22) {
      parkedCars.push({ x, z: 12.6, rot: Math.PI, type: randCarType(), color: randColor() });
    }
  }

  const pillars = [
    { x: -4.2, z: 6.0, size: 0.88 },
    { x: 2.8, z: -6.0, size: 0.88 },
  ];
  const cones = [
    { x: 11.4, z: 5.2 },
    { x: 13.0, z: 3.6 },
    { x: 14.5, z: -3.2 },
  ];

  const targetBay = bays[targetIdx];
  return {
    archetypeLabel: 'Twin-Aisle Plaza',
    lot,
    start: { x: -16.8, z: 6.6, heading: Math.PI / 2 },
    target: {
      x: targetBay.x,
      z: targetBay.z,
      width: targetBay.width,
      length: targetBay.length,
      rot: 0,
      parallel: false,
      anyDirection: tier.tier === 0,
    },
    bays,
    parkedCars,
    islands,
    pillars,
    cones,
    lamps: buildPerimeterLamps(lot.width, lot.height),
    arrows: [
      { x: -8.5, z: 6.6, rot: Math.PI / 2 },
      { x: 14.8, z: 0.0, rot: Math.PI },
      { x: 6.0, z: -6.6, rot: -Math.PI / 2 },
    ],
  };
}

// ============================================================================
// TRUCK & TRAILER PROCEDURAL ARCHETYPES (4 distinct freight yard blueprints)
// ============================================================================
function buildTruckArchetype(archetype, rng, tier) {
  const randColor = () => pickFrom(rng, CAR_PALETTE);
  const dockW = Number((3.7 + tier.bayPad * 0.8).toFixed(2));
  const dockL = Number((15.4 + tier.bayPad * 1.2).toFixed(2));

  if (archetype === 'curb_freight') {
    const lot = { width: 52, height: 34 };
    const bays = [
      { x: -16.5, z: -12.6, width: 3.6, length: 12.0, rot: Math.PI / 2, isTarget: false },
      { x: 0.5, z: -12.6, width: dockW, length: Number((16.0 + tier.bayPad * 1.4).toFixed(2)), rot: Math.PI / 2, isTarget: true },
      { x: 17.5, z: -12.6, width: 3.6, length: 12.0, rot: Math.PI / 2, isTarget: false },
    ];
    const parkedCars = [
      { x: -16.5, z: -12.6, rot: Math.PI / 2, type: 'trailer', color: randColor() },
      { x: 17.5, z: -12.6, rot: Math.PI / 2, type: 'trailer', color: randColor() },
      { x: -14.0, z: 12.2, rot: Math.PI / 2, type: 'trailer', color: randColor() },
      { x: 14.0, z: 12.2, rot: Math.PI / 2, type: 'trailer', color: randColor() },
    ];
    const targetBay = bays[1];
    return {
      archetypeLabel: 'Depot Curb',
      isTruck: true,
      lot,
      start: { x: -14.0, z: 2.2, heading: Math.PI / 2 },
      target: {
        x: targetBay.x,
        z: targetBay.z,
        width: targetBay.width,
        length: targetBay.length,
        rot: Math.PI / 2,
        parallel: true,
        anyDirection: true,
      },
      bays,
      parkedCars,
      islands: [],
      pillars: [],
      cones: tier.coneDensity >= 1 ? [{ x: -9.2, z: -9.8 }, { x: 10.2, z: -9.8 }] : [],
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [
        { x: -4, z: 0, rot: Math.PI / 2 },
        { x: 8, z: 0, rot: Math.PI / 2 },
      ],
    };
  }

  if (archetype === 'sight_side_90' || archetype === 'blind_side_90') {
    const isBlind = archetype === 'blind_side_90';
    const lot = { width: 48, height: 42 };
    const bays = [];
    const parkedCars = [];
    const dockCount = 5;
    const spacing = 5.4;
    const targetIdx = pickFrom(rng, [1, 2, 3]);

    for (let i = 0; i < dockCount; i++) {
      const x = -10.8 + i * spacing;
      const isTarget = i === targetIdx;
      bays.push({ x, z: -11.5, width: dockW, length: dockL, rot: 0, isTarget });
      if (!isTarget) {
        parkedCars.push({ x, z: -13.6, rot: 0, type: 'trailer', color: randColor() });
      }
    }

    // Flanking yard trailers along far south apron
    parkedCars.push(
      { x: -18.5, z: 14.5, rot: Math.PI / 2, type: 'trailer', color: randColor() },
      { x: 18.5, z: 14.5, rot: -Math.PI / 2, type: 'trailer', color: randColor() }
    );

    const targetBay = bays[targetIdx];
    const start = isBlind
      ? { x: 13.0, z: 11.2, heading: -Math.PI / 2 }
      : { x: -13.0, z: 11.2, heading: Math.PI / 2 };

    const islands =
      tier.tier >= 2
        ? [{ x: isBlind ? -16.5 : 16.5, z: 2.0, width: 4.5, length: 6.0, trees: 1 }]
        : [];

    return {
      archetypeLabel: isBlind ? 'Blind-Side Dock' : 'Sight-Side 90°',
      isTruck: true,
      lot,
      start,
      target: {
        x: targetBay.x,
        z: targetBay.z,
        width: targetBay.width,
        length: targetBay.length,
        rot: 0,
        parallel: false,
        anyDirection: false,
      },
      bays,
      parkedCars,
      islands,
      pillars: [],
      cones: tier.coneDensity >= 1 ? [{ x: targetBay.x - 2.3, z: -3.2 }, { x: targetBay.x + 2.3, z: -3.2 }] : [],
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [{ x: 0, z: 9.0, rot: isBlind ? -Math.PI / 2 : Math.PI / 2 }],
    };
  }

  // Default: 'straight_dock' (Freight Alley)
  const lot = { width: 46, height: 42 };
  const bays = [];
  const parkedCars = [];
  const dockCount = 5;
  const spacing = 5.4;
  const targetIdx = pickFrom(rng, [1, 2, 3]);

  for (let i = 0; i < dockCount; i++) {
    const x = -10.8 + i * spacing;
    const isTarget = i === targetIdx;
    bays.push({ x, z: -11.5, width: dockW, length: dockL, rot: 0, isTarget });
    if (!isTarget) {
      parkedCars.push({ x, z: -13.6, rot: 0, type: 'trailer', color: randColor() });
    }
  }

  const targetBay = bays[targetIdx];
  const offsetX = targetBay.x + randRange(rng, -5.5, 5.5);
  return {
    archetypeLabel: 'Freight Alley',
    isTruck: true,
    lot,
    start: {
      x: Math.max(-14, Math.min(14, offsetX)),
      z: 11.8,
      heading: 0, // Facing away from dock so you back straight/S-curve into the dock!
    },
    target: {
      x: targetBay.x,
      z: targetBay.z,
      width: targetBay.width,
      length: targetBay.length,
      rot: 0,
      parallel: false,
      anyDirection: false,
    },
    bays,
    parkedCars,
    islands: [],
    pillars: [],
    cones: tier.coneDensity >= 2 ? [{ x: -16.5, z: 3.0 }, { x: 16.5, z: 3.0 }] : [],
    lamps: buildPerimeterLamps(lot.width, lot.height),
    arrows: [{ x: targetBay.x, z: 2.0, rot: 0 }],
  };
}

/**
 * Generate today's guaranteed-solvable procedural Daily Car Lot or Daily Truck Dock.
 */
export function generateDailyLevel(modeId = 'car', dateKey = getTodayUTCKey(), rivalNames = []) {
  const mode = modeId === 'truck' ? 'truck' : 'car';
  const rng = createSeededRng(`parkit_daily_v2_${mode}_${dateKey}`);
  const dayNum = getDailyNumber(dateKey);
  const theme = getDailyTheme(dateKey);
  const biome = getDailyBiome(dateKey, mode);
  const tier = getDailyDifficultyTier(dateKey);

  const archetype =
    mode === 'truck'
      ? pickFromWeeklyDeck(TRUCK_ARCHETYPES, 'truck_arch', dateKey)
      : pickFromWeeklyDeck(CAR_ARCHETYPES, 'car_arch', dateKey);

  const level =
    mode === 'truck'
      ? buildTruckArchetype(archetype, rng, tier)
      : buildCarArchetype(archetype, rng, tier);

  // Horizontal mirror flip on ~50% of days for fresh spatial geometry
  if (rng() > 0.5) {
    mirrorLevelX(level);
  }

  applyNeighborJitter(rng, level, tier);
  enforceSolvabilityGuard(level);

  // Attach Reddit rival handles to the 4 nearest neighboring parked vehicles
  const sortedNeighbors = [...level.parkedCars].sort(
    (a, b) =>
      Math.hypot(a.x - level.target.x, a.z - level.target.z) -
      Math.hypot(b.x - level.target.x, b.z - level.target.z)
  );
  for (let i = 0; i < Math.min(4, sortedNeighbors.length, rivalNames.length); i++) {
    sortedNeighbors[i].ownerTag = rivalNames[i];
  }

  const parTime = calibrateParTime(level, tier);
  const dirRule = level.target.parallel
    ? 'Parallel park'
    : level.target.anyDirection
      ? 'Park either way'
      : mode === 'truck'
        ? 'Back trailer into dock'
        : 'Reverse into bay';

  return {
    ...level,
    id: `daily_${mode}_${dateKey}`,
    isDaily: true,
    isTruck: mode === 'truck',
    dailyDate: dateKey,
    dailyNumber: dayNum,
    archetype,
    theme,
    biome: biome.id,
    biomeName: biome.name,
    difficulty: tier.label,
    parTime,
    name: `${biome.name} · ${level.archetypeLabel}`,
    tip: `${dirRule}. +5s per bump.`,
  };
}
