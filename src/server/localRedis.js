// Lightweight local Redis shim implementing the exact @devvit/web/server Redis subset
// used by ParkIt (Strings, Hashes, Sorted Sets, TTL).
// Powers live /api/* endpoints during local `npm run dev` and automated backend tests!

import fs from 'node:fs';
import path from 'node:path';

export class LocalRedisStore {
  constructor(persistPath = null) {
    this.persistPath = persistPath;
    this.strings = new Map(); // key -> string
    this.hashes = new Map(); // key -> Map(field -> string)
    this.zsets = new Map(); // key -> Map(member -> number)
    this.expiries = new Map(); // key -> epochMs
    this._saveTimer = null;

    if (this.persistPath) {
      this._loadFromDisk();
    }
  }

  _isExpired(key) {
    const exp = this.expiries.get(key);
    if (exp !== undefined && Date.now() >= exp) {
      this._deleteKey(key);
      return true;
    }
    return false;
  }

  _deleteKey(key) {
    this.strings.delete(key);
    this.hashes.delete(key);
    this.zsets.delete(key);
    this.expiries.delete(key);
  }

  _scheduleSave() {
    if (!this.persistPath) return;
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => this._flushToDisk(), 120);
  }

  _flushToDisk() {
    if (!this.persistPath) return;
    try {
      const payload = {
        strings: Object.fromEntries(this.strings),
        hashes: Object.fromEntries([...this.hashes.entries()].map(([k, m]) => [k, Object.fromEntries(m)])),
        zsets: Object.fromEntries([...this.zsets.entries()].map(([k, m]) => [k, Object.fromEntries(m)])),
        expiries: Object.fromEntries(this.expiries),
      };
      const dir = path.dirname(this.persistPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.persistPath, JSON.stringify(payload, null, 2), 'utf8');
    } catch {
      // Ignore local dev persistence errors
    }
  }

  _loadFromDisk() {
    try {
      if (!fs.existsSync(this.persistPath)) return;
      const raw = JSON.parse(fs.readFileSync(this.persistPath, 'utf8'));
      if (raw.strings) {
        for (const [k, v] of Object.entries(raw.strings)) this.strings.set(k, String(v));
      }
      if (raw.hashes) {
        for (const [k, obj] of Object.entries(raw.hashes)) {
          this.hashes.set(k, new Map(Object.entries(obj).map(([fk, fv]) => [fk, String(fv)])));
        }
      }
      if (raw.zsets) {
        for (const [k, obj] of Object.entries(raw.zsets)) {
          this.zsets.set(k, new Map(Object.entries(obj).map(([mk, mv]) => [mk, Number(mv)])));
        }
      }
      if (raw.expiries) {
        const now = Date.now();
        for (const [k, exp] of Object.entries(raw.expiries)) {
          if (Number(exp) > now) this.expiries.set(k, Number(exp));
          else this._deleteKey(k);
        }
      }
    } catch {
      // Start fresh if file is malformed
    }
  }

  async get(key) {
    if (this._isExpired(key)) return undefined;
    return this.strings.get(key);
  }

  async set(key, value) {
    this._deleteKey(key);
    this.strings.set(key, String(value));
    this._scheduleSave();
    return 'OK';
  }

  async del(...keys) {
    for (const k of keys) this._deleteKey(k);
    this._scheduleSave();
  }

  async expire(key, seconds) {
    if (this.strings.has(key) || this.hashes.has(key) || this.zsets.has(key)) {
      this.expiries.set(key, Date.now() + Math.max(1, Number(seconds) || 1) * 1000);
      this._scheduleSave();
    }
  }

  async hGet(key, field) {
    if (this._isExpired(key)) return undefined;
    return this.hashes.get(key)?.get(field);
  }

  async hMGet(key, fields) {
    if (this._isExpired(key)) return fields.map(() => null);
    const map = this.hashes.get(key);
    if (!map) return fields.map(() => null);
    return fields.map((f) => (map.has(f) ? map.get(f) : null));
  }

  async hGetAll(key) {
    if (this._isExpired(key)) return {};
    const map = this.hashes.get(key);
    return map ? Object.fromEntries(map) : {};
  }

  async hSet(key, fieldValues) {
    this._isExpired(key);
    let map = this.hashes.get(key);
    if (!map) {
      map = new Map();
      this.hashes.set(key, map);
    }
    let added = 0;
    for (const [f, v] of Object.entries(fieldValues)) {
      if (!map.has(f)) added++;
      map.set(f, String(v));
    }
    this._scheduleSave();
    return added;
  }

  async zAdd(key, ...members) {
    this._isExpired(key);
    let map = this.zsets.get(key);
    if (!map) {
      map = new Map();
      this.zsets.set(key, map);
    }
    let added = 0;
    for (const item of members) {
      if (!item || typeof item.member !== 'string') continue;
      if (!map.has(item.member)) added++;
      map.set(item.member, Number(item.score));
    }
    this._scheduleSave();
    return added;
  }

  async zCard(key) {
    if (this._isExpired(key)) return 0;
    return this.zsets.get(key)?.size || 0;
  }

  async zScore(key, member) {
    if (this._isExpired(key)) return undefined;
    const map = this.zsets.get(key);
    return map && map.has(member) ? map.get(member) : undefined;
  }

  _sortedEntries(key, reverse = false) {
    if (this._isExpired(key)) return [];
    const map = this.zsets.get(key);
    if (!map) return [];
    const arr = [...map.entries()].map(([member, score]) => ({ member, score }));
    arr.sort((a, b) => {
      if (a.score !== b.score) return reverse ? b.score - a.score : a.score - b.score;
      return a.member.localeCompare(b.member);
    });
    return arr;
  }

  async zRank(key, member) {
    const arr = this._sortedEntries(key, false);
    const idx = arr.findIndex((e) => e.member === member);
    return idx >= 0 ? idx : undefined;
  }

  async zRange(key, start, stop, options = { by: 'rank' }) {
    const reverse = Boolean(options?.reverse);
    const arr = this._sortedEntries(key, reverse);
    if (arr.length === 0) return [];

    if (options?.by === 'score') {
      const min = Number(start);
      const max = Number(stop);
      return arr.filter((e) => e.score >= min && e.score <= max);
    }

    const len = arr.length;
    let s = Number(start);
    let e = Number(stop);
    if (s < 0) s = Math.max(0, len + s);
    if (e < 0) e = len + e;
    if (s > e || s >= len) return [];
    return arr.slice(s, Math.min(len, e + 1));
  }
}
