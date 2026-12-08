import * as THREE from 'three';
import { createSeededRng } from './daily.js';
import { canvasToDataTexture, cloneTextureRepeat } from './lowpoly.js';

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
    [FL, FR, RR],
    [FL, RR, RL],
    [BR, BL, RL],
    [BR, RL, RR],
    [FR, BR, RR],
    [BL, FL, RL],
    [FL, BL, BR],
    [FL, BR, FR],
  ]);
}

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

function createGablePrismGeo(halfW = 0.5, halfL = 0.5) {
  const BL = [-halfW, 0, -halfL];
  const BR = [halfW, 0, -halfL];
  const FR = [halfW, 0, halfL];
  const FL = [-halfW, 0, halfL];
  const RB = [0, 1, -halfL];
  const RF = [0, 1, halfL];

  return buildTriGeometry([
    [FR, BR, RB],
    [FR, RB, RF],
    [BL, FL, RF],
    [BL, RF, RB],
    [FL, FR, RF],
    [BR, BL, RB],
    [FL, BL, BR],
    [FL, BR, FR],
  ]);
}

function createGableRoofCapGeo(halfW = 0.56, halfL = 0.56, thickness = 0.1) {
  const peakY = 1.0;
  const eaveY = 0.0;
  const t = thickness;

  const oBL = [-halfW, eaveY, -halfL];
  const oBR = [halfW, eaveY, -halfL];
  const oFR = [halfW, eaveY, halfL];
  const oFL = [-halfW, eaveY, halfL];
  const oRB = [0, peakY + t, -halfL];
  const oRF = [0, peakY + t, halfL];

  const iBL = [-halfW, eaveY - t, -halfL];
  const iBR = [halfW, eaveY - t, -halfL];
  const iFR = [halfW, eaveY - t, halfL];
  const iFL = [-halfW, eaveY - t, halfL];
  const iRB = [0, peakY, -halfL];
  const iRF = [0, peakY, halfL];

  return buildTriGeometry([
    [oFR, oBR, oRB],
    [oFR, oRB, oRF],
    [oBL, oFL, oRF],
    [oBL, oRF, oRB],
    [iBR, iFR, iRF],
    [iBR, iRF, iRB],
    [iFL, iBL, iRB],
    [iFL, iRB, iRF],
    [iFL, oFL, oRF],
    [iFL, oRF, iRF],
    [iRF, oRF, oFR],
    [iRF, oFR, iFR],
    [oBL, iBL, iRB],
    [oBL, iRB, oRB],
    [oRB, iRB, iBR],
    [oRB, iBR, oBR],
    [oFL, iFL, iBL],
    [oFL, iBL, oBL],
    [iFR, oFR, oBR],
    [iFR, oBR, iBR],
  ]);
}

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
    [p0L, p1L, p1R], [p0L, p1R, p0R],
    [p1L, p2L, p2R], [p1L, p2R, p1R],
    [p2L, tip, p2R],
    [b1L, b0L, b0R], [b1L, b0R, b1R],
    [b2L, b1L, b1R], [b2L, b1R, b2R],
    [tip, b2L, b2R],
  ]);
}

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
    [bowT, midLT, midRT],
    [midLT, stLT, stRT],
    [midLT, stRT, midRT],
    [bowT, bowB, midLB], [bowT, midLB, midLT],
    [bowT, midRT, midRB], [bowT, midRB, bowB],
    [midLT, midLB, stLB], [midLT, stLB, stLT],
    [midRT, stRT, stRB], [midRT, stRB, midRB],
    [stRT, stLT, stLB], [stRT, stLB, stRB],
  ]);
}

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

function createCargoShipHullSectionGeo(sections, yBot, yTop, capTop = true) {
  const tris = [];
  for (let i = 0; i < sections.length - 1; i++) {
    const s0 = sections[i];
    const s1 = sections[i + 1];

    const sBL = [s0.xB, yBot, s0.zB];
    const sBR = [s1.xB, yBot, s1.zB];
    const sTR = [s1.xT, yTop, s1.zT];
    const sTL = [s0.xT, yTop, s0.zT];
    tris.push([sBL, sBR, sTR], [sBL, sTR, sTL]);

    const pBL = [s0.xB, yBot, -s0.zB];
    const pBR = [s1.xB, yBot, -s1.zB];
    const pTR = [s1.xT, yTop, -s1.zT];
    const pTL = [s0.xT, yTop, -s0.zT];
    tris.push([pBL, pTR, pBR], [pBL, pTL, pTR]);

    if (capTop) {
      tris.push([pTL, sTL, sTR], [pTL, sTR, pTR]);
    }
  }

  const st = sections[0];
  const stPLB = [st.xB, yBot, -st.zB];
  const stSLB = [st.xB, yBot, st.zB];
  const stSLT = [st.xT, yTop, st.zT];
  const stPLT = [st.xT, yTop, -st.zT];
  tris.push([stPLB, stSLB, stSLT], [stPLB, stSLT, stPLT]);

  const bw = sections[sections.length - 1];
  const bwPLB = [bw.xB, yBot, -bw.zB];
  const bwSLB = [bw.xB, yBot, bw.zB];
  const bwSLT = [bw.xT, yTop, bw.zT];
  const bwPLT = [bw.xT, yTop, -bw.zT];
  if (bw.zB > 0.01 || bw.zT > 0.01) {
    tris.push([bwPLB, bwPLT, bwSLT], [bwPLB, bwSLT, bwSLB]);
  }

  return buildTriGeometry(tris);
}

function createChainLinkFenceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  const drawLattice = (color, width, offsetY = 0) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'square';
    for (let k = -2; k <= 4; k++) {
      const x0 = k * 64;
      ctx.beginPath();
      ctx.moveTo(x0, offsetY);
      ctx.lineTo(x0 + 128, 128 + offsetY);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x0, offsetY);
      ctx.lineTo(x0 - 128, 128 + offsetY);
      ctx.stroke();
    }
  };

  drawLattice('#334155', 8.5, 1.0);
  drawLattice('#94a3b8', 5.2, 0.0);
  drawLattice('#e2e8f0', 1.8, -0.8);

  return canvasToDataTexture(canvas, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: 4,
    colorSpace: THREE.SRGBColorSpace,
  });
}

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

function createTiledPlaneGeo(w, d, tileU, tileV = tileU) {
  const geo = new THREE.PlaneGeometry(w, d);
  const uv = geo.attributes.uv;
  const repU = Math.max(0.25, w / tileU);
  const repV = Math.max(0.25, d / tileV);
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * repU, uv.getY(i) * repV);
  }
  uv.needsUpdate = true;
  return geo;
}

function addWeatheredRoads(group, segments, { asphaltTex, asphaltBumpTex, tint = 0xffffff, fallbackColor = 0x383c44 }) {
  if (!segments || segments.length === 0) return;
  const mat = asphaltTex
    ? new THREE.MeshStandardMaterial({
        map: asphaltTex,
        bumpMap: asphaltBumpTex || null,
        bumpScale: 0.11,
        color: tint,
        roughness: 0.98,
        metalness: 0.0,
      })
    : new THREE.MeshStandardMaterial({ color: fallbackColor, roughness: 0.98, metalness: 0.0 });

  for (const seg of segments) {
    const w = seg.w ?? seg.sx ?? 6;
    const d = seg.d ?? seg.sy ?? 6;
    const mesh = new THREE.Mesh(createTiledPlaneGeo(w, d, 11.0), mat);
    mesh.rotation.x = -Math.PI / 2;
    const yOff = d > w ? 0.0015 : 0;
    mesh.position.set(seg.x || 0, (seg.y ?? -0.155) + yOff, seg.z || 0);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

function addTexturedConcretePlanes(group, segments, { concreteTex, concreteBumpTex, tint = 0xd8dee6, tileScale = 6.0 }) {
  if (!segments || segments.length === 0) return;
  const mat = concreteTex
    ? new THREE.MeshStandardMaterial({
        map: concreteTex,
        bumpMap: concreteBumpTex || null,
        bumpScale: 0.06,
        color: tint,
        roughness: 0.96,
        metalness: 0.0,
      })
    : new THREE.MeshStandardMaterial({ color: tint, roughness: 0.96, metalness: 0.0 });

  for (const seg of segments) {
    const w = seg.w ?? seg.sx ?? 2;
    const d = seg.d ?? seg.sy ?? 2;
    const mesh = new THREE.Mesh(createTiledPlaneGeo(w, d, tileScale), mat);
    mesh.rotation.x = -Math.PI / 2;
    const yOff = d > w ? 0.001 : 0;
    mesh.position.set(seg.x || 0, (seg.y ?? -0.162) + yOff, seg.z || 0);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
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

  return canvasToDataTexture(canvas, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    colorSpace: THREE.SRGBColorSpace,
  });
}

export function createUrbanFacadeTexture(isNight, isGolden) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = isNight ? '#7c8799' : '#d8dee6';
  ctx.fillRect(0, 0, 128, 256);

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
      ctx.fillStyle = '#334155';
      ctx.fillRect(wx - 1.5, wy - 1.5, cellW + 3, cellH + 3);

      const lit = isNight ? next() > 0.36 : isGolden ? next() > 0.62 : next() > 0.86;
      if (lit) {
        ctx.fillStyle = isNight ? (next() > 0.32 ? '#fde68a' : '#bae6fd') : '#fef3c7';
      } else {
        ctx.fillStyle = isNight ? '#1e293b' : '#4b617a';
      }
      ctx.fillRect(wx, wy, cellW, cellH);

      if (!isNight && !lit) {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.28)';
        ctx.fillRect(wx, wy, cellW, cellH * 0.42);
      }
    }
  }

  return canvasToDataTexture(canvas, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: 4,
    colorSpace: THREE.SRGBColorSpace,
  });
}

export function createSidewalkTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  let s = 9187;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < size * size; i++) {
    const n = (rand() + rand() - 1.0) * 14;
    const pore = rand() < 0.05 ? -(10 + rand() * 14) : 0;
    const base = 205 + n + pore;
    const p = i * 4;
    data[p] = Math.max(145, Math.min(238, Math.round(base)));
    data[p + 1] = Math.max(148, Math.min(240, Math.round(base + 3)));
    data[p + 2] = Math.max(152, Math.min(244, Math.round(base + 6)));
    data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  for (let i = 0; i < 20; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rad = 18 + rand() * 38;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
    const isDark = rand() > 0.45;
    g.addColorStop(0, isDark ? 'rgba(95,104,116,0.09)' : 'rgba(248,250,252,0.08)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const step = size / 4;
  for (let i = 0; i < 4; i++) {
    const p = i * step;
    ctx.fillStyle = 'rgba(85, 95, 108, 0.14)';
    ctx.fillRect(p - 2, 0, 4, size);
    ctx.fillRect(0, p - 2, size, 4);
    ctx.fillStyle = 'rgba(68, 78, 92, 0.36)';
    ctx.fillRect(p, 0, 1.8, size);
    ctx.fillRect(0, p, size, 1.8);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(p + 1.8, 0, 1.2, size);
    ctx.fillRect(0, p + 1.8, size, 1.2);
  }

  return canvasToDataTexture(canvas, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: 4,
    colorSpace: THREE.SRGBColorSpace,
  });
}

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
  return canvasToDataTexture(canvas, { colorSpace: THREE.SRGBColorSpace });
}

function buildCityScenery(group, { width, height, rng, isNight, isGolden, entrance, asphaltTex, asphaltBumpTex, concreteBumpTex }) {
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const ent = entrance || { side: 'south', x: 0, z: halfH, gateW: 6.0 };
  const entHalf = ent.gateW * 0.5;

  const roadW = 8.0;
  const sideRoadW = 6.8;
  const swTex = createSidewalkTexture();
  swTex.repeat.set(4, 4);
  const swBump = concreteBumpTex ? cloneTextureRepeat(concreteBumpTex, 4, 4) : null;
  const blockSwMat = new THREE.MeshStandardMaterial({
    map: swTex,
    bumpMap: swBump,
    bumpScale: 0.055,
    color: 0xdce3ec,
    roughness: 0.95,
    metalness: 0.0,
  });

  const outerX = halfW + 2.3 + roadW * 0.5;
  const outerZ = halfH + 2.3 + roadW * 0.5;
  const step = 38;

  const cityRoadXs = [-outerX, outerX, -(outerX + step), outerX + step, -(outerX + step * 2), outerX + step * 2, -(outerX + step * 3), outerX + step * 3];
  const cityRoadZs = [-outerZ, outerZ, -(outerZ + step), outerZ + step, -(outerZ + step * 2), outerZ + step * 2, -(outerZ + step * 3), outerZ + step * 3];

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
  if (ent.side === 'west') {
    roadLines.push({ x: -(halfW + 1.4), z: ent.z, w: 3.4, d: ent.gateW + 0.4 });
  } else {
    roadLines.push({ x: ent.x, z: halfH + 1.4, w: ent.gateW + 0.4, d: 3.4 });
  }

  addWeatheredRoads(
    group,
    roadLines.map((rs) => ({ x: rs.x, y: -0.15, z: rs.z, w: rs.w, d: rs.d })),
    { asphaltTex, asphaltBumpTex, tint: 0xffffff, fallbackColor: 0x333840 }
  );

  const nearRoadGap = roadW * 0.5 + 3.4;
  const outerRoadGap = sideRoadW * 0.5 + 2.4;
  const dashes = [];
  for (let x = -180; x <= 180; x += 4.6) {
    if (!cityRoadXs.some((rx) => Math.abs(x - rx) < nearRoadGap)) {
      dashes.push({ x, y: -0.14, z: -outerZ, rx: -Math.PI / 2, sx: 2.1, sy: 0.16, sz: 1 });
      if (!(ent.side === 'south' && Math.abs(x - ent.x) < entHalf + 2.2)) {
        dashes.push({ x, y: -0.14, z: outerZ, rx: -Math.PI / 2, sx: 2.1, sy: 0.16, sz: 1 });
      }
    }
    if (!cityRoadXs.some((rx) => Math.abs(x - rx) < outerRoadGap)) {
      dashes.push({ x, y: -0.14, z: -(outerZ + step), rx: -Math.PI / 2, sx: 2.1, sy: 0.15, sz: 1 });
      dashes.push({ x, y: -0.14, z:  (outerZ + step), rx: -Math.PI / 2, sx: 2.1, sy: 0.15, sz: 1 });
    }
  }
  for (let z = -180; z <= 180; z += 4.6) {
    if (!cityRoadZs.some((rz) => Math.abs(z - rz) < nearRoadGap)) {
      if (!(ent.side === 'west' && Math.abs(z - ent.z) < entHalf + 2.2)) {
        dashes.push({ x: -outerX, y: -0.14, z, rx: -Math.PI / 2, sx: 0.16, sy: 2.1, sz: 1 });
      }
      dashes.push({ x: outerX, y: -0.14, z, rx: -Math.PI / 2, sx: 0.16, sy: 2.1, sz: 1 });
    }
    if (!cityRoadZs.some((rz) => Math.abs(z - rz) < outerRoadGap)) {
      dashes.push({ x: -(outerX + step), y: -0.14, z, rx: -Math.PI / 2, sx: 0.15, sy: 2.1, sz: 1 });
      dashes.push({ x:  (outerX + step), y: -0.14, z, rx: -Math.PI / 2, sx: 0.15, sy: 2.1, sz: 1 });
    }
  }
  addInstancedBatch(group, new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xfacc15 }), dashes);

  const xwalks = [];
  const cwSpan = roadW - 0.8;
  const cwOffset = roadW * 0.5 + 1.5;
  for (const ix of [-outerX, outerX]) {
    for (const iz of [-outerZ, outerZ]) {
      for (const sgnZ of [-1, 1]) {
        const cz = iz + sgnZ * cwOffset;
        for (let i = 0; i < 6; i++) {
          const ox = -cwSpan * 0.44 + (cwSpan * 0.88 * i) / 5;
          xwalks.push({ x: ix + ox, y: -0.138, z: cz, rx: -Math.PI / 2, sx: 0.42, sy: 2.1, sz: 1 });
        }
      }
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

  const ring1W = step - (roadW + sideRoadW) * 0.5;
  const ring1Off = roadW * 0.5 + ring1W * 0.5;
  const xBlocks = [
    { x: 0, w: outerX * 2 - roadW },
    { x: -(outerX + ring1Off), w: ring1W },
    { x:  (outerX + ring1Off), w: ring1W },
    { x: -(outerX + step * 1.5), w: step - sideRoadW },
    { x:  (outerX + step * 1.5), w: step - sideRoadW },
    { x: -(outerX + step * 2.5), w: step - sideRoadW },
    { x:  (outerX + step * 2.5), w: step - sideRoadW },
  ];
  const zBlocks = [
    { z: 0, d: outerZ * 2 - roadW },
    { z: -(outerZ + ring1Off), d: ring1W },
    { z:  (outerZ + ring1Off), d: ring1W },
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
      if (bi === 0 && bj === 0) continue;

      blockSlabs.push({ x: xb.x, y: -0.08, z: zb.z, sx: xb.w, sy: 0.2, sz: zb.d });

      const isRing1 = bi <= 2 && bj <= 2;
      const isSouthFront = bj === 2 && bi <= 2;
      const pad = 2.6;
      const usableW = Math.max(6, xb.w - pad * 2);
      const usableD = Math.max(6, zb.d - pad * 2);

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

function buildSuburbScenery(group, { width, height, rng, isNight, entrance, asphaltTex, asphaltBumpTex, concreteTex, concreteBumpTex, pouredConcreteTex, pouredConcreteBumpTex }) {
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const ent = entrance || { side: 'south', x: 0, z: halfH, gateW: 6.0 };
  const entHalf = ent.gateW * 0.5;

  const dTexSrc = pouredConcreteTex || concreteTex;
  const dBumpSrc = pouredConcreteBumpTex || concreteBumpTex;
  const driveConcTex = dTexSrc ? cloneTextureRepeat(dTexSrc, 0.55, 0.75) : null;
  const driveConcBump = dBumpSrc ? cloneTextureRepeat(dBumpSrc, 0.55, 0.75) : null;
  const swMat = new THREE.MeshStandardMaterial({
    map: driveConcTex,
    bumpMap: driveConcBump,
    bumpScale: 0.06,
    color: 0xd8dfe8,
    roughness: 0.96,
    metalness: 0.0,
  });
  const roadW = 6.2;
  const rX = halfW + 18.0;
  const rZ = halfH + 18.0;
  const subStep = 36;
  const subRoadXs = [-rX, rX, -(rX + subStep), rX + subStep, -(rX + subStep * 2), rX + subStep * 2, -(rX + subStep * 3), rX + subStep * 3];
  const subRoadZs = [-rZ, rZ, -(rZ + subStep), rZ + subStep, -(rZ + subStep * 2), rZ + subStep * 2, -(rZ + subStep * 3), rZ + subStep * 3];

  const subRoads = [];
  for (const rz of subRoadZs) subRoads.push({ x: 0, y: -0.155, z: rz, rx: -Math.PI / 2, sx: 360, sy: roadW, sz: 1 });
  for (const rx of subRoadXs) subRoads.push({ x: rx, y: -0.155, z: 0, rx: -Math.PI / 2, sx: roadW, sy: 360, sz: 1 });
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
  addWeatheredRoads(group, subRoads, { asphaltTex, asphaltBumpTex, tint: 0xffffff, fallbackColor: 0x3b424f });

  const subWalks = [];
  const swOff = roadW * 0.5 + 0.85;
  for (const rz of [-rZ, rZ]) {
    subWalks.push(
      { x: 0, y: -0.162, z: rz - swOff, rx: -Math.PI / 2, sx: 360, sy: 1.5, sz: 1 },
      { x: 0, y: -0.162, z: rz + swOff, rx: -Math.PI / 2, sx: 360, sy: 1.5, sz: 1 }
    );
  }
  for (const rx of [-rX, rX]) {
    subWalks.push(
      { x: rx - swOff, y: -0.162, z: 0, rx: -Math.PI / 2, sx: 1.5, sy: 360, sz: 1 },
      { x: rx + swOff, y: -0.162, z: 0, rx: -Math.PI / 2, sx: 1.5, sy: 360, sz: 1 }
    );
  }
  addTexturedConcretePlanes(group, subWalks, { concreteTex, concreteBumpTex, tint: 0xd8dfe8, tileScale: 6.0 });

  const subDashes = [];
  const subDashGap = roadW * 0.5 + 2.4;
  for (let x = -175; x <= 175; x += 5.0) {
    if (subRoadXs.some((rx) => Math.abs(x - rx) < subDashGap)) continue;
    subDashes.push({ x, y: -0.145, z: -rZ, rx: -Math.PI / 2, sx: 2.0, sy: 0.14, sz: 1 });
    if (!(ent.side === 'south' && Math.abs(x - ent.x) < entHalf + 2.2)) {
      subDashes.push({ x, y: -0.145, z: rZ, rx: -Math.PI / 2, sx: 2.0, sy: 0.14, sz: 1 });
    }
    subDashes.push({ x, y: -0.145, z: -(rZ + subStep), rx: -Math.PI / 2, sx: 2.0, sy: 0.14, sz: 1 });
    subDashes.push({ x, y: -0.145, z:  (rZ + subStep), rx: -Math.PI / 2, sx: 2.0, sy: 0.14, sz: 1 });
  }
  for (let z = -175; z <= 175; z += 5.0) {
    if (subRoadZs.some((rz) => Math.abs(z - rz) < subDashGap)) continue;
    if (!(ent.side === 'west' && Math.abs(z - ent.z) < entHalf + 2.2)) {
      subDashes.push({ x: -rX, y: -0.145, z, rx: -Math.PI / 2, sx: 0.14, sy: 2.0, sz: 1 });
    }
    subDashes.push({ x: rX, y: -0.145, z, rx: -Math.PI / 2, sx: 0.14, sy: 2.0, sz: 1 });
    subDashes.push({ x: -(rX + subStep), y: -0.145, z, rx: -Math.PI / 2, sx: 0.14, sy: 2.0, sz: 1 });
    subDashes.push({ x:  (rX + subStep), y: -0.145, z, rx: -Math.PI / 2, sx: 0.14, sy: 2.0, sz: 1 });
  }
  addInstancedBatch(group, new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xfacc15 }), subDashes);

  const wallPalette = [0xf8f3e6, 0xdbeafe, 0xfde68a, 0xe2ece5, 0xfad7c8, 0xe8e4f0, 0xfef3c7];
  const roofPalette = [0x9a3412, 0x475569, 0x7c2d12, 0x334155, 0x6b4f3a, 0x854d0e];

  const bodies = [];
  const roofs = [];
  const chimneys = [];
  const windows = [];
  const doors = [];
  const garageDoors = [];
  const steps = [];
  const driveways = [];
  const drivewayRects = [];
  const houseFootprints = [];

  const isClearOfSubRoads = (x, z, margin = 6.2) => {
    if (subRoadXs.some((rx) => Math.abs(x - rx) < margin)) return false;
    if (subRoadZs.some((rz) => Math.abs(z - rz) < margin)) return false;
    if (ent.side === 'west') {
      if (x < -halfW && x > -(rX + 2) && Math.abs(z - ent.z) < entHalf + 5.2) return false;
    } else {
      if (z > halfH && z < rZ + 2 && Math.abs(x - ent.x) < entHalf + 5.2) return false;
    }
    return true;
  };

  const pushHouse = (x, z, rotY, distToRoadCenter = 0) => {
    if (!isClearOfSubRoads(x, z, 6.2)) return;
    const baseY = -0.18;
    const w = 6.4 + rng() * 1.3;
    const d = 5.0 + rng() * 1.0;
    const h = 3.0 + rng() * 0.7;
    const roofH = 2.0 + rng() * 0.5;
    const wCol = wallPalette[Math.floor(rng() * wallPalette.length)];
    const rCol = roofPalette[Math.floor(rng() * roofPalette.length)];
    const sinR = Math.sin(rotY);
    const cosR = Math.cos(rotY);

    houseFootprints.push({ x, z, r: Math.max(w, d) * 0.68 + 1.5 });

    bodies.push({ x, y: baseY + h * 0.5, z, ry: rotY, sx: w, sy: h, sz: d, color: wCol });
    roofs.push({ x, y: baseY + h - 0.02, z, ry: rotY, sx: w, sy: roofH, sz: d, color: rCol });

    const frontZ = d * 0.5 + 0.05;
    const garageOffX = w * 0.23;
    const garageW = Math.min(2.6, w * 0.38);

    garageDoors.push({
      x: x + garageOffX * cosR + frontZ * sinR,
      y: baseY + 1.05,
      z: z - garageOffX * sinR + frontZ * cosR,
      ry: rotY,
      sx: garageW,
      sy: 2.05,
      sz: 0.12,
    });

    const exactDriveLen = distToRoadCenter > 0 ? distToRoadCenter - roadW * 0.5 - d * 0.5 : 0;
    if (exactDriveLen > 0.6) {
      const fwdOff = d * 0.5 + exactDriveLen * 0.5;
      const dx = x + garageOffX * cosR + fwdOff * sinR;
      const dz = z - garageOffX * sinR + fwdOff * cosR;
      driveways.push({
        x: dx,
        y: -0.158,
        z: dz,
        ry: rotY,
        sx: garageW + 0.15,
        sy: 0.004,
        sz: exactDriveLen,
      });
      drivewayRects.push({ x: dx, z: dz, r: Math.max(garageW, exactDriveLen) * 0.55 + 1.0 });
    }

    const cx = -w * 0.26;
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

    const doorOffX = -w * 0.14;
    doors.push({
      x: x + doorOffX * cosR + frontZ * sinR,
      y: baseY + 0.96,
      z: z - doorOffX * sinR + frontZ * cosR,
      ry: rotY,
      sx: 0.92,
      sy: 1.88,
      sz: 0.12,
    });
    steps.push({
      x: x + doorOffX * cosR + (d * 0.5 + 0.42) * sinR,
      y: baseY + 0.16,
      z: z - doorOffX * sinR + (d * 0.5 + 0.42) * cosR,
      ry: rotY,
      sx: 1.45,
      sy: 0.32,
      sz: 0.8,
    });

    const winOffX = -w * 0.35;
    windows.push({
      x: x + winOffX * cosR + frontZ * sinR,
      y: baseY + h * 0.58,
      z: z - winOffX * sinR + frontZ * cosR,
      ry: rotY,
      sx: 1.08,
      sy: 1.0,
      sz: 0.12,
    });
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

  const outerSetback = 9.6;
  const innerSetback = 9.2;
  for (let x = -halfW - 4; x <= halfW + 4; x += 10.6) {
    pushHouse(x, -(rZ + outerSetback), 0, outerSetback);
  }
  for (let x = -halfW + 3; x <= halfW - 3; x += 10.6) {
    pushHouse(x, -(rZ - innerSetback), Math.PI, innerSetback);
  }
  for (let z = -halfH + 2; z <= halfH - 2; z += 10.4) {
    pushHouse(-(rX - innerSetback), z, -Math.PI / 2, innerSetback);
    pushHouse( (rX - innerSetback), z,  Math.PI / 2, innerSetback);
    pushHouse(-(rX + outerSetback), z,  Math.PI / 2, outerSetback);
    pushHouse( (rX + outerSetback), z, -Math.PI / 2, outerSetback);
  }
  for (let x = -halfW - 4; x <= halfW + 4; x += 11.2) {
    pushHouse(x, rZ + outerSetback, Math.PI, outerSetback);
  }

  const farSubBodies = [];
  const farSubRoofs = [];
  const farSubTrees = [];
  const farSubPines = [];
  for (let gx = -142; gx <= 142; gx += 13.4) {
    for (let gz = -142; gz <= 142; gz += 13.4) {
      if (Math.abs(gx) < rX + 14.5 && Math.abs(gz) < rZ + 14.5) continue;
      const px = gx + (rng() - 0.5) * 1.8;
      const pz = gz + (rng() - 0.5) * 1.8;
      if (!isClearOfSubRoads(px, pz, 8.2)) continue;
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
        if (isClearOfSubRoads(tx, tz, 5.4)) {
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
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65, flatShading: true }),
    garageDoors
  );
  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    swMat,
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
    if (drivewayRects.some((dr) => Math.hypot(px - dr.x, pz - dr.z) < dr.r)) continue;
    treeSpots.push({ x: px, z: pz, scale: 0.85 + rng() * 0.42 });
  }
  addInstancedOakTrees(group, treeSpots, rng);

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

function buildRuralScenery(group, { width, height, rng, entrance, grassTex, grassBumpTex, dirtTex, dirtBumpTex }) {
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const ent = entrance || { side: 'south', x: 0, z: halfH, gateW: 6.0 };
  const entHalf = ent.gateW * 0.5;

  const hillGrassTex = grassTex ? cloneTextureRepeat(grassTex, 4.5, 4.5) : null;
  const hillGrassBump = grassBumpTex ? cloneTextureRepeat(grassBumpTex, 4.5, 4.5) : null;
  const hillMat1 = new THREE.MeshStandardMaterial({
    map: hillGrassTex,
    bumpMap: hillGrassBump,
    bumpScale: 0.055,
    color: 0x739f4e,
    roughness: 0.96,
    metalness: 0.0,
    flatShading: true,
  });
  const hillMat2 = new THREE.MeshStandardMaterial({
    map: hillGrassTex,
    bumpMap: hillGrassBump,
    bumpScale: 0.055,
    color: 0x628c43,
    roughness: 0.96,
    metalness: 0.0,
    flatShading: true,
  });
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

  const barnGable = new THREE.Mesh(createGablePrismGeo(0.5, 0.5), redBarnMat);
  barnGable.scale.set(barnW, gableH, barnL);
  barnGable.position.y = barnH;
  barnGable.castShadow = true;
  barnGroup.add(barnGable);

  const barnRoof = new THREE.Mesh(createGableRoofCapGeo(0.56, 0.54, 0.09), barnRoofMat);
  barnRoof.scale.set(barnW, gableH, barnL);
  barnRoof.position.y = barnH - 0.12;
  barnRoof.castShadow = true;
  barnGroup.add(barnRoof);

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

  const countryRoadZ = halfH + 14.5;
  const ruralDirtSegs = [{ x: 0, y: -0.155, z: countryRoadZ, w: 360, d: 6.2 }];

  const westLaneX = -(halfW + 10.5);
  if (ent.side === 'west') {
    const spurLen = Math.abs(westLaneX) - (halfW + 1.8) + 3.0;
    ruralDirtSegs.push({
      x: -(halfW + 1.8 + (spurLen - 3.0) * 0.5),
      y: -0.152,
      z: ent.z,
      w: spurLen,
      d: ent.gateW + 0.4,
    });
    const dropLen = countryRoadZ - ent.z + ent.gateW * 0.5;
    ruralDirtSegs.push({
      x: westLaneX,
      y: -0.152,
      z: ent.z - ent.gateW * 0.5 + dropLen * 0.5,
      w: 6.4,
      d: dropLen,
    });
  } else {
    const driveLen = countryRoadZ - (halfH + 1.8);
    ruralDirtSegs.push({
      x: ent.x,
      y: -0.152,
      z: halfH + 1.8 + driveLen * 0.5,
      w: ent.gateW + 0.4,
      d: driveLen + 1.2,
    });
  }
  const ruralRoadMat = dirtTex
    ? new THREE.MeshStandardMaterial({
        map: dirtTex,
        bumpMap: dirtBumpTex || null,
        bumpScale: 0.095,
        color: 0xd6c3a4,
        roughness: 0.98,
        metalness: 0.0,
      })
    : new THREE.MeshStandardMaterial({ color: 0xbba57d, roughness: 0.97, metalness: 0.0 });
  for (const seg of ruralDirtSegs) {
    const mesh = new THREE.Mesh(createTiledPlaneGeo(seg.w, seg.d, 9.5), ruralRoadMat);
    mesh.rotation.x = -Math.PI / 2;
    const yOff = seg.d > seg.w ? 0.0015 : 0;
    mesh.position.set(seg.x, seg.y + yOff, seg.z);
    mesh.receiveShadow = true;
    group.add(mesh);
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
    if (!isClearOfRuralRoad(cx, cz, 3.8)) continue;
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
    if (Math.hypot(px - (barnX + 8.6), pz - (barnZ - 1.0)) < 6.4) continue;
    if (Math.hypot(px - (halfW + 10.5), pz - -halfH * 0.35) < 7.5) continue;
    const sc = 0.95 + rng() * 0.55;
    if (i % 3 !== 0) pines.push({ x: px, z: pz, scale: sc });
    else oaks.push({ x: px, z: pz, scale: sc });
  }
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
    if (Math.hypot(bx - barnX, bz - barnZ) < 9.5) continue;
    if (Math.hypot(bx - (barnX + 8.6), bz - (barnZ - 1.0)) < 5.5) continue;
    if (Math.hypot(bx - (halfW + 10.5), bz - -halfH * 0.35) < 6.0) continue;
    bushes.push({ x: bx, z: bz, scale: 0.55 + rng() * 0.35 });
  }
  addInstancedPineTrees(group, pines, rng, true);
  addInstancedOakTrees(group, oaks, rng, true);
  addInstancedPineTrees(group, farPines, rng, false);
  addInstancedOakTrees(group, farOaks, rng, false);
  addInstancedBushes(group, bushes, rng);
}

function buildIndustrialScenery(group, { width, height, rng, entrance, asphaltTex, asphaltBumpTex }) {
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
    for (let z = -halfH + 1.2; z <= halfH + 8; z += 8.6) {
      for (const sign of [-1, 1]) {
        if (ent.side === 'west' && sign === -1 && Math.abs(z - ent.z) < entHalf + 5.0) continue;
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

  const craneMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5, metalness: 0.4, flatShading: true });
  for (const sign of [-1, 1]) {
    let craneZ = 0;
    if (ent.side === 'west' && sign === -1 && Math.abs(craneZ - ent.z) < entHalf + 6.0) {
      craneZ = ent.z > 0 ? -halfH * 0.45 : halfH * 0.45;
    }
    const cg = new THREE.Group();
    cg.position.set(sign * (halfW + 10.2), -0.18, craneZ);
    for (const lx of [-5.5, 5.5]) {
      for (const lz of [-3.2, 3.2]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.85, 13.8, 0.85), craneMat);
        leg.position.set(lx, 6.9, lz);
        leg.castShadow = true;
        cg.add(leg);
      }
      const sideTie = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.9, 7.2), craneMat);
      sideTie.position.set(lx, 13.6, 0);
      cg.add(sideTie);
    }
    for (const lz of [-3.2, 3.2]) {
      const girder = new THREE.Mesh(new THREE.BoxGeometry(13.6, 1.05, 0.85), craneMat);
      girder.position.set(0, 13.8, lz);
      girder.castShadow = true;
      cg.add(girder);
    }
    group.add(cg);
  }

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

  const indRoadW = 7.4;
  const indRoadZs = [-(halfH + 24), halfH + 24, -(halfH + 62), halfH + 62, -(halfH + 100), halfH + 100, -(halfH + 138), halfH + 138];
  const indRoadXs = [-(halfW + 28), halfW + 28, -(halfW + 68), halfW + 68, -(halfW + 108), halfW + 108, -(halfW + 148), halfW + 148];
  const indRoads = [];
  for (const rz of indRoadZs) indRoads.push({ x: 0, y: -0.16, z: rz, rx: -Math.PI / 2, sx: 380, sy: indRoadW, sz: 1 });
  for (const rx of indRoadXs) indRoads.push({ x: rx, y: -0.16, z: 0, rx: -Math.PI / 2, sx: indRoadW, sy: 380, sz: 1 });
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
  addWeatheredRoads(group, indRoads, { asphaltTex, asphaltBumpTex, tint: 0xffffff, fallbackColor: 0x374151 });

  const indDashes = [];
  for (let x = -180; x <= 180; x += 5.4) {
    if (indRoadXs.some((rx) => Math.abs(x - rx) < indRoadW * 0.5 + 2.8)) continue;
    indDashes.push({ x, y: -0.148, z: -(halfH + 24), rx: -Math.PI / 2, sx: 2.3, sy: 0.16, sz: 1 });
    if (!(ent.side === 'south' && Math.abs(x - ent.x) < entHalf + 2.5)) {
      indDashes.push({ x, y: -0.148, z: (halfH + 24), rx: -Math.PI / 2, sx: 2.3, sy: 0.16, sz: 1 });
    }
    indDashes.push({ x, y: -0.148, z: -(halfH + 62), rx: -Math.PI / 2, sx: 2.3, sy: 0.16, sz: 1 });
    indDashes.push({ x, y: -0.148, z:  (halfH + 62), rx: -Math.PI / 2, sx: 2.3, sy: 0.16, sz: 1 });
  }
  for (let z = -180; z <= 180; z += 5.4) {
    if (indRoadZs.some((rz) => Math.abs(z - rz) < indRoadW * 0.5 + 2.8)) continue;
    if (!(ent.side === 'west' && Math.abs(z - ent.z) < entHalf + 2.5)) {
      indDashes.push({ x: -(halfW + 28), y: -0.148, z, rx: -Math.PI / 2, sx: 0.16, sy: 2.3, sz: 1 });
    }
    indDashes.push({ x: (halfW + 28), y: -0.148, z, rx: -Math.PI / 2, sx: 0.16, sy: 2.3, sz: 1 });
    indDashes.push({ x: -(halfW + 68), y: -0.148, z, rx: -Math.PI / 2, sx: 0.16, sy: 2.3, sz: 1 });
    indDashes.push({ x:  (halfW + 68), y: -0.148, z, rx: -Math.PI / 2, sx: 0.16, sy: 2.3, sz: 1 });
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

  const trees = [];
  for (let i = 0; i < 32; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const tx = side * (halfW + 19.5 + rng() * 3.2);
    const tz = -halfH + 1.5 + (i / 32) * (height + 12);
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

function buildCoastalScenery(group, { width, height, rng, entrance, asphaltTex, asphaltBumpTex }) {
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
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.26, 17.5), deckMat);
  pierDeck.position.set(pierX, 0.06, -(halfH + 10.95));
  pierDeck.castShadow = true;
  pierDeck.receiveShadow = true;
  group.add(pierDeck);

  const pilings = [];
  for (let x = -halfW - 14; x <= halfW + 14; x += 3.2) {
    if (Math.abs(x - pierX) < 3.0) continue;
    pilings.push({ x, y: 0.42, z: -(halfH + 3.1) });
  }
  for (let z = -(halfH + 4.0); z >= -(halfH + 19.4); z -= 3.2) {
    pilings.push({ x: pierX - 2.35, y: 0.32, z }, { x: pierX + 2.35, y: 0.32, z });
  }
  addInstancedBatch(group, new THREE.CylinderGeometry(0.2, 0.22, 1.25, 6), pilingMat, pilings, { castShadow: true });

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

  const boatHulls = [];
  const boatMasts = [];
  const boatSails = [];
  const hullCols = [0xf8fafc, 0xef4444, 0x2563eb, 0xf59e0b];
  for (let i = 0; i < 24; i++) {
    const bx = -140 + (i / 23) * 280 + (rng() - 0.5) * 6.0;
    const bz = -(halfH + 14.0 + rng() * 115.0);
    if (Math.hypot(bx - (halfW + 11.5), bz - -(halfH + 12.5)) < 8.5) continue;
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

  const cabanaBodies = [];
  const cabanaRoofs = [];
  const cabanaCols = [0x38bdf8, 0xfb7185, 0xfbbf24, 0x34d399, 0xa78bfa];
  for (let i = 0; i < 5; i++) {
    const cz = -halfH + 2.5 + i * 6.8;
    if (cz > coastRoadZ - 6.2) continue;
    const wx = -(halfW + 8.8);
    if (isClearOfCoastRoad(wx, cz, 2.8)) {
      cabanaBodies.push({ x: wx, y: 1.22, z: cz, sx: 4.2, sy: 2.8, sz: 4.4 });
      cabanaRoofs.push({
        x: wx,
        y: 2.6,
        z: cz,
        sx: 4.2,
        sy: 1.75,
        sz: 4.4,
        color: cabanaCols[i % cabanaCols.length],
      });
    }
    const ex = halfW + 8.8;
    if (i > 0 && isClearOfCoastRoad(ex, cz, 2.8)) {
      cabanaBodies.push({ x: ex, y: 1.22, z: cz, sx: 4.2, sy: 2.8, sz: 4.4 });
      cabanaRoofs.push({
        x: ex,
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

  const coastRoadSegs = [{ x: 0, y: -0.155, z: coastRoadZ, w: 380, d: 6.2 }];
  if (ent.side === 'west') {
    const spurLen = Math.abs(coastWestLaneX) - (halfW + 1.8) + 3.0;
    coastRoadSegs.push({
      x: -(halfW + 1.8 + (spurLen - 3.0) * 0.5),
      y: -0.152,
      z: ent.z,
      w: spurLen,
      d: ent.gateW + 0.4,
    });
    const dropLen = coastRoadZ - ent.z + entHalf;
    coastRoadSegs.push({
      x: coastWestLaneX,
      y: -0.152,
      z: ent.z - entHalf + dropLen * 0.5,
      w: 6.4,
      d: dropLen,
    });
  } else {
    const coastDriveLen = coastRoadZ - (halfH + 1.8);
    coastRoadSegs.push({
      x: ent.x,
      y: -0.152,
      z: halfH + 1.8 + coastDriveLen * 0.5,
      w: ent.gateW + 0.4,
      d: coastDriveLen + 1.0,
    });
  }
  addWeatheredRoads(group, coastRoadSegs, { asphaltTex, asphaltBumpTex, tint: 0xffffff, fallbackColor: 0x3b424f });

  const coastDashes = [];
  const dashGapX = ent.side === 'west' ? coastWestLaneX : ent.x;
  for (let x = -182; x <= 182; x += 5.0) {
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
      const px = gx + (rng() - 0.5) * 2.5;
      const pz = gz + (rng() - 0.5) * 2.5;
      if (!isClearOfCoastRoad(px, pz, 5.2)) continue;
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

function buildFreeRoamCityScenery(group, level, { width, height, rng, isNight, isGolden, concreteBumpTex, grassTex, grassBumpTex }) {
  const halfW = width * 0.5;
  const halfH = height * 0.5;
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
    0xf1f5f9,
    0xede5da,
    0xdbeafe,
    0xe8d5c4,
    0xd4dce6,
    0xf3ead8,
    0xdce6de,
    0xe2e8f0,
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
      if (Math.abs(ix) === 1 && Math.abs(iz) === 1) continue;

      const { cz, bd: blockDepth } = getBlockZ(iz);
      const ring = Math.max(Math.abs(ix), Math.abs(iz));
      const isRing1 = ring === 2;
      const isSouthFront = iz === 2 && Math.abs(ix) <= 2;

      blockSlabs.push({ x: cx, y: 0.12, z: cz, sx: blockW, sy: 0.24, sz: blockDepth });
      if (ring <= 3) {
        blockCurbs.push({ x: cx, y: 0.06, z: cz, sx: blockW + 0.2, sy: 0.12, sz: blockDepth + 0.2 });
      }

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
          const bh = isSouthFront
            ? 5.2 + rng() * 3.8
            : (iz < 0 ? 11.0 : 8.5) + rng() * 12.0;
          pushBuilding(bx, bz, bw, bd, bh, true);
        }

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

  const citySwBump = concreteBumpTex ? cloneTextureRepeat(concreteBumpTex, 6, 4) : null;
  const swMat = new THREE.MeshStandardMaterial({
    map: swTex,
    bumpMap: citySwBump,
    bumpScale: 0.055,
    color: 0xe6ebf2,
    roughness: 0.95,
    metalness: 0.0,
  });
  const curbMat = new THREE.MeshStandardMaterial({
    map: swTex,
    bumpMap: citySwBump,
    bumpScale: 0.05,
    color: 0xa0abb8,
    roughness: 0.94,
    metalness: 0.0,
  });
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), swMat, blockSlabs, {
    castShadow: false,
    receiveShadow: true,
  });
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), curbMat, blockCurbs, {
    castShadow: false,
    receiveShadow: true,
  });
  if (parkLawns.length) {
    const pocketGrassTex = grassTex ? cloneTextureRepeat(grassTex, 4.0, 3.0) : null;
    const pocketGrassBump = grassBumpTex ? cloneTextureRepeat(grassBumpTex, 4.0, 3.0) : null;
    addInstancedBatch(
      group,
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({
        map: pocketGrassTex,
        bumpMap: pocketGrassBump,
        bumpScale: 0.06,
        color: 0x4f9a5b,
        roughness: 0.97,
        metalness: 0.0,
      }),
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

  const yellowLines = [];
  const outerCrosswalks = [];
  const nsAvenues = [-162, -108, -54, 0, 54, 108, 162];
  const ewStreets = [-126, -84, -42, 0, 42, 84, 126];

  for (const ax of nsAvenues) {
    for (const iz of [-4, -3, -2, -1, 1, 2, 3, 4]) {
      const { cz } = getBlockZ(iz);
      if (Math.abs(ax) <= 54 && Math.abs(iz) === 1) continue;
      let segCenterZ = cz;
      let segLen = blockD - 2.4;
      if (Math.abs(ax) <= 54 && Math.abs(iz) === 2) {
        const sgn = Math.sign(iz);
        const startZ = sgn * 48.8;
        const endZ = sgn * 74.2;
        segCenterZ = (startZ + endZ) * 0.5;
        segLen = Math.abs(endZ - startZ);
      }
      yellowLines.push(
        { x: ax - 0.16, y: 0.022, z: segCenterZ, rx: -Math.PI / 2, sx: 0.13, sy: segLen, sz: 1 },
        { x: ax + 0.16, y: 0.022, z: segCenterZ, rx: -Math.PI / 2, sx: 0.13, sy: segLen, sz: 1 }
      );
    }
  }
  for (const sz of ewStreets) {
    for (const ix of [-3, -2, -1, 1, 2, 3]) {
      const { cx, bw: blockW } = getBlockX(ix);
      if (Math.abs(sz) <= 42 && Math.abs(ix) === 1) continue;
      let segCenterX = cx;
      let segLen = blockW - 2.4;
      if (Math.abs(sz) <= 42 && Math.abs(ix) === 2) {
        const sgn = Math.sign(ix);
        const startX = sgn * 60.8;
        const endX = sgn * 98.2;
        segCenterX = (startX + endX) * 0.5;
        segLen = Math.abs(endX - startX);
      }
      yellowLines.push(
        { x: segCenterX, y: 0.022, z: sz - 0.16, rx: -Math.PI / 2, sx: segLen, sy: 0.13, sz: 1 },
        { x: segCenterX, y: 0.022, z: sz + 0.16, rx: -Math.PI / 2, sx: segLen, sy: 0.13, sz: 1 }
      );
    }
  }
  addInstancedBatch(
    group,
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.84 }),
    yellowLines
  );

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
      pushDistCar(ax - curbOff, sign * 60.0, 0);
      pushDistCar(ax + curbOff, sign * 66.5, Math.PI);
    }
  }
  for (const sz of [-42, 0, 42]) {
    for (const sign of [-1, 1]) {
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

  for (const ax of [-54, 0, 54]) {
    const offs = ax === 0 ? [-4.2, 0, 4.2] : [-3.5, 0, 3.5];
    const bw = ax === 0 ? 3.1 : 2.7;
    for (const zExit of [-(halfH + 0.2), halfH + 0.2]) {
      for (const off of offs) {
        pushSawhorse(ax + off, zExit, 0, bw);
      }
    }
  }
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

function buildFreeRoamPortScenery(group, level, { width, height, rng, isNight, asphaltTex, asphaltBumpTex, pouredConcreteTex, pouredConcreteBumpTex }) {
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const quayZ = -(halfH + 1.5);

  const waterMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x0b253a : 0x166b8c,
    roughness: 0.24,
    metalness: 0.32,
    flatShading: true,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1400, 720), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -1.55, quayZ - 360);
  group.add(water);

  const foamMat = new THREE.MeshBasicMaterial({ color: 0xcbefff, transparent: true, opacity: 0.42 });
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1.3), foamMat);
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(0, -1.5, quayZ - 0.75);
  group.add(foam);

  const seawallTex = pouredConcreteTex ? cloneTextureRepeat(pouredConcreteTex, 56, 0.35) : null;
  const seawallBump = pouredConcreteBumpTex ? cloneTextureRepeat(pouredConcreteBumpTex, 56, 0.35) : null;
  const seawallMat = new THREE.MeshStandardMaterial({
    map: seawallTex,
    bumpMap: seawallBump,
    bumpScale: 0.07,
    color: 0x8a94a0,
    roughness: 0.96,
    metalness: 0.0,
  });
  const copingMat = new THREE.MeshStandardMaterial({
    map: seawallTex,
    bumpMap: seawallBump,
    bumpScale: 0.05,
    color: 0xe0e5ec,
    roughness: 0.94,
    metalness: 0.0,
  });
  const fenderMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.88, flatShading: true });
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.48, flatShading: true });

  const seawall = new THREE.Mesh(new THREE.BoxGeometry(1400, 1.9, 1.4), seawallMat);
  seawall.position.set(0, -0.92, quayZ + 0.7);
  seawall.receiveShadow = true;
  group.add(seawall);

  const coping = new THREE.Mesh(new THREE.BoxGeometry(1400, 0.22, 0.9), copingMat);
  coping.position.set(0, 0.04, quayZ + 0.45);
  coping.receiveShadow = true;
  group.add(coping);

  const fenders = [];
  const bollards = [];
  for (let x = -210; x <= 210; x += 12) {
    fenders.push({ x, y: -0.65, z: quayZ - 0.12, sx: 1.8, sy: 0.85, sz: 0.55 });
    bollards.push({ x: x + 6, y: 0.34, z: quayZ + 0.55 });
  }
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), fenderMat, fenders);
  addInstancedBatch(group, new THREE.CylinderGeometry(0.24, 0.30, 0.55, 8), bollardMat, bollards, { castShadow: true });

  const containerCols = [0xdc2626, 0x2563eb, 0xea580c, 0x0d9488, 0xd97706, 0x4f46e5, 0x059669, 0xf1f5f9];
  const shipContainers = [];
  const hullRedMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.78, flatShading: true });
  const hullNavyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, flatShading: true });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, flatShading: true });
  const whiteShipMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.62, flatShading: true });
  const bridgeGlassMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0xfef08a : 0x0f172a,
    emissive: isNight ? 0xfde047 : 0x000000,
    emissiveIntensity: isNight ? 0.85 : 0,
    roughness: 0.2,
  });
  const funnelMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.55, flatShading: true });

  const buildCargoShip = (cx, shipLen, shipBeam, isHero) => {
    const sg = new THREE.Group();
    const cz = quayZ - shipBeam * 0.5 - 2.4;
    sg.position.set(cx, -1.55, cz);

    const halfL = shipLen * 0.5;
    const halfB = shipBeam * 0.5;

    const lowerSections = [
      { xB: -halfL * 0.94, zB: halfB * 0.62, xT: -halfL * 0.98, zT: halfB * 0.78 },
      { xB: -halfL * 0.68, zB: halfB * 0.88, xT: -halfL * 0.68, zT: halfB * 0.95 },
      { xB:  halfL * 0.58, zB: halfB * 0.88, xT:  halfL * 0.62, zT: halfB * 0.95 },
      { xB:  halfL * 0.80, zB: halfB * 0.44, xT:  halfL * 0.84, zT: halfB * 0.56 },
      { xB:  halfL * 0.94, zB: 0.22,         xT:  halfL * 0.97, zT: 0.26 },
    ];
    const stripeSections = [
      { xB: -halfL * 0.98, zB: halfB * 0.78, xT: -halfL * 0.985, zT: halfB * 0.80 },
      { xB: -halfL * 0.68, zB: halfB * 0.95, xT: -halfL * 0.68,  zT: halfB * 0.96 },
      { xB:  halfL * 0.62, zB: halfB * 0.95, xT:  halfL * 0.63,  zT: halfB * 0.96 },
      { xB:  halfL * 0.84, zB: halfB * 0.56, xT:  halfL * 0.85,  zT: halfB * 0.58 },
      { xB:  halfL * 0.97, zB: 0.26,         xT:  halfL * 0.978, zT: 0.26 },
    ];
    const upperSections = [
      { xB: -halfL * 0.985, zB: halfB * 0.80, xT: -halfL * 1.00, zT: halfB * 0.88 },
      { xB: -halfL * 0.68,  zB: halfB * 0.96, xT: -halfL * 0.66, zT: halfB * 1.00 },
      { xB:  halfL * 0.63,  zB: halfB * 0.96, xT:  halfL * 0.68, zT: halfB * 1.00 },
      { xB:  halfL * 0.85,  zB: halfB * 0.58, xT:  halfL * 0.89, zT: halfB * 0.64 },
      { xB:  halfL * 0.978, zB: 0.26,         xT:  halfL * 1.05, zT: 0.20 },
    ];
    const forecastleSections = [
      { xB:  halfL * 0.78, zB: halfB * 0.84, xT:  halfL * 0.80, zT: halfB * 0.82 },
      { xB:  halfL * 0.89, zB: halfB * 0.64, xT:  halfL * 0.91, zT: halfB * 0.62 },
      { xB:  halfL * 1.05, zB: 0.20,         xT:  halfL * 1.08, zT: 0.18 },
    ];

    const lowerHull = new THREE.Mesh(createCargoShipHullSectionGeo(lowerSections, -0.35, 1.95, false), hullRedMat);
    sg.add(lowerHull);

    const bulbBow = new THREE.Mesh(new THREE.SphereGeometry(1.0, 10, 8), hullRedMat);
    bulbBow.scale.set(3.2, 0.92, 1.25);
    bulbBow.position.set(halfL * 0.955, 0.72, 0);
    sg.add(bulbBow);

    const waterlineStripe = new THREE.Mesh(createCargoShipHullSectionGeo(stripeSections, 1.94, 2.22, false), whiteShipMat);
    sg.add(waterlineStripe);

    const upperHull = new THREE.Mesh(createCargoShipHullSectionGeo(upperSections, 2.20, 5.45, true), hullNavyMat);
    upperHull.castShadow = isHero;
    upperHull.receiveShadow = isHero;
    sg.add(upperHull);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(shipLen * 0.74, 0.16, shipBeam * 0.88), deckMat);
    deck.position.set(-shipLen * 0.05, 5.52, 0);
    sg.add(deck);

    const forecastle = new THREE.Mesh(createCargoShipHullSectionGeo(forecastleSections, 5.42, 7.05, true), hullNavyMat);
    forecastle.castShadow = isHero;
    sg.add(forecastle);

    const bowMast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 4.6, 6), whiteShipMat);
    bowMast.position.set(halfL * 0.96, 9.3, 0);
    sg.add(bowMast);

    const bridgeX = -shipLen * 0.34;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(10.5, 10.6, shipBeam * 0.76), whiteShipMat);
    tower.position.set(bridgeX, 10.75, 0);
    tower.castShadow = isHero;
    const upperDeckHouse = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.6, shipBeam * 0.62), whiteShipMat);
    upperDeckHouse.position.set(bridgeX + 0.8, 17.2, 0);
    const wings = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.0, shipBeam + 2.6), whiteShipMat);
    wings.position.set(bridgeX + 1.8, 15.2, 0);
    const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.92, shipBeam + 2.7), bridgeGlassMat);
    bridgeWin.position.set(bridgeX + 1.8, 15.35, 0);
    const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 4.8, 6), whiteShipMat);
    radarMast.position.set(bridgeX + 1.6, 20.8, 0);
    const radarBar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 3.2), whiteShipMat);
    radarBar.position.set(bridgeX + 1.6, 22.8, 0);
    const funnel = new THREE.Mesh(new THREE.BoxGeometry(3.8, 5.2, 4.0), funnelMat);
    funnel.position.set(bridgeX - 3.6, 16.9, 0);
    const funnelCap = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.9, 4.1), hullNavyMat);
    funnelCap.position.set(bridgeX - 3.6, 19.7, 0);
    sg.add(tower, upperDeckHouse, wings, bridgeWin, radarMast, radarBar, funnel, funnelCap);

    const bayStartX = -shipLen * 0.20;
    const bayEndX = shipLen * 0.31;
    for (let bx = bayStartX; bx <= bayEndX; bx += 8.6) {
      const isFwdBay = bx > shipLen * 0.24;
      const rows = isFwdBay ? [-0.65, 0.65] : [-1, 0, 1];
      for (const row of rows) {
        const tiers = (isFwdBay ? 1 : 2) + Math.floor(rng() * 3);
        for (let lv = 0; lv < tiers; lv++) {
          shipContainers.push({
            x: cx + bx,
            y: -1.55 + 5.6 + 1.3 + lv * 2.62,
            z: cz + row * 3.05,
            sx: 7.6,
            sy: 2.6,
            sz: 2.5,
            color: containerCols[Math.floor(rng() * containerCols.length)],
          });
        }
      }
    }
    group.add(sg);
  };

  buildCargoShip(0, 114, 17.5, true);
  buildCargoShip(-148, 102, 16.5, false);
  buildCargoShip(148, 102, 16.5, false);

  addInstancedBatch(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.26, flatShading: true }),
    shipContainers,
    { castShadow: false }
  );

  const craneMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.52, metalness: 0.35, flatShading: true });
  const craneCableMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.5 });
  for (const cx of [-166, -128, 128, 166]) {
    const cg = new THREE.Group();
    cg.position.set(cx, 0, quayZ + 5.2);
    for (const sx of [-7.5, 7.5]) {
      for (const sz of [-4.5, 4.5]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(1.1, 20.5, 1.1), craneMat);
        leg.position.set(sx, 10.25, sz);
        cg.add(leg);
      }
      for (const by of [12.2, 20.2]) {
        const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.25, 10.2), craneMat);
        sideBeam.position.set(sx, by, 0);
        cg.add(sideBeam);
      }
    }
    for (const sz of [-4.5, 4.5]) {
      for (const by of [12.2, 20.2]) {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(16.2, 1.3, 1.1), craneMat);
        cross.position.set(0, by, sz);
        cg.add(cross);
      }
    }
    for (const bxOff of [-1.6, 1.6]) {
      const girder = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.15, 40), craneMat);
      girder.position.set(bxOff, 19.2, -10.5);
      cg.add(girder);
    }
    const apexBar = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.9, 1.0), craneMat);
    apexBar.position.set(0, 27.6, 0);
    cg.add(apexBar);
    const addOuterStay = (x1, y1, z1, x2, y2, z2, r, mat) => {
      const p1 = new THREE.Vector3(x1, y1, z1);
      const p2 = new THREE.Vector3(x2, y2, z2);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, p1.distanceTo(p2), 5), mat);
      mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
      cg.add(mesh);
    };
    for (const sx of [-1.7, 1.7]) {
      addOuterStay(sx, 20.2, -4.5, sx, 27.6, 0, 0.3, craneMat);
      addOuterStay(sx, 20.2,  4.5, sx, 27.6, 0, 0.3, craneMat);
      addOuterStay(sx, 27.6, 0, sx, 19.4, -29.0, 0.1, craneCableMat);
      addOuterStay(sx, 27.6, 0, sx, 19.4,  8.5,  0.1, craneCableMat);
    }
    group.add(cg);
  }

  const buoys = [];
  for (let i = 0; i < 10; i++) {
    const bx = -160 + i * 36 + (rng() - 0.5) * 8;
    const bz = quayZ - 48 - (i % 2) * 32;
    buoys.push({ x: bx, y: -0.9, z: bz, sx: 0.9, sy: 1.5, sz: 0.9, color: i % 2 === 0 ? 0xef4444 : 0x22c55e });
  }
  addInstancedBatch(group, new THREE.CylinderGeometry(0.45, 0.85, 1.0, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, flatShading: true }), buoys);

  const farHeadlands = [];
  for (let i = 0; i < 14; i++) {
    const hx = -260 + (i / 13) * 520 + (rng() - 0.5) * 18;
    const hz = quayZ - 165 - rng() * 55;
    const rad = 28 + rng() * 34;
    const hh = 14 + rng() * 24;
    farHeadlands.push({ x: hx, y: -1.6 - hh * 0.22, z: hz, ry: rng() * Math.PI * 2, sx: rad * 1.4, sy: hh, sz: rad * 0.9, color: i % 2 === 0 ? 0x4b7059 : 0x5c7c65 });
  }
  addInstancedBatch(group, new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, flatShading: true }), farHeadlands);

  const gateZ = halfH + 1.2;
  const fencePostMat = new THREE.MeshStandardMaterial({ color: 0x7b8794, roughness: 0.44, metalness: 0.68, flatShading: true });
  const fenceFootingMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9, flatShading: true });
  const fenceWireMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.38, metalness: 0.72 });
  const baseChainTex = createChainLinkFenceTexture();
  const sharedChainMeshMat = new THREE.MeshStandardMaterial({
    map: baseChainTex,
    alphaTest: 0.28,
    transparent: false,
    side: THREE.DoubleSide,
    roughness: 0.45,
    metalness: 0.58,
  });

  const fencePosts = [];
  const fenceFootings = [];
  const fenceArms = [];
  const fenceH = 2.42;

  const addFenceSeg = (x1, z1, x2, z2, outSign = 1) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 1) return;
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const dx = (x2 - x1) / len;
    const dz = (z2 - z1) / len;
    const ang = Math.atan2(x2 - x1, z2 - z1);

    const panelGeo = createTiledPlaneGeo(len, fenceH - 0.14, 0.72, 0.72);
    panelGeo.rotateY(Math.PI / 2);
    const panel = new THREE.Mesh(panelGeo, sharedChainMeshMat);
    panel.position.set(cx, 0.10 + (fenceH - 0.14) * 0.5, cz);
    panel.rotation.y = ang;
    group.add(panel);

    for (const ry of [0.10, 1.24, fenceH]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, len), fencePostMat);
      rail.position.set(cx, ry, cz);
      rail.rotation.y = ang;
      group.add(rail);
    }

    const nx = Math.cos(ang) * outSign;
    const nz = -Math.sin(ang) * outSign;
    for (let w = 0; w < 3; w++) {
      const frac = (w + 1) / 3;
      const wy = fenceH + frac * 0.44;
      const wOff = frac * 0.34;
      const strand = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, len), fenceWireMat);
      strand.position.set(cx + nx * wOff, wy, cz + nz * wOff);
      strand.rotation.y = ang;
      group.add(strand);
    }

    const postCount = Math.max(2, Math.round(len / 3.8));
    for (let i = 0; i <= postCount; i++) {
      const t = i / postCount;
      const px = x1 + dx * (len * t);
      const pz = z1 + dz * (len * t);
      const isEnd = i === 0 || i === postCount;
      const pScale = isEnd ? 1.35 : 1.0;
      fencePosts.push({ x: px, y: fenceH * 0.5 + 0.02, z: pz, sx: pScale, sy: fenceH + 0.08, sz: pScale });
      fenceFootings.push({ x: px, y: 0.08, z: pz, sx: 0.28 * pScale, sy: 0.16, sz: 0.28 * pScale });
      fenceArms.push({
        x: px + nx * 0.18,
        y: fenceH + 0.22,
        z: pz + nz * 0.18,
        ry: ang,
        rz: -outSign * 0.66,
      });
    }
  };
  addFenceSeg(-(halfW + 1.2), quayZ + 1.4, -(halfW + 1.2), gateZ, -1);
  addFenceSeg(halfW + 1.2, quayZ + 1.4, halfW + 1.2, gateZ, 1);
  addFenceSeg(-(halfW + 1.2), gateZ, -10.5, gateZ, 1);
  addFenceSeg(10.5, gateZ, halfW + 1.2, gateZ, 1);

  addInstancedBatch(group, new THREE.CylinderGeometry(0.055, 0.065, 1.0, 6), fencePostMat, fencePosts, { castShadow: true });
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), fenceFootingMat, fenceFootings);
  addInstancedBatch(group, new THREE.BoxGeometry(0.05, 0.58, 0.05), fencePostMat, fenceArms);

  const gantryMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.55, metalness: 0.35, flatShading: true });
  const boothMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7, flatShading: true });
  const redArmMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
  const whiteArmMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });

  const gateG = new THREE.Group();
  gateG.position.set(0, 0, gateZ);
  for (const gx of [-10.6, 0, 10.6]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.2, 0.9), gantryMat);
    col.position.set(gx, 3.1, 0);
    col.castShadow = true;
    gateG.add(col);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(22.6, 1.5, 1.3), gantryMat);
  beam.position.set(0, 6.3, 0);
  beam.castShadow = true;
  const signStripe = new THREE.Mesh(new THREE.BoxGeometry(22.7, 0.28, 1.36), bollardMat);
  signStripe.position.set(0, 5.65, 0);
  gateG.add(beam, signStripe);

  const kiosk = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.8, 3.6), boothMat);
  kiosk.position.set(0, 1.4, 0);
  kiosk.castShadow = true;
  const kioskWin = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.0, 2.4), bridgeGlassMat);
  kioskWin.position.set(0, 1.9, 0);
  gateG.add(kiosk, kioskWin);
  for (const side of [-1, 1]) {
    for (let s = 0; s < 6; s++) {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 0.1), s % 2 === 0 ? redArmMat : whiteArmMat);
      seg.position.set(side * (2.2 + s * 1.3), 1.05, 0);
      gateG.add(seg);
    }
  }
  group.add(gateG);

  const adminG = new THREE.Group();
  adminG.position.set(-26, 0, gateZ + 11.0);
  const adminBody = new THREE.Mesh(new THREE.BoxGeometry(18, 6.4, 10), boothMat);
  adminBody.position.y = 3.2;
  adminBody.castShadow = true;
  const adminTrim = new THREE.Mesh(new THREE.BoxGeometry(18.3, 0.55, 10.3), gantryMat);
  adminTrim.position.y = 6.2;
  const adminWin = new THREE.Mesh(new THREE.BoxGeometry(18.15, 1.5, 10.15), bridgeGlassMat);
  adminWin.position.y = 4.2;
  const adminRoof = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.35, 10.5), deckMat);
  adminRoof.position.y = 6.55;
  adminG.add(adminBody, adminTrim, adminWin, adminRoof);
  group.add(adminG);

  const outerConnZ1 = gateZ + 29;
  const outerConnZ2 = gateZ + 82;
  const outerHaulX = halfW + 38;
  const railZ = gateZ + 20;

  const outerRoads = [
    { x: 0, y: 0.016, z: gateZ + 95, w: 20, d: 190 },
    { x: 0, y: 0.015, z: outerConnZ1, w: 420, d: 12 },
    { x: 0, y: 0.015, z: outerConnZ2, w: 420, d: 12 },
    { x: -outerHaulX, y: 0.015, z: 42, w: 10, d: 190 },
    { x:  outerHaulX, y: 0.015, z: 42, w: 10, d: 190 },
  ];
  addWeatheredRoads(group, outerRoads, { asphaltTex, asphaltBumpTex, tint: 0xffffff, fallbackColor: 0x2c333d });

  const portOuterLines = [];
  const pushOuterDoubleY = (x, z1, z2) => {
    const len = Math.abs(z2 - z1);
    if (len < 1.0) return;
    const cz = (z1 + z2) * 0.5;
    portOuterLines.push(
      { x: x - 0.18, y: 0.026, z: cz, rx: -Math.PI / 2, sx: 0.14, sy: len, sz: 1 },
      { x: x + 0.18, y: 0.026, z: cz, rx: -Math.PI / 2, sx: 0.14, sy: len, sz: 1 }
    );
  };
  pushOuterDoubleY(0, gateZ + 2.5, railZ - 2.4);
  pushOuterDoubleY(0, railZ + 2.4, outerConnZ1 - 6.8);
  pushOuterDoubleY(0, outerConnZ1 + 6.8, outerConnZ2 - 6.8);
  pushOuterDoubleY(0, outerConnZ2 + 6.8, gateZ + 186);

  for (let x = -202; x <= 202; x += 5.6) {
    if (Math.abs(x) < 12.0 || Math.abs(Math.abs(x) - outerHaulX) < 7.2) continue;
    portOuterLines.push({ x, y: 0.026, z: outerConnZ1, rx: -Math.PI / 2, sx: 2.4, sy: 0.16, sz: 1 });
    portOuterLines.push({ x, y: 0.026, z: outerConnZ2, rx: -Math.PI / 2, sx: 2.4, sy: 0.16, sz: 1 });
  }
  for (let z = -48; z <= 132; z += 5.4) {
    if (Math.abs(z - outerConnZ1) < 7.6 || Math.abs(z - outerConnZ2) < 7.6 || Math.abs(z - railZ) < 3.0) continue;
    portOuterLines.push({ x: -outerHaulX, y: 0.026, z, rx: -Math.PI / 2, sx: 0.15, sy: 2.3, sz: 1 });
    portOuterLines.push({ x:  outerHaulX, y: 0.026, z, rx: -Math.PI / 2, sx: 0.15, sy: 2.3, sz: 1 });
  }
  addInstancedBatch(
    group,
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.86 }),
    portOuterLines
  );

  const railMat = new THREE.MeshStandardMaterial({ color: 0x7b8794, roughness: 0.45, metalness: 0.65 });
  const tieMat = new THREE.MeshStandardMaterial({ color: 0x4b3f35, roughness: 0.92, flatShading: true });
  const ballastMat = new THREE.MeshStandardMaterial({ color: 0x5b5d60, roughness: 0.96 });
  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.62, metalness: 0.45, flatShading: true });

  for (const side of [-1, 1]) {
    const ballast = new THREE.Mesh(new THREE.BoxGeometry(194, 0.05, 3.2), ballastMat);
    ballast.position.set(side * 107.5, 0.025, railZ);
    group.add(ballast);
  }
  for (const rz of [railZ - 0.75, railZ + 0.75]) {
    const rLeft = new THREE.Mesh(new THREE.BoxGeometry(194, 0.14, 0.14), railMat);
    rLeft.position.set(-107.5, 0.11, rz);
    const rRight = new THREE.Mesh(new THREE.BoxGeometry(194, 0.14, 0.14), railMat);
    rRight.position.set(107.5, 0.11, rz);
    group.add(rLeft, rRight);
  }
  const railTies = [];
  for (let tx = -202; tx <= 202; tx += 1.4) {
    if (Math.abs(tx) < 10.6 || Math.abs(Math.abs(tx) - outerHaulX) < 5.4) continue;
    railTies.push({ x: tx, y: 0.055, z: railZ, sx: 0.24, sy: 0.07, sz: 2.35 });
  }
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), tieMat, railTies);

  const railCarBeds = [];
  const railCarBogies = [];
  const railCarWheels = [];
  const railCarBoxes = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const rx = side * (22 + i * 14.2);
      if (Math.abs(Math.abs(rx) - outerHaulX) < 12.5) continue;
      railCarBeds.push({ x: rx, y: 0.62, z: railZ, sx: 13.4, sy: 0.24, sz: 2.72 });
      for (const bxOff of [-4.6, 4.6]) {
        railCarBogies.push({ x: rx + bxOff, y: 0.40, z: railZ, sx: 2.2, sy: 0.24, sz: 1.95 });
        for (const wxOff of [-0.65, 0.65]) {
          railCarWheels.push({ x: rx + bxOff + wxOff, y: 0.36, z: railZ - 0.76, rx: Math.PI / 2 });
          railCarWheels.push({ x: rx + bxOff + wxOff, y: 0.36, z: railZ + 0.76, rx: Math.PI / 2 });
        }
      }
      railCarBoxes.push({ x: rx, y: 2.06, z: railZ, sx: 12.2, sy: 2.64, sz: 2.55, color: containerCols[i % containerCols.length] });
    }
  }
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), chassisMat, railCarBeds, { castShadow: true });
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), chassisMat, railCarBogies);
  addInstancedBatch(group, new THREE.CylinderGeometry(0.24, 0.24, 0.16, 8), railMat, railCarWheels);
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, flatShading: true }), railCarBoxes, { castShadow: true });

  const farWhBodies = [];
  const farWhStripes = [];
  const farWhRoofs = [];
  const farContainers = [];
  const farTanks = [];
  const whTints = [0xcbd5e1, 0xb8c4d1, 0xd4dce6, 0xe2eef8];
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55, flatShading: true });

  for (let gx = -182; gx <= 182; gx += 28) {
    for (let gz = -38; gz <= 178; gz += 26) {
      if (Math.abs(gx) < halfW + 14 && gz < gateZ + 22) continue;
      if (Math.abs(gx) < 16 && gz > gateZ) continue;
      if (Math.abs(gz - railZ) < 12 || Math.abs(gz - (gateZ + 29)) < 12 || Math.abs(gz - (gateZ + 82)) < 12) continue;
      if (Math.abs(Math.abs(gx) - (halfW + 38)) < 12) continue;

      const px = gx + (rng() - 0.5) * 3.5;
      const pz = gz + (rng() - 0.5) * 3.5;
      const roll = rng();

      if (pz < 10 && roll < 0.68) {
        for (let r = -1; r <= 1; r++) {
          const stackH = 1 + Math.floor(rng() * 3);
          for (let lv = 0; lv < stackH; lv++) {
            farContainers.push({
              x: px + r * 3.1,
              y: 1.3 + lv * 2.62,
              z: pz,
              sx: 2.5,
              sy: 2.6,
              sz: 7.6,
              color: containerCols[Math.floor(rng() * containerCols.length)],
            });
          }
        }
      } else if (roll < 0.76) {
        const bw = 15 + rng() * 7;
        const bd = 11 + rng() * 6;
        const bh = 6.2 + rng() * 4.5;
        farWhBodies.push({ x: px, y: bh * 0.5, z: pz, sx: bw, sy: bh, sz: bd, color: whTints[Math.floor(rng() * whTints.length)] });
        farWhStripes.push({ x: px, y: bh - 0.75, z: pz, sx: bw + 0.2, sy: 0.55, sz: bd + 0.2 });
        farWhRoofs.push({ x: px, y: bh + 0.2, z: pz, sx: bw + 0.6, sy: 0.45, sz: bd + 0.6 });
      } else {
        for (const dx of [-4.2, 4.2]) {
          const th = 6.5 + rng() * 5.0;
          const tr = 3.0 + rng() * 1.3;
          farTanks.push({ x: px + dx, y: th * 0.5, z: pz, sx: tr, sy: th, sz: tr, color: 0xe2e8f0 });
        }
      }
    }
  }

  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, flatShading: true }), farWhBodies);
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), trimMat, farWhStripes);
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), deckMat, farWhRoofs);
  addInstancedBatch(group, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.26, flatShading: true }), farContainers);
  addInstancedBatch(group, new THREE.CylinderGeometry(1, 1, 1, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.45, flatShading: true }), farTanks);

  addHorizonHillRing(group, {
    innerR: 162,
    outerR: 225,
    count: 42,
    colors: [0x64748b, 0x526173, 0x5d7267],
    minH: 16,
    maxH: 34,
    minRad: 28,
    maxRad: 50,
    rng,
    skipNorth: true,
  });
}

export function buildBiomeEnvironment(levelGroup, level, theme, sharedTex = {}) {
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
    asphaltTex: sharedTex.asphaltTex || null,
    asphaltBumpTex: sharedTex.asphaltBumpTex || null,
    concreteTex: sharedTex.concreteTex || null,
    concreteBumpTex: sharedTex.concreteBumpTex || null,
    pouredConcreteTex: sharedTex.pouredConcreteTex || null,
    pouredConcreteBumpTex: sharedTex.pouredConcreteBumpTex || null,
    grassTex: sharedTex.grassTex || null,
    grassBumpTex: sharedTex.grassBumpTex || null,
    dirtTex: sharedTex.dirtTex || null,
    dirtBumpTex: sharedTex.dirtBumpTex || null,
  };

  if (level.isFreeRoam) {
    if (level.isPortFreeRoam) {
      buildFreeRoamPortScenery(levelGroup, level, opts);
    } else {
      buildFreeRoamCityScenery(levelGroup, level, opts);
    }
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
