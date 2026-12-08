import { MODES } from '../levels.js';
import { getTodayUTCKey, generateDailyLevel } from '../daily.js';
import { SHOP_CATALOG, MAX_DAILY_ATTEMPTS, getSkinById, calculateCoinReward, calculateLevelPoints } from '../shop.js';

export const BUMP_PENALTY_SEC = 5;

const PREFIX = 'parkit:v1';
const LB_TTL_SEC = 45 * 86400;
const GHOST_TTL_SEC = 30 * 86400;
const MAX_GHOST_FRAMES = 600;
const MAX_DAILY_HISTORY = 61;

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const STAGE_KEY_RE = /^(car|truck)_[a-zA-Z0-9-]{1,20}$/;

function userKey(userId) {
  return `${PREFIX}:user:${userId}`;
}

function lbKey(modeId, dateKey) {
  return `${PREFIX}:lbpts:${modeId}:${dateKey}`;
}

function lbMetaKey(modeId, dateKey) {
  return `${PREFIX}:lbptsmeta:${modeId}:${dateKey}`;
}

function totalLbKey(modeId) {
  return `${PREFIX}:total:${modeId}`;
}

function totalLbMetaKey(modeId) {
  return `${PREFIX}:totalmeta:${modeId}`;
}

function ghostKey(stageKey, userId) {
  return `${PREFIX}:ghost:${stageKey}:${userId}`;
}

function encodeDailyScore(points, totalTime) {
  const safePts = Math.max(0, Math.round(Number(points) || 0));
  const timeTie = Math.max(0, 1000 - Math.min(999, Number(totalTime) || 0)) * 0.0001;
  return -(safePts + timeTie);
}

function defaultTotals() {
  return {
    car: { totalPoints: 0, daysPlayed: 0 },
    truck: { totalPoints: 0, daysPlayed: 0 },
  };
}

function sanitizeTotals(raw) {
  const def = defaultTotals();
  if (!raw || typeof raw !== 'object') return def;
  const clean = (entry) => ({
    totalPoints: Math.max(0, Math.floor(Number(entry?.totalPoints) || 0)),
    daysPlayed: Math.max(0, Math.floor(Number(entry?.daysPlayed) || 0)),
  });
  return {
    car: clean(raw.car),
    truck: clean(raw.truck),
  };
}

function normalizeDailyProgressEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const attempts = Array.isArray(raw.attempts) ? raw.attempts.slice(0, MAX_DAILY_ATTEMPTS) : [];
  const attemptsUsed = Math.max(
    attempts.length,
    Math.min(MAX_DAILY_ATTEMPTS, Math.floor(Number(raw.attemptsUsed) || (typeof raw.totalTime === 'number' ? 1 : 0)))
  );
  const bestPoints = Math.max(0, Math.floor(Number(raw.bestPoints ?? raw.points) || 0));
  return {
    attemptsUsed,
    attempts,
    bestPoints,
    totalTime: typeof raw.totalTime === 'number' ? raw.totalTime : null,
    rawTime: typeof raw.rawTime === 'number' ? raw.rawTime : null,
    penaltySec: typeof raw.penaltySec === 'number' ? raw.penaltySec : 0,
    bumps: typeof raw.bumps === 'number' ? raw.bumps : 0,
    alignPct: typeof raw.alignPct === 'number' ? raw.alignPct : 0,
    stars: typeof raw.stars === 'number' ? raw.stars : 0,
  };
}

function safeJsonParse(raw, fallback) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function normalizeModeId(modeId) {
  return modeId === 'truck' ? 'truck' : 'car';
}

export function normalizeDateKey(dateKey) {
  if (typeof dateKey === 'string' && DATE_KEY_RE.test(dateKey)) {
    return dateKey;
  }
  return getTodayUTCKey();
}

function toUtcDayIndex(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

export function isValidSubmissionDate(dateKey, todayKey = getTodayUTCKey()) {
  if (!DATE_KEY_RE.test(dateKey)) return false;
  const diff = Math.abs(toUtcDayIndex(todayKey) - toUtcDayIndex(dateKey));
  return diff <= 1;
}

export function defaultEconomy() {
  return {
    coins: 0,
    owned: {
      car: ['coral_coupe'],
      truck: ['crimson_hauler'],
      trailer: ['parkit_classic'],
    },
    equipped: {
      car: 'coral_coupe',
      truck: 'crimson_hauler',
      trailer: 'parkit_classic',
    },
  };
}

function sanitizeEconomy(raw) {
  const def = defaultEconomy();
  if (!raw || typeof raw !== 'object') return def;

  const validList = (cat, arr, baseId) => {
    const allowed = new Set(SHOP_CATALOG[cat].map((s) => s.id));
    const filtered = Array.isArray(arr) ? arr.filter((id) => allowed.has(id)) : [];
    return [...new Set([baseId, ...filtered])];
  };

  const validEquipped = (cat, id, fallback) =>
    SHOP_CATALOG[cat].some((s) => s.id === id) ? id : fallback;

  return {
    coins: Math.max(0, Math.floor(Number(raw.coins) || 0)),
    owned: {
      car: validList('car', raw.owned?.car, 'coral_coupe'),
      truck: validList('truck', raw.owned?.truck, 'crimson_hauler'),
      trailer: validList('trailer', raw.owned?.trailer, 'parkit_classic'),
    },
    equipped: {
      car: validEquipped('car', raw.equipped?.car, def.equipped.car),
      truck: validEquipped('truck', raw.equipped?.truck, def.equipped.truck),
      trailer: validEquipped('trailer', raw.equipped?.trailer, def.equipped.trailer),
    },
  };
}

function computeStreakView(streakObj, todayKey = getTodayUTCKey()) {
  if (!streakObj || !streakObj.lastDate || !DATE_KEY_RE.test(streakObj.lastDate)) {
    return { count: 0, lastDate: null, completedToday: false };
  }
  const diff = toUtcDayIndex(todayKey) - toUtcDayIndex(streakObj.lastDate);
  if (diff === 0) {
    return { count: Math.max(1, Number(streakObj.count) || 1), lastDate: streakObj.lastDate, completedToday: true };
  }
  if (diff === 1) {
    return { count: Math.max(1, Number(streakObj.count) || 1), lastDate: streakObj.lastDate, completedToday: false };
  }
  return { count: 0, lastDate: streakObj.lastDate, completedToday: false };
}

function advanceStreak(streakObj, dateKey) {
  const view = computeStreakView(streakObj, dateKey);
  if (view.completedToday) {
    return { count: view.count, lastDate: dateKey, completedToday: true };
  }
  return { count: view.count + 1, lastDate: dateKey, completedToday: true };
}

function computeStars(parTime, totalTime, bumps) {
  if (totalTime <= parTime && bumps <= 1) return 3;
  if (totalTime <= parTime * 1.45) return 2;
  return 1;
}

export function sanitizeGhostFrames(frames, isTruck) {
  if (!Array.isArray(frames) || frames.length < 2) return null;
  const step = frames.length > MAX_GHOST_FRAMES ? Math.ceil(frames.length / MAX_GHOST_FRAMES) : 1;
  const out = [];
  for (let i = 0; i < frames.length; i += step) {
    const f = frames[i];
    if (!Array.isArray(f) || f.length < 4) continue;
    const t = Number(f[0]);
    const x = Number(f[1]);
    const z = Number(f[2]);
    const h = Number(f[3]);
    if (!Number.isFinite(t) || !Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(h)) continue;
    if (isTruck) {
      const th = Number.isFinite(Number(f[4])) ? Number(f[4]) : h;
      out.push([
        Number(t.toFixed(2)),
        Number(x.toFixed(2)),
        Number(z.toFixed(2)),
        Number(h.toFixed(3)),
        Number(th.toFixed(3)),
      ]);
    } else {
      out.push([
        Number(t.toFixed(2)),
        Number(x.toFixed(2)),
        Number(z.toFixed(2)),
        Number(h.toFixed(3)),
      ]);
    }
  }
  const last = frames[frames.length - 1];
  if (Array.isArray(last) && last.length >= 4 && out.length > 0) {
    const lastT = Number(last[0]);
    if (Number.isFinite(lastT) && out[out.length - 1][0] !== Number(lastT.toFixed(2))) {
      const entry = isTruck
        ? [
            Number(lastT.toFixed(2)),
            Number(Number(last[1]).toFixed(2)),
            Number(Number(last[2]).toFixed(2)),
            Number(Number(last[3]).toFixed(3)),
            Number(Number(last[4] ?? last[3]).toFixed(3)),
          ]
        : [
            Number(lastT.toFixed(2)),
            Number(Number(last[1]).toFixed(2)),
            Number(Number(last[2]).toFixed(2)),
            Number(Number(last[3]).toFixed(3)),
          ];
      if (entry.every(Number.isFinite)) out.push(entry);
    }
  }
  return out.length >= 2 ? out : null;
}

export async function getPlayerProfile(redis, userId, username, todayKey = getTodayUTCKey()) {
  const raw = userId ? await redis.hGetAll(userKey(userId)) : {};
  const economy = sanitizeEconomy({
    coins: raw.coins ? Number(raw.coins) : 0,
    owned: safeJsonParse(raw.owned, null),
    equipped: safeJsonParse(raw.equipped, null),
  });
  const streakRaw = safeJsonParse(raw.streak, { count: 0, lastDate: null });
  const streak = computeStreakView(streakRaw, todayKey);
  const records = safeJsonParse(raw.records, {});
  const dailyRaw = safeJsonParse(raw.daily, {});
  const daily = {};
  if (dailyRaw && typeof dailyRaw === 'object') {
    for (const [k, v] of Object.entries(dailyRaw)) {
      const norm = normalizeDailyProgressEntry(v);
      if (norm) daily[k] = norm;
    }
  }
  const totals = sanitizeTotals(safeJsonParse(raw.totals, null));

  return {
    userId,
    username: username || raw.username || 'u/Guest',
    economy,
    streak,
    records: records && typeof records === 'object' ? records : {},
    daily,
    totals,
  };
}

async function savePlayerProfileFields(redis, userId, fields) {
  if (!userId) return;
  const serialized = {};
  for (const [k, v] of Object.entries(fields)) {
    serialized[k] = typeof v === 'string' ? v : JSON.stringify(v);
  }
  await redis.hSet(userKey(userId), serialized);
}

export async function getDailyLeaderboardFromRedis(redis, { modeId, dateKey, limit = 20, currentUserId = null }) {
  const mode = normalizeModeId(modeId);
  const date = normalizeDateKey(dateKey);
  const cappedLimit = Math.max(1, Math.min(50, Math.floor(Number(limit) || 20)));

  const zKey = lbKey(mode, date);
  const mKey = lbMetaKey(mode, date);

  const [topRange, totalPlayers] = await Promise.all([
    redis.zRange(zKey, 0, cappedLimit - 1, { by: 'rank' }),
    redis.zCard(zKey),
  ]);

  const memberIds = topRange.map((item) => item.member);
  const metaList = memberIds.length > 0 ? await redis.hMGet(mKey, memberIds) : [];

  const entries = topRange.map((item, idx) => {
    const meta = safeJsonParse(metaList[idx], {});
    const points = typeof meta.points === 'number' ? meta.points : Math.max(0, Math.floor(-item.score));
    return {
      rank: idx + 1,
      userId: item.member,
      username: meta.username || 'u/Driver',
      points,
      totalTime: typeof meta.totalTime === 'number' ? Number(meta.totalTime.toFixed(2)) : 0,
      rawTime: typeof meta.rawTime === 'number' ? meta.rawTime : 0,
      penaltySec: typeof meta.penaltySec === 'number' ? meta.penaltySec : 0,
      bumps: typeof meta.bumps === 'number' ? meta.bumps : 0,
      alignPct: typeof meta.alignPct === 'number' ? meta.alignPct : 90,
      stars: typeof meta.stars === 'number' ? meta.stars : 2,
      attemptsUsed: typeof meta.attemptsUsed === 'number' ? meta.attemptsUsed : 1,
      isPlayer: Boolean(currentUserId && item.member === currentUserId),
    };
  });

  let playerRank = null;
  let playerEntry = entries.find((e) => e.isPlayer) || null;
  if (playerEntry) {
    playerRank = playerEntry.rank;
  } else if (currentUserId) {
    const rankZero = await redis.zRank(zKey, currentUserId);
    if (rankZero !== undefined && rankZero !== null) {
      playerRank = rankZero + 1;
      const [score, metaRaw] = await Promise.all([
        redis.zScore(zKey, currentUserId),
        redis.hGet(mKey, currentUserId),
      ]);
      const meta = safeJsonParse(metaRaw, {});
      if (typeof score === 'number') {
        const points = typeof meta.points === 'number' ? meta.points : Math.max(0, Math.floor(-score));
        playerEntry = {
          rank: playerRank,
          userId: currentUserId,
          username: meta.username || 'u/You',
          points,
          totalTime: typeof meta.totalTime === 'number' ? Number(meta.totalTime.toFixed(2)) : 0,
          rawTime: typeof meta.rawTime === 'number' ? meta.rawTime : 0,
          penaltySec: typeof meta.penaltySec === 'number' ? meta.penaltySec : 0,
          bumps: typeof meta.bumps === 'number' ? meta.bumps : 0,
          alignPct: typeof meta.alignPct === 'number' ? meta.alignPct : 90,
          stars: typeof meta.stars === 'number' ? meta.stars : 2,
          attemptsUsed: typeof meta.attemptsUsed === 'number' ? meta.attemptsUsed : 1,
          isPlayer: true,
        };
      }
    }
  }

  return {
    modeId: mode,
    dateKey: date,
    totalPlayers: Number(totalPlayers) || 0,
    playerRank,
    playerEntry,
    entries,
  };
}

export async function getTotalLeaderboardFromRedis(redis, { modeId, limit = 20, currentUserId = null }) {
  const mode = normalizeModeId(modeId);
  const cappedLimit = Math.max(1, Math.min(50, Math.floor(Number(limit) || 20)));
  const zKey = totalLbKey(mode);
  const mKey = totalLbMetaKey(mode);

  const [topRange, totalPlayers] = await Promise.all([
    redis.zRange(zKey, 0, cappedLimit - 1, { by: 'rank' }),
    redis.zCard(zKey),
  ]);

  const memberIds = topRange.map((item) => item.member);
  const metaList = memberIds.length > 0 ? await redis.hMGet(mKey, memberIds) : [];

  const entries = topRange.map((item, idx) => {
    const meta = safeJsonParse(metaList[idx], {});
    const totalPoints = typeof meta.totalPoints === 'number' ? meta.totalPoints : Math.max(0, Math.round(-item.score));
    return {
      rank: idx + 1,
      userId: item.member,
      username: meta.username || 'u/Driver',
      totalPoints,
      daysPlayed: typeof meta.daysPlayed === 'number' ? meta.daysPlayed : 1,
      isPlayer: Boolean(currentUserId && item.member === currentUserId),
    };
  });

  let playerRank = null;
  let playerEntry = entries.find((e) => e.isPlayer) || null;
  if (playerEntry) {
    playerRank = playerEntry.rank;
  } else if (currentUserId) {
    const rankZero = await redis.zRank(zKey, currentUserId);
    if (rankZero !== undefined && rankZero !== null) {
      playerRank = rankZero + 1;
      const [score, metaRaw] = await Promise.all([
        redis.zScore(zKey, currentUserId),
        redis.hGet(mKey, currentUserId),
      ]);
      const meta = safeJsonParse(metaRaw, {});
      if (typeof score === 'number') {
        playerEntry = {
          rank: playerRank,
          userId: currentUserId,
          username: meta.username || 'u/You',
          totalPoints: typeof meta.totalPoints === 'number' ? meta.totalPoints : Math.max(0, Math.round(-score)),
          daysPlayed: typeof meta.daysPlayed === 'number' ? meta.daysPlayed : 1,
          isPlayer: true,
        };
      }
    }
  }

  return {
    modeId: mode,
    totalPlayers: Number(totalPlayers) || 0,
    playerRank,
    playerEntry,
    entries,
  };
}

export async function recordDailyAbortedAttempt(redis, { userId, username, payload }) {
  const todayKey = getTodayUTCKey();
  const modeId = normalizeModeId(payload.modeId);
  const dateKey = normalizeDateKey(payload.dateKey);

  if (!isValidSubmissionDate(dateKey, todayKey)) {
    return { ok: false, status: 400, error: 'Daily date is outside the active UTC window.' };
  }

  const profile = await getPlayerProfile(redis, userId, username, todayKey);
  const stageKey = `${modeId}_${dateKey}`;
  const prev = profile.daily[stageKey] || {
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

  if (prev.attemptsUsed >= MAX_DAILY_ATTEMPTS) {
    return {
      ok: true,
      modeId,
      dateKey,
      dailyProgress: prev,
      attemptsUsed: prev.attemptsUsed,
      attemptsRemaining: 0,
    };
  }

  const nextUsed = Math.min(MAX_DAILY_ATTEMPTS, prev.attemptsUsed + 1);
  const nextAttempts = [...prev.attempts, { points: 0, aborted: true }].slice(0, MAX_DAILY_ATTEMPTS);
  const updated = { ...prev, attemptsUsed: nextUsed, attempts: nextAttempts };
  profile.daily[stageKey] = updated;

  const dailyKeys = Object.keys(profile.daily).sort();
  while (dailyKeys.length > MAX_DAILY_HISTORY) {
    delete profile.daily[dailyKeys.shift()];
  }

  await savePlayerProfileFields(redis, userId, {
    username,
    daily: profile.daily,
  });

  return {
    ok: true,
    modeId,
    dateKey,
    dailyProgress: updated,
    attemptsUsed: nextUsed,
    attemptsRemaining: Math.max(0, MAX_DAILY_ATTEMPTS - nextUsed),
  };
}

export async function recordDailySubmission(redis, { userId, username, payload }) {
  const todayKey = getTodayUTCKey();
  const modeId = normalizeModeId(payload.modeId);
  const dateKey = normalizeDateKey(payload.dateKey);

  if (!isValidSubmissionDate(dateKey, todayKey)) {
    return { ok: false, status: 400, error: 'Daily submission date is outside the active UTC window.' };
  }

  const rawTimeNum = Number(payload.rawTime ?? payload.totalTime);
  if (!Number.isFinite(rawTimeNum) || rawTimeNum < 1.5 || rawTimeNum > 600) {
    return { ok: false, status: 400, error: 'Invalid run time.' };
  }

  const profile = await getPlayerProfile(redis, userId, username, todayKey);
  const stageKey = `${modeId}_${dateKey}`;
  const prevDaily = profile.daily[stageKey] || {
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

  if (prevDaily.attemptsUsed >= MAX_DAILY_ATTEMPTS) {
    return {
      ok: false,
      status: 400,
      error: `All ${MAX_DAILY_ATTEMPTS} daily attempts have been used today.`,
      attemptsUsed: prevDaily.attemptsUsed,
      dailyProgress: prevDaily,
    };
  }

  const bumps = Math.max(0, Math.min(50, Math.floor(Number(payload.bumps) || 0)));
  const alignPct = Math.max(0, Math.min(100, Math.round(Number(payload.alignPct) || 0)));
  const rawTime = Number(rawTimeNum.toFixed(2));
  const penaltySec = bumps * BUMP_PENALTY_SEC;
  const totalTime = Number((rawTime + penaltySec).toFixed(2));

  const dailyLv = generateDailyLevel(modeId, dateKey);
  const stars = computeStars(dailyLv.parTime, totalTime, bumps);
  const pointsBreakdown = calculateLevelPoints({
    totalTime,
    parTime: dailyLv.parTime,
    alignPct,
    bumps,
  });
  const points = pointsBreakdown.total;
  const reward = calculateCoinReward({
    totalTime,
    parTime: dailyLv.parTime,
    bumps,
    alignPct,
    isDaily: true,
    isTruck: modeId === 'truck',
  });

  const prevBestPoints = prevDaily.bestPoints || 0;
  const prevBestTime = typeof prevDaily.totalTime === 'number' ? prevDaily.totalTime : Infinity;
  const hadCompletedBefore = prevBestPoints > 0;
  const isNewBest =
    !hadCompletedBefore ||
    points > prevBestPoints ||
    (points === prevBestPoints && totalTime < prevBestTime);

  const nextAttemptsUsed = Math.min(MAX_DAILY_ATTEMPTS, prevDaily.attemptsUsed + 1);
  const nextAttempts = [
    ...prevDaily.attempts,
    { points, totalTime, rawTime, penaltySec, bumps, alignPct, stars },
  ].slice(0, MAX_DAILY_ATTEMPTS);

  const nextDailyEntry = isNewBest
    ? {
        attemptsUsed: nextAttemptsUsed,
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
        ...prevDaily,
        attemptsUsed: nextAttemptsUsed,
        attempts: nextAttempts,
      };

  profile.daily[stageKey] = nextDailyEntry;
  const dailyKeys = Object.keys(profile.daily).sort();
  while (dailyKeys.length > MAX_DAILY_HISTORY) {
    delete profile.daily[dailyKeys.shift()];
  }

  const zKey = lbKey(modeId, dateKey);
  const mKey = lbMetaKey(modeId, dateKey);

  if (isNewBest) {
    const runRecord = {
      username,
      points,
      totalTime,
      rawTime,
      penaltySec,
      bumps,
      alignPct,
      stars,
      attemptsUsed: nextAttemptsUsed,
      updatedAt: Date.now(),
    };
    await Promise.all([
      redis.zAdd(zKey, { member: userId, score: encodeDailyScore(points, totalTime) }),
      redis.hSet(mKey, { [userId]: JSON.stringify(runRecord) }),
    ]);
    await Promise.all([
      redis.expire(zKey, LB_TTL_SEC),
      redis.expire(mKey, LB_TTL_SEC),
    ]);

    const deltaPoints = Math.max(0, points - prevBestPoints);
    profile.totals[modeId].totalPoints += deltaPoints;
    if (!hadCompletedBefore) {
      profile.totals[modeId].daysPlayed += 1;
    }

    const tZKey = totalLbKey(modeId);
    const tMKey = totalLbMetaKey(modeId);
    await Promise.all([
      redis.zAdd(tZKey, { member: userId, score: -profile.totals[modeId].totalPoints }),
      redis.hSet(tMKey, {
        [userId]: JSON.stringify({
          username,
          totalPoints: profile.totals[modeId].totalPoints,
          daysPlayed: profile.totals[modeId].daysPlayed,
          updatedAt: Date.now(),
        }),
      }),
    ]);

    const cleanGhost = sanitizeGhostFrames(payload.ghostFrames, modeId === 'truck');
    if (cleanGhost) {
      const gKey = ghostKey(stageKey, userId);
      await redis.set(gKey, JSON.stringify(cleanGhost));
      await redis.expire(gKey, GHOST_TTL_SEC);
    }
  } else {
    const existingMeta = safeJsonParse(await redis.hGet(mKey, userId), null);
    if (existingMeta) {
      existingMeta.username = username;
      existingMeta.attemptsUsed = nextAttemptsUsed;
      await redis.hSet(mKey, { [userId]: JSON.stringify(existingMeta) });
    }
  }

  const nextStreak = advanceStreak(profile.streak, dateKey);
  profile.economy.coins = Math.max(0, Math.floor(profile.economy.coins + reward.total));

  await savePlayerProfileFields(redis, userId, {
    username,
    coins: String(profile.economy.coins),
    owned: profile.economy.owned,
    equipped: profile.economy.equipped,
    streak: { count: nextStreak.count, lastDate: nextStreak.lastDate },
    daily: profile.daily,
    totals: profile.totals,
  });

  const boardResult = await getDailyLeaderboardFromRedis(redis, {
    modeId,
    dateKey,
    limit: 20,
    currentUserId: userId,
  });

  return {
    ok: true,
    username,
    modeId,
    dateKey,
    points,
    pointsBreakdown,
    bestPoints: nextDailyEntry.bestPoints,
    attemptsUsed: nextAttemptsUsed,
    attemptsRemaining: Math.max(0, MAX_DAILY_ATTEMPTS - nextAttemptsUsed),
    dailyProgress: nextDailyEntry,
    totals: profile.totals,
    totalTime,
    rawTime,
    penaltySec,
    bumps,
    alignPct,
    stars,
    isNewBest,
    rank: boardResult.playerRank || boardResult.entries.length + 1,
    totalPlayers: boardResult.totalPlayers,
    streak: nextStreak.count,
    reward,
    economy: profile.economy,
    board: boardResult.entries,
  };
}

export async function recordPracticeSubmission(redis, { userId, username, payload }) {
  const modeId = normalizeModeId(payload.modeId);
  const levelId = Number(payload.levelId);
  const modeObj = MODES[modeId];
  const level = modeObj?.levels?.find((l) => l.id === levelId);
  if (!level) {
    return { ok: false, status: 400, error: 'Unknown practice level.' };
  }

  const rawTimeNum = Number(payload.rawTime ?? payload.totalTime);
  if (!Number.isFinite(rawTimeNum) || rawTimeNum < 1.0 || rawTimeNum > 600) {
    return { ok: false, status: 400, error: 'Invalid run time.' };
  }

  const bumps = Math.max(0, Math.min(50, Math.floor(Number(payload.bumps) || 0)));
  const alignPct = Math.max(0, Math.min(100, Math.round(Number(payload.alignPct) || 0)));
  const rawTime = Number(rawTimeNum.toFixed(2));
  const penaltySec = bumps * BUMP_PENALTY_SEC;
  const totalTime = Number((rawTime + penaltySec).toFixed(2));

  const stars = computeStars(level.parTime, totalTime, bumps);
  const pointsBreakdown = calculateLevelPoints({
    totalTime,
    parTime: level.parTime,
    alignPct,
    bumps,
  });
  const points = pointsBreakdown.total;
  const reward = calculateCoinReward({
    totalTime,
    parTime: level.parTime,
    bumps,
    alignPct,
    isDaily: false,
    isTruck: Boolean(level.isTruck),
  });

  const profile = await getPlayerProfile(redis, userId, username);
  const recKey = `${modeId}_${level.id}`;
  const prev = profile.records[recKey];
  const prevPts = Number(prev?.bestPoints) || 0;
  const isNewBest = !prev || points > prevPts || (points === prevPts && totalTime < prev.bestTime);

  profile.records[recKey] = {
    bestTime: prev ? Math.min(prev.bestTime, totalTime) : totalTime,
    bestPoints: Math.max(prevPts, points),
    stars: prev ? Math.max(prev.stars || 0, stars) : stars,
  };
  profile.economy.coins = Math.max(0, Math.floor(profile.economy.coins + reward.total));

  if (isNewBest) {
    const cleanGhost = sanitizeGhostFrames(payload.ghostFrames, Boolean(level.isTruck));
    if (cleanGhost) {
      const gKey = ghostKey(recKey, userId);
      await redis.set(gKey, JSON.stringify(cleanGhost));
      await redis.expire(gKey, GHOST_TTL_SEC);
    }
  }

  await savePlayerProfileFields(redis, userId, {
    username,
    coins: String(profile.economy.coins),
    owned: profile.economy.owned,
    equipped: profile.economy.equipped,
    records: profile.records,
  });

  return {
    ok: true,
    stageKey: recKey,
    points,
    pointsBreakdown,
    totalTime,
    rawTime,
    penaltySec,
    stars,
    isNewBest,
    record: profile.records[recKey],
    records: profile.records,
    reward,
    economy: profile.economy,
  };
}

export async function equipOrPurchaseSkinInRedis(redis, { userId, username, category, skinId }) {
  if (!SHOP_CATALOG[category]) {
    return { ok: false, status: 400, error: 'Invalid cosmetic category.' };
  }
  const skin = SHOP_CATALOG[category].find((s) => s.id === skinId);
  if (!skin) {
    return { ok: false, status: 404, error: 'Cosmetic skin not found.' };
  }

  const profile = await getPlayerProfile(redis, userId, username);
  const ownedList = profile.economy.owned[category];
  let action = 'equipped';

  if (ownedList.includes(skin.id)) {
    profile.economy.equipped[category] = skin.id;
  } else {
    if (profile.economy.coins < skin.price) {
      return {
        ok: false,
        status: 400,
        error: 'Insufficient coins.',
        reason: 'insufficient_coins',
        needed: skin.price - profile.economy.coins,
        economy: profile.economy,
      };
    }
    profile.economy.coins -= skin.price;
    ownedList.push(skin.id);
    action = 'purchased';
  }

  await savePlayerProfileFields(redis, userId, {
    username,
    coins: String(profile.economy.coins),
    owned: profile.economy.owned,
    equipped: profile.economy.equipped,
  });

  return {
    ok: true,
    action,
    category,
    skinId: skin.id,
    skinName: getSkinById(category, skin.id).name,
    economy: profile.economy,
  };
}

export async function getGhostFromRedis(redis, { userId, stageKey }) {
  if (!userId || typeof stageKey !== 'string' || !STAGE_KEY_RE.test(stageKey)) {
    return null;
  }
  const raw = await redis.get(ghostKey(stageKey, userId));
  const parsed = safeJsonParse(raw, null);
  return Array.isArray(parsed) && parsed.length >= 2 ? parsed : null;
}
