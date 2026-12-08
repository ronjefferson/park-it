import { DAILY_CAR_LEVELS, DAILY_TRUCK_LEVELS } from './levels.js';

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
    asphaltRoughness: 0.97,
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
    asphaltRoughness: 0.96,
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
    asphaltRoughness: 0.94,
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
    asphaltRoughness: 0.93,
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

export function createSeededRng(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return function rng() {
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
  const dayOfWeek = new Date(utcMs).getUTCDay();
  const weekIndex = Math.floor((dayIndex + 3) / 7);
  const mondayIdx = (dayOfWeek + 6) % 7;
  return { utcMs, dayIndex, dayOfWeek, weekIndex, mondayIdx };
}

export function getDailyNumber(dateKey) {
  const epoch = Date.UTC(2026, 10, 11);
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

const _cycleDeckCache = new Map();

function getShuffledCycleDeck(mode, count, cycleIndex) {
  const key = `${mode}_${count}_${cycleIndex}`;
  if (_cycleDeckCache.has(key)) return _cycleDeckCache.get(key);

  const indices = Array.from({ length: count }, (_, i) => i);
  const deck = shuffleWithSeed(indices, `parkit_daily_bag_${mode}_v1_cycle_${cycleIndex}`);

  if (cycleIndex > 0 && count > 1) {
    const prevDeck = getShuffledCycleDeck(mode, count, cycleIndex - 1);
    const prevLast = prevDeck[count - 1];
    if (deck[0] === prevLast) {
      const swapIdx = Math.floor(count / 2);
      [deck[0], deck[swapIdx]] = [deck[swapIdx], deck[0]];
    }
  }

  _cycleDeckCache.set(key, deck);
  return deck;
}

export function getDailyFixedLevel(modeId = 'car', dateKey = getTodayUTCKey()) {
  const mode = modeId === 'truck' ? 'truck' : 'car';
  const pool = mode === 'truck' ? DAILY_TRUCK_LEVELS : DAILY_CAR_LEVELS;
  const zeroBasedDay = Math.max(0, getDailyNumber(dateKey) - 1);
  const cycleIndex = Math.floor(zeroBasedDay / pool.length);
  const posInCycle = zeroBasedDay % pool.length;
  const deck = getShuffledCycleDeck(mode, pool.length, cycleIndex);
  return pool[deck[posInCycle]];
}

export function getDailyBiome(dateKey = getTodayUTCKey(), modeId = 'car') {
  const fixed = getDailyFixedLevel(modeId, dateKey);
  return BIOMES.find((b) => b.id === fixed?.biome) || BIOMES[0];
}

export function getDailyDifficultyTier(dateKey = getTodayUTCKey()) {
  const { mondayIdx } = getUtcDateParts(dateKey);
  if (mondayIdx <= 1) return { label: 'Easy', tier: 0 };
  if (mondayIdx <= 3) return { label: 'Medium', tier: 1 };
  if (mondayIdx === 4) return { label: 'Hard', tier: 2 };
  return { label: 'Pro', tier: 3 };
}

export function generateDailyLevel(modeId = 'car', dateKey = getTodayUTCKey(), rivalNames = []) {
  const mode = modeId === 'truck' ? 'truck' : 'car';
  const dayNum = getDailyNumber(dateKey);
  const theme = getDailyTheme(dateKey);
  const base = getDailyFixedLevel(mode, dateKey);
  const biome = BIOMES.find((b) => b.id === base.biome) || BIOMES[0];

  const level = {
    ...base,
    lot: { ...base.lot },
    start: { ...base.start },
    target: { ...base.target },
    bays: (base.bays || []).map((b) => ({ ...b })),
    parkedCars: (base.parkedCars || []).map((pc) => ({ ...pc })),
    islands: (base.islands || []).map((isl) => ({ ...isl })),
    pillars: (base.pillars || []).map((p) => ({ ...p })),
    cones: (base.cones || []).map((c) => ({ ...c })),
    lamps: (base.lamps || []).map((lp) => ({ ...lp })),
    arrows: (base.arrows || []).map((ar) => ({ ...ar })),
  };

  const sortedNeighbors = [...level.parkedCars].sort(
    (a, b) =>
      Math.hypot(a.x - level.target.x, a.z - level.target.z) -
      Math.hypot(b.x - level.target.x, b.z - level.target.z)
  );
  for (let i = 0; i < Math.min(4, sortedNeighbors.length, rivalNames.length); i++) {
    sortedNeighbors[i].ownerTag = rivalNames[i];
  }

  const allowBothDirs = Boolean(level.target?.parallel || level.target?.anyDirection);
  const parkingTip = allowBothDirs
    ? 'Forward or backward parking - pull or reverse into the glowing spot.'
    : 'Backward parking - reverse into the glowing spot.';

  return {
    ...level,
    id: `daily_${mode}_${dateKey}`,
    fixedLevelId: base.id,
    isDaily: true,
    isTruck: mode === 'truck',
    dailyDate: dateKey,
    dailyNumber: dayNum,
    theme,
    biome: biome.id,
    biomeName: biome.name,
    name: base.name,
    parkingRule: allowBothDirs ? 'either' : 'backward',
    tip: parkingTip,
  };
}
