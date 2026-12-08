import { getOBBCorners, testOBBCollision, syncTrailerPose, getVehicleSpec, TRUCK_SPEC } from './physics.js';

const CAR_COLORS = [
  0x2589f5,
  0x65c92b,
  0xf59e0b,
  0xfacc15,
  0xe2e8f0,
  0xef4444,
  0x22b8cf,
  0x8b5cf6,
  0x64748b,
  0xd97706,
  0x34d399,
];

const CAR_TYPES = ['sedan', 'hatch', 'suv', 'van', 'sport', 'pickup'];
const BIOME_CYCLE_CAR = ['suburb', 'city', 'rural', 'coastal', 'industrial'];
const BIOME_CYCLE_TRUCK = ['industrial', 'rural', 'coastal', 'suburb', 'city'];

const CAR_LAYOUTS = [
  'twin_aisle',
  'curb_parallel',
  'angled_mall',
  'pillar_deck',
  'switchback_alley',
  'courtyard_chicane',
  'hairpin_median',
  'split_gate',
  'diagonal_plaza',
  'pocket_endcap',
  'serpentine_cones',
  'double_parallel',
];

const TRUCK_LAYOUTS = [
  'straight_alley',
  'sight_side_90',
  'blind_side_90',
  'curb_freight',
  'sawtooth_45',
  'corner_l_dock',
  'terminal_loop',
  'dual_row_stop',
  'cone_corridor',
  'split_yard',
];

function createSeededRng(seedStr) {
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

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

function obbCenter(corners) {
  return {
    x: (corners[0].x + corners[2].x) * 0.5,
    z: (corners[0].z + corners[2].z) * 0.5,
  };
}

function obbsOverlap(a, b) {
  return Boolean(testOBBCollision(a, obbCenter(a), b, obbCenter(b)));
}

function buildPerimeterLamps(width, height) {
  const lx = r2(width * 0.5 + 0.95);
  const lz = r2(height * 0.5 + 0.95);
  return [
    { x: -lx, z: -lz },
    { x: lx, z: -lz },
    { x: -lx, z: lz },
    { x: lx, z: lz },
  ];
}

function getTierForLevelNum(num, isTruck) {
  if (num <= 15) {
    return {
      tier: 0,
      label: 'Easy',
      bayPad: isTruck ? 0.24 : 0.18,
      coneDensity: 0,
      jitter: 0,
    };
  }
  if (num <= 35) {
    return {
      tier: 1,
      label: 'Medium',
      bayPad: isTruck ? 0.1 : 0.08,
      coneDensity: 1,
      jitter: 0.04,
    };
  }
  if (num <= 52) {
    return {
      tier: 2,
      label: 'Hard',
      bayPad: 0.0,
      coneDensity: 2,
      jitter: 0.08,
    };
  }
  return {
    tier: 3,
    label: 'Pro',
    bayPad: isTruck ? -0.06 : -0.05,
    coneDensity: 2,
    jitter: 0.11,
  };
}

function mirrorLevelX(level) {
  const flipRot = (r) => -r;
  level.start.x = r2(-level.start.x);
  level.start.heading = flipRot(level.start.heading);

  level.target.x = r2(-level.target.x);
  level.target.rot = flipRot(level.target.rot);

  for (const b of level.bays) {
    b.x = r2(-b.x);
    b.rot = flipRot(b.rot || 0);
  }
  for (const pc of level.parkedCars) {
    pc.x = r2(-pc.x);
    pc.rot = flipRot(pc.rot || 0);
  }
  for (const isl of level.islands) {
    isl.x = r2(-isl.x);
    if (isl.rot) isl.rot = flipRot(isl.rot);
  }
  for (const pil of level.pillars) {
    pil.x = r2(-pil.x);
  }
  for (const c of level.cones) {
    c.x = r2(-c.x);
  }
  for (const lp of level.lamps || []) {
    lp.x = r2(-lp.x);
  }
  for (const ar of level.arrows || []) {
    ar.x = r2(-ar.x);
    ar.rot = flipRot(ar.rot || 0);
  }
}

function mirrorLevelZ(level) {
  const flipRot = (r) => Math.PI - r;
  level.start.z = r2(-level.start.z);
  level.start.heading = flipRot(level.start.heading);

  level.target.z = r2(-level.target.z);
  level.target.rot = flipRot(level.target.rot);

  for (const b of level.bays) {
    b.z = r2(-b.z);
    b.rot = flipRot(b.rot || 0);
  }
  for (const pc of level.parkedCars) {
    pc.z = r2(-pc.z);
    pc.rot = flipRot(pc.rot || 0);
  }
  for (const isl of level.islands) {
    isl.z = r2(-isl.z);
    if (isl.rot) isl.rot = flipRot(isl.rot);
  }
  for (const pil of level.pillars) {
    pil.z = r2(-pil.z);
  }
  for (const c of level.cones) {
    c.z = r2(-c.z);
  }
  for (const lp of level.lamps || []) {
    lp.z = r2(-lp.z);
  }
  for (const ar of level.arrows || []) {
    ar.z = r2(-ar.z);
    ar.rot = flipRot(ar.rot || 0);
  }
}

function applySubtleJitter(rng, level, tier) {
  if (tier.jitter <= 0) return;
  for (const pc of level.parkedCars) {
    if (pc.type === 'trailer') continue;
    const distToTarget = Math.hypot(pc.x - level.target.x, pc.z - level.target.z);
    if (distToTarget > 3.0 && distToTarget < 8.0 && rng() < 0.45) {
      pc.rot = r2((pc.rot || 0) + (rng() * 2 - 1) * tier.jitter);
    }
  }
}

function getVehicleOBBs(x, z, heading, isTruck, pad = 0) {
  const spec = getVehicleSpec(isTruck);
  if (isTruck) {
    const rig = { isTruck: true, x, z, heading, trailerHeading: heading };
    syncTrailerPose(rig);
    return [
      getOBBCorners(rig.x, rig.z, rig.heading, spec.width + pad, spec.length + pad),
      getOBBCorners(
        rig.trailerX,
        rig.trailerZ,
        rig.trailerHeading,
        TRUCK_SPEC.trailerWidth + pad,
        TRUCK_SPEC.trailerLength + pad
      ),
    ];
  }
  return [getOBBCorners(x, z, heading, spec.width + pad, spec.length + pad)];
}

function getTargetRigOBBs(target, isTruck, scale = 1.0) {
  const spec = getVehicleSpec(isTruck);
  if (isTruck) {
    const cabForwardShift = 3.6;
    const cabX = target.x + Math.sin(target.rot) * cabForwardShift;
    const cabZ = target.z + Math.cos(target.rot) * cabForwardShift;
    const rig = { isTruck: true, x: cabX, z: cabZ, heading: target.rot, trailerHeading: target.rot };
    syncTrailerPose(rig);
    return [
      getOBBCorners(rig.x, rig.z, rig.heading, spec.width * scale, spec.length * scale),
      getOBBCorners(
        rig.trailerX,
        rig.trailerZ,
        rig.trailerHeading,
        TRUCK_SPEC.trailerWidth * scale,
        TRUCK_SPEC.trailerLength * scale
      ),
    ];
  }
  return [getOBBCorners(target.x, target.z, target.rot, spec.width * scale, spec.length * scale)];
}

const VEH_SIZES = {
  sedan: { w: 1.92, l: 4.35 },
  sport: { w: 1.96, l: 4.35 },
  hatch: { w: 1.84, l: 3.85 },
  suv: { w: 2.04, l: 4.65 },
  pickup: { w: 2.02, l: 4.75 },
  van: { w: 2.08, l: 4.95 },
  trailer: { w: 2.46, l: 8.6 },
};

function enforceLevelIntegrity(level) {
  const isTruck = Boolean(level.isTruck);
  const hx = level.lot.width * 0.5 - 0.7;
  const hz = level.lot.height * 0.5 - 0.7;

  const cornersInsideLot = (corners, pad = 0.25) =>
    corners.every((pt) => Math.abs(pt.x) <= hx - pad && Math.abs(pt.z) <= hz - pad);

  const safeZones = [...getVehicleOBBs(level.start.x, level.start.z, level.start.heading, isTruck, isTruck ? 1.8 : 1.7)];
  const t = level.target;
  safeZones.push(getOBBCorners(t.x, t.z, t.rot, t.width + 0.45, t.length + 0.45));
  safeZones.push(...getTargetRigOBBs(t, isTruck, 1.04));

  if (!t.parallel) {
    const swingDist = isTruck ? 12.2 : 5.2;
    const swingW = isTruck ? 9.2 : 4.6;
    const swingL = isTruck ? 11.2 : 5.0;
    const mx = t.x + Math.sin(t.rot) * (t.length * 0.5 + swingDist * 0.5);
    const mz = t.z + Math.cos(t.rot) * (t.length * 0.5 + swingDist * 0.5);
    safeZones.push(getOBBCorners(mx, mz, t.rot, swingW, swingL));
  } else {
    const sideShift = isTruck ? 4.4 : 3.2;
    const sx1 = t.x + Math.cos(t.rot) * sideShift;
    const sz1 = t.z - Math.sin(t.rot) * sideShift;
    const sx2 = t.x - Math.cos(t.rot) * sideShift;
    const sz2 = t.z + Math.sin(t.rot) * sideShift;
    const use1 = Math.hypot(sx1, sz1) <= Math.hypot(sx2, sz2);
    safeZones.push(
      getOBBCorners(use1 ? sx1 : sx2, use1 ? sz1 : sz2, t.rot, isTruck ? 4.3 : 3.4, t.length + (isTruck ? 5.6 : 4.0))
    );
  }

  const hitsSafe = (corners) => safeZones.some((sz) => obbsOverlap(corners, sz));

  const keptIslands = [];
  for (const isl of level.islands || []) {
    const c = getOBBCorners(isl.x, isl.z, isl.rot || 0, isl.width + 0.35, isl.length + 0.35);
    if (!cornersInsideLot(c, 0.2)) continue;
    if (hitsSafe(c)) continue;
    if (keptIslands.some((o) => obbsOverlap(c, getOBBCorners(o.x, o.z, o.rot || 0, o.width + 0.3, o.length + 0.3)))) {
      continue;
    }
    keptIslands.push(isl);
  }
  level.islands = keptIslands;

  const keptPillars = [];
  for (const p of level.pillars || []) {
    const s = (p.size || 0.9) + 0.45;
    const c = getOBBCorners(p.x, p.z, 0, s, s);
    if (!cornersInsideLot(c, 0.4)) continue;
    if (hitsSafe(c)) continue;
    if (keptIslands.some((o) => obbsOverlap(c, getOBBCorners(o.x, o.z, o.rot || 0, o.width + 0.3, o.length + 0.3)))) {
      continue;
    }
    if (keptPillars.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 1.8)) continue;
    keptPillars.push(p);
  }
  level.pillars = keptPillars;

  const keptParked = [];
  const startOBBs = getVehicleOBBs(level.start.x, level.start.z, level.start.heading, isTruck, 1.4);
  const targetOBBs = getTargetRigOBBs(t, isTruck, 1.04);
  const targetBayOBB = getOBBCorners(t.x, t.z, t.rot, t.width * 0.94, t.length * 0.94);

  for (const pc of level.parkedCars || []) {
    const vs = VEH_SIZES[pc.type] || VEH_SIZES.sedan;
    const c = getOBBCorners(pc.x, pc.z, pc.rot || 0, vs.w + 0.16, vs.l + 0.16);
    if (!cornersInsideLot(c, 0.15)) continue;
    if (startOBBs.some((sc) => obbsOverlap(c, sc))) continue;
    if (targetOBBs.some((tc) => obbsOverlap(c, tc))) continue;
    if (obbsOverlap(c, targetBayOBB)) continue;
    if (keptIslands.some((o) => obbsOverlap(c, getOBBCorners(o.x, o.z, o.rot || 0, o.width + 0.25, o.length + 0.25)))) {
      continue;
    }
    if (keptPillars.some((o) => obbsOverlap(c, getOBBCorners(o.x, o.z, 0, (o.size || 0.9) + 0.3, (o.size || 0.9) + 0.3)))) {
      continue;
    }
    if (
      keptParked.some((o) => {
        const ovs = VEH_SIZES[o.type] || VEH_SIZES.sedan;
        return obbsOverlap(c, getOBBCorners(o.x, o.z, o.rot || 0, ovs.w + 0.15, ovs.l + 0.15));
      })
    ) {
      continue;
    }
    keptParked.push(pc);
  }
  level.parkedCars = keptParked;

  const keptCones = [];
  for (const cn of level.cones || []) {
    const c = getOBBCorners(cn.x, cn.z, 0, 1.0, 1.0);
    if (!cornersInsideLot(c, 0.45)) continue;
    if (hitsSafe(c)) continue;
    if (keptIslands.some((o) => obbsOverlap(c, getOBBCorners(o.x, o.z, o.rot || 0, o.width + 0.35, o.length + 0.35)))) {
      continue;
    }
    if (keptPillars.some((o) => Math.hypot(o.x - cn.x, o.z - cn.z) < 1.5)) continue;
    if (
      keptParked.some((o) => {
        const ovs = VEH_SIZES[o.type] || VEH_SIZES.sedan;
        return obbsOverlap(c, getOBBCorners(o.x, o.z, o.rot || 0, ovs.w + 0.4, ovs.l + 0.4));
      })
    ) {
      continue;
    }
    if (keptCones.some((o) => Math.hypot(o.x - cn.x, o.z - cn.z) < 1.35)) continue;
    keptCones.push(cn);
  }
  level.cones = keptCones;

  level.lamps = (level.lamps || []).filter((lp) => !hitsSafe(getOBBCorners(lp.x, lp.z, 0, 1.1, 1.1)));
  return level;
}

function calibrateParTime(level, tier) {
  const dist = Math.hypot(level.target.x - level.start.x, level.target.z - level.start.z);
  const isTruck = Boolean(level.isTruck);
  const base = isTruck ? 26 : level.target.parallel ? 18 : 15;
  const travel = isTruck ? 0.62 : 0.4;
  const bonus =
    (level.pillars?.length || 0) * 0.55 +
    (level.islands?.length || 0) * 1.9 +
    (level.cones?.length || 0) * 0.3 +
    (level.target.anyDirection ? -1.5 : 2.0) +
    tier.tier * 1.3;
  const raw = base + dist * travel + bonus;
  const minPar = isTruck ? 32 : 22;
  const maxPar = isTruck ? 66 : 46;
  return Math.round(Math.max(minPar, Math.min(maxPar, raw)));
}

function buildCarLayout(layout, rng, tier, variant) {
  const randType = () => pick(rng, CAR_TYPES);
  const randColor = () => pick(rng, CAR_COLORS);
  const bayW = r2(2.94 + tier.bayPad);
  const bayL = r2(5.5 + tier.bayPad * 0.8);

  if (layout === 'curb_parallel') {
    const lot = { width: 46, height: 34 };
    const bays = [];
    const parkedCars = [];
    const targetIdx = variant % 3 === 0 ? 1 : variant % 3 === 1 ? 2 : 3;
    for (let i = 0; i < 5; i++) {
      const x = r2(-13.2 + i * 6.6);
      const isTarget = i === targetIdx;
      bays.push({
        x,
        z: -13.1,
        width: r2(2.78 + tier.bayPad),
        length: r2(6.15 + tier.bayPad * 1.2),
        rot: Math.PI / 2,
        isTarget,
      });
      if (!isTarget) {
        parkedCars.push({ x, z: -13.1, rot: Math.PI / 2, type: randType(), color: randColor() });
      }
    }
    for (let i = 0; i < 8; i++) {
      const x = r2(-12.25 + i * 3.5);
      bays.push({ x, z: 12.6, width: 3.0, length: 5.4, rot: Math.PI, isTarget: false });
      if (rng() > 0.22) parkedCars.push({ x, z: 12.6, rot: Math.PI, type: randType(), color: randColor() });
    }
    const islands =
      variant % 2 === 0
        ? [
            { x: -12.2, z: -1.4, width: 11.4, length: 3.2, rot: 0, trees: 2 },
            { x: 4.4, z: -1.4, width: 10.6, length: 3.2, rot: 0, trees: 2 },
          ]
        : [{ x: -3.2, z: -1.4, width: 20.0, length: 3.4, rot: 0, trees: 3 }];
    if (tier.tier >= 1) {
      parkedCars.push({ x: r2(-3.5 + (variant % 3) * 2.8), z: 3.6, rot: Math.PI / 2, type: 'van', color: randColor() });
    }
    const pillars = tier.tier >= 1 ? [{ x: -16.4, z: 4.2, size: 0.9 }, { x: 11.8, z: -6.8, size: 0.9 }] : [];
    const cones = [{ x: 12.4, z: 4.4 }, { x: 14.2, z: -4.2 }];
    if (tier.coneDensity >= 1) cones.push({ x: -5.0, z: -7.2 }, { x: 2.8, z: -7.2 });
    const tb = bays[targetIdx];
    return {
      lot,
      start: { x: -17.4, z: 6.6, heading: Math.PI / 2 },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: Math.PI / 2, parallel: true, anyDirection: true },
      bays,
      parkedCars,
      islands,
      pillars,
      cones,
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [
        { x: -7.5, z: 6.6, rot: Math.PI / 2 },
        { x: 16.5, z: -1.4, rot: Math.PI },
        { x: 5.5, z: -7.0, rot: -Math.PI / 2 },
      ],
    };
  }

  if (layout === 'angled_mall') {
    const lot = { width: 46, height: 34 };
    const bays = [];
    const parkedCars = [];
    const angle = variant % 2 === 0 ? 0.56 : 0.62;
    const count = 8;
    const spacing = 4.1;
    const targetIdx = [2, 4, 5, 6][variant % 4];
    for (let i = 0; i < count; i++) {
      const x = r2(-14.35 + i * spacing);
      const isTarget = i === targetIdx;
      bays.push({ x, z: -12.4, width: r2(3.0 + tier.bayPad), length: r2(5.6 + tier.bayPad), rot: angle, isTarget });
      if (!isTarget) parkedCars.push({ x, z: -12.4, rot: angle, type: randType(), color: randColor() });
    }
    for (let i = 0; i < count; i++) {
      const x = r2(-14.35 + i * spacing);
      bays.push({ x, z: 12.4, width: 3.0, length: 5.6, rot: Math.PI + angle, isTarget: false });
      if (rng() > 0.2) parkedCars.push({ x, z: 12.4, rot: Math.PI + angle, type: randType(), color: randColor() });
    }
    const islands = [
      { x: -8.0, z: -2.2, width: 9.4, length: 3.2, rot: 0, trees: 2 },
      { x: 7.4, z: 3.0, width: 9.4, length: 3.2, rot: 0, trees: 2 },
    ];
    const pillars = tier.tier >= 1 ? [{ x: -0.6, z: 4.2, size: 0.9 }, { x: 1.4, z: -4.2, size: 0.9 }] : [];
    const cones = [{ x: -13.6, z: 2.2 }, { x: -1.8, z: -0.4 }, { x: 14.8, z: 1.0 }];
    const tb = bays[targetIdx];
    return {
      lot,
      start: { x: -18.0, z: 5.8, heading: Math.PI / 2 },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: angle, parallel: false, anyDirection: tier.tier <= 1 },
      bays,
      parkedCars,
      islands,
      pillars,
      cones,
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [
        { x: -10.0, z: 5.5, rot: Math.PI / 2 },
        { x: -0.2, z: 0.4, rot: Math.PI },
        { x: 6.5, z: -5.4, rot: Math.PI / 2 },
      ],
    };
  }

  if (layout === 'pillar_deck') {
    const lot = { width: 44, height: 36 };
    const bays = [];
    const parkedCars = [];
    const pillars = [];
    const count = 9;
    const spacing = 3.5;
    const targetIdx = [2, 4, 6, 7][variant % 4];
    for (let i = 0; i < count; i++) {
      const x = r2(-14.0 + i * spacing);
      const isTarget = i === targetIdx;
      bays.push({ x, z: -13.4, width: bayW, length: bayL, rot: 0, isTarget });
      if (!isTarget) parkedCars.push({ x, z: -13.4, rot: 0, type: randType(), color: randColor() });
    }
    for (let i = 0; i < count; i++) {
      const x = r2(-14.0 + i * spacing);
      bays.push({ x, z: 13.4, width: 3.0, length: 5.5, rot: Math.PI, isTarget: false });
      if (rng() > 0.2) parkedCars.push({ x, z: 13.4, rot: Math.PI, type: randType(), color: randColor() });
    }
    const islands = [{ x: 3.0, z: 0.0, width: 21.0, length: 4.6, rot: 0, trees: 3 }];
    for (const px of [-12.25, -5.25, 1.75, 8.75, 12.25]) {
      pillars.push({ x: px, z: -10.1, size: 0.84 });
      pillars.push({ x: px, z: 10.1, size: 0.84 });
    }
    pillars.push({ x: -11.4, z: 0.0, size: 0.92 });
    const cones = [{ x: -4.2, z: 5.2 }, { x: 5.4, z: 5.6 }, { x: -2.0, z: -5.4 }];
    const tb = bays[targetIdx];
    return {
      lot,
      start: { x: 16.2, z: 6.4, heading: -Math.PI / 2 },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: 0, parallel: false, anyDirection: tier.tier === 0 },
      bays,
      parkedCars,
      islands,
      pillars,
      cones,
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [
        { x: 6.0, z: 6.4, rot: -Math.PI / 2 },
        { x: -15.2, z: 0.0, rot: Math.PI },
        { x: -4.0, z: -6.4, rot: Math.PI / 2 },
      ],
    };
  }

  if (layout === 'switchback_alley') {
    const lot = { width: 44, height: 36 };
    const bays = [];
    const parkedCars = [];
    const targetIdx = variant % 4;
    for (let i = 0; i < 4; i++) {
      const z = r2(-12.2 + i * 3.6);
      const isTarget = i === targetIdx;
      bays.push({ x: 17.6, z, width: bayW, length: bayL, rot: -Math.PI / 2, isTarget });
      if (!isTarget) parkedCars.push({ x: 17.6, z, rot: -Math.PI / 2, type: randType(), color: randColor() });
    }
    for (let i = 0; i < 6; i++) {
      const x = r2(-14.5 + i * 3.6);
      bays.push({ x, z: -14.0, width: 3.0, length: 5.4, rot: 0, isTarget: false });
      if (rng() > 0.18) parkedCars.push({ x, z: -14.0, rot: 0, type: randType(), color: randColor() });
    }
    for (let i = 0; i < 5; i++) {
      const x = r2(-1.5 + i * 3.6);
      bays.push({ x, z: 14.0, width: 3.0, length: 5.4, rot: Math.PI, isTarget: false });
      if (rng() > 0.2) parkedCars.push({ x, z: 14.0, rot: Math.PI, type: randType(), color: randColor() });
    }
    const islands = [
      { x: -10.8, z: 3.0, width: 11.6, length: 6.0, rot: 0, trees: 2 },
      { x: 6.0, z: -3.2, width: 10.4, length: 5.8, rot: 0, trees: 2 },
    ];
    const pillars = [{ x: -1.4, z: 6.4, size: 0.88 }, { x: -1.4, z: -6.8, size: 0.88 }];
    const cones = [{ x: 1.8, z: 2.2 }, { x: 13.6, z: 5.2 }];
    const tb = bays[targetIdx];
    return {
      lot,
      start: { x: -16.8, z: 11.4, heading: Math.PI / 2 },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: -Math.PI / 2, parallel: false, anyDirection: tier.tier === 0 },
      bays,
      parkedCars,
      islands,
      pillars,
      cones,
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [
        { x: -8.0, z: 10.6, rot: Math.PI / 2 },
        { x: -1.8, z: 0.0, rot: Math.PI },
        { x: 7.5, z: -9.4, rot: Math.PI / 2 },
      ],
    };
  }

  if (layout === 'courtyard_chicane') {
    const lot = { width: 46, height: 36 };
    const bays = [];
    const parkedCars = [];
    const targetIdx = [1, 3, 5, 7][variant % 4];
    for (let i = 0; i < 9; i++) {
      const x = r2(-14.2 + i * 3.55);
      const isTarget = i === targetIdx;
      bays.push({ x, z: -13.6, width: bayW, length: bayL, rot: 0, isTarget });
      if (!isTarget) parkedCars.push({ x, z: -13.6, rot: 0, type: randType(), color: randColor() });
    }
    for (let i = 0; i < 6; i++) {
      const x = r2(-3.5 + i * 3.55);
      bays.push({ x, z: 13.6, width: 3.0, length: 5.4, rot: Math.PI, isTarget: false });
      if (rng() > 0.22) parkedCars.push({ x, z: 13.6, rot: Math.PI, type: randType(), color: randColor() });
    }
    const islands = [
      { x: 0.0, z: 0.0, width: 11.0, length: 6.2, rot: 0, trees: 3 },
      { x: -14.8, z: -2.2, width: 5.2, length: 8.4, rot: 0, trees: 2 },
      { x: 15.2, z: 2.2, width: 5.2, length: 8.4, rot: 0, trees: 2 },
    ];
    parkedCars.push({ x: variant % 2 === 0 ? -8.4 : 8.6, z: 0.2, rot: 0, type: 'van', color: randColor() });
    const pillars = [{ x: -8.2, z: -6.8, size: 0.88 }, { x: 8.2, z: 6.8, size: 0.88 }];
    const cones = [{ x: -10.8, z: 7.4 }, { x: 4.5, z: -6.8 }];
    const tb = bays[targetIdx];
    return {
      lot,
      start: { x: -17.4, z: 11.8, heading: Math.PI / 2 },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: 0, parallel: false, anyDirection: tier.tier === 0 },
      bays,
      parkedCars,
      islands,
      pillars,
      cones,
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [
        { x: -9.0, z: 11.2, rot: Math.PI / 2 },
        { x: 8.8, z: 0.0, rot: Math.PI },
        { x: -8.6, z: 0.0, rot: Math.PI },
      ],
    };
  }

  if (layout === 'hairpin_median') {
    const lot = { width: 48, height: 32 };
    const bays = [];
    const parkedCars = [];
    const targetIdx = [1, 2, 4, 5][variant % 4];
    for (let i = 0; i < 8; i++) {
      const x = r2(-15.4 + i * 3.45);
      const isTarget = i === targetIdx;
      bays.push({ x, z: -11.8, width: bayW, length: bayL, rot: 0, isTarget });
      if (!isTarget) parkedCars.push({ x, z: -11.8, rot: 0, type: randType(), color: randColor() });
    }
    for (let i = 0; i < 8; i++) {
      const x = r2(-15.4 + i * 3.45);
      bays.push({ x, z: 11.8, width: 3.0, length: 5.4, rot: Math.PI, isTarget: false });
      if (rng() > 0.25) parkedCars.push({ x, z: 11.8, rot: Math.PI, type: randType(), color: randColor() });
    }
    const islands = [
      { x: -4.2, z: 0.0, width: 28.0, length: 3.2, rot: 0, trees: 4 },
    ];
    const pillars = tier.tier >= 1 ? [{ x: 11.4, z: 4.5, size: 0.88 }, { x: 11.4, z: -4.5, size: 0.88 }] : [];
    const cones = [{ x: 15.8, z: 3.2 }, { x: 15.8, z: -3.2 }, { x: -2.0, z: 5.4 }];
    const tb = bays[targetIdx];
    return {
      lot,
      start: { x: -18.2, z: 5.6, heading: Math.PI / 2 },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: 0, parallel: false, anyDirection: tier.tier === 0 },
      bays,
      parkedCars,
      islands,
      pillars,
      cones,
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [
        { x: -4.0, z: 5.6, rot: Math.PI / 2 },
        { x: 17.5, z: 0.0, rot: Math.PI },
        { x: 4.0, z: -5.6, rot: -Math.PI / 2 },
      ],
    };
  }

  if (layout === 'split_gate') {
    const lot = { width: 46, height: 34 };
    const bays = [];
    const parkedCars = [];
    const targetIdx = [5, 6, 7, 8][variant % 4];
    for (let i = 0; i < 10; i++) {
      const x = r2(-15.75 + i * 3.5);
      const isTarget = i === targetIdx;
      bays.push({ x, z: -12.6, width: bayW, length: bayL, rot: 0, isTarget });
      if (!isTarget) parkedCars.push({ x, z: -12.6, rot: 0, type: randType(), color: randColor() });
    }
    for (let i = 0; i < 10; i++) {
      const x = r2(-15.75 + i * 3.5);
      bays.push({ x, z: 12.6, width: 3.0, length: 5.4, rot: Math.PI, isTarget: false });
      if (rng() > 0.25) parkedCars.push({ x, z: 12.6, rot: Math.PI, type: randType(), color: randColor() });
    }
    const islands = [
      { x: -1.5, z: -5.6, width: 3.6, length: 6.2, rot: 0, trees: 2 },
      { x: -1.5, z: 5.6, width: 3.6, length: 6.2, rot: 0, trees: 2 },
    ];
    const pillars = [{ x: -10.5, z: -2.0, size: 0.9 }, { x: 8.5, z: 2.0, size: 0.9 }];
    const cones = [{ x: -4.4, z: -1.6 }, { x: -4.4, z: 1.6 }, { x: 1.6, z: -1.6 }, { x: 1.6, z: 1.6 }];
    const tb = bays[targetIdx];
    return {
      lot,
      start: { x: -17.8, z: 4.8, heading: Math.PI / 2 },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: 0, parallel: false, anyDirection: tier.tier === 0 },
      bays,
      parkedCars,
      islands,
      pillars,
      cones,
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [
        { x: -10.0, z: 0.0, rot: Math.PI / 2 },
        { x: -1.5, z: 0.0, rot: Math.PI / 2 },
        { x: 8.0, z: -4.5, rot: Math.PI / 2 },
      ],
    };
  }

  if (layout === 'diagonal_plaza') {
    const lot = { width: 46, height: 36 };
    const bays = [];
    const parkedCars = [];
    const targetIdx = [1, 2, 3][variant % 3];
    for (let i = 0; i < 5; i++) {
      const z = r2(-9.0 + i * 3.6);
      const isTarget = i === targetIdx;
      bays.push({ x: 18.4, z, width: bayW, length: bayL, rot: -Math.PI / 2, isTarget });
      if (!isTarget) parkedCars.push({ x: 18.4, z, rot: -Math.PI / 2, type: randType(), color: randColor() });
    }
    for (let i = 0; i < 7; i++) {
      const x = r2(-12.0 + i * 3.6);
      bays.push({ x, z: -14.0, width: 3.0, length: 5.4, rot: 0, isTarget: false });
      if (rng() > 0.22) parkedCars.push({ x, z: -14.0, rot: 0, type: randType(), color: randColor() });
      bays.push({ x, z: 14.0, width: 3.0, length: 5.4, rot: Math.PI, isTarget: false });
      if (rng() > 0.22) parkedCars.push({ x, z: 14.0, rot: Math.PI, type: randType(), color: randColor() });
    }
    const islands = [
      { x: 0.0, z: 0.0, width: 12.6, length: 4.4, rot: variant % 2 === 0 ? 0.55 : -0.55, trees: 3 },
    ];
    const pillars = [{ x: -11.0, z: -5.5, size: 0.9 }, { x: 9.0, z: 5.5, size: 0.9 }];
    const cones = [{ x: -6.8, z: 5.2 }, { x: 6.8, z: -5.2 }];
    const tb = bays[targetIdx];
    return {
      lot,
      start: { x: -17.6, z: 6.5, heading: Math.PI / 2 },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: -Math.PI / 2, parallel: false, anyDirection: tier.tier === 0 },
      bays,
      parkedCars,
      islands,
      pillars,
      cones,
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [
        { x: -10.5, z: 4.5, rot: Math.PI / 2 },
        { x: 10.0, z: 0.0, rot: Math.PI / 2 },
      ],
    };
  }

  if (layout === 'pocket_endcap') {
    const lot = { width: 42, height: 34 };
    const bays = [];
    const parkedCars = [];
    const targetIdx = variant % 2 === 0 ? 0 : 7;
    for (let i = 0; i < 8; i++) {
      const x = r2(-12.25 + i * 3.5);
      const isTarget = i === targetIdx;
      bays.push({ x, z: -12.6, width: bayW, length: bayL, rot: 0, isTarget });
      if (!isTarget) parkedCars.push({ x, z: -12.6, rot: 0, type: randType(), color: randColor() });
    }
    for (let i = 0; i < 8; i++) {
      const x = r2(-12.25 + i * 3.5);
      bays.push({ x, z: 12.6, width: 3.0, length: 5.4, rot: Math.PI, isTarget: false });
      if (rng() > 0.22) parkedCars.push({ x, z: 12.6, rot: Math.PI, type: randType(), color: randColor() });
    }
    const islands = [
      { x: 0.0, z: 0.0, width: 14.0, length: 5.2, rot: 0, trees: 3 },
    ];
    const pillars = [
      { x: -11.5, z: -5.6, size: 0.88 },
      { x: 11.5, z: -5.6, size: 0.88 },
      { x: 0.0, z: 6.2, size: 0.88 },
    ];
    const cones = [{ x: -14.8, z: 2.2 }, { x: 14.8, z: 2.2 }];
    const tb = bays[targetIdx];
    return {
      lot,
      start: { x: targetIdx === 0 ? 14.6 : -14.6, z: 6.4, heading: targetIdx === 0 ? -Math.PI / 2 : Math.PI / 2 },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: 0, parallel: false, anyDirection: tier.tier === 0 },
      bays,
      parkedCars,
      islands,
      pillars,
      cones,
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [
        { x: 0.0, z: -6.2, rot: targetIdx === 0 ? -Math.PI / 2 : Math.PI / 2 },
      ],
    };
  }

  if (layout === 'serpentine_cones') {
    const lot = { width: 48, height: 32 };
    const bays = [];
    const parkedCars = [];
    const targetIdx = [1, 2, 3][variant % 3];
    for (let i = 0; i < 5; i++) {
      const z = r2(-7.2 + i * 3.6);
      const isTarget = i === targetIdx;
      bays.push({ x: 19.2, z, width: bayW, length: bayL, rot: -Math.PI / 2, isTarget });
      if (!isTarget) parkedCars.push({ x: 19.2, z, rot: -Math.PI / 2, type: randType(), color: randColor() });
    }
    for (let i = 0; i < 8; i++) {
      const x = r2(-15.0 + i * 3.6);
      bays.push({ x, z: -12.0, width: 3.0, length: 5.4, rot: 0, isTarget: false });
      if (rng() > 0.25) parkedCars.push({ x, z: -12.0, rot: 0, type: randType(), color: randColor() });
      bays.push({ x, z: 12.0, width: 3.0, length: 5.4, rot: Math.PI, isTarget: false });
      if (rng() > 0.25) parkedCars.push({ x, z: 12.0, rot: Math.PI, type: randType(), color: randColor() });
    }
    const islands = [
      { x: -8.5, z: -3.2, width: 4.6, length: 5.6, rot: 0, trees: 1 },
      { x: 1.5, z: 3.2, width: 4.6, length: 5.6, rot: 0, trees: 1 },
      { x: 9.8, z: -3.2, width: 4.0, length: 5.2, rot: 0, trees: 1 },
    ];
    const cones = [
      { x: -13.5, z: 2.4 },
      { x: -3.6, z: -3.0 },
      { x: -3.6, z: 3.0 },
      { x: 6.0, z: -2.4 },
      { x: 6.0, z: 2.6 },
    ];
    const tb = bays[targetIdx];
    return {
      lot,
      start: { x: -19.0, z: 0.0, heading: Math.PI / 2 },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: -Math.PI / 2, parallel: false, anyDirection: tier.tier === 0 },
      bays,
      parkedCars,
      islands,
      pillars: [],
      cones,
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [
        { x: -14.5, z: 0.0, rot: Math.PI / 2 },
        { x: -3.5, z: 0.0, rot: Math.PI / 2 },
        { x: 5.5, z: 0.0, rot: Math.PI / 2 },
      ],
    };
  }

  if (layout === 'double_parallel') {
    const lot = { width: 48, height: 30 };
    const bays = [];
    const parkedCars = [];
    const targetIdx = variant % 2 === 0 ? 2 : 3;
    for (let i = 0; i < 5; i++) {
      const x = r2(-13.6 + i * 6.8);
      const isTarget = i === targetIdx;
      bays.push({
        x,
        z: -11.2,
        width: r2(2.8 + tier.bayPad),
        length: r2(6.2 + tier.bayPad * 1.2),
        rot: Math.PI / 2,
        isTarget,
      });
      if (!isTarget) parkedCars.push({ x, z: -11.2, rot: Math.PI / 2, type: randType(), color: randColor() });
    }
    for (let i = 0; i < 5; i++) {
      const x = r2(-13.6 + i * 6.8);
      bays.push({ x, z: 11.2, width: 2.85, length: 6.2, rot: -Math.PI / 2, isTarget: false });
      if (rng() > 0.15) parkedCars.push({ x, z: 11.2, rot: -Math.PI / 2, type: randType(), color: randColor() });
    }
    const islands = [
      { x: -10.0, z: 2.2, width: 7.4, length: 3.0, rot: 0, trees: 2 },
      { x: 9.0, z: 2.6, width: 7.4, length: 3.0, rot: 0, trees: 2 },
    ];
    const cones = [{ x: -0.5, z: 3.8 }, { x: -0.5, z: -2.2 }];
    const tb = bays[targetIdx];
    return {
      lot,
      start: { x: -19.2, z: -3.6, heading: Math.PI / 2 },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: Math.PI / 2, parallel: true, anyDirection: true },
      bays,
      parkedCars,
      islands,
      pillars: tier.tier >= 2 ? [{ x: -1.0, z: 5.5, size: 0.88 }] : [],
      cones,
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [
        { x: -10.0, z: -4.2, rot: Math.PI / 2 },
        { x: 8.0, z: -4.2, rot: Math.PI / 2 },
      ],
    };
  }

  const lot = { width: 44, height: 34 };
  const bays = [];
  const parkedCars = [];
  const count = 9;
  const spacing = 3.5;
  const targetIdx = [3, 5, 6, 7][variant % 4];
  for (let i = 0; i < count; i++) {
    const x = r2(-14.0 + i * spacing);
    const isTarget = i === targetIdx;
    bays.push({ x, z: -12.6, width: bayW, length: bayL, rot: 0, isTarget });
    if (!isTarget) parkedCars.push({ x, z: -12.6, rot: 0, type: randType(), color: randColor() });
  }
  const islands = [
    { x: -15.4, z: 0.0, width: 5.4, length: 5.6, rot: 0, trees: 2 },
    { x: 6.4, z: 0.0, width: 3.4, length: 5.6, rot: 0, trees: 1 },
  ];
  for (let i = 0; i < 4; i++) {
    const x = r2(-9.6 + i * 3.55);
    bays.push({ x, z: 0.0, width: 3.0, length: 5.4, rot: 0, isTarget: false });
    parkedCars.push({ x, z: 0.0, rot: i % 2 === 0 ? 0 : Math.PI, type: randType(), color: randColor() });
  }
  for (let i = 0; i < count; i++) {
    const x = r2(-14.0 + i * spacing);
    bays.push({ x, z: 12.6, width: 3.0, length: 5.4, rot: Math.PI, isTarget: false });
    if (rng() > 0.22) parkedCars.push({ x, z: 12.6, rot: Math.PI, type: randType(), color: randColor() });
  }
  const pillars = [{ x: -4.2, z: 6.0, size: 0.88 }, { x: 2.8, z: -6.0, size: 0.88 }];
  const cones = [{ x: 11.4, z: 5.2 }, { x: 13.0, z: 3.6 }, { x: 14.5, z: -3.2 }];
  const tb = bays[targetIdx];
  return {
    lot,
    start: { x: -16.8, z: 6.6, heading: Math.PI / 2 },
    target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: 0, parallel: false, anyDirection: tier.tier === 0 },
    bays,
    parkedCars,
    islands,
    pillars,
    cones,
    lamps: buildPerimeterLamps(lot.width, lot.height),
    arrows: [
      { x: -8.5, z: 6.6, rot: Math.PI / 2 },
      { x: 14.8, z: 0.0, rot: Math.PI },
      { x: 6.0, z: -6.6, rot: -Math.PI / 2 },
    ],
  };
}

function buildTruckLayout(layout, rng, tier, variant) {
  const randColor = () => pick(rng, CAR_COLORS);
  const dockW = r2(3.76 + tier.bayPad * 0.85);
  const dockL = r2(15.5 + tier.bayPad * 1.2);

  if (layout === 'curb_freight') {
    const lot = { width: 58, height: 36 };
    const bays = [
      { x: -18.5, z: -12.8, width: 3.7, length: 14.0, rot: Math.PI / 2, isTarget: false },
      { x: 0.0, z: -12.8, width: dockW, length: r2(16.4 + tier.bayPad * 1.4), rot: Math.PI / 2, isTarget: true },
      { x: 18.5, z: -12.8, width: 3.7, length: 14.0, rot: Math.PI / 2, isTarget: false },
    ];
    const parkedCars = [
      { x: -19.2, z: -12.8, rot: Math.PI / 2, type: 'trailer', color: randColor() },
      { x: 19.2, z: -12.8, rot: Math.PI / 2, type: 'trailer', color: randColor() },
      { x: -16.0, z: 13.0, rot: Math.PI / 2, type: 'trailer', color: randColor() },
      { x: 16.0, z: 13.0, rot: Math.PI / 2, type: 'trailer', color: randColor() },
    ];
    const tb = bays[1];
    return {
      isTruck: true,
      lot,
      start: { x: -14.5 + (variant % 3) * 2.5, z: 1.8, heading: Math.PI / 2 },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: Math.PI / 2, parallel: true, anyDirection: true },
      bays,
      parkedCars,
      islands: tier.tier >= 2 ? [{ x: 0.0, z: 13.0, width: 8.5, length: 4.5, rot: 0, trees: 2 }] : [],
      pillars: [],
      cones: tier.coneDensity >= 1 ? [{ x: -10.5, z: -9.8 }, { x: 10.5, z: -9.8 }] : [],
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [{ x: -4.0, z: 1.5, rot: Math.PI / 2 }, { x: 8.0, z: 1.5, rot: Math.PI / 2 }],
    };
  }

  if (layout === 'sight_side_90' || layout === 'blind_side_90') {
    const isBlind = layout === 'blind_side_90';
    const lot = { width: 52, height: 44 };
    const bays = [];
    const parkedCars = [];
    const targetIdx = [1, 2, 3][variant % 3];
    for (let i = 0; i < 5; i++) {
      const x = r2(-10.8 + i * 5.4);
      const isTarget = i === targetIdx;
      bays.push({ x, z: -12.5, width: dockW, length: dockL, rot: 0, isTarget });
      if (!isTarget) parkedCars.push({ x, z: -14.6, rot: 0, type: 'trailer', color: randColor() });
    }
    parkedCars.push(
      { x: -19.5, z: 16.2, rot: Math.PI / 2, type: 'trailer', color: randColor() },
      { x: 19.5, z: 16.2, rot: -Math.PI / 2, type: 'trailer', color: randColor() }
    );
    const tb = bays[targetIdx];
    const islands = tier.tier >= 1 ? [{ x: isBlind ? -19.5 : 19.5, z: -2.0, width: 4.6, length: 7.2, rot: 0, trees: 2 }] : [];
    return {
      isTruck: true,
      lot,
      start: isBlind ? { x: 12.5, z: 10.8, heading: -Math.PI / 2 } : { x: -12.5, z: 10.8, heading: Math.PI / 2 },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: 0, parallel: false, anyDirection: false },
      bays,
      parkedCars,
      islands,
      pillars: [],
      cones: tier.coneDensity >= 1 ? [{ x: r2(tb.x - 2.4), z: -3.4 }, { x: r2(tb.x + 2.4), z: -3.4 }] : [],
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [{ x: 0.0, z: 9.2, rot: isBlind ? -Math.PI / 2 : Math.PI / 2 }],
    };
  }

  if (layout === 'sawtooth_45') {
    const lot = { width: 58, height: 46 };
    const bays = [];
    const parkedCars = [];
    const angle = 0.54;
    const targetIdx = [1, 2, 3][variant % 3];
    for (let i = 0; i < 5; i++) {
      const x = r2(-14.0 + i * 7.0);
      const isTarget = i === targetIdx;
      bays.push({ x, z: -12.6, width: dockW, length: dockL, rot: angle, isTarget });
      if (!isTarget) {
        parkedCars.push({
          x: r2(x - Math.sin(angle) * 2.1),
          z: r2(-12.6 - Math.cos(angle) * 2.1),
          rot: angle,
          type: 'trailer',
          color: randColor(),
        });
      }
    }
    parkedCars.push(
      { x: -20.0, z: 17.5, rot: Math.PI / 2, type: 'trailer', color: randColor() },
      { x: 20.0, z: 17.5, rot: -Math.PI / 2, type: 'trailer', color: randColor() }
    );
    const tb = bays[targetIdx];
    return {
      isTruck: true,
      lot,
      start: { x: -14.5, z: 10.5, heading: Math.PI / 2 },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: angle, parallel: false, anyDirection: false },
      bays,
      parkedCars,
      islands: [{ x: 22.5, z: 3.0, width: 4.5, length: 9.0, rot: 0, trees: 2 }],
      pillars: [],
      cones: [{ x: -16.0, z: 4.0 }, { x: 16.0, z: 4.0 }],
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [{ x: -5.0, z: 9.5, rot: Math.PI / 2 }, { x: 7.0, z: 9.5, rot: Math.PI / 2 }],
    };
  }

  if (layout === 'corner_l_dock') {
    const lot = { width: 58, height: 50 };
    const bays = [];
    const parkedCars = [];
    const targetIdx = variant % 3;
    for (let i = 0; i < 3; i++) {
      const z = r2(-14.2 + i * 5.2);
      const isTarget = i === targetIdx;
      bays.push({ x: 19.2, z, width: dockW, length: dockL, rot: -Math.PI / 2, isTarget });
      if (!isTarget) parkedCars.push({ x: 21.4, z, rot: -Math.PI / 2, type: 'trailer', color: randColor() });
    }
    parkedCars.push(
      { x: -21.5, z: -17.5, rot: 0, type: 'trailer', color: randColor() },
      { x: -15.5, z: -17.5, rot: 0, type: 'trailer', color: randColor() }
    );
    const islands = [{ x: -4.5, z: 10.0, width: 10.5, length: 12.0, rot: 0, trees: 3 }];
    const tb = bays[targetIdx];
    return {
      isTruck: true,
      lot,
      start: { x: -17.2, z: 7.5, heading: Math.PI },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: -Math.PI / 2, parallel: false, anyDirection: false },
      bays,
      parkedCars,
      islands,
      pillars: [],
      cones: [{ x: 4.8, z: 4.5 }, { x: 4.8, z: -15.5 }],
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [{ x: -17.0, z: -4.0, rot: Math.PI }, { x: -2.0, z: -9.5, rot: Math.PI / 2 }],
    };
  }

  if (layout === 'terminal_loop') {
    const lot = { width: 60, height: 48 };
    const bays = [];
    const parkedCars = [];
    const targetIdx = [1, 2, 3][variant % 3];
    for (let i = 0; i < 5; i++) {
      const x = r2(-11.2 + i * 5.6);
      const isTarget = i === targetIdx;
      bays.push({ x, z: -14.2, width: dockW, length: dockL, rot: 0, isTarget });
      if (!isTarget) parkedCars.push({ x, z: -16.4, rot: 0, type: 'trailer', color: randColor() });
    }
    const islands = [{ x: 0.0, z: 14.5, width: 18.0, length: 5.5, rot: 0, trees: 3 }];
    parkedCars.push(
      { x: -23.5, z: 4.0, rot: 0, type: 'van', color: randColor() },
      { x: 23.5, z: 4.0, rot: 0, type: 'van', color: randColor() }
    );
    const tb = bays[targetIdx];
    return {
      isTruck: true,
      lot,
      start: { x: 16.5, z: 5.5, heading: -Math.PI / 2 },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: 0, parallel: false, anyDirection: false },
      bays,
      parkedCars,
      islands,
      pillars: tier.tier >= 2 ? [{ x: -16.0, z: 12.0, size: 1.0 }, { x: 16.0, z: 12.0, size: 1.0 }] : [],
      cones: [{ x: -12.0, z: 7.5 }, { x: 12.0, z: 7.5 }],
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [{ x: 0.0, z: 5.5, rot: -Math.PI / 2 }],
    };
  }

  if (layout === 'dual_row_stop') {
    const lot = { width: 56, height: 50 };
    const bays = [];
    const parkedCars = [];
    const targetIdx = [1, 2, 3][variant % 3];
    for (let i = 0; i < 5; i++) {
      const x = r2(-10.8 + i * 5.4);
      const isTarget = i === targetIdx;
      bays.push({ x, z: -15.4, width: dockW, length: dockL, rot: 0, isTarget });
      if (!isTarget) parkedCars.push({ x, z: -17.5, rot: 0, type: 'trailer', color: randColor() });
    }
    for (let i = 0; i < 5; i++) {
      const x = r2(-10.8 + i * 5.4);
      bays.push({ x, z: 15.4, width: 3.9, length: 15.6, rot: Math.PI, isTarget: false });
      if (i !== 2) parkedCars.push({ x, z: 17.5, rot: Math.PI, type: 'trailer', color: randColor() });
    }
    const tb = bays[targetIdx];
    return {
      isTruck: true,
      lot,
      start: { x: -15.5, z: 1.5, heading: Math.PI / 2 },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: 0, parallel: false, anyDirection: false },
      bays,
      parkedCars,
      islands: [],
      pillars: [],
      cones: [{ x: -21.0, z: -5.5 }, { x: 21.0, z: -5.5 }],
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [{ x: -4.0, z: 1.5, rot: Math.PI / 2 }, { x: 8.0, z: 1.5, rot: Math.PI / 2 }],
    };
  }

  if (layout === 'cone_corridor') {
    const lot = { width: 56, height: 46 };
    const bays = [];
    const parkedCars = [];
    const targetIdx = [1, 2, 3][variant % 3];
    for (let i = 0; i < 5; i++) {
      const x = r2(-10.8 + i * 5.4);
      const isTarget = i === targetIdx;
      bays.push({ x, z: -13.4, width: dockW, length: dockL, rot: 0, isTarget });
      if (!isTarget) parkedCars.push({ x, z: -15.6, rot: 0, type: 'trailer', color: randColor() });
    }
    const cones = [
      { x: -17.5, z: 4.0 },
      { x: -17.5, z: 12.0 },
      { x: 17.5, z: 4.0 },
      { x: 17.5, z: 12.0 },
      { x: -6.0, z: 16.5 },
      { x: 6.0, z: 16.5 },
    ];
    const tb = bays[targetIdx];
    return {
      isTruck: true,
      lot,
      start: { x: r2(-8.0 + (variant % 3) * 8.0), z: 10.5, heading: 0 },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: 0, parallel: false, anyDirection: false },
      bays,
      parkedCars,
      islands: [{ x: -22.5, z: -13.0, width: 4.5, length: 14.0, rot: 0, trees: 2 }, { x: 22.5, z: -13.0, width: 4.5, length: 14.0, rot: 0, trees: 2 }],
      pillars: [],
      cones,
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [{ x: tb.x, z: 2.5, rot: 0 }],
    };
  }

  if (layout === 'split_yard') {
    const lot = { width: 60, height: 48 };
    const bays = [];
    const parkedCars = [];
    const targetIdx = [2, 3, 4][variant % 3];
    for (let i = 0; i < 6; i++) {
      const x = r2(-13.5 + i * 5.4);
      const isTarget = i === targetIdx;
      bays.push({ x, z: -14.2, width: dockW, length: dockL, rot: 0, isTarget });
      if (!isTarget) parkedCars.push({ x, z: -16.4, rot: 0, type: 'trailer', color: randColor() });
    }
    const islands = [
      { x: -20.5, z: 13.5, width: 8.5, length: 5.5, rot: 0, trees: 2 },
      { x: 20.5, z: 13.5, width: 8.5, length: 5.5, rot: 0, trees: 2 },
    ];
    parkedCars.push({ x: 0.0, z: 18.8, rot: Math.PI / 2, type: 'trailer', color: randColor() });
    const tb = bays[targetIdx];
    return {
      isTruck: true,
      lot,
      start: { x: -16.0, z: 4.5, heading: Math.PI / 2 },
      target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: 0, parallel: false, anyDirection: false },
      bays,
      parkedCars,
      islands,
      pillars: tier.tier >= 1 ? [{ x: -14.5, z: 13.5, size: 1.0 }, { x: 14.5, z: 13.5, size: 1.0 }] : [],
      cones: [{ x: -18.0, z: -4.0 }, { x: 18.0, z: -4.0 }],
      lamps: buildPerimeterLamps(lot.width, lot.height),
      arrows: [{ x: -5.0, z: 4.5, rot: Math.PI / 2 }, { x: 7.0, z: 4.5, rot: Math.PI / 2 }],
    };
  }

  const lot = { width: 50, height: 44 };
  const bays = [];
  const parkedCars = [];
  const targetIdx = [1, 2, 3][variant % 3];
  for (let i = 0; i < 5; i++) {
    const x = r2(-10.8 + i * 5.4);
    const isTarget = i === targetIdx;
    bays.push({ x, z: -12.8, width: dockW, length: dockL, rot: 0, isTarget });
    if (!isTarget) parkedCars.push({ x, z: -15.0, rot: 0, type: 'trailer', color: randColor() });
  }
  const tb = bays[targetIdx];
  const offset = [-5.0, 0.0, 5.0][variant % 3];
  return {
    isTruck: true,
    lot,
    start: { x: r2(Math.max(-14, Math.min(14, tb.x + offset))), z: 11.4, heading: 0 },
    target: { x: tb.x, z: tb.z, width: tb.width, length: tb.length, rot: 0, parallel: false, anyDirection: false },
    bays,
    parkedCars,
    islands: [],
    pillars: [],
    cones: tier.coneDensity >= 1 ? [{ x: -16.5, z: 3.0 }, { x: 16.5, z: 3.0 }] : [],
    lamps: buildPerimeterLamps(lot.width, lot.height),
    arrows: [{ x: tb.x, z: 2.2, rot: 0 }],
  };
}

function formatPracticeTip(lv) {
  const allowBothDirs = Boolean(lv.target?.parallel || lv.target?.anyDirection);
  const raw = String(lv.tip || '').trim();
  const body = raw ? raw.charAt(0).toLowerCase() + raw.slice(1) : 'park inside the glowing bay.';
  return allowBothDirs
    ? `Forward or backward parking - ${body}`
    : `Backward parking - ${body}`;
}

export function buildPracticeCarLevels(baseHandcraftedLevels) {
  return baseHandcraftedLevels.map((lv, idx) => {
    const num = idx + 1;
    const allowBothDirs = Boolean(lv.target?.parallel || lv.target?.anyDirection);
    return {
      ...lv,
      id: num,
      mode: 'car',
      isPractice: true,
      name: `${num}. ${lv.name}`,
      shortName: lv.name,
      difficulty: lv.difficulty === 'Expert' ? 'Pro' : lv.difficulty,
      surface: lv.biome === 'rural' ? 'dirt' : lv.surface || 'asphalt',
      parkingRule: allowBothDirs ? 'either' : 'backward',
      tip: formatPracticeTip(lv),
    };
  });
}

export function buildPracticeTruckLevels(baseHandcraftedLevels) {
  return baseHandcraftedLevels.map((lv, idx) => {
    const num = idx + 1;
    const allowBothDirs = Boolean(lv.target?.parallel || lv.target?.anyDirection);
    return {
      ...lv,
      id: num,
      mode: 'truck',
      isTruck: true,
      isPractice: true,
      name: `${num}. ${lv.name}`,
      shortName: lv.name,
      difficulty: lv.difficulty === 'Expert' ? 'Pro' : lv.difficulty,
      surface: lv.biome === 'rural' ? 'dirt' : lv.surface || 'asphalt',
      parkingRule: allowBothDirs ? 'either' : 'backward',
      tip: formatPracticeTip(lv),
    };
  });
}

export function buildDailyCarLevelPack() {
  const levels = [];
  for (let seedNum = 7; seedNum <= 61; seedNum++) {
    const dailyId = seedNum - 6;
    const rng = createSeededRng(`parkit_fixed_car_v1_${seedNum}`);
    const tier = getTierForLevelNum(seedNum, false);
    const biome = BIOME_CYCLE_CAR[(seedNum - 1) % BIOME_CYCLE_CAR.length];
    const layout = CAR_LAYOUTS[(seedNum - 7) % CAR_LAYOUTS.length];
    const variant = Math.floor((seedNum - 7) / CAR_LAYOUTS.length) + (seedNum % 4);

    const raw = buildCarLayout(layout, rng, tier, variant);
    if ((seedNum + variant) % 2 === 1) mirrorLevelX(raw);
    if (seedNum % 5 === 0) mirrorLevelZ(raw);
    applySubtleJitter(rng, raw, tier);
    enforceLevelIntegrity(raw);

    const parTime = calibrateParTime(raw, tier);
    const tip = raw.target.parallel
      ? 'Parallel park cleanly inside the bay.'
      : raw.target.anyDirection
        ? 'Park cleanly inside the bay.'
        : 'Reverse cleanly into the bay.';

    levels.push({
      ...raw,
      id: dailyId,
      mode: 'car',
      name: `Level ${dailyId}a`,
      biome,
      surface: biome === 'rural' ? 'dirt' : 'asphalt',
      difficulty: tier.label,
      parTime,
      tip,
      layoutKind: layout,
    });
  }

  return levels;
}

export function buildDailyTruckLevelPack() {
  const levels = [];
  for (let seedNum = 5; seedNum <= 61; seedNum++) {
    const dailyId = seedNum - 4;
    const rng = createSeededRng(`parkit_fixed_truck_v1_${seedNum}`);
    const tier = getTierForLevelNum(seedNum, true);
    const biome = BIOME_CYCLE_TRUCK[(seedNum - 1) % BIOME_CYCLE_TRUCK.length];
    const layout = TRUCK_LAYOUTS[(seedNum - 5) % TRUCK_LAYOUTS.length];
    const variant = Math.floor((seedNum - 5) / TRUCK_LAYOUTS.length) + (seedNum % 3);

    const raw = buildTruckLayout(layout, rng, tier, variant);
    if ((seedNum + variant) % 2 === 1) mirrorLevelX(raw);
    if (seedNum % 6 === 0) mirrorLevelZ(raw);
    applySubtleJitter(rng, raw, tier);
    enforceLevelIntegrity(raw);

    const parTime = calibrateParTime(raw, tier);
    const tip = raw.target.parallel
      ? 'Angle the trailer smoothly into the curbside bay.'
      : 'Back your trailer cleanly into the dock.';

    levels.push({
      ...raw,
      id: dailyId,
      mode: 'truck',
      isTruck: true,
      name: `Level ${dailyId}b`,
      biome,
      surface: biome === 'rural' ? 'dirt' : 'asphalt',
      difficulty: tier.label,
      parTime,
      tip,
      layoutKind: layout,
    });
  }

  return levels;
}
