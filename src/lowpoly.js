import * as THREE from 'three';

let _maxTextureAniso = 4;
let _isMobileGPU = false;

export function configureTextureCaps(maxAnisotropy = 4, isMobile = false) {
  _isMobileGPU = Boolean(isMobile);
  const cap = Number.isFinite(maxAnisotropy) && maxAnisotropy >= 1 ? Math.floor(maxAnisotropy) : 1;
  _maxTextureAniso = Math.min(isMobile ? 4 : 8, cap);
}

export function traceRoundRect(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, rad);
    return;
  }
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function canvasToDataTexture(canvas, opts = {}) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  const src = ctx.getImageData(0, 0, w, h).data;
  const pixels = new Uint8Array(w * h * 4);
  const rowBytes = w * 4;
  for (let y = 0; y < h; y++) {
    pixels.set(src.subarray((h - 1 - y) * rowBytes, (h - y) * rowBytes), y * rowBytes);
  }
  canvas.width = 0;
  canvas.height = 0;

  const tex = new THREE.DataTexture(pixels, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.flipY = false;
  tex.wrapS = opts.wrapS ?? THREE.ClampToEdgeWrapping;
  tex.wrapT = opts.wrapT ?? THREE.ClampToEdgeWrapping;
  const useMips = opts.generateMipmaps ?? true;
  tex.generateMipmaps = useMips;
  tex.minFilter = useMips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(opts.anisotropy ?? 1, _maxTextureAniso);
  if (opts.colorSpace) tex.colorSpace = opts.colorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function cloneTextureRepeat(baseTex, rx, ry) {
  const cloned = baseTex.clone();
  cloned.repeat.set(rx, ry);
  return cloned;
}

function pushTri(arr, a, b, c) {
  arr.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
}

function pushQuad(arr, p0, p1, p2, p3) {
  pushTri(arr, p0, p1, p2);
  pushTri(arr, p0, p2, p3);
}

function pushQuadUV(uvArr, u0, v0, u1, v1, u2, v2, u3, v3) {
  uvArr.push(u0, v0, u1, v1, u2, v2, u0, v0, u2, v2, u3, v3);
}

function buildCreasedGeo(positions, uvs = null, creaseDeg = 46) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (uvs) {
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  }

  const triCount = positions.length / 9;
  const faceNormals = new Float32Array(triCount * 3);
  const buckets = new Map();

  for (let t = 0; t < triCount; t++) {
    const o = t * 9;
    const ax = positions[o], ay = positions[o + 1], az = positions[o + 2];
    const bx = positions[o + 3], by = positions[o + 4], bz = positions[o + 5];
    const cx = positions[o + 6], cy = positions[o + 7], cz = positions[o + 8];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    faceNormals[t * 3] = nx;
    faceNormals[t * 3 + 1] = ny;
    faceNormals[t * 3 + 2] = nz;

    for (let v = 0; v < 3; v++) {
      const vo = o + v * 3;
      const key = `${Math.round(positions[vo] * 1000)},${Math.round(positions[vo + 1] * 1000)},${Math.round(positions[vo + 2] * 1000)}`;
      let list = buckets.get(key);
      if (!list) {
        list = [];
        buckets.set(key, list);
      }
      list.push(t);
    }
  }

  const cosThresh = Math.cos((creaseDeg * Math.PI) / 180);
  const normals = new Float32Array(positions.length);

  for (let t = 0; t < triCount; t++) {
    const fnx = faceNormals[t * 3];
    const fny = faceNormals[t * 3 + 1];
    const fnz = faceNormals[t * 3 + 2];
    const o = t * 9;

    for (let v = 0; v < 3; v++) {
      const vo = o + v * 3;
      const key = `${Math.round(positions[vo] * 1000)},${Math.round(positions[vo + 1] * 1000)},${Math.round(positions[vo + 2] * 1000)}`;
      const neighbors = buckets.get(key);
      let sx = 0, sy = 0, sz = 0;
      for (let i = 0; i < neighbors.length; i++) {
        const nt = neighbors[i];
        const nnx = faceNormals[nt * 3];
        const nny = faceNormals[nt * 3 + 1];
        const nnz = faceNormals[nt * 3 + 2];
        if (fnx * nnx + fny * nny + fnz * nnz >= cosThresh) {
          sx += nnx;
          sy += nny;
          sz += nnz;
        }
      }
      const slen = Math.hypot(sx, sy, sz) || 1;
      normals[vo] = sx / slen;
      normals[vo + 1] = sy / slen;
      normals[vo + 2] = sz / slen;
    }
  }

  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geo;
}

function makeRoundedRing(s) {
  const hb = s.wBot * 0.5;
  const hm = s.wBelt * 0.5;
  const ht = s.wTop * 0.5;
  const dyL = Math.max(0.02, s.yBelt - s.yBot);
  const dyU = Math.max(0.005, s.yTop - s.yBelt);
  const crown = dyU > 0.08 ? 0.032 : 0.014;
  const z = s.z;

  return [
    [-hb * 0.90,                    s.yBot,               z],
    [-hb - (hm - hb) * 0.28,        s.yBot + dyL * 0.08,  z],
    [-hm * 1.022,                   s.yBot + dyL * 0.52,  z],
    [-hm * 1.005,                   s.yBelt - dyL * 0.06, z],
    [-hm + (hm - ht) * 0.06,        s.yBelt + dyU * 0.05, z],
    [-ht - (hm - ht) * 0.07,        s.yTop - dyU * 0.07,  z],
    [-ht * 0.80,                    s.yTop + crown,       z],
    [ ht * 0.80,                    s.yTop + crown,       z],
    [ ht + (hm - ht) * 0.07,        s.yTop - dyU * 0.07,  z],
    [ hm - (hm - ht) * 0.06,        s.yBelt + dyU * 0.05, z],
    [ hm * 1.005,                   s.yBelt - dyL * 0.06, z],
    [ hm * 1.022,                   s.yBot + dyL * 0.52,  z],
    [ hb + (hm - hb) * 0.28,        s.yBot + dyL * 0.08,  z],
    [ hb * 0.90,                    s.yBot,               z],
  ];
}

function lerpNum(a, b, t) {
  return a + (b - a) * t;
}

function sampleStationAtZ(stations, z) {
  if (z <= stations[0].z) return { ...stations[0], z };
  const last = stations[stations.length - 1];
  if (z >= last.z) return { ...last, z };
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i];
    const b = stations[i + 1];
    if (z >= a.z && z <= b.z) {
      const span = b.z - a.z || 1;
      const t = (z - a.z) / span;
      return {
        z,
        yBot: lerpNum(a.yBot, b.yBot, t),
        yBelt: lerpNum(a.yBelt, b.yBelt, t),
        yTop: lerpNum(a.yTop, b.yTop, t),
        wBot: lerpNum(a.wBot, b.wBot, t),
        wBelt: lerpNum(a.wBelt, b.wBelt, t),
        wTop: lerpNum(a.wTop, b.wTop, t),
      };
    }
  }
  return { ...last, z };
}

function makeCarvedRing(s, wellDepth) {
  const hb = s.wBot * 0.5;
  const hm = s.wBelt * 0.5;
  const ht = s.wTop * 0.5;
  const dyL = Math.max(0.02, s.yBelt - s.yBot);
  const dyU = Math.max(0.005, s.yTop - s.yBelt);
  const crown = dyU > 0.08 ? 0.032 : 0.014;
  const z = s.z;

  const yCut = s._yCut !== undefined ? Math.max(s.yBot, Math.min(s.yBelt - 0.12, s._yCut)) : s.yBot;
  const inWell = yCut > s.yBot + 0.004;
  const wInner = Math.max(0.18, hb - wellDepth);

  const cutFrac = (yCut - s.yBot) / dyL;
  const xOuterCut = inWell
    ? lerpNum(hb, hm * 1.022, Math.min(1, cutFrac * 1.15))
    : hb + (hm - hb) * 0.22;
  const yOuterBot = inWell ? yCut : s.yBot + dyL * 0.05;

  const yMid = yOuterBot + (s.yBelt - yOuterBot) * 0.52;
  const xMid = inWell ? lerpNum(xOuterCut, hm * 1.01, 0.55) : hm * 1.022;
  const yShoulder = Math.max(yMid + 0.01, s.yBelt - Math.min(0.05, (s.yBelt - yOuterBot) * 0.12));

  return [
    [-wInner,                s.yBot,               z],
    [-wInner,                yCut,                 z],
    [-xOuterCut,             yOuterBot,            z],
    [-xMid,                  yMid,                 z],
    [-hm * 1.005,            yShoulder,            z],
    [-hm + (hm - ht) * 0.06, s.yBelt + dyU * 0.05, z],
    [-ht - (hm - ht) * 0.07, s.yTop - dyU * 0.07,  z],
    [-ht * 0.80,             s.yTop + crown,       z],
    [ ht * 0.80,             s.yTop + crown,       z],
    [ ht + (hm - ht) * 0.07, s.yTop - dyU * 0.07,  z],
    [ hm - (hm - ht) * 0.06, s.yBelt + dyU * 0.05, z],
    [ hm * 1.005,            yShoulder,            z],
    [ xMid,                  yMid,                 z],
    [ xOuterCut,             yOuterBot,            z],
    [ wInner,                yCut,                 z],
    [ wInner,                s.yBot,               z],
  ];
}

function quadAreaSq(a, b, c, d) {
  const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2];
  const vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  return nx * nx + ny * ny + nz * nz;
}

export function createSculptedLoft(stations, creaseDeg = 34, rounded = false, wheelWells = null) {
  if (rounded && stations.length >= 2 && wheelWells && wheelWells.zs?.length) {
    const wellDepth = wheelWells.wellDepth ?? 0.46;
    const wheelR = wheelWells.wheelR;
    const reqArchR = wheelWells.archR ?? wheelR + 0.105;
    const zMinBound = stations[0].z + 0.03;
    const zMaxBound = stations[stations.length - 1].z - 0.03;

    const arches = [];
    for (const zw of wheelWells.zs) {
      const base = sampleStationAtZ(stations, zw);
      const maxTop = base.yBelt - 0.13;
      const R = Math.max(wheelR + 0.06, Math.min(reqArchR, maxTop - wheelR));
      const dy = base.yBot - wheelR;
      const sinA = Math.max(-0.55, Math.min(0.78, dy / R));
      const startA = Math.asin(sinA);
      const dz = R * Math.cos(startA);
      arches.push({ zw, R, startA, dz, yBotBase: base.yBot });
    }

    const evalCutY = (s) => {
      let yCut = s.yBot;
      for (const a of arches) {
        const d = Math.abs(s.z - a.zw);
        if (d < a.dz - 0.002) {
          const yA = wheelR + Math.sqrt(Math.max(0, a.R * a.R - d * d));
          if (yA > yCut) yCut = yA;
        }
      }
      return Math.min(s.yBelt - 0.12, yCut);
    };

    const merged = stations.map((s, idx) => ({
      ...s,
      _origIdx: idx,
      _yCut: evalCutY(s),
    }));

    const archSegments = 6;
    for (const a of arches) {
      for (let step = 0; step <= archSegments; step++) {
        const isEdge = step === 0 || step === archSegments;
        const theta = a.startA + (step / archSegments) * (Math.PI - 2 * a.startA);
        const z = a.zw - a.R * Math.cos(theta);
        if (z <= zMinBound || z >= zMaxBound) continue;
        const nearTol = isEdge ? 0.002 : 0.018;
        const existing = merged.find((m) => Math.abs(m.z - z) < nearTol);
        if (existing) {
          if (isEdge) existing._yCut = existing.yBot;
          continue;
        }
        const st = sampleStationAtZ(stations, z);
        st._origIdx = -1;
        st._yCut = isEdge
          ? st.yBot
          : Math.min(st.yBelt - 0.12, Math.max(st.yBot, wheelR + a.R * Math.sin(theta)));
        merged.push(st);
      }
    }

    merged.sort((a, b) => a.z - b.z);

    const sFirst = stations[0];
    const sLast = stations[stations.length - 1];
    const rearLip = {
      ...sFirst,
      z: sFirst.z - 0.055,
      yBot: sFirst.yBot + 0.03,
      yBelt: sFirst.yBelt - 0.022,
      yTop: sFirst.yTop - 0.025,
      wBot: sFirst.wBot * 0.92,
      wBelt: sFirst.wBelt * 0.93,
      wTop: sFirst.wTop * 0.92,
      _origIdx: -1,
      _yCut: sFirst.yBot + 0.03,
    };
    const frontLip = {
      ...sLast,
      z: sLast.z + 0.055,
      yBot: sLast.yBot + 0.03,
      yBelt: sLast.yBelt - 0.022,
      yTop: sLast.yTop - 0.025,
      wBot: sLast.wBot * 0.92,
      wBelt: sLast.wBelt * 0.93,
      wTop: sLast.wTop * 0.92,
      _origIdx: -1,
      _yCut: sLast.yBot + 0.03,
    };

    const fullStations = [rearLip, ...merged, frontLip];
    const fullRings = fullStations.map((s) => makeCarvedRing(s, wellDepth));
    const ringCount = fullRings.length;
    const ptsPerRing = 16;

    const posBody = [];
    const posUnder = [];

    for (let i = 0; i < ringCount - 1; i++) {
      const r0 = fullRings[i];
      const r1 = fullRings[i + 1];
      for (let k = 0; k < ptsPerRing; k++) {
        const kn = (k + 1) % ptsPerRing;
        if (quadAreaSq(r0[k], r1[k], r1[kn], r0[kn]) < 1e-9) continue;
        const target = k <= 1 || k >= 13 ? posUnder : posBody;
        pushQuad(target, r0[k], r1[k], r1[kn], r0[kn]);
      }
    }

    const rear = fullRings[0];
    for (let k = 1; k < 7; k++) {
      if (quadAreaSq(rear[k], rear[k + 1], rear[14 - k], rear[15 - k]) < 1e-9) continue;
      pushQuad(posBody, rear[k], rear[k + 1], rear[14 - k], rear[15 - k]);
    }

    const front = fullRings[ringCount - 1];
    for (let k = 1; k < 7; k++) {
      if (quadAreaSq(front[15 - k], front[14 - k], front[k + 1], front[k]) < 1e-9) continue;
      pushQuad(posBody, front[15 - k], front[14 - k], front[k + 1], front[k]);
    }

    const origRingMap = new Array(stations.length);
    for (let fi = 0; fi < fullStations.length; fi++) {
      const oi = fullStations[fi]._origIdx;
      if (oi >= 0) origRingMap[oi] = fullRings[fi];
    }

    const anchorRings = origRingMap.map((r) => [r[2], r[5], r[6], r[9], r[10], r[13]]);
    anchorRings._topArcs = origRingMap.map((r) => [r[6], r[7], r[8], r[9]]);
    anchorRings._frontCapRing = [front[2], front[4], front[6], front[9], front[11], front[13]];
    anchorRings._rearCapRing = [rear[2], rear[4], rear[6], rear[9], rear[11], rear[13]];

    return {
      geometry: buildCreasedGeo(posBody, null, creaseDeg),
      underbodyGeometry: buildCreasedGeo(posUnder, null, 28),
      rings: anchorRings,
    };
  }

  if (rounded && stations.length >= 2) {
    const sFirst = stations[0];
    const sLast = stations[stations.length - 1];
    const rearLip = {
      ...sFirst,
      z: sFirst.z - 0.055,
      yBot: sFirst.yBot + 0.03,
      yBelt: sFirst.yBelt - 0.022,
      yTop: sFirst.yTop - 0.025,
      wBot: sFirst.wBot * 0.92,
      wBelt: sFirst.wBelt * 0.93,
      wTop: sFirst.wTop * 0.92,
    };
    const frontLip = {
      ...sLast,
      z: sLast.z + 0.055,
      yBot: sLast.yBot + 0.03,
      yBelt: sLast.yBelt - 0.022,
      yTop: sLast.yTop - 0.025,
      wBot: sLast.wBot * 0.92,
      wBelt: sLast.wBelt * 0.93,
      wTop: sLast.wTop * 0.92,
    };

    const fullStations = [rearLip, ...stations, frontLip];
    const fullRings = fullStations.map(makeRoundedRing);
    const ringCount = fullRings.length;
    const ptsPerRing = 14;
    const pos = [];

    for (let i = 0; i < ringCount - 1; i++) {
      const r0 = fullRings[i];
      const r1 = fullRings[i + 1];
      for (let k = 0; k < ptsPerRing; k++) {
        const kn = (k + 1) % ptsPerRing;
        pushQuad(pos, r0[k], r1[k], r1[kn], r0[kn]);
      }
    }

    const rear = fullRings[0];
    for (let k = 0; k < 6; k++) {
      pushQuad(pos, rear[k], rear[k + 1], rear[12 - k], rear[13 - k]);
    }

    const front = fullRings[ringCount - 1];
    for (let k = 0; k < 6; k++) {
      pushQuad(pos, front[13 - k], front[12 - k], front[k + 1], front[k]);
    }

    const anchorRings = stations.map((_s, idx) => {
      const r = fullRings[idx + 1];
      return [r[1], r[4], r[5], r[8], r[9], r[12]];
    });
    anchorRings._topArcs = stations.map((_s, idx) => {
      const r = fullRings[idx + 1];
      return [r[5], r[6], r[7], r[8]];
    });
    anchorRings._frontCapRing = [front[1], front[3], front[5], front[8], front[10], front[12]];
    anchorRings._rearCapRing = [rear[1], rear[3], rear[5], rear[8], rear[10], rear[12]];

    return { geometry: buildCreasedGeo(pos, null, creaseDeg), rings: anchorRings };
  }

  const rings = stations.map((s) => [
    [-s.wBot * 0.5,  s.yBot,  s.z],
    [-s.wBelt * 0.5, s.yBelt, s.z],
    [-s.wTop * 0.5,  s.yTop,  s.z],
    [ s.wTop * 0.5,  s.yTop,  s.z],
    [ s.wBelt * 0.5, s.yBelt, s.z],
    [ s.wBot * 0.5,  s.yBot,  s.z],
  ]);

  const pos = [];
  const n = rings.length;

  for (let i = 0; i < n - 1; i++) {
    const r0 = rings[i];
    const r1 = rings[i + 1];
    for (let k = 0; k < 6; k++) {
      const kn = (k + 1) % 6;
      pushQuad(pos, r0[k], r1[k], r1[kn], r0[kn]);
    }
  }

  const rear = rings[0];
  pushQuad(pos, rear[0], rear[1], rear[4], rear[5]);
  pushQuad(pos, rear[1], rear[2], rear[3], rear[4]);

  const front = rings[n - 1];
  pushQuad(pos, front[5], front[4], front[1], front[0]);
  pushQuad(pos, front[4], front[3], front[2], front[1]);

  return { geometry: buildCreasedGeo(pos, null, creaseDeg), rings };
}

function lerp3(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function bilerp3(p0, p1, p2, p3, u, v) {
  const bot = lerp3(p0, p1, u);
  const top = lerp3(p3, p2, u);
  return lerp3(bot, top, v);
}

export function appendInsetPanel(
  positions,
  uvs,
  p0,
  p1,
  p2,
  p3,
  insetU = 0.08,
  insetV = 0.08,
  lift = 0.015,
  uvMode = 'standard',
  uvRect = null
) {
  const ux = p2[0] - p0[0], uy = p2[1] - p0[1], uz = p2[2] - p0[2];
  const vx = p3[0] - p1[0], vy = p3[1] - p1[1], vz = p3[2] - p1[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx = (nx / len) * lift;
  ny = (ny / len) * lift;
  nz = (nz / len) * lift;

  const iu = Math.min(0.45, Math.max(0, insetU));
  const iv = Math.min(0.45, Math.max(0, insetV));

  const q0 = bilerp3(p0, p1, p2, p3, iu, iv);
  const q1 = bilerp3(p0, p1, p2, p3, 1 - iu, iv);
  const q2 = bilerp3(p0, p1, p2, p3, 1 - iu, 1 - iv);
  const q3 = bilerp3(p0, p1, p2, p3, iu, 1 - iv);

  for (const q of [q0, q1, q2, q3]) {
    q[0] += nx;
    q[1] += ny;
    q[2] += nz;
  }

  pushQuad(positions, q0, q1, q2, q3);

  if (uvs) {
    const u0 = uvRect ? uvRect.u0 : 0;
    const u1 = uvRect ? uvRect.u1 : 1;
    const v0 = uvRect ? uvRect.v0 : 0;
    const v1 = uvRect ? uvRect.v1 : 1;
    if (uvMode === 'rot90') {
      pushQuadUV(uvs, u0, v1, u0, v0, u1, v0, u1, v1);
    } else if (uvMode === 'rot90Flip') {
      pushQuadUV(uvs, u0, v0, u0, v1, u1, v1, u1, v0);
    } else if (uvMode === 'flipV') {
      pushQuadUV(uvs, u0, v1, u1, v1, u1, v0, u0, v0);
    } else {
      pushQuadUV(uvs, u0, v0, u1, v0, u1, v1, u0, v1);
    }
  }
}

function makePanelRng(seedInput) {
  let h = 2166136261 >>> 0;
  const s = String(seedInput);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dist3(a, b) {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

function quadDimensions(p0, p1, p2, p3, insetU = 0.08, insetV = 0.08) {
  const w = 0.5 * (dist3(p0, p1) + dist3(p3, p2)) * Math.max(0.1, 1 - 2 * insetU);
  const h = 0.5 * (dist3(p0, p3) + dist3(p1, p2)) * Math.max(0.1, 1 - 2 * insetV);
  return { w, h };
}

function sampleWorldReflectionRect(rng, paneW, paneH, faceBaseU, flipDir, paneCenterZ = 0) {
  if (!rng) return null;
  const uSpan = Math.max(0.035, Math.min(0.46, paneW * 0.185));

  const jitterU = (rng() - 0.5) * 0.04;
  let uStart = faceBaseU + paneCenterZ * 0.14 + jitterU;

  if (paneW < 0.45 && rng() < 0.65) {
    const calmZones = [0.20, 0.54, 0.84];
    const zBase = calmZones[Math.floor(rng() * calmZones.length)];
    uStart = zBase + rng() * Math.max(0.02, 0.12 - uSpan);
  }

  const vSpan = Math.max(0.55, Math.min(0.92, 0.52 + paneH * 0.45));
  const vLow = rng() * Math.max(0.02, 0.96 - vSpan);
  const vHigh = Math.min(1.0, vLow + vSpan);

  return {
    u0: flipDir ? uStart + uSpan : uStart,
    u1: flipDir ? uStart : uStart + uSpan,
    v0: vLow,
    v1: vHigh,
  };
}

export function createFlushPanelsGeo(rings, panelSpecs, lift = 0.015, reflectionSeed = null) {
  const pos = [];
  const uvs = [];
  const rng = reflectionSeed !== null && reflectionSeed !== undefined ? makePanelRng(reflectionSeed) : null;

  const carFlip = rng ? rng() > 0.5 : false;
  const faceOffsets = rng
    ? {
        topFront: rng(),
        topRear: rng(),
        leftUpper: rng(),
        rightUpper: rng(),
        rearUpperCap: rng(),
      }
    : null;

  for (const spec of panelSpecs) {
    const r0 = rings[spec.i];
    const r1 = rings[spec.i + 1];
    const iu = spec.insetU ?? 0.09;
    const iv = spec.insetV ?? 0.1;

    if (spec.face === 'top' && r0 && r1) {
      if (rings._topArcs && rings._topArcs[spec.i] && rings._topArcs[spec.i + 1]) {
        const a0 = rings._topArcs[spec.i];
        const a1 = rings._topArcs[spec.i + 1];
        const isFrontSlope = a0[1][1] >= a1[1][1];
        const uvMode = isFrontSlope ? 'rot90' : 'rot90Flip';
        const paneW = 0.5 * (dist3(a0[0], a0[3]) + dist3(a1[0], a1[3])) * (1 - 2 * iv);
        const paneH = dist3(a0[1], a1[1]) * (1 - 2 * iu);
        const faceU = faceOffsets ? (isFrontSlope ? faceOffsets.topFront : faceOffsets.topRear) : 0;
        const rect = sampleWorldReflectionRect(rng, paneW, paneH, faceU, carFlip, 0);

        const segs = [
          { pts: [lerp3(a0[0], a0[1], 0.35), lerp3(a1[0], a1[1], 0.35), a1[1], a0[1]], t0: 0.0, t1: 0.22 },
          { pts: [a0[1], a1[1], a1[2], a0[2]], t0: 0.22, t1: 0.78 },
          { pts: [a0[2], a1[2], lerp3(a1[3], a1[2], 0.35), lerp3(a0[3], a0[2], 0.35)], t0: 0.78, t1: 1.0 },
        ];
        const uA = rect ? rect.u0 : 0;
        const uB = rect ? rect.u1 : 1;
        for (const seg of segs) {
          const segRect = rect
            ? {
                u0: uA + (uB - uA) * seg.t0,
                u1: uA + (uB - uA) * seg.t1,
                v0: rect.v0,
                v1: rect.v1,
              }
            : null;
          appendInsetPanel(pos, uvs, seg.pts[0], seg.pts[1], seg.pts[2], seg.pts[3], iu, 0.0, lift + 0.004, uvMode, segRect);
        }
      } else {
        const isFrontSlope = r0[2][1] >= r1[2][1];
        const { w: slopeH, h: spanW } = quadDimensions(r0[2], r1[2], r1[3], r0[3], iu, iv);
        const faceU = faceOffsets ? (isFrontSlope ? faceOffsets.topFront : faceOffsets.topRear) : 0;
        const rect = sampleWorldReflectionRect(rng, spanW, slopeH, faceU, carFlip, 0);
        appendInsetPanel(pos, uvs, r0[2], r1[2], r1[3], r0[3], iu, iv, lift, isFrontSlope ? 'rot90' : 'rot90Flip', rect);
      }
    } else if (spec.face === 'rightUpper' && r0 && r1) {
      const faceU = faceOffsets ? faceOffsets.rightUpper : 0;
      if (spec.splitB) {
        const t = spec.splitB;
        const g = spec.pillarGap ?? 0.04;
        const mBot1 = lerp3(r0[1], r1[1], t - g);
        const mTop1 = lerp3(r0[2], r1[2], t - g);
        const mBot2 = lerp3(r0[1], r1[1], t + g);
        const mTop2 = lerp3(r0[2], r1[2], t + g);
        const d1 = quadDimensions(r0[1], mBot1, mTop1, r0[2], iu, iv);
        const z1 = 0.5 * (r0[1][2] + mBot1[2]);
        const d2 = quadDimensions(mBot2, r1[1], r1[2], mTop2, iu, iv);
        const z2 = 0.5 * (mBot2[2] + r1[1][2]);
        appendInsetPanel(pos, uvs, r0[1], mBot1, mTop1, r0[2], iu, iv, lift, 'standard', sampleWorldReflectionRect(rng, d1.w, d1.h, faceU, carFlip, z1));
        appendInsetPanel(pos, uvs, mBot2, r1[1], r1[2], mTop2, iu, iv, lift, 'standard', sampleWorldReflectionRect(rng, d2.w, d2.h, faceU, carFlip, z2));
      } else {
        const d = quadDimensions(r0[1], r1[1], r1[2], r0[2], iu, iv);
        const zMid = 0.5 * (r0[1][2] + r1[1][2]);
        appendInsetPanel(pos, uvs, r0[1], r1[1], r1[2], r0[2], iu, iv, lift, 'standard', sampleWorldReflectionRect(rng, d.w, d.h, faceU, carFlip, zMid));
      }
    } else if (spec.face === 'leftUpper' && r0 && r1) {
      const faceU = faceOffsets ? faceOffsets.leftUpper : 0;
      if (spec.splitB) {
        const t = spec.splitB;
        const g = spec.pillarGap ?? 0.04;
        const mTop1 = lerp3(r0[3], r1[3], t - g);
        const mBot1 = lerp3(r0[4], r1[4], t - g);
        const mTop2 = lerp3(r0[3], r1[3], t + g);
        const mBot2 = lerp3(r0[4], r1[4], t + g);
        const d1 = quadDimensions(r0[3], mTop1, mBot1, r0[4], iu, iv);
        const z1 = 0.5 * (r0[4][2] + mBot1[2]);
        const d2 = quadDimensions(mTop2, r1[3], r1[4], mBot2, iu, iv);
        const z2 = 0.5 * (mBot2[2] + r1[4][2]);
        appendInsetPanel(pos, uvs, r0[3], mTop1, mBot1, r0[4], iu, iv, lift, 'flipV', sampleWorldReflectionRect(rng, d1.w, d1.h, faceU, !carFlip, z1));
        appendInsetPanel(pos, uvs, mTop2, r1[3], r1[4], mBot2, iu, iv, lift, 'flipV', sampleWorldReflectionRect(rng, d2.w, d2.h, faceU, !carFlip, z2));
      } else {
        const d = quadDimensions(r0[3], r1[3], r1[4], r0[4], iu, iv);
        const zMid = 0.5 * (r0[4][2] + r1[4][2]);
        appendInsetPanel(pos, uvs, r0[3], r1[3], r1[4], r0[4], iu, iv, lift, 'flipV', sampleWorldReflectionRect(rng, d.w, d.h, faceU, !carFlip, zMid));
      }
    } else if (spec.face === 'frontCap') {
      const f = rings._frontCapRing || rings[rings.length - 1];
      appendInsetPanel(pos, uvs, f[0], f[5], f[4], f[1], iu, iv, lift, 'standard');
    } else if (spec.face === 'rearCap') {
      const r = rings._rearCapRing || rings[0];
      appendInsetPanel(pos, uvs, r[5], r[0], r[1], r[4], iu, iv, lift, 'standard');
    } else if (spec.face === 'rearUpperCap') {
      const r = rings._rearCapRing || rings[0];
      const d = quadDimensions(r[4], r[1], r[2], r[3], iu, iv);
      const faceU = faceOffsets ? faceOffsets.rearUpperCap : 0;
      appendInsetPanel(pos, uvs, r[4], r[1], r[2], r[3], iu, iv, lift, 'standard', sampleWorldReflectionRect(rng, d.w, d.h, faceU, carFlip, 0));
    }
  }
  return buildCreasedGeo(pos, uvs, 20);
}

export function createTaperedBox(wBot, wTop, h, lBot, lTop) {
  const stations = [
    { z: -lBot * 0.5, yBot: -h * 0.5, yBelt: -h * 0.5, yTop: -h * 0.5, wBot, wBelt: wBot, wTop: wBot },
    { z: -lTop * 0.5, yBot: -h * 0.5, yBelt: 0,        yTop:  h * 0.5, wBot, wBelt: (wBot + wTop) * 0.5, wTop },
    { z:  lTop * 0.5, yBot: -h * 0.5, yBelt: 0,        yTop:  h * 0.5, wBot, wBelt: (wBot + wTop) * 0.5, wTop },
    { z:  lBot * 0.5, yBot: -h * 0.5, yBelt: -h * 0.5, yTop: -h * 0.5, wBot, wBelt: wBot, wTop: wBot },
  ];
  return createSculptedLoft(stations, 25).geometry;
}

export function createOnTheRunGlassTexture() {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#446382');
  grad.addColorStop(0.24, '#223246');
  grad.addColorStop(0.56, '#141d2b');
  grad.addColorStop(0.84, '#0f1621');
  grad.addColorStop(1.0, '#1e2938');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const streaks = [
    { x: 48,  width: 92, slope: 96, alpha: 0.36 },
    { x: 152, width: 22, slope: 96, alpha: 0.44 },
    { x: 386, width: 66, slope: 88, alpha: 0.38 },
    { x: 468, width: 16, slope: 88, alpha: 0.30 },
    { x: 716, width: 84, slope: 92, alpha: 0.32 },
    { x: 814, width: 18, slope: 92, alpha: 0.40 },
  ];

  for (const st of streaks) {
    for (const wrapOff of [-w, 0, w]) {
      const bx = st.x + wrapOff;
      ctx.save();
      const midX = bx + st.width * 0.5 - st.slope * 0.5;
      const midY = h * 0.5;
      const len = Math.hypot(st.slope, h);
      const nx = h / len;
      const ny = st.slope / len;
      const halfSpan = st.width * 0.55;

      const lat = ctx.createLinearGradient(
        midX - nx * halfSpan,
        midY - ny * halfSpan,
        midX + nx * halfSpan,
        midY + ny * halfSpan
      );
      lat.addColorStop(0.0, 'rgba(232, 246, 255, 0)');
      lat.addColorStop(0.28, `rgba(232, 246, 255, ${st.alpha * 0.75})`);
      lat.addColorStop(0.5, `rgba(246, 252, 255, ${st.alpha})`);
      lat.addColorStop(0.72, `rgba(232, 246, 255, ${st.alpha * 0.75})`);
      lat.addColorStop(1.0, 'rgba(232, 246, 255, 0)');

      ctx.beginPath();
      ctx.moveTo(bx - 6, 0);
      ctx.lineTo(bx + st.width + 6, 0);
      ctx.lineTo(bx + st.width + 6 - st.slope, h);
      ctx.lineTo(bx - 6 - st.slope, h);
      ctx.closePath();
      ctx.fillStyle = lat;
      ctx.fill();
      ctx.restore();
    }
  }

  const vFade = ctx.createLinearGradient(0, 0, 0, h);
  vFade.addColorStop(0.0, 'rgba(15, 22, 33, 0.0)');
  vFade.addColorStop(0.48, 'rgba(15, 22, 33, 0.35)');
  vFade.addColorStop(0.86, 'rgba(15, 22, 33, 0.78)');
  vFade.addColorStop(1.0, 'rgba(15, 22, 33, 0.85)');
  ctx.fillStyle = vFade;
  ctx.fillRect(0, 0, w, h);

  return canvasToDataTexture(canvas, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    anisotropy: 4,
    colorSpace: THREE.SRGBColorSpace,
  });
}

export function createFrontFasciaTexture() {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1b1f26';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#0e1116';
  ctx.fillRect(58, 12, 140, 44);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.strokeRect(58, 12, 140, 44);
  ctx.fillStyle = '#2d3542';
  for (let y = 18; y <= 48; y += 8) {
    ctx.fillRect(62, y, 132, 3);
  }
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(60, 31, 136, 5);
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(128, 33.5, 6, 0, Math.PI * 2);
  ctx.fill();

  const drawHeadlight = (x, flip) => {
    const g = ctx.createLinearGradient(x, 10, x, 58);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.55, '#fef9c3');
    g.addColorStop(1, '#dbeafe');
    ctx.fillStyle = g;
    ctx.beginPath();
    traceRoundRect(ctx, x, 10, 56, 46, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(flip ? x + 20 : x + 36, 24, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    traceRoundRect(ctx, flip ? x + 42 : x, 10, 14, 46, 6);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    traceRoundRect(ctx, x, 10, 56, 46, 12);
    ctx.stroke();
  };
  drawHeadlight(4, false);
  drawHeadlight(w - 60, true);

  ctx.fillStyle = '#11151c';
  ctx.fillRect(20, 72, 216, 42);
  ctx.fillStyle = '#262d38';
  for (let y = 80; y <= 104; y += 8) {
    ctx.fillRect(26, y, 204, 3);
  }

  ctx.fillStyle = '#fef08a';
  ctx.fillRect(24, 78, 26, 22);
  ctx.fillRect(w - 50, 78, 26, 22);

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(92, 76, 72, 30);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(92, 76, 72, 30);
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PARKIT', 128, 92);

  return canvasToDataTexture(canvas, { colorSpace: THREE.SRGBColorSpace });
}

export function createRearFasciaTexture() {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1f242d';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#141820';
  ctx.fillRect(8, 12, w - 16, 40);

  const drawTail = (x, flip) => {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(x, 14, 56, 36);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(x + 4, 18, 48, 12);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(flip ? x + 42 : x, 32, 14, 16);
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(flip ? x + 4 : x + 36, 32, 16, 14);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, 14, 56, 36);
  };
  drawTail(8, false);
  drawTail(w - 64, true);

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(92, 34, 72, 32);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(92, 34, 72, 32);
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PARKIT', 128, 51);

  ctx.fillStyle = '#11151c';
  ctx.fillRect(16, 84, w - 32, 32);
  for (const ex of [44, w - 44]) {
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(ex, 100, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#090b0f';
    ctx.beginPath();
    ctx.arc(ex, 100, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvasToDataTexture(canvas, { colorSpace: THREE.SRGBColorSpace });
}

export function createCleanAsphaltTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const drawWrapped = (fn) => {
    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        ctx.save();
        ctx.translate(ox, oy);
        fn();
        ctx.restore();
      }
    }
  };

  let s = 2026;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < size * size; i++) {
    const n1 = rand();
    const n2 = rand();
    const fine = (n1 + n2 - 1.0) * 16;
    const pit = rand() < 0.14 ? -(6 + rand() * 10) : 0;
    const stone = rand() < 0.08 ? (4 + rand() * 8) : 0;
    const warm = (rand() - 0.5) * 4;
    const base = 53 + fine + pit + stone;
    const p = i * 4;
    data[p] = Math.max(24, Math.min(84, Math.round(base + warm)));
    data[p + 1] = Math.max(26, Math.min(87, Math.round(base + 3 + warm * 0.4)));
    data[p + 2] = Math.max(30, Math.min(94, Math.round(base + 8)));
    data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const roll = rand();
    const sz = roll > 0.7 ? 2.2 : 1.5;
    if (roll < 0.56) {
      ctx.fillStyle = `rgba(18, 20, 25, ${0.18 + rand() * 0.18})`;
    } else if (roll < 0.92) {
      ctx.fillStyle = `rgba(82, 87, 96, ${0.14 + rand() * 0.12})`;
    } else {
      ctx.fillStyle = `rgba(104, 102, 98, ${0.12 + rand() * 0.08})`;
    }
    ctx.fillRect(x, y, sz, sz);
  }

  for (let i = 0; i < 38; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rad = 34 + rand() * 72;
    const isLight = rand() > 0.48;
    const alpha = 0.04 + rand() * 0.045;
    drawWrapped(() => {
      const g = ctx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
      g.addColorStop(0, isLight ? `rgba(110,116,126,${alpha})` : `rgba(14,16,20,${alpha * 1.35})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  const patches = [
    { x: 76, y: 112, w: 92, h: 64, shade: 'rgba(24,27,33,0.34)' },
    { x: 318, y: 344, w: 108, h: 54, shade: 'rgba(62,67,76,0.22)' },
  ];
  for (const p of patches) {
    ctx.fillStyle = p.shade;
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeStyle = 'rgba(15, 17, 22, 0.56)';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
  }

  for (let i = 0; i < 9; i++) {
    const ox = rand() * size;
    const oy = rand() * size;
    const rx = 10 + rand() * 20;
    const ry = 8 + rand() * 16;
    drawWrapped(() => {
      const g = ctx.createRadialGradient(ox, oy, 2, ox, oy, Math.max(rx, ry));
      g.addColorStop(0, 'rgba(12, 14, 18, 0.24)');
      g.addColorStop(0.6, 'rgba(16, 18, 23, 0.08)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(ox, oy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  const drawCrack = (startX, startY, angle, steps, stepLen, width) => {
    const pts = [[startX, startY]];
    let cx = startX;
    let cy = startY;
    let a = angle;
    for (let i = 0; i < steps; i++) {
      a += (rand() - 0.5) * 0.72;
      cx += Math.cos(a) * (stepLen * (0.7 + rand() * 0.6));
      cy += Math.sin(a) * (stepLen * (0.7 + rand() * 0.6));
      pts.push([cx, cy]);
    }
    drawWrapped(() => {
      ctx.strokeStyle = 'rgba(95, 102, 112, 0.14)';
      ctx.lineWidth = width + 1.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0][0] + 1, pts[0][1] + 1);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] + 1, pts[i][1] + 1);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(12, 14, 19, 0.8)';
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    });
    return pts;
  };

  const crackSeeds = [
    [54, 48, 0.45, 12, 14, 2.0],
    [260, 88, 1.95, 11, 13, 1.8],
    [418, 175, 2.6, 13, 12, 1.9],
    [138, 320, -0.55, 12, 14, 2.1],
    [352, 438, -2.25, 10, 12, 1.6],
    [224, 240, 0.9, 8, 11, 1.4],
  ];
  for (const [sx, sy, ang, st, sl, w] of crackSeeds) {
    const pts = drawCrack(sx, sy, ang, st, sl, w);
    if (pts.length > 5) {
      const fork = pts[Math.floor(pts.length * 0.48)];
      drawCrack(fork[0], fork[1], ang + (rand() > 0.5 ? 0.85 : -0.85), 5, 9, w * 0.62);
    }
  }

  return canvasToDataTexture(canvas, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: 8,
    colorSpace: THREE.SRGBColorSpace,
  });
}

export function createAsphaltBumpTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const drawWrapped = (fn) => {
    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        ctx.save();
        ctx.translate(ox, oy);
        fn();
        ctx.restore();
      }
    }
  };

  let s = 2026;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < size * size; i++) {
    const n1 = rand();
    const n2 = rand();
    const fine = (n1 + n2 - 1.0) * 68;
    const pit = rand() < 0.14 ? -(30 + rand() * 38) : 0;
    const stone = rand() < 0.08 ? (22 + rand() * 36) : 0;
    rand();
    const v = Math.max(18, Math.min(242, Math.round(128 + fine + pit + stone)));
    const p = i * 4;
    data[p] = v;
    data[p + 1] = v;
    data[p + 2] = v;
    data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const roll = rand();
    const sz = roll > 0.7 ? 2.2 : 1.5;
    const v = roll < 0.56 ? Math.floor(45 + rand() * 45) : Math.floor(165 + rand() * 65);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, sz, sz);
  }

  for (let i = 0; i < 38 * 5 + 9 * 5; i++) rand();

  ctx.strokeStyle = '#242424';
  ctx.lineWidth = 3;
  ctx.strokeRect(77, 113, 90, 62);
  ctx.strokeRect(319, 345, 106, 52);

  const drawCrackBump = (startX, startY, angle, steps, stepLen, width) => {
    const pts = [[startX, startY]];
    let cx = startX;
    let cy = startY;
    let a = angle;
    for (let i = 0; i < steps; i++) {
      a += (rand() - 0.5) * 0.72;
      cx += Math.cos(a) * (stepLen * (0.7 + rand() * 0.6));
      cy += Math.sin(a) * (stepLen * (0.7 + rand() * 0.6));
      pts.push([cx, cy]);
    }
    drawWrapped(() => {
      ctx.strokeStyle = '#141414';
      ctx.lineWidth = width + 0.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    });
    return pts;
  };

  const crackSeeds = [
    [54, 48, 0.45, 12, 14, 2.0],
    [260, 88, 1.95, 11, 13, 1.8],
    [418, 175, 2.6, 13, 12, 1.9],
    [138, 320, -0.55, 12, 14, 2.1],
    [352, 438, -2.25, 10, 12, 1.6],
    [224, 240, 0.9, 8, 11, 1.4],
  ];
  for (const [sx, sy, ang, st, sl, w] of crackSeeds) {
    const pts = drawCrackBump(sx, sy, ang, st, sl, w);
    if (pts.length > 5) {
      const fork = pts[Math.floor(pts.length * 0.48)];
      drawCrackBump(fork[0], fork[1], ang + (rand() > 0.5 ? 0.85 : -0.85), 5, 9, w * 0.62);
    }
  }

  return canvasToDataTexture(canvas, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: 8,
  });
}

export function createConcreteTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const drawWrapped = (fn) => {
    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        ctx.save();
        ctx.translate(ox, oy);
        fn();
        ctx.restore();
      }
    }
  };

  let s = 7331;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < size * size; i++) {
    const n = (rand() + rand() - 1.0) * 14;
    const pore = rand() < 0.045 ? -(12 + rand() * 14) : 0;
    const sand = (rand() - 0.5) * 4;
    const base = 216 + n + pore;
    const p = i * 4;
    data[p] = Math.max(150, Math.min(242, Math.round(base + sand)));
    data[p + 1] = Math.max(152, Math.min(243, Math.round(base + 1 + sand * 0.4)));
    data[p + 2] = Math.max(155, Math.min(245, Math.round(base + 3)));
    data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  for (let i = 0; i < 44; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rad = 28 + rand() * 68;
    const isDark = rand() > 0.42;
    const alpha = 0.045 + rand() * 0.05;
    drawWrapped(() => {
      const g = ctx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
      g.addColorStop(0, isDark ? `rgba(115,122,130,${alpha})` : `rgba(248,250,252,${alpha * 0.9})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  for (let i = 0; i < 3200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const sz = 1 + rand() * 1.6;
    ctx.fillStyle = rand() > 0.35 ? 'rgba(95, 102, 112, 0.14)' : 'rgba(245, 247, 250, 0.16)';
    ctx.fillRect(x, y, sz, sz);
  }

  const step = size / 4;
  for (let i = 0; i < 4; i++) {
    const pos = i * step;
    ctx.fillStyle = 'rgba(105, 112, 122, 0.14)';
    ctx.fillRect(pos - 3, 0, 6, size);
    ctx.fillRect(0, pos - 3, size, 6);
    ctx.fillStyle = 'rgba(72, 80, 92, 0.42)';
    ctx.fillRect(pos, 0, 2, size);
    ctx.fillRect(0, pos, size, 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(pos + 2, 0, 1.5, size);
    ctx.fillRect(0, pos + 2, size, 1.5);
  }

  const drawHairline = (sx, sy, ang, steps) => {
    const pts = [[sx, sy]];
    let cx = sx;
    let cy = sy;
    let a = ang;
    for (let i = 0; i < steps; i++) {
      a += (rand() - 0.5) * 0.65;
      cx += Math.cos(a) * (8 + rand() * 7);
      cy += Math.sin(a) * (8 + rand() * 7);
      pts.push([cx, cy]);
    }
    drawWrapped(() => {
      ctx.strokeStyle = 'rgba(82, 88, 98, 0.46)';
      ctx.lineWidth = 1.25;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    });
  };
  drawHairline(92, 168, 0.35, 9);
  drawHairline(342, 74, 2.2, 8);

  return canvasToDataTexture(canvas, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: 8,
    colorSpace: THREE.SRGBColorSpace,
  });
}

export function createConcreteBumpTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  let s = 7331;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < size * size; i++) {
    const n = (rand() + rand() - 1.0) * 42;
    const pore = rand() < 0.045 ? -(45 + rand() * 38) : 0;
    rand();
    const v = Math.max(24, Math.min(235, Math.round(134 + n + pore)));
    const p = i * 4;
    data[p] = v;
    data[p + 1] = v;
    data[p + 2] = v;
    data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const step = size / 4;
  ctx.fillStyle = '#2e2e2e';
  for (let i = 0; i < 4; i++) {
    const pos = i * step;
    ctx.fillRect(pos, 0, 2.5, size);
    ctx.fillRect(0, pos, size, 2.5);
  }

  return canvasToDataTexture(canvas, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: 8,
  });
}

export function createPouredConcreteTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const drawWrapped = (fn) => {
    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        ctx.save();
        ctx.translate(ox, oy);
        fn();
        ctx.restore();
      }
    }
  };

  let s = 4815;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const rowBias = new Float32Array(size);
  for (let y = 0; y < size; y++) {
    rowBias[y] = (rand() - 0.5) * 3.8;
  }
  for (let y = 0; y < size; y++) {
    const rb = rowBias[y];
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const n = (rand() + rand() - 1.0) * 15;
      const pit = rand() < 0.055 ? -(12 + rand() * 15) : 0;
      const grit = rand() < 0.06 ? (4 + rand() * 6) : 0;
      const warm = (rand() - 0.5) * 3.5;
      const base = 204 + n + rb + pit + grit;
      const p = i * 4;
      data[p] = Math.max(140, Math.min(235, Math.round(base + warm)));
      data[p + 1] = Math.max(142, Math.min(237, Math.round(base + 2 + warm * 0.4)));
      data[p + 2] = Math.max(146, Math.min(241, Math.round(base + 5)));
      data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  for (let i = 0; i < 42; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rad = 36 + rand() * 82;
    const isDark = rand() > 0.44;
    const alpha = 0.038 + rand() * 0.04;
    drawWrapped(() => {
      const g = ctx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
      g.addColorStop(0, isDark ? `rgba(74,80,90,${alpha})` : `rgba(244,247,250,${alpha * 0.85})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  return canvasToDataTexture(canvas, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: 8,
    colorSpace: THREE.SRGBColorSpace,
  });
}

export function createPouredConcreteBumpTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  let s = 4815;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const rowBias = new Float32Array(size);
  for (let y = 0; y < size; y++) {
    rowBias[y] = (rand() - 0.5) * 12;
  }
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    const rb = rowBias[y];
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const n = (rand() + rand() - 1.0) * 48;
      const pit = rand() < 0.055 ? -(44 + rand() * 40) : 0;
      const grit = rand() < 0.06 ? (16 + rand() * 22) : 0;
      rand();
      const v = Math.max(24, Math.min(236, Math.round(132 + n + rb + pit + grit)));
      const p = i * 4;
      data[p] = v;
      data[p + 1] = v;
      data[p + 2] = v;
      data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  return canvasToDataTexture(canvas, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: 8,
  });
}

export function createLotConcreteWearTexture(width, height, seedStr = 'lot_wear', bays = []) {
  const aspect = height / Math.max(8, width);
  const wPx = _isMobileGPU ? 512 : 1024;
  const hPx = _isMobileGPU ? (aspect < 0.72 ? 256 : 512) : (aspect < 0.72 ? 512 : 1024);
  const canvas = document.createElement('canvas');
  canvas.width = wPx;
  canvas.height = hPx;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, wPx, hPx);

  const rand = makePanelRng(`concrete_wear_${seedStr}`);

  for (let i = 0; i < 32; i++) {
    const cx = rand() * wPx;
    const cy = rand() * hPx;
    const rx = 60 + rand() * 155;
    const ry = 50 + rand() * 135;
    const isDark = rand() > 0.36;
    const alpha = 0.065 + rand() * 0.08;
    const g = ctx.createRadialGradient(cx, cy, Math.min(rx, ry) * 0.1, cx, cy, Math.max(rx, ry));
    g.addColorStop(0, isDark ? `rgba(26,30,38,${alpha})` : `rgba(218,224,232,${alpha * 0.6})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 6; i++) {
    const cx = 70 + rand() * (wPx - 140);
    const cy = 70 + rand() * (hPx - 140);
    const r = 34 + rand() * 64;
    ctx.save();
    ctx.beginPath();
    const verts = 7 + Math.floor(rand() * 4);
    for (let v = 0; v < verts; v++) {
      const a = (v / verts) * Math.PI * 2;
      const rr = r * (0.7 + rand() * 0.55);
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (v === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = rand() > 0.45 ? 'rgba(32, 36, 44, 0.14)' : 'rgba(182, 190, 200, 0.1)';
    ctx.fill();
    ctx.restore();
  }

  const pxPerMeterX = wPx / Math.max(8, width);
  const pxPerMeterZ = hPx / Math.max(8, height);
  for (const b of bays || []) {
    if (rand() > 0.55) continue;
    const bx = (b.x + width * 0.5) * pxPerMeterX + (rand() - 0.5) * 14;
    const bz = (b.z + height * 0.5) * pxPerMeterZ + (rand() - 0.5) * 14;
    const rad = 12 + rand() * 18;
    const g = ctx.createRadialGradient(bx, bz, 2, bx, bz, rad);
    g.addColorStop(0, `rgba(18, 20, 26, ${0.22 + rand() * 0.12})`);
    g.addColorStop(0.55, 'rgba(26, 30, 38, 0.08)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(bx, bz, rad * (0.8 + rand() * 0.4), rad * (0.7 + rand() * 0.4), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const drawOrganicCrack = (startX, startY, angle, steps, stepLen, lineW) => {
    const pts = [[startX, startY]];
    let cx = startX;
    let cy = startY;
    let a = angle;
    for (let i = 0; i < steps; i++) {
      a += (rand() - 0.5) * 0.78;
      cx += Math.cos(a) * (stepLen * (0.65 + rand() * 0.7));
      cy += Math.sin(a) * (stepLen * (0.65 + rand() * 0.7));
      if (cx < 8 || cx > wPx - 8 || cy < 8 || cy > hPx - 8) break;
      pts.push([cx, cy]);
    }
    if (pts.length < 3) return pts;

    ctx.strokeStyle = 'rgba(215, 222, 232, 0.18)';
    ctx.lineWidth = lineW + 1.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0] + 1, pts[0][1] + 1);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] + 1, pts[i][1] + 1);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(20, 24, 30, 0.74)';
    ctx.lineWidth = lineW;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
    return pts;
  };

  const crackCount = width >= 40 ? 11 : 8;
  for (let i = 0; i < crackCount; i++) {
    const sx = 44 + rand() * (wPx - 88);
    const sy = 44 + rand() * (hPx - 88);
    const ang = rand() * Math.PI * 2;
    const pts = drawOrganicCrack(sx, sy, ang, 10 + Math.floor(rand() * 8), 14, 1.5 + rand() * 0.75);
    if (pts.length > 5 && rand() > 0.25) {
      const fk = pts[Math.floor(pts.length * (0.35 + rand() * 0.3))];
      drawOrganicCrack(fk[0], fk[1], ang + (rand() > 0.5 ? 0.85 : -0.85), 5 + Math.floor(rand() * 4), 10, 1.05);
    }
    if (pts.length > 9 && rand() > 0.55) {
      const fk2 = pts[Math.floor(pts.length * 0.72)];
      drawOrganicCrack(fk2[0], fk2[1], ang + (rand() > 0.5 ? -0.75 : 0.75), 4 + Math.floor(rand() * 3), 9, 0.9);
    }
  }

  return canvasToDataTexture(canvas, {
    anisotropy: 8,
    colorSpace: THREE.SRGBColorSpace,
  });
}

export function createGrassTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const drawWrapped = (fn) => {
    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        ctx.save();
        ctx.translate(ox, oy);
        fn();
        ctx.restore();
      }
    }
  };

  let s = 8675;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < size * size; i++) {
    const n = (rand() + rand() - 1.0) * 18;
    const soil = rand() < 0.06 ? -(12 + rand() * 14) : 0;
    const base = 216 + n + soil;
    const warm = (rand() - 0.5) * 6;
    const p = i * 4;
    data[p] = Math.max(150, Math.min(242, Math.round(base - 4 + warm)));
    data[p + 1] = Math.max(162, Math.min(248, Math.round(base + 8)));
    data[p + 2] = Math.max(145, Math.min(234, Math.round(base - 8 - warm * 0.4)));
    data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  for (let i = 0; i < 48; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 28 + rand() * 68;
    const ry = 24 + rand() * 62;
    const isLight = rand() > 0.46;
    const alpha = 0.06 + rand() * 0.07;
    drawWrapped(() => {
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(rx, ry));
      g.addColorStop(
        0,
        isLight ? `rgba(244, 250, 224, ${alpha})` : `rgba(82, 118, 76, ${alpha * 1.25})`
      );
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  ctx.lineCap = 'round';
  for (let i = 0; i < 2400; i++) {
    const bx = rand() * size;
    const by = rand() * size;
    const blades = 2 + Math.floor(rand() * 3);
    const isDark = rand() < 0.52;
    ctx.strokeStyle = isDark
      ? `rgba(72, 108, 66, ${0.18 + rand() * 0.18})`
      : `rgba(242, 252, 222, ${0.16 + rand() * 0.16})`;
    ctx.lineWidth = 1.1 + rand() * 0.8;
    for (let b = 0; b < blades; b++) {
      const ox = (b - (blades - 1) * 0.5) * 2.1;
      const len = 4.0 + rand() * 5.2;
      const lean = (rand() - 0.5) * 3.2;
      const drawBlade = (tx, ty) => {
        ctx.beginPath();
        ctx.moveTo(tx + ox, ty);
        ctx.lineTo(tx + ox + lean, ty - len);
        ctx.stroke();
      };
      drawBlade(bx, by);
      if (bx < 12) drawBlade(bx + size, by);
      if (bx > size - 12) drawBlade(bx - size, by);
      if (by < 12) drawBlade(bx, by + size);
      if (by > size - 12) drawBlade(bx, by - size);
    }
  }

  return canvasToDataTexture(canvas, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: 8,
    colorSpace: THREE.SRGBColorSpace,
  });
}

export function createGrassBumpTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  let s = 8675;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < size * size; i++) {
    const n = (rand() + rand() - 1.0) * 52;
    const soil = rand() < 0.06 ? -(32 + rand() * 34) : 0;
    rand();
    const v = Math.max(24, Math.min(238, Math.round(128 + n + soil)));
    const p = i * 4;
    data[p] = v;
    data[p + 1] = v;
    data[p + 2] = v;
    data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  ctx.lineCap = 'round';
  for (let i = 0; i < 1200; i++) {
    const bx = rand() * size;
    const by = rand() * size;
    const len = 4 + rand() * 5;
    const lean = (rand() - 0.5) * 3;
    const v = Math.floor(170 + rand() * 65);
    ctx.strokeStyle = `rgb(${v},${v},${v})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + lean, by - len);
    ctx.stroke();
  }

  return canvasToDataTexture(canvas, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: 8,
  });
}

export function createDirtTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const drawWrapped = (fn) => {
    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        ctx.save();
        ctx.translate(ox, oy);
        fn();
        ctx.restore();
      }
    }
  };

  let s = 6143;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < size * size; i++) {
    const n = (rand() + rand() - 1.0) * 20;
    const clod = rand() < 0.08 ? -(10 + rand() * 14) : 0;
    const grit = rand() < 0.07 ? (8 + rand() * 11) : 0;
    const tint = (rand() - 0.5) * 6;
    const base = 152 + n + clod + grit;
    const p = i * 4;
    data[p] = Math.max(85, Math.min(205, Math.round(base + 12 + tint)));
    data[p + 1] = Math.max(70, Math.min(182, Math.round(base - 14 + tint * 0.4)));
    data[p + 2] = Math.max(48, Math.min(148, Math.round(base - 44 - tint * 0.3)));
    data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  for (let i = 0; i < 46; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 32 + rand() * 78;
    const ry = 26 + rand() * 68;
    const isLight = rand() > 0.48;
    const alpha = 0.065 + rand() * 0.075;
    drawWrapped(() => {
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(rx, ry));
      g.addColorStop(
        0,
        isLight ? `rgba(218, 194, 152, ${alpha})` : `rgba(88, 66, 42, ${alpha * 1.25})`
      );
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  for (let i = 0; i < 3800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const roll = rand();
    const sz = roll > 0.85 ? 2.8 : roll > 0.45 ? 1.8 : 1.2;
    if (roll < 0.42) {
      ctx.fillStyle = `rgba(74, 54, 34, ${0.22 + rand() * 0.18})`;
    } else if (roll < 0.78) {
      ctx.fillStyle = `rgba(132, 118, 98, ${0.2 + rand() * 0.16})`;
    } else {
      ctx.fillStyle = `rgba(204, 188, 158, ${0.2 + rand() * 0.16})`;
    }
    ctx.fillRect(x, y, sz, sz * (0.75 + rand() * 0.5));
  }

  const drawEarthVein = (sx, sy, ang, steps) => {
    const pts = [[sx, sy]];
    let cx = sx;
    let cy = sy;
    let a = ang;
    for (let i = 0; i < steps; i++) {
      a += (rand() - 0.5) * 0.85;
      cx += Math.cos(a) * (7 + rand() * 8);
      cy += Math.sin(a) * (7 + rand() * 8);
      pts.push([cx, cy]);
    }
    drawWrapped(() => {
      ctx.strokeStyle = 'rgba(72, 52, 32, 0.34)';
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    });
  };
  for (let i = 0; i < 8; i++) {
    drawEarthVein(rand() * size, rand() * size, rand() * Math.PI * 2, 7 + Math.floor(rand() * 5));
  }

  return canvasToDataTexture(canvas, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: 8,
    colorSpace: THREE.SRGBColorSpace,
  });
}

export function createDirtBumpTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  let s = 6143;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < size * size; i++) {
    const n = (rand() + rand() - 1.0) * 58;
    const clod = rand() < 0.08 ? -(34 + rand() * 38) : 0;
    const grit = rand() < 0.07 ? (24 + rand() * 34) : 0;
    rand();
    const v = Math.max(18, Math.min(242, Math.round(128 + n + clod + grit)));
    const p = i * 4;
    data[p] = v;
    data[p + 1] = v;
    data[p + 2] = v;
    data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  for (let i = 0; i < 46 * 6; i++) rand();
  for (let i = 0; i < 3800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const roll = rand();
    const sz = roll > 0.85 ? 2.8 : roll > 0.45 ? 1.8 : 1.2;
    const v = roll < 0.42 ? Math.floor(42 + rand() * 44) : Math.floor(170 + rand() * 68);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, sz, sz * (0.75 + rand() * 0.5));
  }

  return canvasToDataTexture(canvas, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: 8,
  });
}

let _cachedShadowTex = null;
export function getContactShadowTex() {
  if (_cachedShadowTex) return _cachedShadowTex;
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.shadowColor = 'rgba(8, 11, 18, 0.55)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = 'rgba(8, 11, 18, 0.42)';
  ctx.beginPath();
  traceRoundRect(ctx, 22, 22, w - 44, h - 44, 22);
  ctx.fill();
  ctx.restore();

  _cachedShadowTex = canvasToDataTexture(canvas);
  return _cachedShadowTex;
}

export function createContactShadowMesh(w, l) {
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTex(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.06, l * 1.04), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.016;
  return mesh;
}
