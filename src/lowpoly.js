// Procedural Sculpted Low-Poly Automotive Geometry & Classic Arcade Texture Kit.
// Inspired by Miniclip's "On The Run": sleek sculpted low-poly car silhouettes,
// smooth-with-sharp-crease automotive shading, crisp front grille/headlight &
// rear taillight/license-plate fascia textures, and glossy smoked arcade windshields.

import * as THREE from 'three';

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

/**
 * Compute crease-angle normals on a non-indexed triangle position array:
 * - Faces meeting at < creaseDeg get smooth glossy arcade automotive shading.
 * - Sharp design edges (>= creaseDeg) stay crisp and faceted!
 */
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
  // Crisp stylized Fortnite / Toy Story cartoon profile: confident sharp bevels + subtle roof crown
  const crown = dyU > 0.08 ? 0.032 : 0.014;
  const z = s.z;

  return [
    [-hb * 0.90,                    s.yBot,               z], // 0: bottom-right inner
    [-hb - (hm - hb) * 0.28,        s.yBot + dyL * 0.08,  z], // 1: crisp lower rocker bevel
    [-hm * 1.022,                   s.yBot + dyL * 0.52,  z], // 2: sculpted side panel
    [-hm * 1.005,                   s.yBelt - dyL * 0.06, z], // 3: sharp lower shoulder crease
    [-hm + (hm - ht) * 0.06,        s.yBelt + dyU * 0.05, z], // 4: upper shoulder bevel (belt anchor)
    [-ht - (hm - ht) * 0.07,        s.yTop - dyU * 0.07,  z], // 5: crisp roof-rail bevel (top anchor)
    [-ht * 0.80,                    s.yTop + crown,       z], // 6: clean cartoon roof crown right
    [ ht * 0.80,                    s.yTop + crown,       z], // 7: clean cartoon roof crown left
    [ ht + (hm - ht) * 0.07,        s.yTop - dyU * 0.07,  z], // 8: crisp roof-rail bevel left
    [ hm - (hm - ht) * 0.06,        s.yBelt + dyU * 0.05, z], // 9: upper shoulder bevel left
    [ hm * 1.005,                   s.yBelt - dyL * 0.06, z], // 10: sharp lower shoulder crease left
    [ hm * 1.022,                   s.yBot + dyL * 0.52,  z], // 11: sculpted side panel left
    [ hb + (hm - hb) * 0.28,        s.yBot + dyL * 0.08,  z], // 12: crisp lower rocker bevel left
    [ hb * 0.90,                    s.yBot,               z], // 13: bottom-left inner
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

  // Outer X position along the carved wheel arch opening (smoothly follows body side contour)
  const cutFrac = (yCut - s.yBot) / dyL;
  const xOuterCut = inWell
    ? lerpNum(hb, hm * 1.022, Math.min(1, cutFrac * 1.15))
    : hb + (hm - hb) * 0.22;
  const yOuterBot = inWell ? yCut : s.yBot + dyL * 0.05;

  // Mid side vertex between yOuterBot and yBelt
  const yMid = yOuterBot + (s.yBelt - yOuterBot) * 0.52;
  const xMid = inWell ? lerpNum(xOuterCut, hm * 1.01, 0.55) : hm * 1.022;
  const yShoulder = Math.max(yMid + 0.01, s.yBelt - Math.min(0.05, (s.yBelt - yOuterBot) * 0.12));

  // 18-point ring with true carved inner wheel-well tub on both sides:
  // 0->1: right inner wall, 1->2: right arch ceiling/underside, 2..15: painted outer body,
  // 15->16: left arch ceiling/underside, 16->17: left inner wall, 17->0: bottom floorpan
  return [
    [-wInner,                s.yBot,               z], // 0: right inner floor
    [-wInner,                yCut,                 z], // 1: right inner well top
    [-xOuterCut,             yOuterBot,            z], // 2: right outer arch lip / rocker
    [-xMid,                  yMid,                 z], // 3: right mid side
    [-hm * 1.005,            yShoulder,            z], // 4: right lower shoulder
    [-hm + (hm - ht) * 0.06, s.yBelt + dyU * 0.05, z], // 5: right belt anchor
    [-ht - (hm - ht) * 0.07, s.yTop - dyU * 0.07,  z], // 6: right roof-rail anchor
    [-ht * 0.80,             s.yTop + crown,       z], // 7: right roof crown
    [ ht * 0.80,             s.yTop + crown,       z], // 8: left roof crown
    [ ht + (hm - ht) * 0.07, s.yTop - dyU * 0.07,  z], // 9: left roof-rail anchor
    [ hm - (hm - ht) * 0.06, s.yBelt + dyU * 0.05, z], // 10: left belt anchor
    [ hm * 1.005,            yShoulder,            z], // 11: left lower shoulder
    [ xMid,                  yMid,                 z], // 12: left mid side
    [ xOuterCut,             yOuterBot,            z], // 13: left outer arch lip / rocker
    [ wInner,                yCut,                 z], // 14: left inner well top
    [ wInner,                s.yBot,               z], // 15: left inner floor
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

/**
 * Create a sealed, continuous sculpted 3D lofted automotive shell from Z-stations
 * ordered from REAR (-Z) to FRONT (+Z).
 * When `rounded = true`, uses a beveled/crowned cross-section + crisp front/rear bumper bevels.
 * When `wheelWells` is provided (`{ zs, wheelR, archR, wellDepth }`), carves true hollow 3D
 * wheel-arch cavities directly out of both sides of the body mesh and returns a separate
 * `underbodyGeometry` for the dark wheel-well interiors and floorpan!
 */
export function createSculptedLoft(stations, creaseDeg = 34, rounded = false, wheelWells = null) {
  if (rounded && stations.length >= 2 && wheelWells && wheelWells.zs?.length) {
    const wellDepth = wheelWells.wellDepth ?? 0.46;
    const wheelR = wheelWells.wheelR;
    const reqArchR = wheelWells.archR ?? wheelR + 0.105;
    const zMinBound = stations[0].z + 0.03;
    const zMaxBound = stations[stations.length - 1].z - 0.03;

    // Resolve effective radius & Z-span for each wheel well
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

    // Start with original stations (tagged with _origIdx so window anchorRings stay exact!)
    const merged = stations.map((s, idx) => ({
      ...s,
      _origIdx: idx,
      _yCut: evalCutY(s),
    }));

    // Insert 7 crisp arch stations per wheel well; NEVER skip step=0 or step=archSegments
    // so the rocker panel always drops cleanly back to yBot right at both arch edges!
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

    // Insert crisp front & rear bumper bevel lips outside all wheel wells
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
        // k=0 (right inner wall), k=1 (right arch ceiling/underside),
        // k=13 (left arch ceiling/underside), k=14 (left inner wall), k=15 (bottom floorpan)
        const target = k <= 1 || k >= 13 ? posUnder : posBody;
        pushQuad(target, r0[k], r1[k], r1[kn], r0[kn]);
      }
    }

    // Rear end cap (outward -Z, painted outer body)
    const rear = fullRings[0];
    for (let k = 1; k < 7; k++) {
      if (quadAreaSq(rear[k], rear[k + 1], rear[14 - k], rear[15 - k]) < 1e-9) continue;
      pushQuad(posBody, rear[k], rear[k + 1], rear[14 - k], rear[15 - k]);
    }

    // Front end cap (outward +Z, painted outer body)
    const front = fullRings[ringCount - 1];
    for (let k = 1; k < 7; k++) {
      if (quadAreaSq(front[15 - k], front[14 - k], front[k + 1], front[k]) < 1e-9) continue;
      pushQuad(posBody, front[15 - k], front[14 - k], front[k + 1], front[k]);
    }

    // Map original station indices cleanly so glass & fascia anchors remain 100% intact!
    const origRingMap = new Array(stations.length);
    for (let fi = 0; fi < fullStations.length; fi++) {
      const oi = fullStations[fi]._origIdx;
      if (oi >= 0) origRingMap[oi] = fullRings[fi];
    }

    // [rightBot, rightBelt, rightTop, leftTop, leftBelt, leftBot]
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
    // Insert crisp stylized front & rear bumper bevel stations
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

    // Rear end cap (outward -Z)
    const rear = fullRings[0];
    for (let k = 0; k < 6; k++) {
      pushQuad(pos, rear[k], rear[k + 1], rear[12 - k], rear[13 - k]);
    }

    // Front end cap (outward +Z)
    const front = fullRings[ringCount - 1];
    for (let k = 0; k < 6; k++) {
      pushQuad(pos, front[13 - k], front[12 - k], front[k + 1], front[k]);
    }

    // Map 6 semantic anchor vertices per original station for createFlushPanelsGeo:
    // [rightBot, rightBelt, rightTop, leftTop, leftBelt, leftBot]
    const anchorRings = stations.map((_s, idx) => {
      const r = fullRings[idx + 1];
      return [r[1], r[4], r[5], r[8], r[9], r[12]];
    });
    // Store 4-point crowned top arc [r[5], r[6], r[7], r[8]] so front/rear windshields
    // wrap seamlessly over the rounded crowned windshield surface!
    anchorRings._topArcs = stations.map((_s, idx) => {
      const r = fullRings[idx + 1];
      return [r[5], r[6], r[7], r[8]];
    });
    // Use outer lip caps for flush front/rear fascia placement
    anchorRings._frontCapRing = [front[1], front[3], front[5], front[8], front[10], front[12]];
    anchorRings._rearCapRing = [rear[1], rear[3], rear[5], rear[8], rear[10], rear[12]];

    return { geometry: buildCreasedGeo(pos, null, creaseDeg), rings: anchorRings };
  }

  // Standard 6-vertex crisp cross-section (used for wedges, spoilers, bullbars, cab frames)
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

  // Rear end cap (outward normal = -Z)
  const rear = rings[0];
  pushQuad(pos, rear[0], rear[1], rear[4], rear[5]);
  pushQuad(pos, rear[1], rear[2], rear[3], rear[4]);

  // Front end cap (outward normal = +Z)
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

/**
 * Push a flush inset quad panel lying directly on quad (p0, p1, p2, p3) with
 * outward CCW winding and clean 0..1 UVs (p0=BL(0,0), p1=BR(1,0), p2=TR(1,1), p3=TL(0,1)).
 */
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

/**
 * Sample a world-space-proportional reflection UV slice so streak density stays physically
 * consistent across large windshields, medium door glass, and small quarter windows.
 * Small windows naturally span only a narrow slice (at most a subtle partial glint or clean
 * dark sky gradient), never cramming multiple streaks into tiny panes!
 */
function sampleWorldReflectionRect(rng, paneW, paneH, faceBaseU, flipDir, paneCenterZ = 0) {
  if (!rng) return null;
  // Physical scale: ~0.18 U per meter across the 1024px reflection strip
  const uSpan = Math.max(0.035, Math.min(0.46, paneW * 0.185));

  // Continuous world-space sky mapping per face + small organic per-pane variation
  const jitterU = (rng() - 0.5) * 0.04;
  let uStart = faceBaseU + paneCenterZ * 0.14 + jitterU;

  // For tiny quarter/corner windows (< 0.45m wide), bias away from peak bright streak centers
  // so small panes don't get unnatural bold white stripes crammed into them
  if (paneW < 0.45 && rng() < 0.65) {
    // Calm dark sky-gradient intervals in the 1024px glass texture: [0.18..0.34], [0.52..0.68], [0.82..0.98]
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

/**
 * Build a combined BufferGeometry with crisp UVs for flush glass or fascia panels
 * directly from loft rings. When `reflectionSeed` is provided, each window pane gets
 * a world-space-proportional randomized sky reflection slice tailored to its physical size!
 */
export function createFlushPanelsGeo(rings, panelSpecs, lift = 0.015, reflectionSeed = null) {
  const pos = [];
  const uvs = [];
  const rng = reflectionSeed !== null && reflectionSeed !== undefined ? makePanelRng(reflectionSeed) : null;

  // Per-vehicle consistent reflection orientation & per-side sky azimuth offsets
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
        // Compute physical width (across car X) and slope height (along hood-to-roof)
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

/**
 * Create a clean tapered wedge / chamfered prism (for spoilers, bullbars, fairings).
 */
export function createTaperedBox(wBot, wTop, h, lBot, lTop) {
  const stations = [
    { z: -lBot * 0.5, yBot: -h * 0.5, yBelt: -h * 0.5, yTop: -h * 0.5, wBot, wBelt: wBot, wTop: wBot },
    { z: -lTop * 0.5, yBot: -h * 0.5, yBelt: 0,        yTop:  h * 0.5, wBot, wBelt: (wBot + wTop) * 0.5, wTop },
    { z:  lTop * 0.5, yBot: -h * 0.5, yBelt: 0,        yTop:  h * 0.5, wBot, wBelt: (wBot + wTop) * 0.5, wTop },
    { z:  lBot * 0.5, yBot: -h * 0.5, yBelt: -h * 0.5, yTop: -h * 0.5, wBot, wBelt: wBot, wTop: wBot },
  ];
  return createSculptedLoft(stations, 25).geometry;
}

/**
 * Miniclip "On The Run" style glossy smoked windshield reflection texture:
 * deep tinted glass with a bold classic arcade bright horizon/sky sheen on the upper half!
 */
export function createOnTheRunGlassTexture() {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Deep smoked tinted glass base (top of canvas = V=1 near roof, bottom = V=0 near hood)
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#446382');
  grad.addColorStop(0.24, '#223246');
  grad.addColorStop(0.56, '#141d2b');
  grad.addColorStop(0.84, '#0f1621');
  grad.addColorStop(1.0, '#1e2938');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Spacious seamless sky-glint reflection bands separated by calm dark smoked-glass intervals
  // (soft feathered lateral falloff so streaks look like glossy sky reflection, never hard stripes!)
  const streaks = [
    { x: 48,  width: 92, slope: 96, alpha: 0.36 },
    { x: 152, width: 22, slope: 96, alpha: 0.44 },
    // Calm dark sky interval: ~180..360
    { x: 386, width: 66, slope: 88, alpha: 0.38 },
    { x: 468, width: 16, slope: 88, alpha: 0.30 },
    // Calm dark sky interval: ~490..690
    { x: 716, width: 84, slope: 92, alpha: 0.32 },
    { x: 814, width: 18, slope: 92, alpha: 0.40 },
    // Calm dark sky interval: ~840..1024
  ];

  for (const st of streaks) {
    for (const wrapOff of [-w, 0, w]) {
      const bx = st.x + wrapOff;
      ctx.save();
      // Draw feathered horizontal gradient along the diagonal streak band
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

  // Subtle vertical fade so reflections are brightest near the sky/roof edge and fade smoothly toward hood
  const vFade = ctx.createLinearGradient(0, 0, 0, h);
  vFade.addColorStop(0.0, 'rgba(15, 22, 33, 0.0)');
  vFade.addColorStop(0.48, 'rgba(15, 22, 33, 0.35)');
  vFade.addColorStop(0.86, 'rgba(15, 22, 33, 0.78)');
  vFade.addColorStop(1.0, 'rgba(15, 22, 33, 0.85)');
  ctx.fillStyle = vFade;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Miniclip "On The Run" style painted Front Fascia texture (grille, headlights + amber corners,
 * lower air intake dam, fog lights & crisp license plate!).
 */
export function createFrontFasciaTexture() {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Subtle dark bumper backing
  ctx.fillStyle = '#1b1f26';
  ctx.fillRect(0, 0, w, h);

  // Upper slatted dark radiator grille with chrome surround & center badge bar
  ctx.fillStyle = '#0e1116';
  ctx.fillRect(58, 12, 140, 44);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.strokeRect(58, 12, 140, 44);
  ctx.fillStyle = '#2d3542';
  for (let y = 18; y <= 48; y += 8) {
    ctx.fillRect(62, y, 132, 3);
  }
  // Center chrome grille bar + emblem
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(60, 31, 136, 5);
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(128, 33.5, 6, 0, Math.PI * 2);
  ctx.fill();

  // Left & Right oversized expressive cartoon headlights + bright amber corner blinkers
  const drawHeadlight = (x, flip) => {
    const g = ctx.createLinearGradient(x, 10, x, 58);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.55, '#fef9c3');
    g.addColorStop(1, '#dbeafe');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x, 10, 56, 46, 12);
    ctx.fill();
    // Bright cartoon specular dot
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(flip ? x + 20 : x + 36, 24, 7, 0, Math.PI * 2);
    ctx.fill();
    // Chunky amber outer blinker corner
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.roundRect(flip ? x + 42 : x, 10, 14, 46, 6);
    ctx.fill();
    // Bold dark cartoon housing frame
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(x, 10, 56, 46, 12);
    ctx.stroke();
  };
  drawHeadlight(4, false);
  drawHeadlight(w - 60, true);

  // Lower air-dam intake + twin recessed yellow-white fog lamps + license plate
  ctx.fillStyle = '#11151c';
  ctx.fillRect(20, 72, 216, 42);
  ctx.fillStyle = '#262d38';
  for (let y = 80; y <= 104; y += 8) {
    ctx.fillRect(26, y, 204, 3);
  }

  // Twin fog lights
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(24, 78, 26, 22);
  ctx.fillRect(w - 50, 78, 26, 22);

  // License plate center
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

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Miniclip "On The Run" style painted Rear Fascia texture (wrap-around red/amber taillights,
 * reverse lenses, dark trim strip, PARKIT plate & dual chrome exhausts!).
 */
export function createRearFasciaTexture() {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Dark sporty lower bumper & trunk recess backing
  ctx.fillStyle = '#1f242d';
  ctx.fillRect(0, 0, w, h);

  // Upper dark smoked trim bar connecting taillights
  ctx.fillStyle = '#141820';
  ctx.fillRect(8, 12, w - 16, 40);

  // Left & Right classic red/amber/white taillight clusters
  const drawTail = (x, flip) => {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(x, 14, 56, 36);
    // Bright brake lens highlight
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(x + 4, 18, 48, 12);
    // Amber outer turn signal
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(flip ? x + 42 : x, 32, 14, 16);
    // White inner reverse lamp
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(flip ? x + 4 : x + 36, 32, 16, 14);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, 14, 56, 36);
  };
  drawTail(8, false);
  drawTail(w - 64, true);

  // Recessed rear license plate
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

  // Lower dark diffuser + twin chrome exhaust tips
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

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Clean matte dark charcoal low-poly asphalt texture.
 */
export function createCleanAsphaltTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#3b3f47';
  ctx.fillRect(0, 0, size, size);

  let s = 2026;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const sz = 1 + rand() * 2;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(x, y, sz, sz);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft rounded-rectangle ambient occlusion contact shadow tightly grounded beneath vehicles
 * (matches rectangular vehicle footprint cleanly without an oversized circular halo!).
 */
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

  // Soft multi-pass rounded rectangle AO shadow matching car/truck footprint
  ctx.save();
  ctx.shadowColor = 'rgba(8, 11, 18, 0.55)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = 'rgba(8, 11, 18, 0.42)';
  ctx.beginPath();
  ctx.roundRect(22, 22, w - 44, h - 44, 22);
  ctx.fill();
  ctx.restore();

  _cachedShadowTex = new THREE.CanvasTexture(canvas);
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
