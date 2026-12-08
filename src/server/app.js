import express from 'express';
import { getTodayUTCKey } from '../daily.js';
import {
  getPlayerProfile,
  getDailyLeaderboardFromRedis,
  getTotalLeaderboardFromRedis,
  recordDailySubmission,
  recordDailyAbortedAttempt,
  recordPracticeSubmission,
  equipOrPurchaseSkinInRedis,
  getGhostFromRedis,
  buildServerShareScorecard,
  checkRateLimit,
  normalizeDateKey,
  normalizeModeId,
} from './storage.js';

function formatUsername(raw) {
  if (!raw || typeof raw !== 'string') return 'u/Guest';
  const cleaned = raw.trim().replace(/^u\//i, '');
  if (!cleaned) return 'u/Guest';
  return `u/${cleaned}`;
}

export function createParkItApp({ redis, reddit = null, getContext = () => ({}), isDevvit = false }) {
  const app = express();
  app.use(express.json({ limit: '128kb' }));
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.set('Pragma', 'no-cache');
    next();
  });

  async function resolveIdentity(req) {
    const ctx = getContext(req) || {};
    let userId = ctx.userId || null;
    let username = ctx.username || null;

    if (reddit) {
      if (!userId && typeof reddit.getCurrentUser === 'function') {
        try {
          const user = await reddit.getCurrentUser();
          if (user?.id) userId = user.id;
          if (!username && user?.username) username = user.username;
        } catch {
        }
      }
      if (!username && typeof reddit.getCurrentUsername === 'function') {
        try {
          username = await reddit.getCurrentUsername();
        } catch {
        }
      }
      if (!username && userId && typeof reddit.getUserById === 'function') {
        try {
          const user = await reddit.getUserById(userId);
          username = user?.username || null;
        } catch {
        }
      }
    }

    if (!isDevvit) {
      const headerUser = req.header('x-parkit-dev-user');
      if (!userId) {
        userId = headerUser ? `local_${headerUser.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)}` : 'local_dev_player';
      }
      if (!username) {
        username = headerUser || 'LocalDriver';
      }
    }

    const authenticated = Boolean(userId);
    return {
      authenticated,
      userId,
      username: username ? formatUsername(username) : 'u/Guest',
      postId: ctx.postId || null,
      subredditName: ctx.subredditName || null,
    };
  }

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      runtime: isDevvit ? 'devvit' : 'local',
      todayKey: getTodayUTCKey(),
    });
  });

  app.get('/api/bootstrap', async (req, res) => {
    try {
      const todayKey = getTodayUTCKey();
      const identity = await resolveIdentity(req);
      const profile = identity.userId
        ? await getPlayerProfile(redis, identity.userId, identity.username, todayKey)
        : await getPlayerProfile(redis, null, 'u/Guest', todayKey);

      const [carBoard, truckBoard] = await Promise.all([
        getDailyLeaderboardFromRedis(redis, { modeId: 'car', dateKey: todayKey, limit: 6, currentUserId: identity.userId }),
        getDailyLeaderboardFromRedis(redis, { modeId: 'truck', dateKey: todayKey, limit: 6, currentUserId: identity.userId }),
      ]);

      res.json({
        ok: true,
        runtime: isDevvit ? 'devvit' : 'local',
        authenticated: identity.authenticated,
        userId: identity.userId || null,
        username: identity.username,
        todayKey,
        economy: profile.economy,
        streak: profile.streak,
        records: profile.records,
        dailyResults: {
          car: profile.daily[`car_${todayKey}`] || null,
          truck: profile.daily[`truck_${todayKey}`] || null,
        },
        totals: profile.totals,
        topRivals: {
          car: carBoard.entries.filter((e) => !e.isPlayer).map((e) => e.username).slice(0, 5),
          truck: truckBoard.entries.filter((e) => !e.isPlayer).map((e) => e.username).slice(0, 5),
        },
      });
    } catch (err) {
      console.error('[ParkIt API] /api/bootstrap error:', err);
      res.status(500).json({ ok: false, error: 'Failed to load player profile.' });
    }
  });

  app.get('/api/daily/leaderboard', async (req, res) => {
    try {
      const identity = await resolveIdentity(req);
      const modeId = normalizeModeId(req.query.mode);
      const dateKey = normalizeDateKey(req.query.date);
      const limit = Number(req.query.limit) || 20;

      const board = await getDailyLeaderboardFromRedis(redis, {
        modeId,
        dateKey,
        limit,
        currentUserId: identity.userId,
      });

      res.json({ ok: true, ...board });
    } catch (err) {
      console.error('[ParkIt API] /api/daily/leaderboard error:', err);
      res.status(500).json({ ok: false, error: 'Failed to load daily leaderboard.' });
    }
  });

  app.get('/api/total/leaderboard', async (req, res) => {
    try {
      const identity = await resolveIdentity(req);
      const modeId = normalizeModeId(req.query.mode);
      const limit = Number(req.query.limit) || 20;

      const board = await getTotalLeaderboardFromRedis(redis, {
        modeId,
        limit,
        currentUserId: identity.userId,
      });

      res.json({ ok: true, ...board });
    } catch (err) {
      console.error('[ParkIt API] /api/total/leaderboard error:', err);
      res.status(500).json({ ok: false, error: 'Failed to load cumulative leaderboard.' });
    }
  });

  app.post('/api/daily/attempt', async (req, res) => {
    try {
      const identity = await resolveIdentity(req);
      if (!identity.userId) {
        return res.status(401).json({ ok: false, error: 'Sign in to Reddit to track daily attempts.' });
      }
      const result = await recordDailyAbortedAttempt(redis, {
        userId: identity.userId,
        username: identity.username,
        payload: req.body || {},
      });
      if (!result.ok) {
        return res.status(result.status || 400).json(result);
      }
      return res.json(result);
    } catch (err) {
      console.error('[ParkIt API] /api/daily/attempt error:', err);
      return res.status(500).json({ ok: false, error: 'Failed to record daily attempt.' });
    }
  });

  app.post('/api/daily/submit', async (req, res) => {
    try {
      const identity = await resolveIdentity(req);
      if (!identity.userId) {
        return res.status(401).json({ ok: false, error: 'Sign in to Reddit to post on the daily leaderboard.' });
      }
      const result = await recordDailySubmission(redis, {
        userId: identity.userId,
        username: identity.username,
        payload: req.body || {},
      });
      if (!result.ok) {
        return res.status(result.status || 400).json(result);
      }
      return res.json(result);
    } catch (err) {
      console.error('[ParkIt API] /api/daily/submit error:', err);
      return res.status(500).json({ ok: false, error: 'Failed to save daily score.' });
    }
  });

  app.post('/api/practice/submit', async (req, res) => {
    try {
      const identity = await resolveIdentity(req);
      if (!identity.userId) {
        return res.status(401).json({ ok: false, error: 'Sign in to Reddit to sync practice progress.' });
      }
      const result = await recordPracticeSubmission(redis, {
        userId: identity.userId,
        username: identity.username,
        payload: req.body || {},
      });
      if (!result.ok) {
        return res.status(result.status || 400).json(result);
      }
      return res.json(result);
    } catch (err) {
      console.error('[ParkIt API] /api/practice/submit error:', err);
      return res.status(500).json({ ok: false, error: 'Failed to save practice run.' });
    }
  });

  app.post('/api/shop/equip', async (req, res) => {
    try {
      const identity = await resolveIdentity(req);
      if (!identity.userId) {
        return res.status(401).json({ ok: false, error: 'Sign in to Reddit to save garage loadout.' });
      }
      const { category, skinId } = req.body || {};
      const result = await equipOrPurchaseSkinInRedis(redis, {
        userId: identity.userId,
        username: identity.username,
        category,
        skinId,
      });
      if (!result.ok) {
        return res.status(result.status || 400).json(result);
      }
      return res.json(result);
    } catch (err) {
      console.error('[ParkIt API] /api/shop/equip error:', err);
      return res.status(500).json({ ok: false, error: 'Failed to update garage item.' });
    }
  });

  app.get('/api/ghost', async (req, res) => {
    try {
      const identity = await resolveIdentity(req);
      const stageKey = typeof req.query.key === 'string' ? req.query.key : '';
      const frames = await getGhostFromRedis(redis, {
        userId: identity.userId,
        stageKey,
      });
      res.json({ ok: true, stageKey, frames });
    } catch (err) {
      console.error('[ParkIt API] /api/ghost error:', err);
      res.status(500).json({ ok: false, error: 'Failed to load ghost replay.' });
    }
  });

  app.post('/api/daily/share', async (req, res) => {
    try {
      const identity = await resolveIdentity(req);
      if (!identity.userId) {
        return res.status(401).json({ ok: false, fallback: 'clipboard', error: 'Sign in to Reddit to post a scorecard comment.' });
      }

      const card = await buildServerShareScorecard(redis, {
        userId: identity.userId,
        username: identity.username,
        payload: req.body || {},
      });
      if (!card.ok) {
        return res.status(card.status || 400).json(card);
      }

      if (!reddit || !identity.postId || typeof reddit.submitComment !== 'function') {
        return res.status(501).json({
          ok: false,
          fallback: 'clipboard',
          text: card.text,
          error: 'Reddit post context unavailable outside Reddit.',
        });
      }

      const rl = await checkRateLimit(redis, 'share', identity.userId, 60);
      if (!rl.allowed) {
        return res.status(429).json({
          ok: false,
          error: 'Please wait a minute before sharing another score.',
        });
      }

      const comment = await reddit.submitComment({
        id: identity.postId,
        text: card.text,
        runAs: 'USER',
      });
      return res.json({ ok: true, method: 'reddit', commentId: comment?.id || null });
    } catch (err) {
      console.error('[ParkIt API] /api/daily/share error:', err);
      return res.status(500).json({ ok: false, fallback: 'clipboard', error: 'Failed to post Reddit comment.' });
    }
  });

  async function createParkItPost(subredditName) {
    if (!reddit || typeof reddit.submitCustomPost !== 'function') {
      throw new Error('Reddit API client unavailable.');
    }
    const title = 'ParkIt - Daily Parking Challenge';
    return reddit.submitCustomPost({
      subredditName,
      title,
      entry: 'default',
      textFallback: {
        text: "ParkIt - A 3D Daily Parking Game. Open this post on Reddit web or the Reddit mobile app to play today's Daily Car and Daily Truck challenges.",
      },
    });
  }

  app.post('/internal/on-app-install', async (req, res) => {
    try {
      const ctx = getContext(req) || {};
      const subredditName = ctx.subredditName;
      if (!subredditName) {
        return res.status(400).json({ status: 'error', message: 'subredditName is required.' });
      }
      const post = await createParkItPost(subredditName);
      return res.json({
        status: 'success',
        message: `ParkIt post created in r/${subredditName} (${post.id}).`,
      });
    } catch (err) {
      console.error('[ParkIt Internal] /internal/on-app-install error:', err);
      return res.status(500).json({ status: 'error', message: 'Failed to create initial ParkIt post.' });
    }
  });

  app.post('/internal/menu/post-create', async (req, res) => {
    try {
      const ctx = getContext(req) || {};
      const subredditName = ctx.subredditName;
      if (!subredditName) {
        return res.status(400).json({ status: 'error', message: 'subredditName is required.' });
      }
      const post = await createParkItPost(subredditName);
      return res.json({
        navigateTo: `https://reddit.com/r/${subredditName}/comments/${post.id}`,
      });
    } catch (err) {
      console.error('[ParkIt Internal] /internal/menu/post-create error:', err);
      return res.status(500).json({ status: 'error', message: 'Failed to create ParkIt post.' });
    }
  });

  return app;
}
