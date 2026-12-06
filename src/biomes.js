// High-Density, GPU-Instanced Low-Poly Biome Environment Builder for ParkIt.
// Supports 5 distinct environments: City (Downtown), Suburb, Rural (Countryside),
// Industrial (Freight Yard), and Coastal (Harbor Pier).
// Every building roof, gable, palm frond, sailboat, hay bale, and fence uses
// true axis-aligned architectural geometry with verified outward winding.

import * as THREE from 'three';
import { createSeededRng } from './daily.js';

export const BIOME_PALETTES = {
  city: {
    surround: 0x768190,
    sidewalk: 0xcbd2d9,
    curb: 0xd8dee6,
    curbCap: 0x9aa5b1,
    turf: 0x4f9a5b,
  },
  suburb: {
    surround: 0x6ea66c,
    sidewalk: 0xd5dce3,
    curb: 0xdce2e9,
    curbCap: 0xa4aeb8,
    turf: 0x5da35a,
  },
  rural: {
    surround: 0x82ab5a,
    sidewalk: 0xcab894,
    curb: 0xb79b78,
    curbCap: 0x8d7254,
    turf: 0x6da14c,
  },
  industrial: {
    surround: 0x87919e,
    sidewalk: 0xb4bdc7,
    curb: 0xc2cbd4,
    curbCap: 0xeab308,
    turf: 0x648b5c,
  },
  coastal: {
    surround: 0xe6d2a2,
    sidewalk: 0xc9b48c,
    curb: 0xd6c3a1,
    curbCap: 0x8f7150,
    turf: 0x5aa368,
  },
};

export function getBiomePalette(biomeId) {
  return BIOME_PALETTES[biomeId] || BIOME_PALETTES.suburb;
}

// ============================================================================
// ARCHITECTURAL LOW-POLY GEOMETRY BUILDERS (Unit-aligned, outward CCW normals)
// ============================================================================
function buildTriGeometry(tris) {
  const pos = new Float32Array(tris.length * 9);
  let k = 0;
  for (const [a, b, c] of tris) {
    pos[k++] = a[0]; pos[k++] = a[1]; pos[k++] = a[2];
    pos[k++] = b[0]; pos[k++] = b[1]; pos[k++] = b[2];
    pos[k++] = c[0]; pos[k++] = c[1]; pos[k++] = c[2];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Rectangular hip roof aligned to X/Z [-0.5, +0.5] with crisp overhanging eaves,
 * base at y = 0 and ridge at y = 1. Scales cleanly by (w, roofH, d) with zero distortion!
 */
function createHipRoofGeo(eave = 0.08, ridgeHalfX = 0.24) {
  const x0 = -(0.5 + eave);
  const x1 = 0.5 + eave;
  const z0 = -(0.5 + eave);
  const z1 = 0.5 + eave;

  const BL = [x0, 0, z0];
  const BR = [x1, 0, z0];
  const FR = [x1, 0, z1];
  const FL = [x0, 0, z1];
  const RL = [-ridgeHalfX, 1, 0];
  const RR = [ridgeHalfX, 1, 0];

  return buildTriGeometry([
    // Front slope (+Z, +Y)
    [FL, FR, RR],
    [FL, RR, RL],
    // Back slope (-Z, +Y)
    [BR, BL, RL],
    [BR, RL, RR],
    // Right hip (+X, +Y)
    [FR, BR, RR],
    // Left hip (-X, +Y)
    [BL, FL, RL],
    // Underside soffit (-Y)
    [FL, BL, BR],
    [FL, BR, FR],
  ]);
}

/**
 * Axis-aligned 4-sided pyramid roof (base [-0.5-eave, +0.5+eave] at y=0, apex at y=1).
 */
function createPyramidRoofGeo(eave = 0.09) {
  const x0 = -(0.5 + eave);
  const x1 = 0.5 + eave;
  const z0 = -(0.5 + eave);
  const z1 = 0.5 + eave;
  const BL = [x0, 0, z0];
  const BR = [x1, 0, z0];
  const FR = [x1, 0, z1];
  const FL = [x0, 0, z1];
  const AP = [0, 1, 0];

  return buildTriGeometry([
    [FL, FR, AP],
    [BR, BL, AP],
    [FR, BR, AP],
    [BL, FL, AP],
    [FL, BL, BR],
    [FL, BR, FR],
  ]);
}

/**
 * Solid triangular gable prism (ridge along Z from -0.5 to +0.5, base [-0.5, +0.5] at y=0, peak at y=1).
 * Used for classic red barns & timber sheds so walls meet roof eaves seamlessly!
 */
function createGablePrismGeo(halfW = 0.5, halfL = 0.5) {
  const BL = [-halfW, 0, -halfL];
  const BR = [halfW, 0, -halfL];
  const FR = [halfW, 0, halfL];
  const FL = [-halfW, 0, halfL];
  const RB = [0, 1, -halfL];
  const RF = [0, 1, halfL];

  return buildTriGeometry([
    // Right slope (+X, +Y)
    [FR, BR, RB],
    [FR, RB, RF],
    // Left slope (-X, +Y)
    [BL, FL, RF],
    [BL, RF, RB],
    // Front gable wall (+Z)
    [FL, FR, RF],
    // Back gable wall (-Z)
    [BR, BL, RB],
    // Bottom
    [FL, BL, BR],
    [FL, BR, FR],
  ]);
}

/**
 * Overhanging thick A-frame roof shell (two sloped panels meeting at a ridge along Z).
 */
function createGableRoofCapGeo(halfW = 0.56, halfL = 0.56, thickness = 0.1) {
  const peakY = 1.0;
  const eaveY = 0.0;
  const t = thickness;

  // Outer surface points
  const oBL = [-halfW, eaveY, -halfL];
  const oBR = [halfW, eaveY, -halfL];
  const oFR = [halfW, eaveY, halfL];
  const oFL = [-halfW, eaveY, halfL];
  const oRB = [0, peakY + t, -halfL];
  const oRF = [0, peakY + t, halfL];

  // Inner/underside points
  const iBL = [-halfW, eaveY - t, -halfL];
  const iBR = [halfW, eaveY - t, -halfL];
  const iFR = [halfW, eaveY - t, halfL];
  const iFL = [-halfW, eaveY - t, halfL];
  const iRB = [0, peakY, -halfL];
  const iRF = [0, peakY, halfL];

  return buildTriGeometry([
    // Outer right & left roof planes
    [oFR, oBR, oRB],
    [oFR, oRB, oRF],
    [oBL, oFL, oRF],
    [oBL, oRF, oRB],
    // Inner underside planes
    [iBR, iFR, iRF],
    [iBR, iRF, iRB],
    [iFL, iBL, iRB],
    [iFL, iRB, iRF],
    // Front fascia edge (+Z)
    [iFL, oFL, oRF],
    [iFL, oRF, iRF],
    [iRF, oRF, oFR],
    [iRF, oFR, iFR],
    // Back fascia edge (-Z)
    [oBL, iBL, iRB],
    [oBL, iRB, oRB],
    [oRB, iRB, iBR],
    [oRB, iBR, oBR],
    // Eave end strips
    [oFL, iFL, iBL],
    [oFL, iBL, oBL],
    [iFR, oFR, oBR],
    [iFR, oBR, iBR],
  ]);
}

/**
 * Arched low-poly palm frond extending from origin (0,0,0) outward along +Z (drooping gracefully).
 */
function createPalmFrondGeo() {
  const p0L = [-0.14, 0.04, 0.0];
  const p0R = [0.14, 0.04, 0.0];
  const p1L = [-0.26, 0.34, 0.95];
  const p1R = [0.26, 0.34, 0.95];
  const p2L = [-0.2, 0.16, 1.85];
  const p2R = [0.2, 0.16, 1.85];
  const tip = [0.0, -0.22, 2.45];

  const b0L = [-0.12, -0.02, 0.0];
  const b0R = [0.12, -0.02, 0.0];
  const b1L = [-0.22, 0.27, 0.95];
  const b1R = [0.22, 0.27, 0.95];
  const b2L = [-0.16, 0.1, 1.85];
  const b2R = [0.16, 0.1, 1.85];

  return buildTriGeometry([
    // Top face
    [p0L, p1L, p1R], [p0L, p1R, p0R],
    [p1L, p2L, p2R], [p1L, p2R, p1R],
    [p2L, tip, p2R],
    // Bottom face
    [b1L, b0L, b0R], [b1L, b0R, b1R],
    [b2L, b1L, b1R], [b2L, b1R, b2R],
    [tip, b2L, b2R],
  ]);
}

/**
 * Tapered boat hull (bow pointing +Z, flat deck at y=0.5, keel at y=0).
 */
function createBoatHullGeo() {
  const bowT = [0, 0.56, 1.95];
  const bowB = [0, 0.04, 1.45];
  const midLT = [-0.72, 0.5, 0.15];
  const midRT = [0.72, 0.5, 0.15];
  const midLB = [-0.46, 0.0, 0.15];
  const midRB = [0.46, 0.0, 0.15];
  const stLT = [-0.58, 0.48, -1.65];
  const stRT = [0.58, 0.48, -1.65];
  const stLB = [-0.4, 0.0, -1.5];
  const stRB = [0.4, 0.0, -1.5];

  return buildTriGeometry([
    // Deck (+Y)
    [bowT, midLT, midRT],
    [midLT, stLT, stRT],
    [midLT, stRT, midRT],
    // Bow sides
    [bowT, bowB, midLB], [bowT, midLB, midLT],
    [bowT, midRT, midRB], [bowT, midRB, bowB],
    // Mid-to-stern sides
    [midLT, midLB, stLB], [midLT, stLB, stLT],
    [midRT, stRT, stRB], [midRT, stRB, midRB],
    // Stern transom (-Z)
    [stRT, stLT, stLB], [stRT, stLB, stRB],
  ]);
}

/**
 * Crisp triangular sailboat sail (vertical luff at z=0, foot along -Z, double-sided thin wedge).
 */
function createSailGeo() {
  const top = [0, 3.35, 0.05];
  const frontL = [-0.04, 0.55, 0.05];
  const frontR = [0.04, 0.55, 0.05];
  const back = [0, 0.62, -1.65];

  return buildTriGeometry([
    [frontL, back, top],
    [back, frontR, top],
    [frontR, frontL, top],
    [frontL, frontR, back],
  ]);
}

// ============================================================================
// INSTANCED MESH BATCHING HELPERS
// ============================================================================
const _dummy = new THREE.Object3D();
_dummy.rotation.order = 'YXZ';
const _color = new THREE.Color();

function addInstancedBatch(group, geometry, material, items, opts = {}) {
  if (!items || items.length === 0) return null;
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  const useColor = items.some((it) => it.color !== undefined);
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    _dummy.position.set(it.x || 0, it.y || 0, it.z || 0);
    _dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
    _dummy.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
    _dummy.updateMatrix();
    mesh.setMatrixAt(i, _dummy.matrix);
    if (useColor) {
      _color.setHex(it.color ?? 0xffffff);
      mesh.setColorAt(i, _color);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = Boolean(opts.castShadow);
  mesh.receiveShadow = Boolean(opts.receiveShadow);
  group.add(mesh);
  return mesh;
}

function addHorizonHillRing(group, {
  innerR = 115,
  outerR = 190,
  count = 44,
  colors = [0x5c8b53, 0x4f7d4a, 0x679458],
  minH = 12,
  maxH = 30,
  minRad = 22,
  maxRad = 42,
  rng,
  skipNorth = false,
}) {
  const items = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.14;
    const dist = innerR + rng() * (outerR - innerR);
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist;
    if (skipNorth && z < -18) continue;
    const rad = minRad + rng() * (maxRad - minRad);
    const h = minH + rng() * (maxH - minH);
    items.push({
      x,
      y: -h * 0.34,
      z,
      ry: rng() * Math.PI * 2,
      sx: rad * (1.1 + rng() * 0.45),
      sy: h,
      sz: rad * (0.9 + rng() * 0.35),
      color: colors[Math.floor(rng() * colors.length)],
    });
  }
  addInstancedBatch(
    group,
    new THREE.IcosahedronGeometry(1.0, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, flatShading: true }),
    items,
    { castShadow: false, receiveShadow: false }
  );
}

function addInstancedOakTrees(group, spots, rng, castShadow = true) {
  if (!spots.length) return;
  const trunks = [];
  const crowns = [];
  const leafCols = [0x2f7d4a, 0x3b9654, 0x43a05c, 0x287043, 0x52b35d];

  for (const s of spots) {
    const sc = s.scale ?? 1.0;
    const ry = rng() * Math.PI * 2;
    const baseY = s.y ?? -0.18;
    trunks.push({ x: s.x, y: baseY + 0.72 * sc, z: s.z, ry, sx: sc, sy: sc, sz: sc });
    const col1 = leafCols[Math.floor(rng() * leafCols.length)];
    const col2 = leafCols[Math.floor(rng() * leafCols.length)];
    crowns.push({ x: s.x, y: baseY + 1.92 * sc, z: s.z, ry, sx: 1.08 * sc, sy: 0.88 * sc, sz: 1.08 * sc, color: col1 });
    crowns.push({
      x: s.x + Math.cos(ry) * 0.34 * sc,
      y: baseY + 2.45 * sc,
      z: s.z - Math.sin(ry) * 0.24 * sc,
      ry: ry + 1.1,
      sx: 0.72 * sc,
      sy: 0.72 * sc,
      sz: 0.72 * sc,
      color: col2,
    });
  }

  addInstancedBatch(
    group,
    new THREE.CylinderGeometry(0.14, 0.24, 1.45, 6),
    new THREE.MeshStandardMaterial({ color: 0x6e4f3a, roughness: 0.9, flatShading: true }),
    trunks,
    { castShadow }
  );
  addInstancedBatch(
    group,
    new THREE.IcosahedronGeometry(1.0, 0),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, flatShading: true }),
    crowns,
    { castShadow, receiveShadow: castShadow }
  );
}

function addInstancedPineTrees(group, spots, rng, castShadow = true) {
  if (!spots.length) return;
  const trunks = [];
  const cones = [];
  const pineCols = [0x245e38, 0x2d7344, 0x1f5232, 0x35824d];

  for (const s of spots) {
    const sc = s.scale ?? 1.0;
    const ry = rng() * Math.PI * 2;
    const baseY = s.y ?? -0.18;
    const col = pineCols[Math.floor(rng() * pineCols.length)];
    trunks.push({ x: s.x, y: baseY + 0.55 * sc, z: s.z, ry, sx: sc, sy: sc, sz: sc });
    cones.push(
      { x: s.x, y: baseY + 1.75 * sc, z: s.z, ry, sx: 1.25 * sc, sy: 1.1 * sc, sz: 1.25 * sc, color: col },
      { x: s.x, y: baseY + 2.8 * sc, z: s.z, ry: ry + 0.5, sx: 0.96 * sc, sy: 1.0 * sc, sz: 0.96 * sc, color: col },
      { x: s.x, y: baseY + 3.7 * sc, z: s.z, ry: ry + 1.0, sx: 0.65 * sc, sy: 0.85 * sc, sz: 0.65 * sc, color: col }
    );
  }

  addInstancedBatch(
    group,
    new THREE.CylinderGeometry(0.12, 0.22, 1.1, 6),
    new THREE.MeshStandardMaterial({ color: 0x624431, roughness: 0.9, flatShading: true }),
    trunks,
    { castShadow }
  );
  addInstancedBatch(
    group,
    new THREE.ConeGeometry(1.0, 1.65, 6),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, flatShading: true }),
    cones,
    { castShadow, receiveShadow: castShadow }
  );
}

function addInstancedPalmTrees(group, spots, rng, castShadow = true) {
  if (!spots.length) return;
  const trunkSegs = [];
  const fronds = [];

  for (const s of spots) {
    const sc = s.scale ?? 1.0;
    const leanYaw = rng() * Math.PI * 2;
    const cosY = Math.cos(leanYaw);
    const sinY = Math.sin(leanYaw);
    const baseY = s.y ?? -0.18;

    let curY = 0;
    let curOff = 0;
    for (let i = 0; i < 5; i++) {
      const h = 0.78 * sc;
      const r = (0.2 - i * 0.015) * sc;
      trunkSegs.push({
        x: s.x + cosY * curOff,
        y: baseY + curY + h * 0.5,
        z: s.z - sinY * curOff,
        ry: leanYaw,
        rz: -0.08 * (i + 1),
        sx: r,
        sy: h,
        sz: r,
      });
      curY += h * 0.94;
      curOff += 0.08 * (i + 1) * sc;
    }

    const topX = s.x + cosY * curOff;
    const topY = baseY + curY;
    const topZ = s.z - sinY * curOff;
    for (let f = 0; f < 6; f++) {
      const a = leanYaw + (f / 6) * Math.PI * 2;
      fronds.push({
        x: topX,
        y: topY,
        z: topZ,
        ry: a,
        sx: sc,
        sy: sc,
        sz: sc,
        color: f % 2 === 0 ? 0x3da35d : 0x4db869,
      });
    }
  }

  addInstancedBatch(
    group,
    new THREE.CylinderGeometry(0.9, 1.1, 1.0, 6),
    new THREE.MeshStandardMaterial({ color: 0x9c7450, roughness: 0.9, flatShading: true }),
    trunkSegs,
    { castShadow }
  );
  addInstancedBatch(
    group,
    createPalmFrondGeo(),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, flatShading: true }),
    fronds,
    { castShadow }
  );
}

function addInstancedBushes(group, spots, rng) {
  if (!spots.length) return;
  const cols = [0x2f854a, 0x3b9654, 0x267340, 0x4aa85d];
  const items = spots.map((s) => {
    const sc = s.scale ?? 0.65;
    return {
      x: s.x,
      y: (s.y ?? -0.18) + sc * 0.45,
      z: s.z,
      ry: rng() * Math.PI * 2,
      sx: sc * 1.25,
      sy: sc * 0.82,
      sz: sc * 1.1,
      color: cols[Math.floor(rng() * cols.length)],
    };
  });
  addInstancedBatch(
    group,
    new THREE.IcosahedronGeometry(1.0, 0),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, flatShading: true }),
    items,
    { castShadow: true }
  );
}

export function createBuildingWindowTexture(isNight, isGolden) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#3c485a';
  ctx.fillRect(0, 0, 128, 256);

  const cols = 4;
  const rows = 8;
  const padX = 10;
  const padY = 10;
  const cellW = (128 - padX * (cols + 1)) / cols;
  const cellH = (256 - padY * (rows + 1)) / rows;

  let seed = 1337;
  const next = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = isNight ? next() > 0.34 : isGolden ? next() > 0.58 : next() > 0.78;
      if (lit) {
        ctx.fillStyle = isNight ? (next() > 0.35 ? '#fde68a' : '#bae6fd') : '#fef08a';
      } else {
        ctx.fillStyle = isNight ? '#1e293b' : '#64748b';
      }
      ctx.fillRect(padX + c * (cellW + padX), padY + r * (cellH + padY), cellW, cellH);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Bright architectural facade window texture shared across both interior Free Roam
 * blocks and surrounding metropolis blocks so every building belongs to the same city.
 */
export function createUrbanFacadeTexture(isNight, isGolden) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Bright neutral masonry/concrete base so tinting with brick, limestone, cream, or glass stays crisp
  ctx.fillStyle = isNight ? '#7c8799' : '#d8dee6';
  ctx.fillRect(0, 0, 128, 256);

  // Subtle horizontal floor cornice bands
  ctx.fillStyle = isNight ? '#647082' : '#c4cdd8';
  const rows = 8;
  const cols = 4;
  const padX = 9;
  const padY = 10;
  const cellW = (128 - padX * (cols + 1)) / cols;
  const cellH = (256 - padY * (rows + 1)) / rows;

  for (let r = 0; r < rows; r++) {
    ctx.fillRect(0, r * (cellH + padY) + 1, 128, 3);
  }

  let seed = 4219;
  const next = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = padX + c * (cellW + padX);
      const wy = padY + r * (cellH + padY);
      // Dark window recess frame
      ctx.fillStyle = '#334155';
      ctx.fillRect(wx - 1.5, wy - 1.5, cellW + 3, cellH + 3);

      const lit = isNight ? next() > 0.36 : isGolden ? next() > 0.62 : next() > 0.86;
      if (lit) {
        ctx.fillStyle = isNight ? (next() > 0.32 ? '#fde68a' : '#bae6fd') : '#fef3c7';
      } else {
        ctx.fillStyle = isNight ? '#1e293b' : '#4b617a';
      }
      ctx.fillRect(wx, wy, cellW, cellH);

      // Subtle sky reflection highlight on upper half of daytime glass
      if (!isNight && !lit) {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.28)';
        ctx.fillRect(wx, wy, cellW, cellH * 0.42);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Crisp concrete sidewalk paving texture with subtle expansion joints & aggregate speckle.
 */
export function createSidewalkTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#cdd3da';
  ctx.fillRect(0, 0, size, size);

  let s = 9187;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(51,65,85,0.05)';
    ctx.fillRect(rand() * size, rand() * size, 2, 2);
  }

  // Subtle paving slab expansion joints
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.22)';
  ctx.lineWidth = 2;
  const step = size / 4;
  for (let i = 0; i <= 4; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Striped orange/white municipal road-closed barricade texture.
 */
function createBarricadeStripeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 128, 32);
  ctx.fillStyle = '#f97316';
  for (let x = -32; x < 160; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 32);
    ctx.lineTo(x + 14, 32);
    ctx.lineTo(x + 28, 0);
    ctx.lineTo(x + 14, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// BIOME 1: DENSE CITY / DOWNTOWN
// Real urban blocks on raised concrete sidewalks, curb-to-curb intersection
// crosswalks, driveway apron to the lot, and zero buildings inside roads!
// ============================================================================
function buildCityScenery(group, { width, height, rng, isNight, isGolden, entrance }) {
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const ent = entrance || { side: 'south', x: 0, z: halfH, gateW: 6.0 };
  const entHalf = ent.gateW * 0.5;

  const roadW = 8.0;
  const sideRoadW = 6.8;
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x2b323e, roughness: 0.88 });
  const swTex = createSidewalkTexture();
  swTex.repeat.set(4, 4);
  const blockSwMat = new THREE.MeshStandardMaterial({ map: swTex, color: 0xd8dfe8, roughness: 0.86 });

  const outerX = halfW + 2.3 + roadW * 0.5;
  const outerZ = halfH + 2.3 + roadW * 0.5;
  const step = 38;

  const cityRoadXs = [-outerX, outerX, -(outerX + step), outerX + step, -(outerX + step * 2), outerX + step * 2, -(outerX + step * 3), outerX + step * 3];
  const cityRoadZs = [-outerZ, outerZ, -(outerZ + step), outerZ + step, -(outerZ + step * 2), outerZ + step * 2, -(outerZ + step * 3), outerZ + step * 3];

  // Endless downtown avenue grid
  const roadLines = [
    { x: 0, z: -outerZ, w: 380, d: roadW },
    { x: 0, z:  outerZ, w: 380, d: roadW },
    { x: -outerX, z: 0, w: roadW, d: 380 },
    { x:  outerX, z: 0, w: roadW, d: 380 },
  ];
  for (const mult of [1, 2, 3]) {
    const off = step * mult;
    roadLines.push(
      { x: 0, z: -(outerZ + off), w: 380, d: sideRoadW },
      { x: 0, z:  (outerZ + off), w: 380, d: sideRoadW },
      { x: -(outerX + off), z: 0, w: sideRoadW, d: 380 },
      { x:  (outerX + off), z: 0, w: sideRoadW, d: 380 }
    );
  }
  // Clean paved lot driveway apron connecting the actual lot entrance to the adjacent downtown avenue
  if (ent.side === 'west') {
    roadLines.push({ x: -(halfW + 1.4), z: ent.z, w: 3.4, d: ent.gateW + 0.4 });
  } else {
    roadLines.push({ x: ent.x, z: halfH + 1.4, w: ent.gateW + 0.4, d: 3.4 });
  }

  addInstancedBatch(
    group,
    new THREE.PlaneGeometry(1, 1),
    roadMat,
    roadLines.map((rs) => ({ x: rs.x, y: -0.15, z: rs.z, rx: -Math.PI / 2, sx: rs.w, sy: rs.d, sz: 1 })),
    { receiveShadow: true }
  );

  // Yellow dashed avenue centerlines — cleanly broken before every intersection & crosswalk!
  const nearRoadGap = roadW * 0.5 + 3.4;
  const dashes = [];
  for (let x = -135; x <= 135; x += 4.6) {
    if (cityRoadXs.some((rx) => Math.abs(x - rx) < nearRoadGap)) continue;
    dashes.push({ x, y: -0.14, z: -outerZ, rx: -Math.PI / 2, sx: 2.1, sy: 0.16, sz: 1 });
    dashes.push({ x, y: -0.14, z:  outerZ, rx: -Math.PI / 2, sx: 2.1, sy: 0.16, sz: 1 });
  }
  for (let z = -135; z <= 135; z += 4.6) {
    if (cityRoadZs.some((rz) => Math.abs(z - rz) < nearRoadGap)) continue;
    dashes.push({ x: -outerX, y: -0.14, z, rx: -Math.PI / 2, sx: 0.16, sy: 2.1, sz: 1 });
    dashes.push({ x:  outerX, y: -0.14, z, rx: -Math.PI / 2, sx: 0.16, sy: 2.1, sz: 1 });
  }
  addInstancedBatch(group, new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xfacc15 }), dashes);

  // Curb-to-curb pedestrian crosswalks ONLY at the 4 real corner intersections (±outerX, ±outerZ)
  // connecting sidewalk directly to sidewalk across the full road width!
  const xwalks = [];
  const cwSpan = roadW - 0.8; // spans cleanly from curb to curb
  const cwOffset = roadW * 0.5 + 1.5;
  for (const ix of [-outerX, outerX]) {
    for (const iz of [-outerZ, outerZ]) {
      // North & South legs of the intersection (stripes parallel to Z, spanning across X)
      for (const sgnZ of [-1, 1]) {
        const cz = iz + sgnZ * cwOffset;
        for (let i = 0; i < 6; i++) {
          const ox = -cwSpan * 0.44 + (cwSpan * 0.88 * i) / 5;
          xwalks.push({ x: ix + ox, y: -0.138, z: cz, rx: -Math.PI / 2, sx: 0.42, sy: 2.1, sz: 1 });
        }
      }
      // West & East legs of the intersection (stripes parallel to X, spanning across Z)
      for (const sgnX of [-1, 1]) {
        const cx = ix + sgnX * cwOffset;
        for (let i = 0; i < 6; i++) {
          const oz = -cwSpan * 0.44 + (cwSpan * 0.88 * i) / 5;
          xwalks.push({ x: cx, y: -0.138, z: iz + oz, rx: -Math.PI / 2, sx: 2.1, sy: 0.42, sz: 1 });
        }
      }
    }
  }
  addInstancedBatch(group, new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xf1f5f9 }), xwalks);

  // Build raised concrete sidewalk blocks framing every outer city block cleanly between avenues!
  const xBlocks = [
    { x: 0, w: outerX * 2 - roadW },
    { x: -(outerX + step * 0.5), w: step - (roadW + sideRoadW) * 0.5 },
    { x:  (outerX + step * 0.5), w: step - (roadW + sideRoadW) * 0.5 },
    { x: -(outerX + step * 1.5), w: step - sideRoadW },
    { x:  (outerX + step * 1.5), w: step - sideRoadW },
    { x: -(outerX + step * 2.5), w: step - sideRoadW },
    { x:  (outerX + step * 2.5), w: step - sideRoadW },
  ];
  const zBlocks = [
    { z: 0, d: outerZ * 2 - roadW },
    { z: -(outerZ + step * 0.5), d: step - (roadW + sideRoadW) * 0.5 },
    { z:  (outerZ + step * 0.5), d: step - (roadW + sideRoadW) * 0.5 },
    { z: -(outerZ + step * 1.5), d: step - sideRoadW },
    { z:  (outerZ + step * 1.5), d: step - sideRoadW },
    { z: -(outerZ + step * 2.5), d: step - sideRoadW },
    { z:  (outerZ + step * 2.5), d: step - sideRoadW },
  ];

  const winTex = createUrbanFacadeTexture(isNight, isGolden);
  const blockSlabs = [];
  const nearShafts = [];
  const farShafts = [];
  const podiums = [];
  const awnings = [];
  const caps = [];
  const spires = [];
  const farTreeSpots = [];

  const facadeTint = [0xf1f5f9, 0xdbeafe, 0xede5da, 0xe8d5c4, 0xd4dce6, 0xf3ead8];
  const awningCols = [0xdc2626, 0x2563eb, 0xd97706, 0x059669, 0x7c3aed, 0x0284c7];

  const pushBuilding = (x, z, bw, bd, bh, isFar = false) => {
    const baseY = 0.02;
    const tint = facadeTint[Math.floor(rng() * facadeTint.length)];
    (isFar ? farShafts : nearShafts).push({ x, y: baseY + bh * 0.5, z, sx: bw, sy: bh, sz: bd, color: tint });
    if (!isFar) {
      podiums.push({ x, y: baseY + 1.15, z, sx: bw + 0.3, sy: 2.3, sz: bd + 0.3, color: tint });
      awnings.push({
        x,
        y: baseY + 2.35,
        z,
        sx: bw + 0.65,
        sy: 0.3,
        sz: bd + 0.65,
        color: awningCols[Math.floor(rng() * awningCols.length)],
      });
    }
    const capH = 1.0 + rng() * 2.0;
    caps.push({ x, y: baseY + bh + capH * 0.5, z, sx: bw * 0.52, sy: capH, sz: bd * 0.52 });
    if (bh > 15 && rng() > 0.48) {
      spires.push({ x, y: baseY + bh + capH + 2.0, z, sx: 1, sy: 1, sz: 1 });
    }
  };

  for (let bi = 0; bi < xBlocks.length; bi++) {
    const xb = xBlocks[bi];
    for (let bj = 0; bj < zBlocks.length; bj++) {
      const zb = zBlocks[bj];
      // Skip the central parking lot footprint itself
      if (bi === 0 && bj === 0) continue;

      blockSlabs.push({ x: xb.x, y: -0.08, z: zb.z, sx: xb.w, sy: 0.2, sz: zb.d });

      const isRing1 = bi <= 2 && bj <= 2;
      const isSouthFront = bj === 2 && bi <= 2;
      const pad = 2.6;
      const usableW = Math.max(6, xb.w - pad * 2);
      const usableD = Math.max(6, zb.d - pad * 2);

      // Occasional outer pocket city park
      if (!isRing1 && rng() < 0.12) {
        for (let t = 0; t < 5; t++) {
          farTreeSpots.push({
            x: xb.x + (rng() - 0.5) * (usableW - 2),
            y: 0.02,
            z: zb.z + (rng() - 0.5) * (usableD - 2),
            scale: 1.0 + rng() * 0.45,
          });
        }
        continue;
      }

      const cols = Math.max(2, Math.min(4, Math.floor(usableW / 10.5)));
      const rows = Math.max(2, Math.min(3, Math.floor(usableD / 10.5)));
      const cellW = usableW / cols;
      const cellD = usableD / rows;

      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const bx = xb.x - usableW * 0.5 + cellW * (c + 0.5);
          const bz = zb.z - usableD * 0.5 + cellD * (r + 0.5);
          const bw = Math.max(4.8, cellW * (0.72 + rng() * 0.14));
          const bd = Math.max(4.8, cellD * (0.72 + rng() * 0.14));
          const dist = Math.hypot(bx, bz);
          const bh = isSouthFront
            ? 4.6 + rng() * 3.4
            : isRing1
              ? (zb.z < 0 ? 10.5 : 8.0) + rng() * 11.5
              : (dist > 95 ? 14.0 : 9.5) + rng() * (dist > 95 ? 24.0 : 17.0);
          pushBuilding(bx, bz, bw, bd, bh, !isRing1);
        }
      }
    }
  }

  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), blockSwMat, blockSlabs, {
    castShadow: false,
    receiveShadow: true,
  });

  const winMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: winTex,
    emissive: isNight ? 0xfef08a : 0x000000,
    emissiveMap: winTex,
    emissiveIntensity: isNight ? 0.5 : 0.0,
    roughness: 0.4,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, flatShading: true });
  const buildingMats = [winMat, winMat, roofMat, roofMat, winMat, winMat];

  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), buildingMats, nearShafts, {
    castShadow: true,
    receiveShadow: true,
  });
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), buildingMats, farShafts, {
    castShadow: false,
    receiveShadow: false,
  });
  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, flatShading: true }),
    podiums,
    { castShadow: true }
  );
  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, flatShading: true }),
    awnings
  );
  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72, flatShading: true }),
    caps,
    { castShadow: false }
  );
  addInstancedBatch(group, new THREE.CylinderGeometry(0.06, 0.14, 4.0, 5), roofMat, spires);
  addInstancedOakTrees(group, farTreeSpots, rng, false);

  // Sidewalk planters, trees & hydrants neatly along the lot sidewalk (leaving the driveway entrance clear!)
  const planters = [];
  const treeSpots = [];
  const hydrants = [];
  for (let x = -halfW + 1.5; x <= halfW - 1.5; x += 7.2) {
    planters.push({ x, y: 0.08, z: -(halfH + 1.5), sx: 1.3, sy: 0.4, sz: 1.3 });
    treeSpots.push({ x, y: 0.2, z: -(halfH + 1.5), scale: 0.72 + rng() * 0.14 });
    if (!(ent.side === 'south' && Math.abs(x - ent.x) < entHalf + 1.6)) {
      planters.push({ x, y: 0.08, z: halfH + 1.5, sx: 1.3, sy: 0.4, sz: 1.3 });
      treeSpots.push({ x, y: 0.2, z: halfH + 1.5, scale: 0.68 + rng() * 0.14 });
    }
  }
  for (let z = -halfH + 3.5; z <= halfH - 3.5; z += 7.4) {
    if (!(ent.side === 'west' && Math.abs(z - ent.z) < entHalf + 1.6)) {
      planters.push({ x: -(halfW + 1.5), y: 0.08, z, sx: 1.3, sy: 0.4, sz: 1.3 });
      treeSpots.push({ x: -(halfW + 1.5), y: 0.2, z, scale: 0.7 + rng() * 0.14 });
    }
    planters.push({ x: halfW + 1.5, y: 0.08, z, sx: 1.3, sy: 0.4, sz: 1.3 });
    treeSpots.push({ x: halfW + 1.5, y: 0.2, z, scale: 0.7 + rng() * 0.14 });
  }
  for (let x = -halfW + 4.5; x <= halfW - 4.5; x += 12.0) {
    if (!(ent.side === 'south' && Math.abs(x - ent.x) < entHalf + 2.0)) {
      hydrants.push({ x, y: 0.3, z: halfH + 1.7 });
    }
    hydrants.push({ x: x + 3.5, y: 0.3, z: -(halfH + 1.7) });
  }

  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85, flatShading: true }),
    planters
  );
  addInstancedBatch(
    group,
    new THREE.CylinderGeometry(0.14, 0.17, 0.65, 6),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45, flatShading: true }),
    hydrants
  );
  addInstancedOakTrees(group, treeSpots, rng);
}

// ============================================================================
// BIOME 2: DENSE SUBURB (Street-Facing Homes + Driveways + Sidewalks + Yards)
// ============================================================================
function buildSuburbScenery(group, { width, height, rng, isNight, entrance }) {
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const ent = entrance || { side: 'south', x: 0, z: halfH, gateW: 6.0 };
  const entHalf = ent.gateW * 0.5;

  const roadMat = new THREE.MeshStandardMaterial({ color: 0x3b424f, roughness: 0.9 });
  const swMat = new THREE.MeshStandardMaterial({ color: 0xd0d7df, roughness: 0.88 });
  const roadW = 6.2;
  const rX = halfW + 18.0;
  const rZ = halfH + 18.0;
  const subStep = 36;
  const subRoadXs = [-rX, rX, -(rX + subStep), rX + subStep, -(rX + subStep * 2), rX + subStep * 2, -(rX + subStep * 3), rX + subStep * 3];
  const subRoadZs = [-rZ, rZ, -(rZ + subStep), rZ + subStep, -(rZ + subStep * 2), rZ + subStep * 2, -(rZ + subStep * 3), rZ + subStep * 3];

  const subRoads = [];
  for (const rz of subRoadZs) subRoads.push({ x: 0, y: -0.155, z: rz, rx: -Math.PI / 2, sx: 360, sy: roadW, sz: 1 });
  for (const rx of subRoadXs) subRoads.push({ x: rx, y: -0.155, z: 0, rx: -Math.PI / 2, sx: roadW, sy: 360, sz: 1 });
  // Paved neighborhood access driveway connecting the actual lot entrance to the adjacent suburban street!
  if (ent.side === 'west') {
    const lotDriveLen = rX - (halfW + 1.8);
    subRoads.push({
      x: -(halfW + 1.8 + lotDriveLen * 0.5),
      y: -0.15,
      z: ent.z,
      rx: -Math.PI / 2,
      sx: lotDriveLen + 1.0,
      sy: ent.gateW + 0.4,
      sz: 1,
    });
  } else {
    const lotDriveLen = rZ - (halfH + 1.8);
    subRoads.push({
      x: ent.x,
      y: -0.15,
      z: halfH + 1.8 + lotDriveLen * 0.5,
      rx: -Math.PI / 2,
      sx: ent.gateW + 0.4,
      sy: lotDriveLen + 1.0,
      sz: 1,
    });
  }
  addInstancedBatch(group, new THREE.PlaneGeometry(1, 1), roadMat, subRoads, { receiveShadow: true });

  // Flanking neighborhood sidewalks along the inner suburban roads (sits below road asphalt so intersections & driveways cut through cleanly!)
  const subWalks = [];
  const swOff = roadW * 0.5 + 0.85;
  for (const rz of [-rZ, rZ]) {
    subWalks.push(
      { x: 0, y: -0.162, z: rz - swOff, rx: -Math.PI / 2, sx: 260, sy: 1.5, sz: 1 },
      { x: 0, y: -0.162, z: rz + swOff, rx: -Math.PI / 2, sx: 260, sy: 1.5, sz: 1 }
    );
  }
  for (const rx of [-rX, rX]) {
    subWalks.push(
      { x: rx - swOff, y: -0.162, z: 0, rx: -Math.PI / 2, sx: 1.5, sy: 260, sz: 1 },
      { x: rx + swOff, y: -0.162, z: 0, rx: -Math.PI / 2, sx: 1.5, sy: 260, sz: 1 }
    );
  }
  addInstancedBatch(group, new THREE.PlaneGeometry(1, 1), swMat, subWalks);

  // Subtle broken yellow centerlines on suburban streets (never crossing intersections!)
  const subDashes = [];
  for (let x = -130; x <= 130; x += 5.0) {
    if (subRoadXs.some((rx) => Math.abs(x - rx) < roadW * 0.5 + 2.5)) continue;
    subDashes.push({ x, y: -0.145, z: -rZ, rx: -Math.PI / 2, sx: 2.0, sy: 0.14, sz: 1 });
    subDashes.push({ x, y: -0.145, z:  rZ, rx: -Math.PI / 2, sx: 2.0, sy: 0.14, sz: 1 });
  }
  for (let z = -130; z <= 130; z += 5.0) {
    if (subRoadZs.some((rz) => Math.abs(z - rz) < roadW * 0.5 + 2.5)) continue;
    subDashes.push({ x: -rX, y: -0.145, z, rx: -Math.PI / 2, sx: 0.14, sy: 2.0, sz: 1 });
    subDashes.push({ x:  rX, y: -0.145, z, rx: -Math.PI / 2, sx: 0.14, sy: 2.0, sz: 1 });
  }
  addInstancedBatch(group, new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xfacc15 }), subDashes);

  const wallPalette = [0xf8f3e6, 0xdbeafe, 0xfde68a, 0xe2ece5, 0xfad7c8, 0xe8e4f0, 0xfef3c7];
  const roofPalette = [0x9a3412, 0x475569, 0x7c2d12, 0x334155, 0x6b4f3a, 0x854d0e];

  const bodies = [];
  const roofs = [];
  const chimneys = [];
  const windows = [];
  const doors = [];
  const steps = [];
  const driveways = [];
  const houseFootprints = [];

  const isClearOfSubRoads = (x, z, margin = 6.2) => {
    if (subRoadXs.some((rx) => Math.abs(x - rx) < margin)) return false;
    if (subRoadZs.some((rz) => Math.abs(z - rz) < margin)) return false;
    // Also keep clear of the lot access driveway
    if (ent.side === 'west') {
      if (x < -halfW && x > -(rX + 2) && Math.abs(z - ent.z) < entHalf + 3.5) return false;
    } else {
      if (z > halfH && z < rZ + 2 && Math.abs(x - ent.x) < entHalf + 3.5) return false;
    }
    return true;
  };

  const pushHouse = (x, z, rotY, driveLen = 0) => {
    if (!isClearOfSubRoads(x, z, 5.8)) return;
    const baseY = -0.18;
    const w = 6.2 + rng() * 1.4;
    const d = 5.0 + rng() * 1.1;
    const h = 3.0 + rng() * 0.7;
    const roofH = 2.0 + rng() * 0.5;
    const wCol = wallPalette[Math.floor(rng() * wallPalette.length)];
    const rCol = roofPalette[Math.floor(rng() * roofPalette.length)];
    const sinR = Math.sin(rotY);
    const cosR = Math.cos(rotY);

    houseFootprints.push({ x, z, r: Math.max(w, d) * 0.68 + 1.5 });

    bodies.push({ x, y: baseY + h * 0.5, z, ry: rotY, sx: w, sy: h, sz: d, color: wCol });
    roofs.push({ x, y: baseY + h - 0.02, z, ry: rotY, sx: w, sy: roofH, sz: d, color: rCol });

    // Concrete house driveway connecting the front/side yard cleanly to the neighborhood street
    if (driveLen > 0.5) {
      const sideOff = w * 0.28;
      const fwdOff = d * 0.5 + driveLen * 0.5;
      driveways.push({
        x: x + sideOff * cosR + fwdOff * sinR,
        y: -0.152,
        z: z - sideOff * sinR + fwdOff * cosR,
        ry: rotY,
        sx: 2.3,
        sy: 0.04,
        sz: driveLen,
      });
    }

    const cx = w * 0.24;
    const cz = -d * 0.2;
    chimneys.push({
      x: x + cx * cosR + cz * sinR,
      y: baseY + h + roofH * 0.58,
      z: z - cx * sinR + cz * cosR,
      ry: rotY,
      sx: 0.65,
      sy: roofH * 0.95,
      sz: 0.65,
      color: 0x7c2d12,
    });

    const frontZ = d * 0.5 + 0.05;
    doors.push({
      x: x + frontZ * sinR,
      y: baseY + 0.96,
      z: z + frontZ * cosR,
      ry: rotY,
      sx: 0.96,
      sy: 1.88,
      sz: 0.12,
    });
    steps.push({
      x: x + (d * 0.5 + 0.42) * sinR,
      y: baseY + 0.16,
      z: z + (d * 0.5 + 0.42) * cosR,
      ry: rotY,
      sx: 1.5,
      sy: 0.32,
      sz: 0.8,
    });

    for (const wx of [-w * 0.29, w * 0.29]) {
      windows.push({
        x: x + wx * cosR + frontZ * sinR,
        y: baseY + h * 0.58,
        z: z - wx * sinR + frontZ * cosR,
        ry: rotY,
        sx: 1.12,
        sy: 1.0,
        sz: 0.12,
      });
    }
    for (const side of [-1, 1]) {
      const sxOff = side * (w * 0.5 + 0.05);
      windows.push({
        x: x + sxOff * cosR,
        y: baseY + h * 0.58,
        z: z - sxOff * sinR,
        ry: rotY + Math.PI / 2,
        sx: 1.2,
        sy: 1.0,
        sz: 0.12,
      });
    }
  };

  // Every near house faces the ACTUAL suburban street it fronts onto, with a driveway straight to the road!
  // Row facing South onto North Street (-rZ)
  for (let x = -halfW - 4; x <= halfW + 4; x += 10.6) {
    pushHouse(x, -(rZ + 8.6), 0, 4.4);
  }
  // Row facing North onto North Street (-rZ) between the lot fence and North Street
  for (let x = -halfW + 3; x <= halfW - 3; x += 10.6) {
    pushHouse(x, -(halfH + 9.4), Math.PI, 4.2);
  }
  // Rows fronting West Street (-rX) and East Street (+rX), facing the street!
  for (let z = -halfH + 2; z <= halfH - 2; z += 10.4) {
    pushHouse(-(halfW + 9.4), z, -Math.PI / 2, 4.2); // faces West toward -rX
    pushHouse( (halfW + 9.4), z,  Math.PI / 2, 4.2); // faces East toward +rX
    pushHouse(-(rX + 8.6),    z,  Math.PI / 2, 4.4); // across West St, faces East toward -rX
    pushHouse( (rX + 8.6),    z, -Math.PI / 2, 4.4); // across East St, faces West toward +rX
  }
  // Row across South Street (+rZ), facing North toward +rZ
  for (let x = -halfW - 4; x <= halfW + 4; x += 11.2) {
    pushHouse(x, rZ + 8.6, Math.PI, 4.4);
  }

  // Deep outer suburban neighborhood grid stretching to ±145m (strictly clear of all roads!)
  const farSubBodies = [];
  const farSubRoofs = [];
  const farSubTrees = [];
  const farSubPines = [];
  for (let gx = -142; gx <= 142; gx += 13.4) {
    for (let gz = -142; gz <= 142; gz += 13.4) {
      if (Math.abs(gx) < rX + 13 && Math.abs(gz) < rZ + 13) continue;
      if (subRoadXs.some((rx) => Math.abs(gx - rx) < 7.2)) continue;
      if (subRoadZs.some((rz) => Math.abs(gz - rz) < 7.2)) continue;
      const px = gx + (rng() - 0.5) * 1.8;
      const pz = gz + (rng() - 0.5) * 1.8;
      if (rng() < 0.34) {
        const sc = 0.95 + rng() * 0.55;
        if (rng() < 0.65) farSubTrees.push({ x: px, z: pz, scale: sc });
        else farSubPines.push({ x: px, z: pz, scale: sc });
        continue;
      }
      const w = 6.2 + rng() * 2.0;
      const d = 5.0 + rng() * 1.6;
      const h = 3.0 + rng() * 1.0;
      const roofH = 2.0 + rng() * 0.6;
      const rotY = (Math.floor(rng() * 4) * Math.PI) / 2;
      const wCol = wallPalette[Math.floor(rng() * wallPalette.length)];
      const rCol = roofPalette[Math.floor(rng() * roofPalette.length)];
      farSubBodies.push({ x: px, y: -0.18 + h * 0.5, z: pz, ry: rotY, sx: w, sy: h, sz: d, color: wCol });
      farSubRoofs.push({ x: px, y: -0.18 + h - 0.02, z: pz, ry: rotY, sx: w, sy: roofH, sz: d, color: rCol });
      if (rng() < 0.5) {
        const tx = px + (rng() > 0.5 ? 5.0 : -5.0);
        const tz = pz + (rng() - 0.5) * 3.5;
        if (isClearOfSubRoads(tx, tz, 5.2)) {
          farSubTrees.push({ x: tx, z: tz, scale: 0.85 + rng() * 0.45 });
        }
      }
    }
  }

  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), swMat, driveways, { receiveShadow: true });
  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, flatShading: true }),
    bodies,
    { castShadow: true, receiveShadow: true }
  );
  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, flatShading: true }),
    farSubBodies,
    { castShadow: false }
  );
  addInstancedBatch(
    group,
    createHipRoofGeo(0.08, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, flatShading: true }),
    roofs,
    { castShadow: true, receiveShadow: true }
  );
  addInstancedBatch(
    group,
    createHipRoofGeo(0.08, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, flatShading: true }),
    farSubRoofs,
    { castShadow: false }
  );
  addInstancedOakTrees(group, farSubTrees, rng, false);
  addInstancedPineTrees(group, farSubPines, rng, false);
  addHorizonHillRing(group, {
    innerR: 132,
    outerR: 195,
    count: 48,
    colors: [0x5d9458, 0x4f844e, 0x6ca064, 0x467647],
    minH: 14,
    maxH: 32,
    minRad: 24,
    maxRad: 44,
    rng,
  });
  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, flatShading: true }),
    chimneys,
    { castShadow: true }
  );
  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.75, flatShading: true }),
    doors
  );
  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85, flatShading: true }),
    steps
  );
  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({
      color: isNight ? 0xfef08a : 0x7dd3fc,
      emissive: isNight ? 0xfde047 : 0x000000,
      emissiveIntensity: isNight ? 0.85 : 0,
      roughness: 0.25,
    }),
    windows
  );

  // Clean white picket fence framing the North, West, East, and South sides (with wide open South driveway!)
  const fencePosts = [];
  const fenceRails = [];
  const addFence = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 1.0) return;
    const rotY = Math.atan2(-(z2 - z1), x2 - x1);
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    fenceRails.push(
      { x: mx, y: 0.54, z: mz, ry: rotY, sx: len, sy: 0.09, sz: 0.07 },
      { x: mx, y: 0.18, z: mz, ry: rotY, sx: len, sy: 0.09, sz: 0.07 }
    );
    const n = Math.max(3, Math.floor(len / 0.85));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      fencePosts.push({ x: x1 + (x2 - x1) * t, y: 0.3, z: z1 + (z2 - z1) * t, ry: rotY, sx: 0.11, sy: 0.94, sz: 0.09 });
    }
  };
  const fenceGap = entHalf + 1.2;
  addFence(-(halfW + 3.8), -(halfH + 3.8), halfW + 3.8, -(halfH + 3.8));
  addFence(halfW + 3.8, -(halfH + 3.8), halfW + 3.8, halfH + 3.8);
  if (ent.side === 'west') {
    addFence(-(halfW + 3.8), halfH + 3.8, halfW + 3.8, halfH + 3.8);
    addFence(-(halfW + 3.8), -(halfH + 3.8), -(halfW + 3.8), ent.z - fenceGap);
    addFence(-(halfW + 3.8), ent.z + fenceGap, -(halfW + 3.8), halfH + 3.8);
  } else {
    addFence(-(halfW + 3.8), -(halfH + 3.8), -(halfW + 3.8), halfH + 3.8);
    addFence(-(halfW + 3.8), halfH + 3.8, ent.x - fenceGap, halfH + 3.8);
    addFence(ent.x + fenceGap, halfH + 3.8, halfW + 3.8, halfH + 3.8);
  }

  const fenceMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.75, flatShading: true });
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), fenceMat, fencePosts);
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), fenceMat, fenceRails);

  // Neighborhood oak trees (checked against roads, driveways & houses!)
  const treeSpots = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2 + (rng() - 0.5) * 0.08;
    const ring = i % 3;
    const rx = halfW + 5.6 + ring * 8.2 + rng() * 2.4;
    const rz = halfH + 5.6 + ring * 7.8 + rng() * 2.4;
    const px = Math.cos(a) * rx;
    const pz = Math.sin(a) * rz;
    if (!isClearOfSubRoads(px, pz, 5.6)) continue;
    if (houseFootprints.some((hf) => Math.hypot(px - hf.x, pz - hf.z) < hf.r)) continue;
    treeSpots.push({ x: px, z: pz, scale: 0.85 + rng() * 0.42 });
  }
  addInstancedOakTrees(group, treeSpots, rng);

  // Ornamental shrubs flanking the fence (leaving the lot driveway completely open!)
  const bushSpots = [];
  for (let x = -halfW - 3; x <= halfW + 3; x += 3.4) {
    if (!(ent.side === 'south' && Math.abs(x - ent.x) < entHalf + 1.8)) {
      bushSpots.push({ x, z: halfH + 4.8 + (rng() - 0.5) * 0.4, scale: 0.55 + rng() * 0.22 });
    }
    bushSpots.push({ x, z: -(halfH + 4.8 + rng() * 0.4), scale: 0.52 + rng() * 0.22 });
  }
  for (let z = -halfH; z <= halfH; z += 3.8) {
    if (!(ent.side === 'west' && Math.abs(z - ent.z) < entHalf + 1.8)) {
      bushSpots.push({ x: -(halfW + 4.8), z, scale: 0.55 + rng() * 0.22 });
    }
    bushSpots.push({ x:  (halfW + 4.8), z, scale: 0.55 + rng() * 0.22 });
  }
  addInstancedBushes(group, bushSpots, rng);
}

// ============================================================================
// BIOME 3: DENSE RURAL / COUNTRYSIDE (True Gable Barn, Silos, Forest, Bales)
// ============================================================================
function buildRuralScenery(group, { width, height, rng, entrance }) {
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const ent = entrance || { side: 'south', x: 0, z: halfH, gateW: 6.0 };
  const entHalf = ent.gateW * 0.5;

  const hillMat1 = new THREE.MeshStandardMaterial({ color: 0x739f4e, roughness: 0.94, flatShading: true });
  const hillMat2 = new THREE.MeshStandardMaterial({ color: 0x628c43, roughness: 0.94, flatShading: true });
  const hills = [
    { x: -halfW - 26, z: -halfH - 22, r: 19, sy: 0.36 },
    { x: -6, z: -halfH - 30, r: 24, sy: 0.34 },
    { x: halfW + 24, z: -halfH - 22, r: 20, sy: 0.38 },
    { x: -halfW - 44, z: -2, r: 18, sy: 0.3 },
    { x: halfW + 34, z: -2, r: 19, sy: 0.32 },
    { x: -halfW - 26, z: halfH + 38, r: 15, sy: 0.22 },
    { x: halfW + 26, z: halfH + 38, r: 15, sy: 0.22 },
  ];
  hills.forEach((hl, i) => {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(hl.r, 1), i % 2 === 0 ? hillMat1 : hillMat2);
    mesh.position.set(hl.x, -hl.r * hl.sy * 0.36, hl.z);
    mesh.scale.set(1.35, hl.sy, 1.05);
    mesh.receiveShadow = true;
    group.add(mesh);
  });

  // Hero Red Barn with proper pitched gable end walls & overhanging A-frame roof + Twin Silos
  const barnX = -halfW * 0.45;
  const barnZ = -(halfH + 11.8);
  const barnGroup = new THREE.Group();
  barnGroup.position.set(barnX, -0.18, barnZ);
  barnGroup.rotation.y = 0.14;
  const redBarnMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.82, flatShading: true });
  const barnRoofMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.85, flatShading: true });
  const whiteTrimMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72, flatShading: true });
  const siloMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.38, metalness: 0.6, flatShading: true });

  const barnW = 8.4;
  const barnH = 4.5;
  const barnL = 10.6;
  const gableH = 3.2;

  const barnBody = new THREE.Mesh(new THREE.BoxGeometry(barnW, barnH, barnL), redBarnMat);
  barnBody.position.y = barnH * 0.5;
  barnBody.castShadow = true;
  barnBody.receiveShadow = true;
  barnGroup.add(barnBody);

  // Matching red triangular gable walls sitting seamlessly on top of barnBody
  const barnGable = new THREE.Mesh(createGablePrismGeo(0.5, 0.5), redBarnMat);
  barnGable.scale.set(barnW, gableH, barnL);
  barnGable.position.y = barnH;
  barnGable.castShadow = true;
  barnGroup.add(barnGable);

  // Overhanging dark pitched roof shell
  const barnRoof = new THREE.Mesh(createGableRoofCapGeo(0.56, 0.54, 0.09), barnRoofMat);
  barnRoof.scale.set(barnW, gableH, barnL);
  barnRoof.position.y = barnH - 0.12;
  barnRoof.castShadow = true;
  barnGroup.add(barnRoof);

  // White barn door frame + X-brace crossbars + hayloft window on front (+Z) gable
  const frontZ = barnL * 0.5 + 0.05;
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.1, 0.12), whiteTrimMat);
  doorFrame.position.set(0, 1.55, frontZ);
  const doorInner = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.65, 0.16), redBarnMat);
  doorInner.position.set(0, 1.55, frontZ + 0.02);
  const xBar1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 0.2), whiteTrimMat);
  xBar1.position.set(0, 1.55, frontZ + 0.04);
  xBar1.rotation.z = 0.72;
  const xBar2 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 0.2), whiteTrimMat);
  xBar2.position.set(0, 1.55, frontZ + 0.04);
  xBar2.rotation.z = -0.72;
  const loftWin = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.14), whiteTrimMat);
  loftWin.position.set(0, barnH + 1.15, frontZ);
  barnGroup.add(doorFrame, doorInner, xBar1, xBar2, loftWin);

  for (const sx of [6.8, 10.6]) {
    const sh = sx > 8 ? 7.2 : 9.0;
    const sr = sx > 8 ? 1.65 : 2.05;
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(sr, sr, sh, 12), siloMat);
    silo.position.set(sx, sh * 0.5, -1.0);
    silo.castShadow = true;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(sr, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), siloMat);
    dome.position.set(sx, sh, -1.0);
    barnGroup.add(silo, dome);
  }
  group.add(barnGroup);

  // Secondary rustic timber shed on East side with proper gable roof
  const shed = new THREE.Group();
  shed.position.set(halfW + 10.5, -0.18, -halfH * 0.35);
  shed.rotation.y = -Math.PI / 2;
  const shedWallMat = new THREE.MeshStandardMaterial({ color: 0x926543, roughness: 0.9, flatShading: true });
  const shedBody = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.0, 7.0), shedWallMat);
  shedBody.position.y = 1.5;
  shedBody.castShadow = true;
  const shedGable = new THREE.Mesh(createGablePrismGeo(0.5, 0.5), shedWallMat);
  shedGable.scale.set(5.2, 2.0, 7.0);
  shedGable.position.y = 3.0;
  const shedRoof = new THREE.Mesh(createGableRoofCapGeo(0.58, 0.55, 0.09), barnRoofMat);
  shedRoof.scale.set(5.2, 2.0, 7.0);
  shedRoof.position.y = 2.92;
  shedRoof.castShadow = true;
  shed.add(shedBody, shedGable, shedRoof);
  group.add(shed);

  // Rustic country gravel road & farm driveway connecting the actual lot gate cleanly to the countryside!
  const countryRoadZ = halfH + 14.5;
  const dirtRoadMat = new THREE.MeshStandardMaterial({ color: 0xbba57d, roughness: 0.94 });
  const countryRoad = new THREE.Mesh(new THREE.PlaneGeometry(360, 6.2), dirtRoadMat);
  countryRoad.rotation.x = -Math.PI / 2;
  countryRoad.position.set(0, -0.155, countryRoadZ);
  countryRoad.receiveShadow = true;
  group.add(countryRoad);

  const westLaneX = -(halfW + 10.5);
  if (ent.side === 'west') {
    // Gravel connector running out of the West farm gate and curving South to meet the Country Road
    const spurLen = Math.abs(westLaneX) - (halfW + 1.8) + 3.0;
    const westSpur = new THREE.Mesh(new THREE.PlaneGeometry(spurLen, ent.gateW + 0.4), dirtRoadMat);
    westSpur.rotation.x = -Math.PI / 2;
    westSpur.position.set(-(halfW + 1.8 + (spurLen - 3.0) * 0.5), -0.152, ent.z);
    westSpur.receiveShadow = true;
    group.add(westSpur);

    const dropLen = countryRoadZ - ent.z + ent.gateW * 0.5;
    const westDrop = new THREE.Mesh(new THREE.PlaneGeometry(6.4, dropLen), dirtRoadMat);
    westDrop.rotation.x = -Math.PI / 2;
    westDrop.position.set(westLaneX, -0.152, ent.z - ent.gateW * 0.5 + dropLen * 0.5);
    westDrop.receiveShadow = true;
    group.add(westDrop);
  } else {
    const driveLen = countryRoadZ - (halfH + 1.8);
    const farmDrive = new THREE.Mesh(new THREE.PlaneGeometry(ent.gateW + 0.4, driveLen + 1.2), dirtRoadMat);
    farmDrive.rotation.x = -Math.PI / 2;
    farmDrive.position.set(ent.x, -0.152, halfH + 1.8 + driveLen * 0.5);
    farmDrive.receiveShadow = true;
    group.add(farmDrive);
  }

  const isClearOfRuralRoad = (x, z, pad = 4.6) => {
    if (Math.abs(z - countryRoadZ) < 3.1 + pad) return false;
    if (ent.side === 'west') {
      if (x < -halfW && x > westLaneX - 4.0 && Math.abs(z - ent.z) < entHalf + pad) return false;
      if (z > ent.z - entHalf && z < countryRoadZ + 2 && Math.abs(x - westLaneX) < 3.4 + pad) return false;
    } else {
      if (z > halfH && z < countryRoadZ + 2 && Math.abs(x - ent.x) < entHalf + pad) return false;
    }
    return true;
  };

  // Wooden split-rail farm fence around perimeter with a wide open farm gate at the actual lot entrance!
  const fencePosts = [];
  const fenceRails = [];
  const addRailFence = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 1.2) return;
    const rotY = Math.atan2(-(z2 - z1), x2 - x1);
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    fenceRails.push(
      { x: mx, y: 0.28, z: mz, ry: rotY, sx: len, sy: 0.11, sz: 0.09 },
      { x: mx, y: 0.68, z: mz, ry: rotY, sx: len, sy: 0.11, sz: 0.09 }
    );
    const n = Math.max(4, Math.floor(len / 2.4));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      fencePosts.push({ x: x1 + (x2 - x1) * t, y: 0.38, z: z1 + (z2 - z1) * t, ry: rotY, sx: 0.16, sy: 1.12, sz: 0.16 });
    }
  };
  const gateGap = entHalf + 1.4;
  addRailFence(-(halfW + 4.2), -(halfH + 4.2), halfW + 4.2, -(halfH + 4.2));
  addRailFence(halfW + 4.2, -(halfH + 4.2), halfW + 4.2, halfH + 4.2);
  if (ent.side === 'west') {
    addRailFence(-(halfW + 4.2), halfH + 4.2, halfW + 4.2, halfH + 4.2);
    addRailFence(-(halfW + 4.2), -(halfH + 4.2), -(halfW + 4.2), ent.z - gateGap);
    addRailFence(-(halfW + 4.2), ent.z + gateGap, -(halfW + 4.2), halfH + 4.2);
    fencePosts.push(
      { x: -(halfW + 4.2), y: 0.58, z: ent.z - gateGap, ry: 0, sx: 0.32, sy: 1.55, sz: 0.32 },
      { x: -(halfW + 4.2), y: 0.58, z: ent.z + gateGap, ry: 0, sx: 0.32, sy: 1.55, sz: 0.32 }
    );
  } else {
    addRailFence(-(halfW + 4.2), -(halfH + 4.2), -(halfW + 4.2), halfH + 4.2);
    addRailFence(-(halfW + 4.2), halfH + 4.2, ent.x - gateGap, halfH + 4.2);
    addRailFence(ent.x + gateGap, halfH + 4.2, halfW + 4.2, halfH + 4.2);
    fencePosts.push(
      { x: ent.x - gateGap, y: 0.58, z: halfH + 4.2, ry: 0, sx: 0.32, sy: 1.55, sz: 0.32 },
      { x: ent.x + gateGap, y: 0.58, z: halfH + 4.2, ry: 0, sx: 0.32, sy: 1.55, sz: 0.32 }
    );
  }

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x855e42, roughness: 0.92, flatShading: true });
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), woodMat, fencePosts);
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), woodMat, fenceRails);

  // Horizontal cylinder hay bales rotated naturally in XZ (strictly clear of road & driveway)
  const baleGeo = new THREE.CylinderGeometry(0.84, 0.84, 1.52, 10);
  baleGeo.rotateZ(Math.PI / 2);
  const baleClusters = [
    [halfW * 0.45, -(halfH + 7.4)],
    [halfW + 7.6, 5.2],
    [-(halfW + 8.0), -2.0],
    [-(halfW + 7.8), 7.5],
    [halfW * 0.48, halfH + 7.6],
  ];
  const bales = [];
  for (const [cx, cz] of baleClusters) {
    if (!isClearOfRuralRoad(cx, cz, 2.5)) continue;
    bales.push(
      { x: cx, y: 0.66, z: cz, ry: rng() * Math.PI },
      { x: cx + 1.9, y: 0.66, z: cz + 0.4, ry: rng() * Math.PI },
      { x: cx + 0.9, y: 0.66, z: cz - 1.7, ry: rng() * Math.PI },
      { x: cx + 0.95, y: 2.02, z: cz - 0.5, ry: rng() * Math.PI }
    );
  }
  addInstancedBatch(
    group,
    baleGeo,
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.94, flatShading: true }),
    bales,
    { castShadow: true }
  );

  // Dense multi-ring countryside forest (clear of barn, shed & country road!)
  const pines = [];
  const oaks = [];
  const farPines = [];
  const farOaks = [];
  const bushes = [];
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2 + (rng() - 0.5) * 0.08;
    const layer = i % 4;
    const rx = halfW + 6.4 + layer * 5.2 + rng() * 3.0;
    const rz = halfH + 6.4 + layer * 4.8 + rng() * 3.0;
    const px = Math.cos(a) * rx;
    const pz = Math.sin(a) * rz;
    if (!isClearOfRuralRoad(px, pz, 2.8)) continue;
    if (Math.hypot(px - barnX, pz - barnZ) < 13.0) continue;
    if (Math.hypot(px - (halfW + 10.5), pz - -halfH * 0.35) < 7.5) continue;
    const sc = 0.95 + rng() * 0.55;
    if (i % 3 !== 0) pines.push({ x: px, z: pz, scale: sc });
    else oaks.push({ x: px, z: pz, scale: sc });
  }
  // Vast patchwork of golden crop fields & pastures stretching to the horizon
  const fieldCols = [0xc2a84f, 0x89ab52, 0x6f9948, 0xb59148, 0x7ba44c];
  const fields = [];
  for (let fx = -145; fx <= 145; fx += 28) {
    for (let fz = -145; fz <= 145; fz += 28) {
      if (Math.abs(fx) < halfW + 18 && Math.abs(fz) < halfH + 18) continue;
      if (Math.abs(fz - countryRoadZ) < 16) continue;
      fields.push({
        x: fx + (rng() - 0.5) * 4,
        y: -0.165,
        z: fz + (rng() - 0.5) * 4,
        rx: -Math.PI / 2,
        sx: 23 + rng() * 6,
        sy: 23 + rng() * 6,
        sz: 1,
        color: fieldCols[Math.floor(rng() * fieldCols.length)],
      });
    }
  }
  addInstancedBatch(
    group,
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }),
    fields
  );
  // Outer forest belts & tree lines across the countryside (clear of country road!)
  for (let i = 0; i < 320; i++) {
    const a = (i / 320) * Math.PI * 2 + (rng() - 0.5) * 0.14;
    const ring = i % 6;
    const distX = halfW + 30 + ring * 21 + rng() * 14;
    const distZ = halfH + 30 + ring * 20 + rng() * 14;
    const px = Math.cos(a) * distX;
    const pz = Math.sin(a) * distZ;
    if (Math.abs(pz - countryRoadZ) < 6.0) continue;
    const sc = 1.15 + rng() * 0.85;
    if (i % 3 !== 0) farPines.push({ x: px, z: pz, scale: sc });
    else farOaks.push({ x: px, z: pz, scale: sc });
  }
  // Distant countryside cottages & farmsteads dotting the hills (clear of country road!)
  const farFarmBodies = [];
  const farFarmRoofs = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + 0.12;
    const dist = 62 + rng() * 72;
    const px = Math.cos(a) * dist;
    const pz = Math.sin(a) * dist;
    if (Math.abs(pz - countryRoadZ) < 10.5) continue;
    const isRedBarn = i % 2 === 0;
    const fw = isRedBarn ? 8.2 : 6.4;
    const fd = isRedBarn ? 10.5 : 5.4;
    const fh = isRedBarn ? 4.4 : 3.2;
    const ry = rng() * Math.PI * 2;
    farFarmBodies.push({ x: px, y: -0.18 + fh * 0.5, z: pz, ry, sx: fw, sy: fh, sz: fd, color: isRedBarn ? 0xb91c1c : 0xe9e2d0 });
    farFarmRoofs.push({ x: px, y: -0.18 + fh - 0.02, z: pz, ry, sx: fw, sy: isRedBarn ? 3.0 : 2.1, sz: fd, color: isRedBarn ? 0x3f3f46 : 0x7c2d12 });
  }
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, flatShading: true }), farFarmBodies);
  addInstancedBatch(group, createHipRoofGeo(0.08, 0.24), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, flatShading: true }), farFarmRoofs);

  // Mid & far rolling green hill and mountain rings wrapping 360° around the countryside
  addHorizonHillRing(group, {
    innerR: 72,
    outerR: 122,
    count: 34,
    colors: [0x719e4d, 0x618d43, 0x7ca654],
    minH: 10,
    maxH: 22,
    minRad: 18,
    maxRad: 32,
    rng,
  });
  addHorizonHillRing(group, {
    innerR: 126,
    outerR: 198,
    count: 52,
    colors: [0x517e45, 0x456e3e, 0x5d8b4d, 0x3c623a],
    minH: 22,
    maxH: 48,
    minRad: 28,
    maxRad: 52,
    rng,
  });

  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2;
    const bx = Math.cos(a) * (halfW + 5.2 + rng() * 4.5);
    const bz = Math.sin(a) * (halfH + 5.2 + rng() * 4.5);
    if (!isClearOfRuralRoad(bx, bz, 2.2)) continue;
    bushes.push({ x: bx, z: bz, scale: 0.55 + rng() * 0.35 });
  }
  addInstancedPineTrees(group, pines, rng, true);
  addInstancedOakTrees(group, oaks, rng, true);
  addInstancedPineTrees(group, farPines, rng, false);
  addInstancedOakTrees(group, farOaks, rng, false);
  addInstancedBushes(group, bushes, rng);
}

// ============================================================================
// BIOME 4: DENSE INDUSTRIAL / FREIGHT YARD
// ============================================================================
function buildIndustrialScenery(group, { width, height, rng, entrance }) {
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const ent = entrance || { side: 'south', x: 0, z: halfH, gateW: 8.4 };
  const entHalf = ent.gateW * 0.5;

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.78, flatShading: true });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72, metalness: 0.3, flatShading: true });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.35, flatShading: true });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55, flatShading: true });

  const buildWarehouse = (x, z, w, d, h) => {
    const wh = new THREE.Group();
    wh.position.set(x, -0.18, z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.55, d + 0.16), trimMat);
    stripe.position.y = h - 0.7;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.45, d + 0.6), roofMat);
    roof.position.y = h + 0.2;
    wh.add(body, stripe, roof);

    const doorCount = Math.max(2, Math.floor(w / 6.2));
    for (let i = 0; i < doorCount; i++) {
      const dx = -w * 0.36 + (w * 0.72 * i) / Math.max(1, doorCount - 1);
      const dr = new THREE.Mesh(new THREE.BoxGeometry(3.1, 3.6, 0.16), doorMat);
      dr.position.set(dx, 1.8, d * 0.5 + 0.06);
      wh.add(dr);
    }
    group.add(wh);
  };

  buildWarehouse(0, -(halfH + 10.6), Math.min(width + 8, 48), 10.0, 6.8);
  buildWarehouse(-(halfW + 18.5), -(halfH + 8.5), 16.0, 9.0, 5.6);
  buildWarehouse(halfW + 18.5, -(halfH + 8.5), 16.0, 9.0, 5.6);

  const containerCols = [0xdc2626, 0x2563eb, 0xea580c, 0x0d9488, 0xd97706, 0x4f46e5, 0x059669];
  const containers = [];
  for (let col = 0; col < 3; col++) {
    for (let z = -halfH - 2; z <= halfH + 8; z += 8.6) {
      for (const sign of [-1, 1]) {
        const x = sign * (halfW + 6.8 + col * 3.4);
        const maxLevels = z > halfH * 0.5 ? 1 : col === 0 ? 2 : 3;
        const levels = 1 + Math.floor(rng() * maxLevels);
        for (let lv = 0; lv < levels; lv++) {
          containers.push({
            x,
            y: -0.18 + 1.3 + lv * 2.62,
            z,
            sx: 2.5,
            sy: 2.6,
            sz: 7.6,
            color: containerCols[Math.floor(rng() * containerCols.length)],
          });
        }
      }
    }
  }
  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.28, flatShading: true }),
    containers,
    { castShadow: true, receiveShadow: true }
  );

  // Twin yellow container gantry cranes straddling the West & East container yards (NOT sitting in a road!)
  const craneMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5, metalness: 0.4, flatShading: true });
  for (const sign of [-1, 1]) {
    const cg = new THREE.Group();
    cg.position.set(sign * (halfW + 10.2), -0.18, -halfH * 0.15);
    cg.rotation.y = Math.PI / 2;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 14.5, 0.9), craneMat);
    legL.position.set(-4.8, 7.25, 0);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.9, 14.5, 0.9), craneMat);
    legR.position.set(4.8, 7.25, 0);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(16.0, 1.1, 1.1), craneMat);
    boom.position.set(0, 14.2, 0);
    cg.add(legL, legR, boom);
    group.add(cg);
  }

  // Yellow safety bollards with a clear open truck gate entrance aligned to the lot entrance
  const bollards = [];
  for (let x = -halfW - 1; x <= halfW + 1; x += 3.6) {
    if (!(ent.side === 'south' && Math.abs(x - ent.x) < entHalf + 1.4)) {
      bollards.push({ x, y: 0.36, z: halfH + 1.8 });
    }
    bollards.push({ x, y: 0.36, z: -(halfH + 1.8) });
  }
  addInstancedBatch(
    group,
    new THREE.CylinderGeometry(0.14, 0.16, 0.95, 6),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45, flatShading: true }),
    bollards,
    { castShadow: true }
  );

  // Endless freight roads with strict road-corridor clearance for ALL warehouses, containers, tanks & trees!
  const indRoadMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.9 });
  const indRoadW = 7.4;
  const indRoadZs = [-(halfH + 24), halfH + 24, -(halfH + 62), halfH + 62, -(halfH + 100), halfH + 100, -(halfH + 138), halfH + 138];
  const indRoadXs = [-(halfW + 28), halfW + 28, -(halfW + 68), halfW + 68, -(halfW + 108), halfW + 108, -(halfW + 148), halfW + 148];
  const indRoads = [];
  for (const rz of indRoadZs) indRoads.push({ x: 0, y: -0.16, z: rz, rx: -Math.PI / 2, sx: 380, sy: indRoadW, sz: 1 });
  for (const rx of indRoadXs) indRoads.push({ x: rx, y: -0.16, z: 0, rx: -Math.PI / 2, sx: indRoadW, sy: 380, sz: 1 });
  // Paved freight gate access road connecting the actual yard gate to the adjacent Logistics Road
  if (ent.side === 'west') {
    const gateDriveLen = (halfW + 28) - (halfW + 1.8);
    indRoads.push({
      x: -(halfW + 1.8 + gateDriveLen * 0.5),
      y: -0.155,
      z: ent.z,
      rx: -Math.PI / 2,
      sx: gateDriveLen + 1.0,
      sy: ent.gateW + 0.8,
      sz: 1,
    });
  } else {
    const gateDriveLen = (halfH + 24) - (halfH + 1.8);
    indRoads.push({
      x: ent.x,
      y: -0.155,
      z: halfH + 1.8 + gateDriveLen * 0.5,
      rx: -Math.PI / 2,
      sx: ent.gateW + 0.8,
      sy: gateDriveLen + 1.0,
      sz: 1,
    });
  }
  addInstancedBatch(group, new THREE.PlaneGeometry(1, 1), indRoadMat, indRoads, { receiveShadow: true });

  // Clean yellow dashed centerlines on the inner logistics avenues (broken at intersections!)
  const indDashes = [];
  for (let x = -140; x <= 140; x += 5.4) {
    if (indRoadXs.some((rx) => Math.abs(x - rx) < indRoadW * 0.5 + 3.0)) continue;
    indDashes.push({ x, y: -0.148, z: -(halfH + 24), rx: -Math.PI / 2, sx: 2.3, sy: 0.16, sz: 1 });
    if (!(ent.side === 'south' && Math.abs(x - ent.x) < entHalf + 2.5)) {
      indDashes.push({ x, y: -0.148, z: (halfH + 24), rx: -Math.PI / 2, sx: 2.3, sy: 0.16, sz: 1 });
    }
  }
  for (let z = -140; z <= 140; z += 5.4) {
    if (indRoadZs.some((rz) => Math.abs(z - rz) < indRoadW * 0.5 + 3.0)) continue;
    if (!(ent.side === 'west' && Math.abs(z - ent.z) < entHalf + 2.5)) {
      indDashes.push({ x: -(halfW + 28), y: -0.148, z, rx: -Math.PI / 2, sx: 0.16, sy: 2.3, sz: 1 });
    }
    indDashes.push({ x: (halfW + 28), y: -0.148, z, rx: -Math.PI / 2, sx: 0.16, sy: 2.3, sz: 1 });
  }
  addInstancedBatch(group, new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xfacc15 }), indDashes);

  const isClearOfIndRoads = (x, z, padX = 10, padZ = 10) => {
    if (indRoadXs.some((rx) => Math.abs(x - rx) < indRoadW * 0.5 + padX)) return false;
    if (indRoadZs.some((rz) => Math.abs(z - rz) < indRoadW * 0.5 + padZ)) return false;
    if (ent.side === 'west') {
      if (x < -halfW && x > -(halfW + 30) && Math.abs(z - ent.z) < entHalf + 0.6 + padZ) return false;
    } else {
      if (z > halfH && z < halfH + 26 && Math.abs(x - ent.x) < entHalf + 0.6 + padX) return false;
    }
    return true;
  };

  // Perimeter trees placed strictly outside road corridors & truck gates!
  const trees = [];
  for (let i = 0; i < 32; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const tx = side * (halfW + 19.5 + rng() * 3.2);
    const tz = -halfH - 2 + (i / 32) * (height + 16);
    if (!isClearOfIndRoads(tx, tz, 2.5, 2.5)) continue;
    trees.push({ x: tx, z: tz, scale: 0.9 + rng() * 0.4 });
  }
  addInstancedOakTrees(group, trees, rng, true);

  const farWhBodies = [];
  const farWhStripes = [];
  const farWhRoofs = [];
  const farContainers = [];
  const farTanks = [];
  const farIndTrees = [];
  const whTints = [0xcbd5e1, 0xb8c4d1, 0xd4dce6, 0xa8b4c2];

  for (let gx = -160; gx <= 160; gx += 26) {
    for (let gz = -160; gz <= 160; gz += 26) {
      if (Math.abs(gx) < halfW + 32 && Math.abs(gz) < halfH + 28) continue;
      const px = gx + (rng() - 0.5) * 3.0;
      const pz = gz + (rng() - 0.5) * 3.0;
      const roll = rng();
      if (roll < 0.46) {
        const bw = 12 + rng() * 7;
        const bd = 10 + rng() * 6;
        if (!isClearOfIndRoads(px, pz, bw * 0.5 + 2.2, bd * 0.5 + 2.2)) continue;
        const bh = 5.4 + rng() * 4.4;
        const col = whTints[Math.floor(rng() * whTints.length)];
        farWhBodies.push({ x: px, y: -0.18 + bh * 0.5, z: pz, sx: bw, sy: bh, sz: bd, color: col });
        farWhStripes.push({ x: px, y: -0.18 + bh - 0.7, z: pz, sx: bw + 0.2, sy: 0.55, sz: bd + 0.2 });
        farWhRoofs.push({ x: px, y: -0.18 + bh + 0.2, z: pz, sx: bw + 0.6, sy: 0.45, sz: bd + 0.6 });
      } else if (roll < 0.76) {
        if (!isClearOfIndRoads(px, pz, 6.2, 5.5)) continue;
        for (let r = -1; r <= 1; r++) {
          const stackH = 1 + Math.floor(rng() * 3);
          for (let lv = 0; lv < stackH; lv++) {
            farContainers.push({
              x: px + r * 3.1,
              y: -0.18 + 1.3 + lv * 2.62,
              z: pz,
              sx: 2.5,
              sy: 2.6,
              sz: 7.6,
              color: containerCols[Math.floor(rng() * containerCols.length)],
            });
          }
        }
      } else if (roll < 0.90) {
        if (!isClearOfIndRoads(px, pz, 7.5, 5.0)) continue;
        for (const dx of [-3.4, 3.4]) {
          const th = 5.5 + rng() * 5.0;
          const tr = 2.4 + rng() * 1.2;
          farTanks.push({ x: px + dx, y: -0.18 + th * 0.5, z: pz, sx: tr, sy: th, sz: tr, color: 0xdbe2ea });
        }
      } else {
        if (!isClearOfIndRoads(px, pz, 3.0, 3.0)) continue;
        farIndTrees.push({ x: px, z: pz, scale: 1.1 + rng() * 0.6 });
      }
    }
  }
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, flatShading: true }), farWhBodies);
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), trimMat, farWhStripes);
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), roofMat, farWhRoofs);
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.64, metalness: 0.25, flatShading: true }), farContainers);
  addInstancedBatch(group, new THREE.CylinderGeometry(1, 1, 1, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.45, flatShading: true }), farTanks);
  addInstancedOakTrees(group, farIndTrees, rng, false);
  addHorizonHillRing(group, {
    innerR: 145,
    outerR: 205,
    count: 42,
    colors: [0x64748b, 0x526173, 0x5d7267],
    minH: 14,
    maxH: 30,
    minRad: 26,
    maxRad: 48,
    rng,
  });
}

// ============================================================================
// BIOME 5: DENSE COASTAL / HARBOR PIER (True Sailboats, Pyramid Cabanas, Palms)
// ============================================================================
function buildCoastalScenery(group, { width, height, rng, entrance }) {
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const ent = entrance || { side: 'south', x: 0, z: halfH, gateW: 6.0 };
  const entHalf = ent.gateW * 0.5;

  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x1ea8cc,
    roughness: 0.22,
    metalness: 0.25,
    flatShading: true,
  });
  const foamMat = new THREE.MeshBasicMaterial({ color: 0xe0f7ff, transparent: true, opacity: 0.85 });

  // Endless ocean plane stretching well beyond the fog horizon (1400 x 700)
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1400, 700), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.12, -(halfH + 353.5));
  group.add(water);

  const foam = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1.6), foamMat);
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(0, -0.1, -(halfH + 3.8));
  group.add(foam);

  const pilingMat = new THREE.MeshStandardMaterial({ color: 0x78563a, roughness: 0.92, flatShading: true });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xb68d5c, roughness: 0.88, flatShading: true });
  const pierX = -halfW * 0.32;
  // Wooden pier joins seamlessly flush to the north boardwalk apron (z = -(halfH + 2.2))
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.26, 17.5), deckMat);
  pierDeck.position.set(pierX, 0.06, -(halfH + 10.95));
  pierDeck.castShadow = true;
  pierDeck.receiveShadow = true;
  group.add(pierDeck);

  const pilings = [];
  for (let x = -halfW - 14; x <= halfW + 14; x += 3.2) {
    // Keep the pier entrance cleanly open so pedestrians walk straight from the boardwalk onto the pier!
    if (Math.abs(x - pierX) < 3.0) continue;
    pilings.push({ x, y: 0.42, z: -(halfH + 3.1) });
  }
  for (let z = -(halfH + 4.0); z >= -(halfH + 19.4); z -= 3.2) {
    pilings.push({ x: pierX - 2.35, y: 0.32, z }, { x: pierX + 2.35, y: 0.32, z });
  }
  addInstancedBatch(group, new THREE.CylinderGeometry(0.2, 0.22, 1.25, 6), pilingMat, pilings, { castShadow: true });

  // Hero Red & White Striped Lighthouse
  const lh = new THREE.Group();
  lh.position.set(halfW + 11.5, -0.18, -(halfH + 12.5));
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x7b848c, roughness: 0.92, flatShading: true });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.65, flatShading: true });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65, flatShading: true });
  const glowMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 1.5 });

  const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(4.6, 0), rockMat);
  rock.scale.set(1.35, 0.5, 1.25);
  rock.position.y = 0.6;
  lh.add(rock);

  for (const b of [
    { y: 2.3, r1: 1.45, r2: 1.65, h: 2.4, mat: whiteMat },
    { y: 4.7, r1: 1.25, r2: 1.45, h: 2.4, mat: redMat },
    { y: 7.1, r1: 1.05, r2: 1.25, h: 2.4, mat: whiteMat },
    { y: 9.2, r1: 0.92, r2: 1.05, h: 1.8, mat: redMat },
  ]) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(b.r1, b.r2, b.h, 10), b.mat);
    seg.position.y = b.y;
    seg.castShadow = true;
    lh.add(seg);
  }
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 1.1, 10), glowMat);
  lantern.position.y = 10.65;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.25, 10), redMat);
  cap.position.y = 11.8;
  lh.add(lantern, cap);
  group.add(lh);

  // Properly modeled Sailboats (tapered hull + vertical wooden mast + crisp triangular sail!)
  const boatHulls = [];
  const boatMasts = [];
  const boatSails = [];
  const hullCols = [0xf8fafc, 0xef4444, 0x2563eb, 0xf59e0b];
  for (let i = 0; i < 24; i++) {
    const bx = -140 + (i / 23) * 280 + (rng() - 0.5) * 6.0;
    const bz = -(halfH + 14.0 + rng() * 115.0);
    if (Math.hypot(bx - (halfW + 11.5), bz - -(halfH + 12.5)) < 8.5) continue;
    // Keep sailboats cleanly clear of the wooden pier!
    if (Math.abs(bx - pierX) < 5.8 && bz > -(halfH + 24.0)) continue;
    const ry = rng() * Math.PI * 2;
    boatHulls.push({ x: bx, y: -0.1, z: bz, ry, color: hullCols[i % hullCols.length] });
    boatMasts.push({ x: bx, y: 1.75, z: bz, ry });
    boatSails.push({ x: bx, y: -0.1, z: bz, ry });
  }
  addInstancedBatch(
    group,
    createBoatHullGeo(),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, flatShading: true }),
    boatHulls,
    { castShadow: true }
  );
  addInstancedBatch(
    group,
    new THREE.CylinderGeometry(0.05, 0.07, 3.2, 6),
    pilingMat,
    boatMasts
  );
  addInstancedBatch(
    group,
    createSailGeo(),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6, flatShading: true }),
    boatSails,
    { castShadow: true }
  );

  // Beachfront cabanas with true axis-aligned pyramid roofs!
  const cabanaBodies = [];
  const cabanaRoofs = [];
  const cabanaCols = [0x38bdf8, 0xfb7185, 0xfbbf24, 0x34d399, 0xa78bfa];
  for (let i = 0; i < 5; i++) {
    const cz = -halfH + 2.5 + i * 6.8;
    cabanaBodies.push({ x: -(halfW + 8.8), y: 1.22, z: cz, sx: 4.2, sy: 2.8, sz: 4.4 });
    cabanaRoofs.push({
      x: -(halfW + 8.8),
      y: 2.6,
      z: cz,
      sx: 4.2,
      sy: 1.75,
      sz: 4.4,
      color: cabanaCols[i % cabanaCols.length],
    });
    if (i > 0) {
      cabanaBodies.push({ x: halfW + 8.8, y: 1.22, z: cz, sx: 4.2, sy: 2.8, sz: 4.4 });
      cabanaRoofs.push({
        x: halfW + 8.8,
        y: 2.6,
        z: cz,
        sx: 4.2,
        sy: 1.75,
        sz: 4.4,
        color: cabanaCols[(i + 2) % cabanaCols.length],
      });
    }
  }
  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78, flatShading: true }),
    cabanaBodies,
    { castShadow: true }
  );
  addInstancedBatch(
    group,
    createPyramidRoofGeo(0.1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, flatShading: true }),
    cabanaRoofs,
    { castShadow: true }
  );

  const coastRoadZ = halfH + 15.5;
  const coastWestLaneX = -(halfW + 13.5);
  const isClearOfCoastRoad = (x, z, pad = 3.2) => {
    if (Math.abs(z - coastRoadZ) < 3.2 + pad) return false;
    if (ent.side === 'west') {
      if (x < -halfW && x > coastWestLaneX - 4.0 && Math.abs(z - ent.z) < entHalf + pad) return false;
      if (z > ent.z - entHalf && z < coastRoadZ + 2 && Math.abs(x - coastWestLaneX) < 3.4 + pad) return false;
    } else {
      if (z > halfH && z < coastRoadZ + 2 && Math.abs(x - ent.x) < entHalf + 0.4 + pad) return false;
    }
    return true;
  };

  // Palm grove (skipping cabanas, coastal boulevard & lot access driveway!) + coastal boulders + dune bushes
  const palms = [];
  const rocks = [];
  const bushes = [];
  for (let i = 0; i < 42; i++) {
    const a = -0.25 + (i / 41) * (Math.PI + 0.5);
    const ring = i % 3;
    const rx = halfW + 5.2 + ring * 6.5 + rng() * 2.5;
    const rz = halfH + 5.2 + ring * 5.8 + rng() * 2.5;
    const px = Math.cos(a) * rx;
    const pz = Math.sin(a) * rz;
    if (pz < -(halfH + 2.5)) continue;
    if (!isClearOfCoastRoad(px, pz, 2.2)) continue;
    if (cabanaBodies.some((cb) => Math.hypot(px - cb.x, pz - cb.z) < 4.2)) continue;
    palms.push({ x: px, z: pz, scale: 0.9 + rng() * 0.45 });
  }
  for (let i = 0; i < 24; i++) {
    const x = (i % 2 === 0 ? -1 : 1) * (halfW + 4.5 + rng() * 14);
    const z = -halfH + rng() * (height + 16);
    if (!isClearOfCoastRoad(x, z, 2.0)) continue;
    if (cabanaBodies.some((cb) => Math.hypot(x - cb.x, z - cb.z) < 3.8)) continue;
    if (i % 2 === 0) rocks.push({ x, y: 0.15, z, sx: 0.9 + rng() * 1.1, sy: 0.5 + rng() * 0.5, sz: 0.8 + rng() * 1.0 });
    else bushes.push({ x, z, scale: 0.5 + rng() * 0.3 });
  }
  addInstancedPalmTrees(group, palms, rng, true);
  addInstancedBatch(group, new THREE.IcosahedronGeometry(1, 0), rockMat, rocks, { castShadow: true });
  addInstancedBushes(group, bushes, rng);

  // Distant offshore tropical islands & rocky sea stacks dotting the ocean horizon!
  const islandRocks = [];
  const islandSand = [];
  const farPalms = [];
  for (let i = 0; i < 16; i++) {
    const ix = -175 + (i / 15) * 350 + (rng() - 0.5) * 14;
    const iz = -(halfH + 48 + rng() * 125);
    const rad = 10 + rng() * 18;
    const h = 4.5 + rng() * 11;
    islandSand.push({ x: ix, y: -0.6, z: iz, ry: rng() * Math.PI * 2, sx: rad * 1.3, sy: 1.8, sz: rad * 1.1 });
    islandRocks.push({ x: ix, y: h * 0.25, z: iz, ry: rng() * Math.PI * 2, sx: rad * 0.85, sy: h, sz: rad * 0.75, color: i % 2 === 0 ? 0x4f9154 : 0x6c7a85 });
    for (let p = 0; p < 3; p++) {
      farPalms.push({ x: ix + (rng() - 0.5) * rad * 0.7, y: 0.4, z: iz + (rng() - 0.5) * rad * 0.6, scale: 1.0 + rng() * 0.5 });
    }
  }
  addInstancedBatch(group, new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xe6d2a2, roughness: 0.92, flatShading: true }), islandSand);
  addInstancedBatch(group, new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), islandRocks);

  // Coastal Boulevard + paved beach lot access driveway + dashed centerlines!
  const coastRoadMat = new THREE.MeshStandardMaterial({ color: 0x3b424f, roughness: 0.88 });
  const coastRoad = new THREE.Mesh(new THREE.PlaneGeometry(380, 6.2), coastRoadMat);
  coastRoad.rotation.x = -Math.PI / 2;
  coastRoad.position.set(0, -0.155, coastRoadZ);
  coastRoad.receiveShadow = true;
  group.add(coastRoad);

  if (ent.side === 'west') {
    const spurLen = Math.abs(coastWestLaneX) - (halfW + 1.8) + 3.0;
    const coastSpur = new THREE.Mesh(new THREE.PlaneGeometry(spurLen, ent.gateW + 0.4), coastRoadMat);
    coastSpur.rotation.x = -Math.PI / 2;
    coastSpur.position.set(-(halfW + 1.8 + (spurLen - 3.0) * 0.5), -0.152, ent.z);
    coastSpur.receiveShadow = true;
    group.add(coastSpur);

    const dropLen = coastRoadZ - ent.z + entHalf;
    const coastDrop = new THREE.Mesh(new THREE.PlaneGeometry(6.4, dropLen), coastRoadMat);
    coastDrop.rotation.x = -Math.PI / 2;
    coastDrop.position.set(coastWestLaneX, -0.152, ent.z - entHalf + dropLen * 0.5);
    coastDrop.receiveShadow = true;
    group.add(coastDrop);
  } else {
    const coastDriveLen = coastRoadZ - (halfH + 1.8);
    const coastDrive = new THREE.Mesh(new THREE.PlaneGeometry(ent.gateW + 0.4, coastDriveLen + 1.0), coastRoadMat);
    coastDrive.rotation.x = -Math.PI / 2;
    coastDrive.position.set(ent.x, -0.152, halfH + 1.8 + coastDriveLen * 0.5);
    coastDrive.receiveShadow = true;
    group.add(coastDrive);
  }

  const coastDashes = [];
  const dashGapX = ent.side === 'west' ? coastWestLaneX : ent.x;
  for (let x = -140; x <= 140; x += 5.0) {
    if (Math.abs(x - dashGapX) < entHalf + 2.5) continue;
    coastDashes.push({ x, y: -0.145, z: coastRoadZ, rx: -Math.PI / 2, sx: 2.1, sy: 0.14, sz: 1 });
  }
  addInstancedBatch(group, new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xfacc15 }), coastDashes);

  const farResortBodies = [];
  const farResortRoofs = [];
  const resortWalls = [0xf8fafc, 0xfef3c7, 0xe0f2fe, 0xfce7f3, 0xd1fae5];
  for (let gx = -148; gx <= 148; gx += 13.5) {
    for (let gz = -halfH + 4; gz <= 148; gz += 13.5) {
      if (Math.abs(gx) < halfW + 14 && gz < halfH + 22) continue;
      if (Math.abs(gz - coastRoadZ) < 7.2) continue;
      const px = gx + (rng() - 0.5) * 2.5;
      const pz = gz + (rng() - 0.5) * 2.5;
      if (rng() < 0.42) {
        farPalms.push({ x: px, z: pz, scale: 0.95 + rng() * 0.55 });
        continue;
      }
      const w = 5.4 + rng() * 2.2;
      const d = 5.0 + rng() * 1.8;
      const h = 3.0 + rng() * 1.6;
      const rotY = (Math.floor(rng() * 4) * Math.PI) / 2;
      farResortBodies.push({
        x: px,
        y: -0.18 + h * 0.5,
        z: pz,
        ry: rotY,
        sx: w,
        sy: h,
        sz: d,
        color: resortWalls[Math.floor(rng() * resortWalls.length)],
      });
      farResortRoofs.push({
        x: px,
        y: -0.18 + h - 0.02,
        z: pz,
        ry: rotY,
        sx: w,
        sy: 1.85 + rng() * 0.6,
        sz: d,
        color: cabanaCols[Math.floor(rng() * cabanaCols.length)],
      });
    }
  }
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, flatShading: true }), farResortBodies);
  addInstancedBatch(group, createPyramidRoofGeo(0.1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, flatShading: true }), farResortRoofs);
  addInstancedPalmTrees(group, farPalms, rng, false);

  // Coastal green headlands & hills wrapping the landward West, East, and South horizon!
  addHorizonHillRing(group, {
    innerR: 130,
    outerR: 192,
    count: 44,
    colors: [0x549357, 0x45804c, 0x6aa362, 0xd8c292],
    minH: 15,
    maxH: 34,
    minRad: 24,
    maxRad: 44,
    rng,
    skipNorth: true,
  });
}

// ============================================================================
// FREE ROAM UNIFIED METROPOLIS BUILDER (Seamless Endless City Grid)
// Builds all surrounding city blocks aligned 1:1 with the drivable 54m x 42m
// downtown grid (120m x 96m core) with strict Right-Hand Traffic markings!
// ============================================================================
function buildFreeRoamCityScenery(group, level, { width, height, rng, isNight, isGolden }) {
  const halfW = width * 0.5;   // 60
  const halfH = height * 0.5;  // 48
  const grid = level.cityGrid || {};
  const pitchX = grid.pitchX ?? 54;
  const pitchZ = grid.pitchZ ?? 42;
  const innerBlockW = grid.innerBlockW ?? grid.blockW ?? 41;
  const outerBlockW = grid.outerBlockW ?? grid.blockW ?? 42;
  const blockD = grid.blockD ?? 30;

  const winTex = createUrbanFacadeTexture(isNight, isGolden);
  const swTex = createSidewalkTexture();
  swTex.repeat.set(6, 4);

  const blockSlabs = [];
  const blockCurbs = [];
  const parkLawns = [];
  const parkPaths = [];
  const nearShafts = [];
  const farShafts = [];
  const podiums = [];
  const storefronts = [];
  const awnings = [];
  const setbacks = [];
  const caps = [];
  const spires = [];
  const ring1Trees = [];
  const farTrees = [];
  const planters = [];
  const hydrants = [];
  const outerLampPoles = [];
  const outerLampHeads = [];
  const outerLampBulbs = [];

  const facadePalette = [
    0xf1f5f9, // cool limestone
    0xede5da, // warm sandstone
    0xdbeafe, // glass curtain blue
    0xe8d5c4, // warm brick/terracotta
    0xd4dce6, // architectural slate
    0xf3ead8, // classic cream
    0xdce6de, // sage concrete
    0xe2e8f0, // crisp pearl
  ];
  const awningPalette = [0xdc2626, 0x2563eb, 0xd97706, 0x059669, 0x7c3aed, 0x0284c7, 0x334155];

  const pushBuilding = (x, z, bw, bd, bh, isNear) => {
    const baseY = 0.24;
    const tint = facadePalette[Math.floor(rng() * facadePalette.length)];
    (isNear ? nearShafts : farShafts).push({
      x,
      y: baseY + bh * 0.5,
      z,
      sx: bw,
      sy: bh,
      sz: bd,
      color: tint,
    });

    if (isNear) {
      podiums.push({ x, y: baseY + 1.2, z, sx: bw + 0.28, sy: 2.4, sz: bd + 0.28, color: tint });
      storefronts.push({ x, y: baseY + 1.05, z, sx: bw + 0.34, sy: 1.45, sz: bd + 0.34 });
      awnings.push({
        x,
        y: baseY + 2.45,
        z,
        sx: bw + 0.72,
        sy: 0.32,
        sz: bd + 0.72,
        color: awningPalette[Math.floor(rng() * awningPalette.length)],
      });
    }

    let topY = baseY + bh;
    if (bh >= 12.5 && rng() > 0.38) {
      const sbH = 2.6 + rng() * (isNear ? 3.2 : 6.0);
      setbacks.push({
        x: x + (rng() - 0.5) * 0.8,
        y: topY + sbH * 0.5,
        z: z + (rng() - 0.5) * 0.8,
        sx: bw * 0.72,
        sy: sbH,
        sz: bd * 0.72,
        color: tint,
      });
      topY += sbH;
    }

    const capH = 0.9 + rng() * 1.9;
    caps.push({
      x: x + (rng() - 0.5) * (bw * 0.16),
      y: topY + capH * 0.5,
      z: z + (rng() - 0.5) * (bd * 0.16),
      sx: bw * 0.44,
      sy: capH,
      sz: bd * 0.44,
    });
    if (topY > 17 && rng() > 0.55) {
      spires.push({ x, y: topY + capH + 2.2, z, sx: 1, sy: 1, sz: 1 });
    }
  };

  // Helper mapping non-zero block index -> exact block center & width
  //   |ix| === 1 -> x = ±27.5, width = 41m (flush with Main St ±7 & West/East St ±48!)
  //   |ix| >=  2 -> x = ±81, ±135, ±189, width = 42m (flush with West/East St ±60 & outer avenues!)
  const getBlockX = (ix) => {
    if (Math.abs(ix) === 1) return { cx: ix * 27.5, bw: innerBlockW };
    return { cx: (ix > 0 ? ix - 0.5 : ix + 0.5) * pitchX, bw: outerBlockW };
  };
  const getBlockZ = (iz) => ({ cz: (iz > 0 ? iz - 0.5 : iz + 0.5) * pitchZ, bd: blockD });

  const xIndices = [-4, -3, -2, -1, 1, 2, 3, 4];
  const zIndices = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5];

  for (const ix of xIndices) {
    const { cx, bw: blockW } = getBlockX(ix);
    for (const iz of zIndices) {
      // Skip the 4 interior handcrafted drivable downtown blocks
      if (Math.abs(ix) === 1 && Math.abs(iz) === 1) continue;

      const { cz, bd: blockDepth } = getBlockZ(iz);
      const ring = Math.max(Math.abs(ix), Math.abs(iz));
      const isRing1 = ring === 2;
      const isSouthFront = iz === 2 && Math.abs(ix) <= 2;

      blockSlabs.push({ x: cx, y: 0.12, z: cz, sx: blockW, sy: 0.24, sz: blockDepth });
      if (ring <= 3) {
        blockCurbs.push({ x: cx, y: 0.06, z: cz, sx: blockW + 0.2, sy: 0.12, sz: blockDepth + 0.2 });
      }

      // Natural urban pocket parks scattered in outer city blocks (~14% of Ring-2+ blocks)
      const isPocketPark = ring >= 3 && rng() < 0.14;
      if (isPocketPark) {
        parkLawns.push({ x: cx, y: 0.27, z: cz, sx: blockW - 4.0, sy: 0.06, sz: blockDepth - 4.0 });
        parkPaths.push(
          { x: cx, y: 0.305, z: cz, sx: blockW - 3.8, sy: 0.02, sz: 2.2 },
          { x: cx, y: 0.305, z: cz, sx: 2.2, sy: 0.02, sz: blockDepth - 3.8 }
        );
        for (let t = 0; t < 8; t++) {
          const tx = cx + (rng() - 0.5) * (blockW - 7.0);
          const tz = cz + (rng() - 0.5) * (blockDepth - 7.0);
          farTrees.push({ x: tx, y: 0.28, z: tz, scale: 0.95 + rng() * 0.45 });
        }
        continue;
      }

      if (isRing1) {
        // Detailed street-fronting Ring-1 city blocks (3x2 = 6 varied buildings per 41-42m x 30m block!)
        const subOffsets = [
          { ox: -12.4, oz: -6.4 },
          { ox:   0.0, oz: -6.4 },
          { ox:  12.4, oz: -6.4 },
          { ox: -12.4, oz:  6.4 },
          { ox:   0.0, oz:  6.4 },
          { ox:  12.4, oz:  6.4 },
        ];
        for (const sub of subOffsets) {
          const bw = 9.4 + rng() * 2.2;
          const bd = 9.2 + rng() * 2.0;
          const bx = cx + sub.ox + (rng() - 0.5) * 0.7;
          const bz = cz + sub.oz + (rng() - 0.5) * 0.6;
          // Keep immediate south-facing row charming low-to-mid-rise for clear camera sightlines
          const bh = isSouthFront
            ? 5.2 + rng() * 3.8
            : (iz < 0 ? 11.0 : 8.5) + rng() * 12.0;
          pushBuilding(bx, bz, bw, bd, bh, true);
        }

        // Facing sidewalk trees, hydrants & streetlamps along Ring-1 curbs fronting drivable avenues
        if (iz === -2 && Math.abs(ix) <= 2) {
          const curbZ = cz + blockDepth * 0.5 - 1.3;
          for (const ox of [-16.0, -5.4, 5.4, 16.0]) {
            planters.push({ x: cx + ox, y: 0.32, z: curbZ, sx: 1.25, sy: 0.18, sz: 1.25 });
            ring1Trees.push({ x: cx + ox, y: 0.32, z: curbZ, scale: 0.85 + rng() * 0.2 });
          }
          hydrants.push({ x: cx - 10.6, y: 0.56, z: curbZ + 0.2 });
          for (const lx of [cx - 18.8, cx, cx + 18.8]) {
            outerLampPoles.push({ x: lx, y: 2.5, z: curbZ });
            outerLampHeads.push({ x: lx, y: 4.75, z: curbZ + 0.35 });
            outerLampBulbs.push({ x: lx, y: 4.66, z: curbZ + 0.35 });
          }
        }
        if (iz === 2 && Math.abs(ix) <= 2) {
          const curbZ = cz - blockDepth * 0.5 + 1.3;
          for (const ox of [-16.0, -5.4, 5.4, 16.0]) {
            planters.push({ x: cx + ox, y: 0.32, z: curbZ, sx: 1.25, sy: 0.18, sz: 1.25 });
            ring1Trees.push({ x: cx + ox, y: 0.32, z: curbZ, scale: 0.78 + rng() * 0.16 });
          }
          hydrants.push({ x: cx + 10.6, y: 0.56, z: curbZ - 0.2 });
          for (const lx of [cx - 18.8, cx, cx + 18.8]) {
            outerLampPoles.push({ x: lx, y: 2.5, z: curbZ });
            outerLampHeads.push({ x: lx, y: 4.75, z: curbZ - 0.35 });
            outerLampBulbs.push({ x: lx, y: 4.66, z: curbZ - 0.35 });
          }
        }
        if (ix === -2 && Math.abs(iz) === 1) {
          const curbX = cx + blockW * 0.5 - 1.3;
          for (const oz of [-11.0, 0.0, 11.0]) {
            planters.push({ x: curbX, y: 0.32, z: cz + oz, sx: 1.25, sy: 0.18, sz: 1.25 });
            ring1Trees.push({ x: curbX, y: 0.32, z: cz + oz, scale: 0.85 + rng() * 0.2 });
          }
          hydrants.push({ x: curbX + 0.2, y: 0.56, z: cz + 5.6 });
          for (const lz of [cz - 13.4, cz + 13.4]) {
            outerLampPoles.push({ x: curbX, y: 2.5, z: lz });
            outerLampHeads.push({ x: curbX + 0.35, y: 4.75, z: lz });
            outerLampBulbs.push({ x: curbX + 0.35, y: 4.66, z: lz });
          }
        }
        if (ix === 2 && Math.abs(iz) === 1) {
          const curbX = cx - blockW * 0.5 + 1.3;
          for (const oz of [-11.0, 0.0, 11.0]) {
            planters.push({ x: curbX, y: 0.32, z: cz + oz, sx: 1.25, sy: 0.18, sz: 1.25 });
            ring1Trees.push({ x: curbX, y: 0.32, z: cz + oz, scale: 0.85 + rng() * 0.2 });
          }
          hydrants.push({ x: curbX - 0.2, y: 0.56, z: cz - 5.6 });
          for (const lz of [cz - 13.4, cz + 13.4]) {
            outerLampPoles.push({ x: curbX, y: 2.5, z: lz });
            outerLampHeads.push({ x: curbX - 0.35, y: 4.75, z: lz });
            outerLampBulbs.push({ x: curbX - 0.35, y: 4.66, z: lz });
          }
        }
      } else {
        // Outer metropolis skyline blocks (Ring 3-5): dense downtown towers
        const slots = [
          { ox: -12.0, oz: -5.4, bw: 12.2, bd: 11.8 },
          { ox:   1.4, oz: -4.8, bw: 11.4, bd: 12.6 },
          { ox:  13.2, oz: -2.0, bw: 10.6, bd: 18.0 },
          { ox:  -6.2, oz:  7.2, bw: 18.0, bd: 10.2 },
        ];
        for (const sl of slots) {
          const isSouthMid = iz === 3 && Math.abs(ix) <= 2;
          const bh = isSouthMid
            ? 8.5 + rng() * 9.0
            : (ring >= 4 ? 16.0 : 12.0) + rng() * (ring >= 4 ? 26.0 : 18.0);
          pushBuilding(
            cx + sl.ox + (rng() - 0.5) * 1.0,
            cz + sl.oz + (rng() - 0.5) * 1.0,
            sl.bw * (0.86 + rng() * 0.16),
            sl.bd * (0.86 + rng() * 0.16),
            bh,
            false
          );
        }
      }
    }
  }

  // Render surrounding sidewalk slabs, curbs & pocket parks
  const swMat = new THREE.MeshStandardMaterial({ map: swTex, color: 0xe2e8f0, roughness: 0.86 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x9aa5b4, roughness: 0.84, flatShading: true });
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), swMat, blockSlabs, {
    castShadow: false,
    receiveShadow: true,
  });
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), curbMat, blockCurbs, {
    castShadow: false,
    receiveShadow: true,
  });
  if (parkLawns.length) {
    addInstancedBatch(
      group,
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0x4f9a5b, roughness: 0.92, flatShading: true }),
      parkLawns,
      { receiveShadow: true }
    );
    addInstancedBatch(
      group,
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0xd6d3cb, roughness: 0.88, flatShading: true }),
      parkPaths
    );
  }

  const winMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: winTex,
    emissive: isNight ? 0xfef08a : 0x000000,
    emissiveMap: winTex,
    emissiveIntensity: isNight ? 0.5 : 0.0,
    roughness: 0.42,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.84, flatShading: true });
  const buildingMats = [winMat, winMat, roofMat, roofMat, winMat, winMat];

  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), buildingMats, nearShafts, {
    castShadow: true,
    receiveShadow: true,
  });
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), buildingMats, farShafts, {
    castShadow: false,
    receiveShadow: false,
  });
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), buildingMats, setbacks, {
    castShadow: false,
    receiveShadow: false,
  });
  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, flatShading: true }),
    podiums,
    { castShadow: true, receiveShadow: true }
  );
  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({
      color: isNight ? 0xfef08a : 0x243042,
      emissive: isNight ? 0xfde047 : 0x000000,
      emissiveIntensity: isNight ? 0.45 : 0,
      roughness: 0.25,
    }),
    storefronts
  );
  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, flatShading: true }),
    awnings,
    { castShadow: true }
  );
  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.74, flatShading: true }),
    caps,
    { castShadow: false }
  );
  addInstancedBatch(group, new THREE.CylinderGeometry(0.06, 0.14, 4.4, 5), roofMat, spires);

  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.86, flatShading: true }),
    planters
  );
  addInstancedBatch(
    group,
    new THREE.CylinderGeometry(0.14, 0.17, 0.62, 6),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45, flatShading: true }),
    hydrants
  );
  addInstancedOakTrees(group, ring1Trees, rng, true);
  addInstancedOakTrees(group, farTrees, rng, false);

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.55, flatShading: true });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff7d6,
    emissive: 0xffe4a0,
    emissiveIntensity: isNight ? 1.4 : 0.7,
  });
  addInstancedBatch(group, new THREE.CylinderGeometry(0.065, 0.09, 4.6, 6), poleMat, outerLampPoles);
  addInstancedBatch(group, new THREE.BoxGeometry(0.6, 0.12, 0.6), poleMat, outerLampHeads);
  addInstancedBatch(group, new THREE.BoxGeometry(0.42, 0.06, 0.42), bulbMat, outerLampBulbs);

  // Continuous double-yellow avenue centerlines & outer crosswalks on ALL continuing outer streets!
  const yellowLines = [];
  const outerCrosswalks = [];
  const nsAvenues = [-162, -108, -54, 0, 54, 108, 162];
  const ewStreets = [-126, -84, -42, 0, 42, 84, 126];

  for (const ax of nsAvenues) {
    for (const iz of [-4, -3, -2, -1, 1, 2, 3, 4]) {
      const { cz } = getBlockZ(iz);
      if (Math.abs(ax) <= 54 && Math.abs(iz) === 1) continue;
      const segLen = blockD - 7.2;
      yellowLines.push(
        { x: ax - 0.16, y: 0.022, z: cz, rx: -Math.PI / 2, sx: 0.13, sy: segLen, sz: 1 },
        { x: ax + 0.16, y: 0.022, z: cz, rx: -Math.PI / 2, sx: 0.13, sy: segLen, sz: 1 }
      );
    }
  }
  for (const sz of ewStreets) {
    for (const ix of [-3, -2, -1, 1, 2, 3]) {
      const { cx, bw: blockW } = getBlockX(ix);
      if (Math.abs(sz) <= 42 && Math.abs(ix) === 1) continue;
      const segLen = blockW - 7.2;
      yellowLines.push(
        { x: cx, y: 0.022, z: sz - 0.16, rx: -Math.PI / 2, sx: segLen, sy: 0.13, sz: 1 },
        { x: cx, y: 0.022, z: sz + 0.16, rx: -Math.PI / 2, sx: segLen, sy: 0.13, sz: 1 }
      );
    }
  }
  addInstancedBatch(
    group,
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.84 }),
    yellowLines
  );

  // Outer crosswalks strictly at open outer intersections (connecting real outer sidewalks curb-to-curb,
  // never tucked under the road-closed barricades!)
  const pushXwalk = (x, z, alongX, wSpan = 11.6) => {
    const halfSpan = wSpan * 0.46;
    const count = Math.max(7, Math.round(wSpan / 1.15));
    for (let i = 0; i < count; i++) {
      const off = -halfSpan + (halfSpan * 2 * i) / (count - 1);
      outerCrosswalks.push({
        x: alongX ? x + off : x,
        y: 0.023,
        z: alongX ? z : z + off,
        rx: -Math.PI / 2,
        sx: alongX ? 0.46 : 2.3,
        sy: alongX ? 2.3 : 0.46,
        sz: 1,
      });
    }
  };
  for (const ax of [-54, 0, 54]) {
    const wSpan = ax === 0 ? 13.6 : 11.6;
    pushXwalk(ax, -76.2, true, wSpan);
    pushXwalk(ax,  76.2, true, wSpan);
  }
  for (const sz of [-42, 0, 42]) {
    pushXwalk(-100.2, sz, false, 11.6);
    pushXwalk( 100.2, sz, false, 11.6);
  }
  addInstancedBatch(
    group,
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.82 }),
    outerCrosswalks
  );

  // Ambient distant parked cars along continuing outer streets (strict Right-Hand Traffic!)
  const distCarBodies = [];
  const distCarCabins = [];
  const carCols = [0x3b82f6, 0xef4444, 0xe2e8f0, 0xf59e0b, 0x10b981, 0x64748b, 0x8b5cf6];
  const pushDistCar = (x, z, rotY) => {
    const col = carCols[Math.floor(rng() * carCols.length)];
    distCarBodies.push({ x, y: 0.52, z, ry: rotY, sx: 1.86, sy: 0.68, sz: 4.2, color: col });
    distCarCabins.push({ x, y: 1.06, z, ry: rotY, sx: 1.56, sy: 0.52, sz: 2.15 });
  };
  for (const ax of [-54, 0, 54]) {
    const curbOff = ax === 0 ? 5.5 : 4.6;
    for (const sign of [-1, 1]) {
      // West curb = Southbound (0), East curb = Northbound (PI)
      pushDistCar(ax - curbOff, sign * 60.0, 0);
      pushDistCar(ax + curbOff, sign * 66.5, Math.PI);
    }
  }
  for (const sz of [-42, 0, 42]) {
    for (const sign of [-1, 1]) {
      // North curb = Westbound (-PI/2), South curb = Eastbound (+PI/2)
      pushDistCar(sign * 72.0, sz - 4.6, -Math.PI / 2);
      pushDistCar(sign * 84.0, sz + 4.6,  Math.PI / 2);
    }
  }
  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, flatShading: true }),
    distCarBodies,
    { castShadow: true }
  );
  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.25, flatShading: true }),
    distCarCabins
  );

  // Municipal orange/white striped road-closed barricades across the 12 outbound street exits
  // Seated cleanly at the district edge BEFORE the outer crosswalks so crosswalks remain crisp!
  const barTex = createBarricadeStripeTexture();
  const barBoardMat = new THREE.MeshStandardMaterial({ map: barTex, roughness: 0.55 });
  const barLegMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.4, flatShading: true });
  const barBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: isNight ? 1.8 : 0.9,
  });

  const barBoards = [];
  const barLegs = [];
  const barBeacons = [];
  const pushSawhorse = (x, z, rotY, barW = 3.0) => {
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    barBoards.push(
      { x, y: 0.96, z, ry: rotY, sx: barW, sy: 0.34, sz: 0.14 },
      { x, y: 0.48, z, ry: rotY, sx: barW, sy: 0.22, sz: 0.14 }
    );
    const legOff = barW * 0.4;
    for (const side of [-legOff, legOff]) {
      const lx = x + cos * side;
      const lz = z - sin * side;
      barLegs.push({ x: lx, y: 0.56, z: lz, ry: rotY, sx: 0.12, sy: 1.12, sz: 0.62 });
    }
    barBeacons.push({ x, y: 1.22, z, sx: 0.22, sy: 0.18, sz: 0.22 });
  };

  // North & South outbound street exits (z = ±48.2 across x = -54, 0, +54)
  for (const ax of [-54, 0, 54]) {
    const offs = ax === 0 ? [-4.2, 0, 4.2] : [-3.5, 0, 3.5];
    const bw = ax === 0 ? 3.1 : 2.7;
    for (const zExit of [-(halfH + 0.2), halfH + 0.2]) {
      for (const off of offs) {
        pushSawhorse(ax + off, zExit, 0, bw);
      }
    }
  }
  // West & East outbound street exits (x = ±60.2 across z = -42, 0, +42)
  for (const sz of [-42, 0, 42]) {
    for (const xExit of [-(halfW + 0.2), halfW + 0.2]) {
      for (const off of [-3.5, 0, 3.5]) {
        pushSawhorse(xExit, sz + off, Math.PI / 2, 2.7);
      }
    }
  }

  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), barBoardMat, barBoards, { castShadow: true });
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), barLegMat, barLegs, { castShadow: true });
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), barBeaconMat, barBeacons);
}

/**
 * Compute a deterministic, unobstructed driveway entrance along the parking lot perimeter
 * so the lot curb opening, barrier gate, and outside biome access road align with a real driving aisle.
 */
export function computeLotEntrance(level) {
  if (!level || level.isFreeRoam || !level.lot) return null;
  const halfW = level.lot.width * 0.5;
  const halfH = level.lot.height * 0.5;
  const gateW = level.isTruck ? 8.4 : 6.0;
  const gateHalf = gateW * 0.5;

  const isSouthBlocked = (cx) => {
    const minX = cx - gateHalf - 0.35;
    const maxX = cx + gateHalf + 0.35;
    const nearSouth = halfH - 6.8;
    for (const isl of level.islands || []) {
      const iw = (isl.width || 3) * 0.5;
      const il = (isl.length || 3) * 0.5;
      if (isl.z + il > nearSouth && isl.x + iw > minX && isl.x - iw < maxX) return true;
    }
    for (const bay of level.bays || []) {
      const rot = bay.rot || 0;
      const alongX = Math.abs(Math.sin(rot)) > 0.5;
      const hw = (alongX ? (bay.length || 5.5) : (bay.width || 2.9)) * 0.5;
      const hd = (alongX ? (bay.width || 2.9) : (bay.length || 5.5)) * 0.5;
      if (bay.z + hd > nearSouth && bay.x + hw > minX && bay.x - hw < maxX) return true;
    }
    for (const car of level.parkedCars || []) {
      if (car.z > nearSouth - 1.0 && Math.abs(car.x - cx) < gateHalf + 1.8) return true;
    }
    return false;
  };

  const candidates = [];
  if (level.start) {
    candidates.push(Math.max(-halfW + gateHalf + 0.6, Math.min(halfW - gateHalf - 0.6, level.start.x)));
  }
  candidates.push(0);
  for (let x = -halfW + gateHalf + 0.8; x <= halfW - gateHalf - 0.8; x += 1.5) {
    candidates.push(x);
  }
  for (const cx of candidates) {
    if (!isSouthBlocked(cx)) {
      return { side: 'south', x: cx, z: halfH, gateW };
    }
  }
  const cz = Math.max(-halfH + gateHalf + 1.0, Math.min(halfH - gateHalf - 1.0, level.start?.z ?? 0));
  return { side: 'west', x: -halfW, z: cz, gateW };
}

/**
 * Populate high-density instanced biome scenery into `levelGroup`.
 */
export function buildBiomeEnvironment(levelGroup, level, theme) {
  const biomeId = level.biome || (level.isTruck ? 'industrial' : 'suburb');
  const rng = createSeededRng(`biome_scenery_v3_${level.id}_${biomeId}`);
  const entrance = computeLotEntrance(level);
  const opts = {
    width: level.lot.width,
    height: level.lot.height,
    rng,
    isNight: Boolean(theme?.isNight),
    isGolden: theme?.id === 'golden',
    entrance,
  };

  if (level.isFreeRoam) {
    buildFreeRoamCityScenery(levelGroup, level, opts);
    return;
  }

  if (biomeId === 'city') {
    buildCityScenery(levelGroup, opts);
  } else if (biomeId === 'rural') {
    buildRuralScenery(levelGroup, opts);
  } else if (biomeId === 'industrial') {
    buildIndustrialScenery(levelGroup, opts);
  } else if (biomeId === 'coastal') {
    buildCoastalScenery(levelGroup, opts);
  } else {
    buildSuburbScenery(levelGroup, opts);
  }
}
