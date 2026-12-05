// Reddit Devvit Web community & persistence adapter for ParkIt.
// Talks to same-origin `/api/*` endpoints (Reddit Devvit Web Redis backend in production,
// local Vite Express+LocalRedis middleware in `npm run dev`), and seamlessly falls back
// to localStorage + seeded rivals if played purely offline/statically.

import { createSeededRng, getTodayUTCKey, getDailyNumber, getDailyTheme } from './daily.js';

const STREAK_KEY = 'parkit_streak_v1';
const DAILY_LOCAL_BOARD_KEY = 'parkit_daily_board_v1';
const GHOST_KEY = 'parkit_ghosts_v1';
const PLAYER_NAME_KEY = 'parkit_username_v1';

const RIVAL_HANDLES = [
  'u/ParallelPanda',
  'u/ValetViper',
  'u/ReverseKing',
  'u/NoBrakeJoe',
  'u/CurbWhisperer',
  'u/EighteenWheeler',
  'u/ClutchMaster99',
  'u/ZeroBumpZoe',
  'u/ApexParker',
  'u/SmoothOperator',
  'u/DockBoss42',
  'u/MirrorCheck',
];

const backendState = {
  checked: false,
  online: false,
  runtime: 'offline',
  authenticated: false,
  liveRivals: { car: [], truck: [] },
};

function safeParse(str, fallback) {
  try {
    return JSON.parse(str) ?? fallback;
  } catch {
    return fallback;
  }
}

async function apiFetch(path, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5500);
  try {
    const resp = await fetch(path, {
      ...options,
      signal: controller.signal,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });
    const data = await resp.json().catch(() => null);
    return { ok: resp.ok, status: resp.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  } finally {
    clearTimeout(timeout);
  }
}

export function getBackendStatus() {
  return { ...backendState };
}

export function getPlayerUsername() {
  try {
    return localStorage.getItem(PLAYER_NAME_KEY) || 'u/You';
  } catch {
    return 'u/You';
  }
}

export function setPlayerUsername(name) {
  try {
    localStorage.setItem(PLAYER_NAME_KEY, name);
  } catch {
    // Ignore
  }
}

function cacheStreakState(streakObj) {
  if (!streakObj || typeof streakObj !== 'object') return;
  try {
    localStorage.setItem(
      STREAK_KEY,
      JSON.stringify({
        count: Math.max(0, Math.floor(Number(streakObj.count) || 0)),
        lastDate: streakObj.lastDate || null,
      })
    );
  } catch {
    // Ignore
  }
}

function cacheDailyResult(modeId, dateKey, result) {
  if (!result || typeof result !== 'object') return;
  try {
    const localData = safeParse(localStorage.getItem(DAILY_LOCAL_BOARD_KEY), {});
    const key = `${modeId}_${dateKey}`;
    const prev = localData[key];
    if (!prev || result.totalTime <= prev.totalTime) {
      localData[key] = result;
      localStorage.setItem(DAILY_LOCAL_BOARD_KEY, JSON.stringify(localData));
    }
  } catch {
    // Ignore
  }
}

/**
 * Hydrate authenticated Reddit user identity, coins, skins, streak, practice records,
 * and today's daily results from the Devvit Web Redis backend.
 */
export async function bootstrapPlayerData() {
  const res = await apiFetch('/api/bootstrap');
  backendState.checked = true;

  if (!res.ok || !res.data?.ok) {
    backendState.online = false;
    backendState.runtime = 'offline';
    return { ok: false };
  }

  const data = res.data;
  backendState.online = true;
  backendState.runtime = data.runtime || 'local';
  backendState.authenticated = Boolean(data.authenticated);

  if (data.username) {
    setPlayerUsername(data.username);
  }
  if (data.streak) {
    cacheStreakState(data.streak);
  }
  if (data.todayKey && data.dailyResults) {
    if (data.dailyResults.car) cacheDailyResult('car', data.todayKey, data.dailyResults.car);
    if (data.dailyResults.truck) cacheDailyResult('truck', data.todayKey, data.dailyResults.truck);
  }
  if (data.topRivals) {
    backendState.liveRivals = {
      car: Array.isArray(data.topRivals.car) ? data.topRivals.car : [],
      truck: Array.isArray(data.topRivals.truck) ? data.topRivals.truck : [],
    };
  }

  return { ok: true, ...data };
}

/**
 * Deterministic daily rival leaderboard filler so solo/new subreddits always have competitive times.
 */
function generateSeededRivals(modeId, dateKey, parTime) {
  const rng = createSeededRng(`rivals_${modeId}_${dateKey}`);
  const pool = [...RIVAL_HANDLES];
  const entries = [];
  for (let i = 0; i < 6; i++) {
    const pickIdx = Math.floor(rng() * pool.length);
    const username = pool.splice(pickIdx, 1)[0];
    const factor = 0.78 + i * 0.1 + (rng() - 0.5) * 0.05;
    const totalTime = Number((parTime * factor).toFixed(2));
    const bumps = i < 2 ? 0 : rng() > 0.6 ? 1 : 0;
    const alignPct = Math.round(86 + rng() * 13);
    entries.push({
      username,
      totalTime,
      bumps,
      alignPct,
      isPlayer: false,
      isBot: true,
    });
  }
  entries.sort((a, b) => a.totalTime - b.totalTime);
  return entries;
}

function mergeWithSeededRivals(realEntries, modeId, dateKey, parTime) {
  const list = Array.isArray(realEntries) ? [...realEntries] : [];
  if (list.length < 6) {
    const takenNames = new Set(list.map((e) => e.username.toLowerCase()));
    const rivals = generateSeededRivals(modeId, dateKey, parTime);
    for (const r of rivals) {
      if (!takenNames.has(r.username.toLowerCase())) {
        list.push(r);
      }
    }
  }
  list.sort((a, b) => a.totalTime - b.totalTime);
  return list.slice(0, 15);
}

export function getRivalNamesForToday(modeId, dateKey = getTodayUTCKey()) {
  const live = backendState.liveRivals[modeId === 'truck' ? 'truck' : 'car'] || [];
  const rng = createSeededRng(`rivals_${modeId}_${dateKey}`);
  const pool = [...RIVAL_HANDLES];
  const out = [...live];
  const seen = new Set(out.map((n) => n.toLowerCase()));
  while (out.length < 5 && pool.length > 0) {
    const idx = Math.floor(rng() * pool.length);
    const pick = pool.splice(idx, 1)[0];
    if (!seen.has(pick.toLowerCase())) {
      seen.add(pick.toLowerCase());
      out.push(pick);
    }
  }
  return out.slice(0, 5);
}

export function getDailyLeaderboard(modeId, parTime, dateKey = getTodayUTCKey()) {
  const rivals = generateSeededRivals(modeId, dateKey, parTime);
  const localData = safeParse(localStorage.getItem(DAILY_LOCAL_BOARD_KEY), {});
  const playerEntry = localData[`${modeId}_${dateKey}`];

  const all = [...rivals];
  if (playerEntry) {
    all.push({
      username: getPlayerUsername(),
      totalTime: playerEntry.totalTime,
      bumps: playerEntry.bumps,
      alignPct: playerEntry.alignPct,
      isPlayer: true,
    });
  }
  all.sort((a, b) => a.totalTime - b.totalTime);
  return all.slice(0, 10);
}

/**
 * Fetch live Redis leaderboard from backend (falling back to local+seeded rivals when offline).
 */
export async function fetchDailyLeaderboard(modeId, parTime, dateKey = getTodayUTCKey()) {
  const res = await apiFetch(
    `/api/daily/leaderboard?mode=${encodeURIComponent(modeId)}&date=${encodeURIComponent(dateKey)}&limit=20`
  );
  if (res.ok && res.data?.ok && Array.isArray(res.data.entries)) {
    backendState.online = true;
    const entries = mergeWithSeededRivals(res.data.entries, modeId, dateKey, parTime);
    if (res.data.playerEntry) {
      cacheDailyResult(modeId, dateKey, {
        totalTime: res.data.playerEntry.totalTime,
        rawTime: res.data.playerEntry.rawTime,
        penaltySec: res.data.playerEntry.penaltySec,
        bumps: res.data.playerEntry.bumps,
        alignPct: res.data.playerEntry.alignPct,
        stars: res.data.playerEntry.stars,
      });
    }
    return {
      synced: true,
      totalPlayers: res.data.totalPlayers || res.data.entries.length,
      playerRank: res.data.playerRank,
      entries,
    };
  }
  return {
    synced: false,
    totalPlayers: 0,
    playerRank: null,
    entries: getDailyLeaderboard(modeId, parTime, dateKey),
  };
}

export function getPlayerDailyResult(modeId, dateKey = getTodayUTCKey()) {
  const localData = safeParse(localStorage.getItem(DAILY_LOCAL_BOARD_KEY), {});
  return localData[`${modeId}_${dateKey}`] || null;
}

export function getStreakState(todayKey = getTodayUTCKey()) {
  const s = safeParse(localStorage.getItem(STREAK_KEY), { count: 0, lastDate: null });
  if (!s.lastDate) return { count: 0, completedToday: false };

  const toUtcDay = (key) => {
    const [y, m, d] = key.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  };
  const diff = toUtcDay(todayKey) - toUtcDay(s.lastDate);
  if (diff === 0) return { count: s.count, completedToday: true };
  if (diff === 1) return { count: s.count, completedToday: false };
  return { count: 0, completedToday: false };
}

function recordStreakCompletion(todayKey = getTodayUTCKey()) {
  const current = getStreakState(todayKey);
  if (current.completedToday) return current.count;
  const nextCount = current.count + 1;
  cacheStreakState({ count: nextCount, lastDate: todayKey });
  return nextCount;
}

/**
 * Save a completed Daily run locally AND persist to Devvit Redis backend.
 */
export async function submitDailyRun({
  modeId,
  dateKey,
  totalTime,
  rawTime,
  penaltySec,
  bumps,
  alignPct,
  stars,
  parTime,
  ghostFrames,
}) {
  const key = `${modeId}_${dateKey}`;
  const localData = safeParse(localStorage.getItem(DAILY_LOCAL_BOARD_KEY), {});
  const prev = localData[key];
  const isNewBestLocal = !prev || totalTime < prev.totalTime;

  if (isNewBestLocal) {
    localData[key] = { totalTime, rawTime, penaltySec, bumps, alignPct, stars };
    try {
      localStorage.setItem(DAILY_LOCAL_BOARD_KEY, JSON.stringify(localData));
    } catch {
      // Ignore
    }
    if (ghostFrames && ghostFrames.length > 2) {
      saveGhostRecording(key, ghostFrames);
    }
  }

  const localStreak = recordStreakCompletion(dateKey);
  const localBoard = getDailyLeaderboard(modeId, parTime, dateKey);
  const localRank = localBoard.findIndex((e) => e.isPlayer) + 1 || localBoard.length + 1;

  const res = await apiFetch('/api/daily/submit', {
    method: 'POST',
    body: JSON.stringify({
      modeId,
      dateKey,
      rawTime,
      totalTime,
      bumps,
      alignPct,
      stars,
      ghostFrames: isNewBestLocal ? ghostFrames : undefined,
    }),
  });

  if (res.ok && res.data?.ok) {
    backendState.online = true;
    const data = res.data;
    if (data.username) setPlayerUsername(data.username);
    if (typeof data.streak === 'number') {
      cacheStreakState({ count: data.streak, lastDate: dateKey });
    }
    const mergedBoard = mergeWithSeededRivals(data.board, modeId, dateKey, parTime);
    const mergedRank = mergedBoard.findIndex((e) => e.isPlayer) + 1 || data.rank || localRank;
    return {
      synced: true,
      rank: data.totalPlayers >= 6 ? data.rank || mergedRank : mergedRank,
      streak: data.streak ?? localStreak,
      board: mergedBoard,
      isNewBest: Boolean(data.isNewBest),
      economy: data.economy || null,
      reward: data.reward || null,
    };
  }

  return {
    synced: false,
    rank: localRank,
    streak: localStreak,
    board: localBoard,
    isNewBest: isNewBestLocal,
    economy: null,
    reward: null,
  };
}

/**
 * Sync a completed Practice run (best time, stars, coins, ghost) to Devvit Redis backend.
 */
export async function submitPracticeRun({
  modeId,
  levelId,
  rawTime,
  totalTime,
  bumps,
  alignPct,
  stars,
  ghostFrames,
}) {
  const res = await apiFetch('/api/practice/submit', {
    method: 'POST',
    body: JSON.stringify({
      modeId,
      levelId,
      rawTime,
      totalTime,
      bumps,
      alignPct,
      stars,
      ghostFrames,
    }),
  });

  if (res.ok && res.data?.ok) {
    backendState.online = true;
    return { synced: true, ...res.data };
  }
  return { synced: false };
}

/**
 * Sync Garage skin purchase/equip to Devvit Redis backend.
 */
export async function syncShopEquip({ category, skinId }) {
  const res = await apiFetch('/api/shop/equip', {
    method: 'POST',
    body: JSON.stringify({ category, skinId }),
  });

  if (res.ok && res.data?.ok) {
    backendState.online = true;
    return { synced: true, ...res.data };
  }
  return { synced: false, error: res.data?.error || null, economy: res.data?.economy || null };
}

/**
 * Save/load compact Ghost Replay recordings per stage/daily key.
 * Each frame: [t, x, z, heading, trailerHeading?] (quantized to 2-3 decimals for tiny storage).
 */
export function saveGhostRecording(stageKey, frames) {
  try {
    const store = safeParse(localStorage.getItem(GHOST_KEY), {});
    const keys = Object.keys(store);
    if (keys.length >= 12 && !store[stageKey]) {
      delete store[keys[0]];
    }
    store[stageKey] = frames;
    localStorage.setItem(GHOST_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadGhostRecording(stageKey) {
  const store = safeParse(localStorage.getItem(GHOST_KEY), {});
  return Array.isArray(store[stageKey]) ? store[stageKey] : null;
}

export async function fetchGhostRecording(stageKey) {
  const local = loadGhostRecording(stageKey);
  if (local) return local;
  if (!backendState.online) return null;

  const res = await apiFetch(`/api/ghost?key=${encodeURIComponent(stageKey)}`);
  if (res.ok && res.data?.ok && Array.isArray(res.data.frames) && res.data.frames.length >= 2) {
    saveGhostRecording(stageKey, res.data.frames);
    return res.data.frames;
  }
  return null;
}

/**
 * Build a clean plain-text scorecard (no emojis).
 */
export function buildShareScorecard({
  modeId,
  levelName,
  isDaily,
  dateKey,
  totalTime,
  bumps,
  alignPct,
  stars,
  rank,
  streak,
}) {
  const modeLabel = modeId === 'truck' ? 'Truck' : 'Car';
  const theme = getDailyTheme(dateKey);
  const dayNum = getDailyNumber(dateKey);
  const header = isDaily
    ? `ParkIt Daily #${dayNum} (${modeLabel} - ${theme.name})`
    : `ParkIt ${modeLabel} - ${levelName}`;

  const bumpText = bumps === 0 ? '0 bumps' : `${bumps} bump${bumps > 1 ? 's' : ''} (+${bumps * 5}s)`;
  const bullseye = alignPct >= 92 ? ' | Bullseye' : '';
  const rankLine = isDaily && rank ? `\nRank #${rank} | ${streak}d Streak` : '';

  return `${header}\nTime: ${totalTime.toFixed(2)}s (${bumpText}) | ${stars}/3 Stars\nAligned: ${alignPct}%${bullseye}${rankLine}`;
}

export async function shareScorecard(text) {
  // Attempt native Reddit comment share when running inside Devvit Web
  if (backendState.runtime === 'devvit' || window.location.hostname.includes('devvit')) {
    const res = await apiFetch('/api/daily/share', {
      method: 'POST',
      body: JSON.stringify({ text }),
    });
    if (res.ok && res.data?.ok) {
      return { ok: true, method: 'reddit' };
    }
  }

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return { ok: true, method: 'clipboard' };
    }
  } catch {
    // Fall back to textarea copy
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    return { ok: true, method: 'clipboard' };
  } catch {
    return { ok: false, method: 'none' };
  }
}
