import { getTodayUTCKey, getDailyNumber, getDailyTheme } from './daily.js';
import { MAX_DAILY_ATTEMPTS, calculateLevelPoints } from './shop.js';

const STREAK_KEY = 'parkit_streak_v1';
const DAILY_LOCAL_BOARD_KEY = 'parkit_daily_board_v2';
const TOTALS_LOCAL_KEY = 'parkit_totals_v1';
const GHOST_KEY = 'parkit_ghosts_v1';
const PLAYER_NAME_KEY = 'parkit_username_v1';
const ACTIVE_USER_KEY = 'parkit_active_user_v1';
const ECONOMY_CACHE_KEY = 'parkit_economy_v1';
const RECORDS_CACHE_KEY = 'parkit_time_records_v2';

export function clearAllCachedPlayerData() {
  try {
    localStorage.removeItem(STREAK_KEY);
    localStorage.removeItem(DAILY_LOCAL_BOARD_KEY);
    localStorage.removeItem(TOTALS_LOCAL_KEY);
    localStorage.removeItem(GHOST_KEY);
    localStorage.removeItem(PLAYER_NAME_KEY);
    localStorage.removeItem(ECONOMY_CACHE_KEY);
    localStorage.removeItem(RECORDS_CACHE_KEY);
  } catch {
  }
}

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
      cache: 'no-store',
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
  }
}

function defaultDailyProgress() {
  return {
    attemptsUsed: 0,
    attempts: [],
    bestPoints: 0,
    totalTime: null,
    rawTime: null,
    penaltySec: 0,
    bumps: 0,
    alignPct: 0,
    stars: 0,
  };
}

function normalizeDailyProgress(raw) {
  if (!raw || typeof raw !== 'object') return defaultDailyProgress();
  const attempts = Array.isArray(raw.attempts) ? raw.attempts.slice(0, MAX_DAILY_ATTEMPTS) : [];
  const attemptsUsed = Math.max(
    attempts.length,
    Math.min(MAX_DAILY_ATTEMPTS, Math.floor(Number(raw.attemptsUsed) || 0))
  );
  return {
    attemptsUsed,
    attempts,
    bestPoints: Math.max(0, Math.floor(Number(raw.bestPoints ?? raw.points) || 0)),
    totalTime: typeof raw.totalTime === 'number' ? raw.totalTime : null,
    rawTime: typeof raw.rawTime === 'number' ? raw.rawTime : null,
    penaltySec: typeof raw.penaltySec === 'number' ? raw.penaltySec : 0,
    bumps: typeof raw.bumps === 'number' ? raw.bumps : 0,
    alignPct: typeof raw.alignPct === 'number' ? raw.alignPct : 0,
    stars: typeof raw.stars === 'number' ? raw.stars : 0,
  };
}

function cacheDailyProgress(modeId, dateKey, progressObj) {
  try {
    const localData = safeParse(localStorage.getItem(DAILY_LOCAL_BOARD_KEY), {});
    const key = `${modeId}_${dateKey}`;
    if (!progressObj || typeof progressObj !== 'object') {
      delete localData[key];
    } else {
      localData[key] = normalizeDailyProgress(progressObj);
    }
    localStorage.setItem(DAILY_LOCAL_BOARD_KEY, JSON.stringify(localData));
  } catch {
  }
}

function defaultTotalsState() {
  return {
    car: { totalPoints: 0, daysPlayed: 0 },
    truck: { totalPoints: 0, daysPlayed: 0 },
  };
}

export function getPlayerTotals() {
  try {
    const raw = safeParse(localStorage.getItem(TOTALS_LOCAL_KEY), null);
    if (!raw || typeof raw !== 'object') return defaultTotalsState();
    return {
      car: {
        totalPoints: Math.max(0, Math.floor(Number(raw.car?.totalPoints) || 0)),
        daysPlayed: Math.max(0, Math.floor(Number(raw.car?.daysPlayed) || 0)),
      },
      truck: {
        totalPoints: Math.max(0, Math.floor(Number(raw.truck?.totalPoints) || 0)),
        daysPlayed: Math.max(0, Math.floor(Number(raw.truck?.daysPlayed) || 0)),
      },
    };
  } catch {
    return defaultTotalsState();
  }
}

function cachePlayerTotals(totals) {
  if (!totals || typeof totals !== 'object') return;
  try {
    const clean = {
      car: {
        totalPoints: Math.max(0, Math.floor(Number(totals.car?.totalPoints) || 0)),
        daysPlayed: Math.max(0, Math.floor(Number(totals.car?.daysPlayed) || 0)),
      },
      truck: {
        totalPoints: Math.max(0, Math.floor(Number(totals.truck?.totalPoints) || 0)),
        daysPlayed: Math.max(0, Math.floor(Number(totals.truck?.daysPlayed) || 0)),
      },
    };
    localStorage.setItem(TOTALS_LOCAL_KEY, JSON.stringify(clean));
  } catch {
  }
}

export function getDailyProgress(modeId, dateKey = getTodayUTCKey()) {
  const localData = safeParse(localStorage.getItem(DAILY_LOCAL_BOARD_KEY), {});
  return normalizeDailyProgress(localData[`${modeId}_${dateKey}`]);
}

export function getPlayerDailyResult(modeId, dateKey = getTodayUTCKey()) {
  const prog = getDailyProgress(modeId, dateKey);
  return prog.bestPoints > 0 ? prog : null;
}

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

  const incomingUserKey = data.userId
    ? `uid:${data.userId}`
    : data.authenticated && data.username
      ? `uname:${data.username}`
      : 'guest';

  let userChanged = false;
  try {
    const prevUserKey = localStorage.getItem(ACTIVE_USER_KEY);
    if (prevUserKey !== incomingUserKey) {
      clearAllCachedPlayerData();
      localStorage.setItem(ACTIVE_USER_KEY, incomingUserKey);
      userChanged = true;
    }
  } catch {
  }

  setPlayerUsername(data.username || 'u/Guest');
  cacheStreakState(data.streak || { count: 0, lastDate: null });
  if (data.todayKey) {
    cacheDailyProgress('car', data.todayKey, data.dailyResults?.car || null);
    cacheDailyProgress('truck', data.todayKey, data.dailyResults?.truck || null);
  }
  cachePlayerTotals(data.totals || defaultTotalsState());
  if (data.topRivals) {
    backendState.liveRivals = {
      car: Array.isArray(data.topRivals.car) ? data.topRivals.car : [],
      truck: Array.isArray(data.topRivals.truck) ? data.topRivals.truck : [],
    };
  }

  return { ok: true, userChanged, ...data };
}

export function getRivalNamesForToday(modeId) {
  const live = backendState.liveRivals[modeId === 'truck' ? 'truck' : 'car'] || [];
  return live.slice(0, 5);
}

export function getDailyLeaderboard(modeId, _parTime, dateKey = getTodayUTCKey()) {
  const prog = getDailyProgress(modeId, dateKey);
  if (prog.bestPoints > 0) {
    return [
      {
        username: getPlayerUsername(),
        points: prog.bestPoints,
        totalTime: prog.totalTime ?? 0,
        bumps: prog.bumps,
        alignPct: prog.alignPct,
        attemptsUsed: prog.attemptsUsed,
        isPlayer: true,
      },
    ];
  }
  return [];
}

export function getTotalLeaderboard(modeId) {
  const mode = modeId === 'truck' ? 'truck' : 'car';
  const totals = getPlayerTotals()[mode];
  if (totals.totalPoints > 0) {
    return [
      {
        username: getPlayerUsername(),
        totalPoints: totals.totalPoints,
        daysPlayed: totals.daysPlayed,
        isPlayer: true,
      },
    ];
  }
  return [];
}

export async function fetchDailyLeaderboard(modeId, parTime, dateKey = getTodayUTCKey()) {
  const res = await apiFetch(
    `/api/daily/leaderboard?mode=${encodeURIComponent(modeId)}&date=${encodeURIComponent(dateKey)}&limit=20`
  );
  if (res.ok && res.data?.ok && Array.isArray(res.data.entries)) {
    backendState.online = true;
    return {
      synced: true,
      totalPlayers: res.data.totalPlayers || res.data.entries.length,
      playerRank: res.data.playerRank,
      entries: res.data.entries,
    };
  }
  return {
    synced: false,
    totalPlayers: 0,
    playerRank: null,
    entries: getDailyLeaderboard(modeId, parTime, dateKey),
  };
}

export async function fetchTotalLeaderboard(modeId) {
  const mode = modeId === 'truck' ? 'truck' : 'car';
  const res = await apiFetch(`/api/total/leaderboard?mode=${encodeURIComponent(mode)}&limit=20`);
  if (res.ok && res.data?.ok && Array.isArray(res.data.entries)) {
    backendState.online = true;
    return {
      synced: true,
      totalPlayers: res.data.totalPlayers || res.data.entries.length,
      playerRank: res.data.playerRank,
      entries: res.data.entries,
    };
  }
  return {
    synced: false,
    totalPlayers: 0,
    playerRank: null,
    entries: getTotalLeaderboard(mode),
  };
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

export async function consumeDailyAbortedAttempt(modeId, dateKey = getTodayUTCKey()) {
  const mode = modeId === 'truck' ? 'truck' : 'car';
  const prev = getDailyProgress(mode, dateKey);
  if (prev.attemptsUsed < MAX_DAILY_ATTEMPTS) {
    const next = {
      ...prev,
      attemptsUsed: Math.min(MAX_DAILY_ATTEMPTS, prev.attemptsUsed + 1),
      attempts: [...prev.attempts, { points: 0, aborted: true }].slice(0, MAX_DAILY_ATTEMPTS),
    };
    cacheDailyProgress(mode, dateKey, next);
  }

  const res = await apiFetch('/api/daily/attempt', {
    method: 'POST',
    body: JSON.stringify({ modeId: mode, dateKey }),
  });
  if (res.ok && res.data?.ok && res.data.dailyProgress) {
    backendState.online = true;
    cacheDailyProgress(mode, dateKey, res.data.dailyProgress);
    return res.data.dailyProgress;
  }
  return getDailyProgress(mode, dateKey);
}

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
  const mode = modeId === 'truck' ? 'truck' : 'car';
  const key = `${mode}_${dateKey}`;
  const prev = getDailyProgress(mode, dateKey);
  const pointsBreakdown = calculateLevelPoints({ totalTime, parTime, alignPct, bumps });
  const points = pointsBreakdown.total;

  const prevBestPoints = prev.bestPoints || 0;
  const prevBestTime = typeof prev.totalTime === 'number' ? prev.totalTime : Infinity;
  const hadCompletedBefore = prevBestPoints > 0;
  const isNewBestLocal =
    !hadCompletedBefore ||
    points > prevBestPoints ||
    (points === prevBestPoints && totalTime < prevBestTime);

  const nextUsed = Math.min(MAX_DAILY_ATTEMPTS, prev.attemptsUsed + 1);
  const nextAttempts = [
    ...prev.attempts,
    { points, totalTime, rawTime, penaltySec, bumps, alignPct, stars },
  ].slice(0, MAX_DAILY_ATTEMPTS);

  const localProgress = isNewBestLocal
    ? {
        attemptsUsed: nextUsed,
        attempts: nextAttempts,
        bestPoints: points,
        totalTime,
        rawTime,
        penaltySec,
        bumps,
        alignPct,
        stars,
      }
    : {
        ...prev,
        attemptsUsed: nextUsed,
        attempts: nextAttempts,
      };
  cacheDailyProgress(mode, dateKey, localProgress);

  const totals = getPlayerTotals();
  if (isNewBestLocal) {
    totals[mode].totalPoints += Math.max(0, points - prevBestPoints);
    if (!hadCompletedBefore) totals[mode].daysPlayed += 1;
    cachePlayerTotals(totals);
    if (ghostFrames && ghostFrames.length > 2) {
      saveGhostRecording(key, ghostFrames);
    }
  }

  const localStreak = recordStreakCompletion(dateKey);
  const localBoard = getDailyLeaderboard(mode, parTime, dateKey);
  const localRank = localBoard.findIndex((e) => e.isPlayer) + 1 || localBoard.length + 1;

  const res = await apiFetch('/api/daily/submit', {
    method: 'POST',
    body: JSON.stringify({
      modeId: mode,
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
    if (data.dailyProgress) {
      cacheDailyProgress(mode, dateKey, data.dailyProgress);
    }
    if (data.totals) {
      cachePlayerTotals(data.totals);
    }
    const board = Array.isArray(data.board) ? data.board : localBoard;
    const computedRank = data.rank || board.findIndex((e) => e.isPlayer) + 1 || localRank;
    return {
      synced: true,
      points: data.points ?? points,
      pointsBreakdown: data.pointsBreakdown || pointsBreakdown,
      bestPoints: data.bestPoints ?? localProgress.bestPoints,
      attemptsUsed: data.attemptsUsed ?? localProgress.attemptsUsed,
      attemptsRemaining: data.attemptsRemaining ?? Math.max(0, MAX_DAILY_ATTEMPTS - localProgress.attemptsUsed),
      dailyProgress: data.dailyProgress || localProgress,
      totals: data.totals || totals,
      rank: computedRank,
      streak: data.streak ?? localStreak,
      board,
      isNewBest: Boolean(data.isNewBest),
      economy: data.economy || null,
      reward: data.reward || null,
    };
  }

  return {
    synced: false,
    points,
    pointsBreakdown,
    bestPoints: localProgress.bestPoints,
    attemptsUsed: localProgress.attemptsUsed,
    attemptsRemaining: Math.max(0, MAX_DAILY_ATTEMPTS - localProgress.attemptsUsed),
    dailyProgress: localProgress,
    totals,
    rank: localRank,
    streak: localStreak,
    board: localBoard,
    isNewBest: isNewBestLocal,
    economy: null,
    reward: null,
  };
}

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

export function buildShareScorecard({
  modeId,
  levelName,
  isDaily,
  dateKey,
  points,
  pointsBreakdown,
}) {
  const modeLabel = modeId === 'truck' ? 'Truck' : 'Car';
  const dayNum = getDailyNumber(dateKey);
  const header = isDaily
    ? `ParkIt Daily #${dayNum} · ${levelName} (${modeLabel})`
    : `ParkIt · ${levelName} (${modeLabel})`;

  const scoreLine = `Total Points: ${Math.round(Number(points) || 0).toLocaleString()} pts`;
  if (pointsBreakdown) {
    const b = pointsBreakdown;
    const bumpStr = b.cleanPts >= 0 ? `Bumps +${b.cleanPts}` : `Bumps ${b.cleanPts}`;
    return `${header}\n${scoreLine}\nFinish +${b.base} | Time +${b.speedPts} | Alignment +${b.qualityPts} | ${bumpStr}`;
  }
  return `${header}\n${scoreLine}`;
}

export async function shareScorecard(text, sharePayload = null) {
  if (sharePayload && (backendState.runtime === 'devvit' || window.location.hostname.includes('devvit'))) {
    const res = await apiFetch('/api/daily/share', {
      method: 'POST',
      body: JSON.stringify(sharePayload),
    });
    if (res.ok && res.data?.ok) {
      return { ok: true, method: 'reddit' };
    }
    if (res.status === 429) {
      return { ok: false, method: 'rate_limited', error: res.data?.error || 'Wait a minute before sharing again.' };
    }
    if (res.data?.text) {
      text = res.data.text;
    }
  }

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return { ok: true, method: 'clipboard' };
    }
  } catch {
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
