// Handcrafted 3D parking levels for both Car Mode (6 lots) and Truck & Trailer Mode (4 freight yards).
// Coordinate convention:
//   XZ ground plane centered at (0, 0).
//   heading = 0 -> +Z (South), Math.PI -> -Z (North), +PI/2 -> +X (East), -PI/2 -> -X (West).

import { getOBBCorners } from './physics.js';

export const CAR_PALETTE = [
  0x2589f5, // crisp low-poly electric blue
  0x65c92b, // bright lime green
  0xf59e0b, // vibrant tangerine orange
  0xfacc15, // bright sport yellow
  0xe2e8f0, // clean pearl white
  0xef4444, // racing red
  0x22b8cf, // vivid cyan-teal
  0x8b5cf6, // sleek violet
  0x64748b, // modern gunmetal
  0xd97706, // warm amber-bronze
  0x34d399, // mint emerald
];

export const VEHICLE_SIZES = {
  sedan:   { width: 1.92, length: 4.35, height: 1.38 },
  sport:   { width: 1.96, length: 4.35, height: 1.16 },
  hatch:   { width: 1.84, length: 3.85, height: 1.42 },
  suv:     { width: 2.04, length: 4.65, height: 1.66 },
  pickup:  { width: 2.02, length: 4.75, height: 1.62 },
  van:     { width: 2.08, length: 4.95, height: 1.96 },
  trailer: { width: 2.46, length: 8.6,  height: 3.15 },
};

const H_N = Math.PI;
const H_S = 0;
const H_E = Math.PI / 2;
const H_W = -Math.PI / 2;

export const CAR_LEVELS = [
  // =========================================================================
  // CAR LEVEL 1: Sunny Bay — Suburban plaza with island turn & cone chicane
  // =========================================================================
  {
    id: 1,
    mode: 'car',
    name: 'Sunny Bay',
    biome: 'suburb',
    difficulty: 'Easy',
    parTime: 24,
    tip: 'Round the island and reverse into the bay.',
    lot: { width: 42, height: 30 },
    start: { x: -16.2, z: 6.4, heading: H_E },
    target: { x: 9.45, z: -10.8, rot: H_S, width: 2.95, length: 5.5 },
    bays: [
      { x: -9.45, z: -10.8, rot: H_S },
      { x: -6.30, z: -10.8, rot: H_S },
      { x: -3.15, z: -10.8, rot: H_S },
      { x:  0.00, z: -10.8, rot: H_S },
      { x:  3.15, z: -10.8, rot: H_S },
      { x:  6.30, z: -10.8, rot: H_S },
      { x:  9.45, z: -10.8, rot: H_S, isTarget: true },
      { x:  12.60, z: -10.8, rot: H_S },
      { x: -9.45, z: 10.8, rot: H_N },
      { x: -6.30, z: 10.8, rot: H_N },
      { x: -3.15, z: 10.8, rot: H_N },
      { x:  0.00, z: 10.8, rot: H_N },
      { x:  3.15, z: 10.8, rot: H_N },
      { x:  6.30, z: 10.8, rot: H_N },
      { x:  9.45, z: 10.8, rot: H_N },
    ],
    parkedCars: [
      { x: -9.45, z: -10.8, rot: H_S, type: 'sedan', color: CAR_PALETTE[0] },
      { x: -6.30, z: -10.8, rot: H_N, type: 'suv',   color: CAR_PALETTE[3] },
      { x: -3.15, z: -10.8, rot: H_S, type: 'hatch', color: CAR_PALETTE[1] },
      { x:  0.00, z: -10.8, rot: H_N, type: 'sedan', color: CAR_PALETTE[4] },
      { x:  3.15, z: -10.8, rot: H_N, type: 'sedan', color: CAR_PALETTE[2] },
      { x:  6.30, z: -10.8, rot: H_S, type: 'suv',   color: CAR_PALETTE[5] },
      { x: 12.60, z: -10.8, rot: H_S, type: 'van',   color: CAR_PALETTE[7] },

      { x: -9.45, z: 10.8, rot: H_N, type: 'hatch', color: CAR_PALETTE[6] },
      { x: -3.15, z: 10.8, rot: H_S, type: 'sedan', color: CAR_PALETTE[4] },
      { x:  0.00, z: 10.8, rot: H_N, type: 'suv',   color: CAR_PALETTE[9] },
      { x:  6.30, z: 10.8, rot: H_N, type: 'sedan', color: CAR_PALETTE[5] },
      { x:  9.45, z: 10.8, rot: H_S, type: 'hatch', color: CAR_PALETTE[10] },
    ],
    islands: [
      { x: -7.5, z: -0.6, width: 11.0, length: 3.4, rot: 0, trees: 2 },
      { x:  8.5, z:  2.8, width:  7.4, length: 3.0, rot: 0, trees: 1 },
      { x: -16.5, z: -10.8, width: 3.2, length: 5.6, rot: 0, trees: 1 },
      { x:  16.8, z:  10.8, width: 3.2, length: 5.6, rot: 0, trees: 1 },
    ],
    pillars: [
      { x: 0.4, z: 5.4, size: 0.88 },
    ],
    lamps: [
      { x: -16.5, z: -10.8 },
      { x:  16.8, z:  10.8 },
      { x: -21.8, z: -15.8 },
      { x:  21.8, z: -15.8 },
      { x: -21.8, z:  15.8 },
      { x:  21.8, z:  15.8 },
    ],
    cones: [
      { x: 1.8, z: -1.4 },
      { x: 14.5, z: -2.0 },
    ],
    arrows: [
      { x: -8.0, z: 6.4, rot: H_E },
      { x:  1.2, z: 0.0, rot: H_N },
      { x:  5.5, z: -5.2, rot: H_E },
    ],
  },

  // =========================================================================
  // CAR LEVEL 2: Curbside Parallel — Downtown block weave + parallel squeeze
  // =========================================================================
  {
    id: 2,
    mode: 'car',
    name: 'Curbside Parallel',
    biome: 'city',
    difficulty: 'Medium',
    parTime: 28,
    tip: 'Weave around the median and parallel park.',
    lot: { width: 44, height: 30 },
    start: { x: -16.5, z: 7.4, heading: H_E },
    target: { x: 0.2, z: -11.4, rot: H_E, width: 2.75, length: 6.1, parallel: true },
    bays: [
      { x: -12.0, z: -11.4, rot: H_E, width: 2.75, length: 6.1 },
      { x:  -5.9, z: -11.4, rot: H_E, width: 2.75, length: 6.1 },
      { x:   0.2, z: -11.4, rot: H_E, width: 2.75, length: 6.1, isTarget: true },
      { x:   6.3, z: -11.4, rot: H_E, width: 2.75, length: 6.1 },
      { x:  12.4, z: -11.4, rot: H_E, width: 2.75, length: 6.1 },
      { x: -9.45, z: 11.2, rot: H_N },
      { x: -6.30, z: 11.2, rot: H_N },
      { x: -3.15, z: 11.2, rot: H_N },
      { x:  0.00, z: 11.2, rot: H_N },
      { x:  3.15, z: 11.2, rot: H_N },
      { x:  6.30, z: 11.2, rot: H_N },
      { x:  9.45, z: 11.2, rot: H_N },
    ],
    parkedCars: [
      { x: -12.0, z: -11.4, rot: H_E, type: 'sedan', color: CAR_PALETTE[4] },
      { x:  -5.9, z: -11.4, rot: H_E, type: 'sedan', color: CAR_PALETTE[0] },
      { x:   6.3, z: -11.4, rot: H_E, type: 'sedan', color: CAR_PALETTE[2] },
      { x:  12.4, z: -11.4, rot: H_E, type: 'suv',   color: CAR_PALETTE[1] },
      { x: -9.45, z: 11.2, rot: H_N, type: 'suv',   color: CAR_PALETTE[3] },
      { x: -6.30, z: 11.2, rot: H_S, type: 'hatch', color: CAR_PALETTE[6] },
      { x: -3.15, z: 11.2, rot: H_N, type: 'sedan', color: CAR_PALETTE[7] },
      { x:  0.00, z: 11.2, rot: H_N, type: 'van',   color: CAR_PALETTE[9] },
      { x:  3.15, z: 11.2, rot: H_S, type: 'sedan', color: CAR_PALETTE[5] },
      { x:  6.30, z: 11.2, rot: H_N, type: 'hatch', color: CAR_PALETTE[10] },
      { x:  9.45, z: 11.2, rot: H_N, type: 'sedan', color: CAR_PALETTE[8] },
      // Stopped delivery van forcing a chicane on the lower avenue
      { x: -3.2, z: 3.2, rot: H_E, type: 'van', color: CAR_PALETTE[2] },
    ],
    islands: [
      { x: -10.5, z: -1.6, width: 11.5, length: 3.2, rot: 0, trees: 2 },
      { x:   5.5, z: -1.6, width: 10.5, length: 3.2, rot: 0, trees: 2 },
      { x: -16.8, z: 11.2, width: 3.4, length: 5.5, rot: 0, trees: 1 },
      { x:  16.8, z: 11.2, width: 3.4, length: 5.5, rot: 0, trees: 1 },
    ],
    pillars: [
      { x: 9.5, z: 5.2, size: 0.9 },
    ],
    lamps: [
      { x: -12.0, z: -15.9 },
      { x:   0.2, z: -15.9 },
      { x:  12.0, z: -15.9 },
      { x: -16.8, z:  11.2 },
      { x:  16.8, z:  11.2 },
    ],
    cones: [
      { x: -3.45, z: -9.8 },
      { x:  3.85, z: -9.8 },
      { x: 13.8, z: 3.4 },
    ],
    arrows: [
      { x: -9.0, z: 7.4, rot: H_E },
      { x: 16.5, z: -1.6, rot: H_N },
      { x:  8.0, z: -6.4, rot: H_W },
    ],
  },

  // =========================================================================
  // CAR LEVEL 3: Tight Aisle — Coastal pillar deck hairpin
  // =========================================================================
  {
    id: 3,
    mode: 'car',
    name: 'Tight Aisle',
    biome: 'coastal',
    difficulty: 'Medium',
    parTime: 30,
    tip: 'Loop the pillar deck and back into bay.',
    lot: { width: 42, height: 32 },
    start: { x: 15.6, z: -6.2, heading: H_W },
    target: { x: 9.45, z: 11.6, rot: H_N, width: 2.9, length: 5.5 },
    bays: [
      { x: -12.60, z: -11.6, rot: H_S },
      { x:  -9.45, z: -11.6, rot: H_S },
      { x:  -6.30, z: -11.6, rot: H_S },
      { x:  -3.15, z: -11.6, rot: H_S },
      { x:   0.00, z: -11.6, rot: H_S },
      { x:   3.15, z: -11.6, rot: H_S },
      { x:   6.30, z: -11.6, rot: H_S },
      { x:   9.45, z: -11.6, rot: H_S },
      { x: -12.60, z:  11.6, rot: H_N },
      { x:  -9.45, z:  11.6, rot: H_N },
      { x:  -6.30, z:  11.6, rot: H_N },
      { x:  -3.15, z:  11.6, rot: H_N },
      { x:   0.00, z:  11.6, rot: H_N },
      { x:   3.15, z:  11.6, rot: H_N },
      { x:   6.30, z:  11.6, rot: H_N },
      { x:   9.45, z:  11.6, rot: H_N, isTarget: true },
      { x:  12.60, z:  11.6, rot: H_N },
    ],
    parkedCars: [
      { x: -12.60, z: -11.6, rot: H_S, type: 'sedan', color: CAR_PALETTE[5] },
      { x:  -9.45, z: -11.6, rot: H_S, type: 'van',   color: CAR_PALETTE[3] },
      { x:  -6.30, z: -11.6, rot: H_S, type: 'suv',   color: CAR_PALETTE[0] },
      { x:  -3.15, z: -11.6, rot: H_N, type: 'sedan', color: CAR_PALETTE[4] },
      { x:   0.00, z: -11.6, rot: H_S, type: 'hatch', color: CAR_PALETTE[2] },
      { x:   3.15, z: -11.6, rot: H_S, type: 'sedan', color: CAR_PALETTE[1] },
      { x:   6.30, z: -11.6, rot: H_N, type: 'suv',   color: CAR_PALETTE[9] },
      { x:   9.45, z: -11.6, rot: H_S, type: 'sedan', color: CAR_PALETTE[7] },

      { x: -12.60, z: 11.6, rot: H_N, type: 'hatch', color: CAR_PALETTE[1] },
      { x:  -9.45, z: 11.6, rot: H_N, type: 'sedan', color: CAR_PALETTE[5] },
      { x:  -6.30, z: 11.6, rot: H_N, type: 'suv',   color: CAR_PALETTE[6] },
      { x:  -3.15, z: 11.6, rot: H_N, type: 'sedan', color: CAR_PALETTE[2] },
      { x:   0.00, z: 11.6, rot: H_N, type: 'suv',   color: CAR_PALETTE[10] },
      { x:   3.15, z: 11.6, rot: H_S, type: 'hatch', color: CAR_PALETTE[3] },
      { x:   6.30, z: 11.6, rot: H_N, type: 'van',   color: CAR_PALETTE[8] },
      { x:  12.60, z: 11.6, rot: H_N, type: 'sedan', color: CAR_PALETTE[0] },
    ],
    islands: [
      { x: 4.0, z: 0.0, width: 20.5, length: 4.2, rot: 0, trees: 3 },
    ],
    pillars: [
      { x: -7.85, z: -8.3, size: 0.9 },
      { x:  1.55, z: -8.3, size: 0.9 },
      { x:  7.85, z: -8.3, size: 0.9 },
      { x: -7.85, z:  8.3, size: 0.9 },
      { x:  1.55, z:  8.3, size: 0.9 },
      { x: -9.5,  z:  0.0, size: 0.95 },
    ],
    lamps: [
      { x:  -5.0, z:   0.0 },
      { x:  13.0, z:   0.0 },
      { x: -21.9, z: -16.9 },
      { x:  21.9, z: -16.9 },
      { x: -21.9, z:  16.9 },
      { x:  21.9, z:  16.9 },
    ],
    cones: [
      { x:  3.6, z: -4.4 },
      { x:  5.0, z: -4.4 },
      { x: -4.2, z:  4.6 },
    ],
    arrows: [
      { x:   6.5, z: -6.2, rot: H_W },
      { x: -14.8, z:  0.0, rot: H_S },
      { x:  -2.0, z:  6.2, rot: H_E },
    ],
  },

  // =========================================================================
  // CAR LEVEL 4: Courtyard Bend
  // =========================================================================
  {
    id: 4,
    mode: 'car',
    name: 'Courtyard Bend',
    biome: 'rural',
    difficulty: 'Hard',
    parTime: 30,
    tip: 'Round the island and reverse in.',
    lot: { width: 32, height: 30 },
    start: { x: -8.6, z: 10.5, heading: H_N },
    target: { x: 11.2, z: -4.0, rot: H_W, width: 2.9, length: 5.5 },
    bays: [
      { x: -12.6, z: -4.0, rot: H_E },
      { x: -12.6, z: -0.85, rot: H_E },
      { x: -12.6, z:  2.30, rot: H_E },
      { x: -12.6, z:  5.45, rot: H_E },
      { x: -6.30, z: -11.2, rot: H_S },
      { x: -3.15, z: -11.2, rot: H_S },
      { x:  0.00, z: -11.2, rot: H_S },
      { x:  3.15, z: -11.2, rot: H_S },
      { x:  6.30, z: -11.2, rot: H_S },
      { x:  11.2, z: -7.15, rot: H_W },
      { x:  11.2, z: -4.00, rot: H_W, isTarget: true },
      { x:  11.2, z: -0.85, rot: H_W },
    ],
    parkedCars: [
      { x: -12.6, z: -4.0,  rot: H_E, type: 'sedan', color: CAR_PALETTE[1] },
      { x: -12.6, z: -0.85, rot: H_E, type: 'suv',   color: CAR_PALETTE[3] },
      { x: -12.6, z:  2.30, rot: H_W, type: 'hatch', color: CAR_PALETTE[2] },
      { x: -12.6, z:  5.45, rot: H_E, type: 'sedan', color: CAR_PALETTE[0] },

      { x: -6.30, z: -11.2, rot: H_S, type: 'suv',   color: CAR_PALETTE[4] },
      { x: -3.15, z: -11.2, rot: H_S, type: 'sedan', color: CAR_PALETTE[7] },
      { x:  0.00, z: -11.2, rot: H_N, type: 'hatch', color: CAR_PALETTE[6] },
      { x:  3.15, z: -11.2, rot: H_S, type: 'van',   color: CAR_PALETTE[9] },
      { x:  6.30, z: -11.2, rot: H_S, type: 'sedan', color: CAR_PALETTE[10] },

      { x:  11.2, z: -7.15, rot: H_W, type: 'suv',   color: CAR_PALETTE[5] },
      { x:  11.2, z: -0.85, rot: H_W, type: 'sedan', color: CAR_PALETTE[0] },
    ],
    islands: [
      { x: 6.2, z: 7.4, width: 16.0, length: 12.6, rot: 0, trees: 4 },
      { x: -12.0, z: -10.8, width: 4.4, length: 4.4, rot: 0, trees: 1 },
    ],
    pillars: [
      { x: -1.8, z: 0.6, size: 1.0 },
    ],
    lamps: [
      { x:   0.2, z:   2.4 },
      { x:  12.6, z:   2.4 },
      { x:   0.2, z:  12.4 },
      { x: -12.0, z: -10.8 },
    ],
    cones: [
      { x: -2.2, z: -0.9 },
      { x: -0.5, z:  0.8 },
    ],
    arrows: [
      { x: -6.5, z:  4.5, rot: H_N },
      { x: -6.5, z: -2.5, rot: H_N },
      { x:  0.5, z: -4.2, rot: H_E },
    ],
  },

  // =========================================================================
  // CAR LEVEL 5: Twin Aisles
  // =========================================================================
  {
    id: 5,
    mode: 'car',
    name: 'Twin Aisles',
    biome: 'industrial',
    difficulty: 'Hard',
    parTime: 30,
    tip: 'Loop the aisle and back into bay.',
    lot: { width: 36, height: 30 },
    start: { x: -12.5, z: 9.8, heading: H_E },
    target: { x: -6.3, z: -11.2, rot: H_S, width: 2.9, length: 5.5 },
    bays: [
      { x: -9.45, z: -11.2, rot: H_S },
      { x: -6.30, z: -11.2, rot: H_S, isTarget: true },
      { x: -3.15, z: -11.2, rot: H_S },
      { x:  0.00, z: -11.2, rot: H_S },
      { x:  3.15, z: -11.2, rot: H_S },
      { x:  6.30, z: -11.2, rot: H_S },
      { x: -9.45, z: -0.4, rot: H_N },
      { x: -6.30, z: -0.4, rot: H_N },
      { x: -3.15, z: -0.4, rot: H_N },
      { x:  0.00, z: -0.4, rot: H_N },
      { x:  3.15, z: -0.4, rot: H_N },
      { x: -9.45, z:  4.9, rot: H_S },
      { x: -6.30, z:  4.9, rot: H_S },
      { x: -3.15, z:  4.9, rot: H_S },
      { x:  0.00, z:  4.9, rot: H_S },
      { x:  3.15, z:  4.9, rot: H_S },
    ],
    parkedCars: [
      { x: -9.45, z: -11.2, rot: H_S, type: 'van',   color: CAR_PALETTE[3] },
      { x: -3.15, z: -11.2, rot: H_S, type: 'suv',   color: CAR_PALETTE[0] },
      { x:  0.00, z: -11.2, rot: H_N, type: 'sedan', color: CAR_PALETTE[2] },
      { x:  3.15, z: -11.2, rot: H_S, type: 'hatch', color: CAR_PALETTE[6] },
      { x:  6.30, z: -11.2, rot: H_S, type: 'sedan', color: CAR_PALETTE[4] },
      { x: -9.45, z: -0.4, rot: H_N, type: 'sedan', color: CAR_PALETTE[1] },
      { x: -6.30, z: -0.4, rot: H_N, type: 'hatch', color: CAR_PALETTE[7] },
      { x: -3.15, z: -0.4, rot: H_S, type: 'suv',   color: CAR_PALETTE[9] },
      { x:  0.00, z: -0.4, rot: H_N, type: 'sedan', color: CAR_PALETTE[5] },
      { x:  3.15, z: -0.4, rot: H_N, type: 'van',   color: CAR_PALETTE[10] },
      { x: -9.45, z:  4.9, rot: H_S, type: 'suv',   color: CAR_PALETTE[8] },
      { x: -6.30, z:  4.9, rot: H_N, type: 'sedan', color: CAR_PALETTE[0] },
      { x: -3.15, z:  4.9, rot: H_S, type: 'hatch', color: CAR_PALETTE[2] },
      { x:  0.00, z:  4.9, rot: H_S, type: 'sedan', color: CAR_PALETTE[3] },
      { x:  3.15, z:  4.9, rot: H_N, type: 'suv',   color: CAR_PALETTE[1] },
    ],
    islands: [
      { x: -14.2, z: 2.25, width: 5.8, length: 10.6, rot: 0, trees: 2 },
      { x:   6.0, z: 2.25, width: 2.4, length: 10.6, rot: 0, trees: 2 },
      { x:  14.2, z: -11.6, width: 4.8, length: 4.4, rot: 0, trees: 1 },
    ],
    pillars: [
      { x: -11.2, z: -8.0, size: 0.9 },
      { x:  -1.5, z: -8.0, size: 0.9 },
      { x:   8.0, z: -8.0, size: 0.9 },
    ],
    lamps: [
      { x:   6.0, z: -2.2 },
      { x:   6.0, z:  6.7 },
      { x: -14.2, z: -2.2 },
      { x:  14.2, z: -11.6 },
    ],
    cones: [
      { x: 10.5, z: 12.2 },
      { x: 12.0, z: 11.4 },
    ],
    arrows: [
      { x: -4.0, z:  10.8, rot: H_E },
      { x:  5.0, z:  10.8, rot: H_E },
      { x: 12.0, z:   2.2, rot: H_N },
      { x:  3.0, z:  -5.6, rot: H_W },
    ],
  },

  // =========================================================================
  // CAR LEVEL 6: Valet Master
  // =========================================================================
  {
    id: 6,
    mode: 'car',
    name: 'Valet Master',
    biome: 'city',
    difficulty: 'Expert',
    parTime: 38,
    tip: 'Clear the aisle and back into VIP bay.',
    lot: { width: 38, height: 32 },
    start: { x: -13.5, z: -11.2, heading: H_E },
    target: { x: 13.8, z: 10.6, rot: H_W, width: 2.9, length: 5.5 },
    bays: [
      { x:  2.0, z: -12.2, rot: H_S },
      { x:  5.15, z: -12.2, rot: H_S },
      { x:  8.30, z: -12.2, rot: H_S },
      { x: 11.45, z: -12.2, rot: H_S },
      { x: -11.45, z: 12.2, rot: H_N },
      { x:  -8.30, z: 12.2, rot: H_N },
      { x:  -5.15, z: 12.2, rot: H_N },
      { x:  -2.00, z: 12.2, rot: H_N },
      { x: 13.8, z:  1.15, rot: H_W },
      { x: 13.8, z:  4.30, rot: H_W },
      { x: 13.8, z:  7.45, rot: H_W },
      { x: 13.8, z: 10.60, rot: H_W, isTarget: true },
    ],
    parkedCars: [
      { x:  2.0,  z: -12.2, rot: H_S, type: 'sedan', color: CAR_PALETTE[0] },
      { x:  5.15, z: -12.2, rot: H_N, type: 'suv',   color: CAR_PALETTE[3] },
      { x:  8.30, z: -12.2, rot: H_S, type: 'van',   color: CAR_PALETTE[7] },
      { x: 11.45, z: -12.2, rot: H_S, type: 'hatch', color: CAR_PALETTE[1] },
      { x: -11.45, z: 12.2, rot: H_N, type: 'van',   color: CAR_PALETTE[4] },
      { x:  -8.30, z: 12.2, rot: H_S, type: 'sedan', color: CAR_PALETTE[2] },
      { x:  -5.15, z: 12.2, rot: H_N, type: 'suv',   color: CAR_PALETTE[9] },
      { x:  -2.00, z: 12.2, rot: H_N, type: 'hatch', color: CAR_PALETTE[5] },
      { x: 13.8, z: 1.15, rot: H_W, type: 'sedan', color: CAR_PALETTE[6] },
      { x: 13.8, z: 4.30, rot: H_E, type: 'suv',   color: CAR_PALETTE[10] },
      { x: 13.8, z: 7.45, rot: H_W, type: 'van',   color: CAR_PALETTE[0] },
      { x: -11.0, z: -2.0, rot: H_E, type: 'van',   color: CAR_PALETTE[7] },
      { x:  -5.6, z: -2.0, rot: H_E, type: 'suv',   color: CAR_PALETTE[8] },
    ],
    islands: [
      { x: -8.5, z:  1.6, width: 10.0, length: 3.2, rot: 0, trees: 2 },
      { x:  8.2, z: -5.4, width:  9.0, length: 3.0, rot: 0, trees: 2 },
      { x: 13.8, z: 13.9, width: 5.8, length: 2.2, rot: 0, trees: 1 },
      { x:  2.2, z: 12.2, width: 3.4, length: 5.0, rot: 0, trees: 1 },
    ],
    pillars: [
      { x:  0.8, z:  2.8, size: 1.0 },
      { x:  7.2, z:  2.8, size: 1.0 },
    ],
    lamps: [
      { x: -12.6, z:  1.6 },
      { x:  -4.4, z:  1.6 },
      { x:   4.4, z: -5.4 },
      { x:  12.0, z: -5.4 },
    ],
    cones: [
      { x: -2.0, z: -3.0 },
      { x:  2.2, z: -3.0 },
      { x:  8.2, z:  6.4 },
    ],
    arrows: [
      { x: -6.5, z: -10.8, rot: H_E },
      { x: -0.2, z:  -7.5, rot: H_S },
      { x:  3.6, z:   6.8, rot: H_E },
    ],
  },
];

// =============================================================================
// TRUCK & TRAILER MODE — 4 Handcrafted Freight Yards & Loading Docks!
// Rig dimensions: Cab 2.34x5.1 + Trailer 2.44x8.4 (total ~11.4m long)
// =============================================================================
export const TRUCK_LEVELS = [
  // =========================================================================
  // TRUCK LEVEL 1: Open Freight Yard — Wide loading dock back-in
  // =========================================================================
  {
    id: 1,
    mode: 'truck',
    isTruck: true,
    name: 'Open Freight Yard',
    biome: 'industrial',
    difficulty: 'Easy',
    parTime: 35,
    tip: 'Pull past dock and back trailer in.',
    lot: { width: 54, height: 44 },
    start: { x: -10.0, z: 5.5, heading: H_E },
    target: { x: 0.0, z: -13.2, rot: H_S, width: 3.9, length: 15.6 },
    bays: [
      { x: -13.8, z: -13.2, rot: H_S, width: 3.9, length: 15.6 },
      { x:  -9.2, z: -13.2, rot: H_S, width: 3.9, length: 15.6 },
      { x:  -4.6, z: -13.2, rot: H_S, width: 3.9, length: 15.6 },
      { x:   0.0, z: -13.2, rot: H_S, width: 3.9, length: 15.6, isTarget: true },
      { x:   4.6, z: -13.2, rot: H_S, width: 3.9, length: 15.6 },
      { x:   9.2, z: -13.2, rot: H_S, width: 3.9, length: 15.6 },
      { x:  13.8, z: -13.2, rot: H_S, width: 3.9, length: 15.6 },
    ],
    parkedCars: [
      { x: -13.8, z: -15.4, rot: H_S, type: 'trailer', color: CAR_PALETTE[3] },
      { x:  -9.2, z: -15.4, rot: H_S, type: 'trailer', color: CAR_PALETTE[0] },
      { x:  -4.6, z: -15.4, rot: H_S, type: 'trailer', color: CAR_PALETTE[7] },
      // Target dock at x = 0.0
      { x:   4.6, z: -15.4, rot: H_S, type: 'trailer', color: CAR_PALETTE[2] },
      { x:   9.2, z: -15.4, rot: H_S, type: 'trailer', color: CAR_PALETTE[4] },
      { x:  13.8, z: -15.4, rot: H_S, type: 'trailer', color: CAR_PALETTE[1] },
      // Service vans parked far south out of the maneuvering apron
      { x: -14.0, z:  18.5, rot: H_E, type: 'van',     color: CAR_PALETTE[7] },
      { x:  -7.5, z:  18.5, rot: H_E, type: 'suv',     color: CAR_PALETTE[0] },
      { x:  14.0, z:  18.5, rot: H_W, type: 'van',     color: CAR_PALETTE[3] },
    ],
    islands: [
      { x: -22.2, z: -13.2, width: 4.5, length: 14.8, rot: 0, trees: 2 },
      { x:  22.2, z: -13.2, width: 4.5, length: 14.8, rot: 0, trees: 2 },
    ],
    pillars: [],
    lamps: [
      { x: -23.0, z: -22.9 },
      { x:  23.0, z: -22.9 },
      { x: -23.0, z:  22.9 },
      { x:  23.0, z:  22.9 },
    ],
    cones: [
      { x: -2.2, z: -5.5 },
      { x:  2.2, z: -5.5 },
    ],
    arrows: [
      { x: -4.0, z: 5.5, rot: H_E },
      { x:  6.0, z: 5.5, rot: H_E },
    ],
  },

  // =========================================================================
  // TRUCK LEVEL 2: Curbside Freight — Parallel semi-trailer drop-off
  // =========================================================================
  {
    id: 2,
    mode: 'truck',
    isTruck: true,
    name: 'Curbside Freight',
    biome: 'rural',
    difficulty: 'Medium',
    parTime: 44,
    tip: 'Angle the trailer into the side pocket.',
    lot: { width: 60, height: 36 },
    start: { x: -12.0, z: -1.5, heading: H_E },
    target: { x: 1.0, z: -11.5, rot: H_E, width: 3.9, length: 16.5, parallel: true },
    bays: [
      { x: -17.5, z: -11.5, rot: H_E, width: 3.9, length: 16.5 },
      { x:   1.0, z: -11.5, rot: H_E, width: 3.9, length: 16.5, isTarget: true },
      { x:  19.5, z: -11.5, rot: H_E, width: 3.9, length: 16.5 },
    ],
    parkedCars: [
      { x: -19.0, z: -11.5, rot: H_E, type: 'trailer', color: CAR_PALETTE[0] },
      { x:  20.5, z: -11.5, rot: H_E, type: 'trailer', color: CAR_PALETTE[2] },
      // Across the wide distribution road
      { x: -16.0, z:  12.5, rot: H_N, type: 'van',     color: CAR_PALETTE[3] },
      { x:  -9.0, z:  12.5, rot: H_N, type: 'suv',     color: CAR_PALETTE[4] },
      { x:  -2.0, z:  12.5, rot: H_N, type: 'van',     color: CAR_PALETTE[1] },
      { x:   5.0, z:  12.5, rot: H_N, type: 'sedan',   color: CAR_PALETTE[5] },
      { x:  12.0, z:  12.5, rot: H_N, type: 'van',     color: CAR_PALETTE[7] },
      { x:  19.0, z:  12.5, rot: H_N, type: 'suv',     color: CAR_PALETTE[9] },
    ],
    islands: [
      { x: -24.0, z: 12.5, width: 5.5, length: 6.5, rot: 0, trees: 2 },
      { x:  25.0, z: 12.5, width: 5.5, length: 6.5, rot: 0, trees: 2 },
    ],
    pillars: [],
    lamps: [
      { x: -12.0, z: -19.1 },
      { x:   1.0, z: -19.1 },
      { x:  14.0, z: -19.1 },
    ],
    cones: [
      { x: -12.5, z: -8.6 },
      { x:  14.5, z: -8.6 },
    ],
    arrows: [
      { x: -4.0, z: -1.5, rot: H_E },
      { x:  8.0, z: -1.5, rot: H_E },
    ],
  },

  // =========================================================================
  // TRUCK LEVEL 3: Corner Depot — Wide L-turn around warehouse courtyard
  // =========================================================================
  {
    id: 3,
    mode: 'truck',
    isTruck: true,
    name: 'Corner Depot',
    biome: 'coastal',
    difficulty: 'Hard',
    parTime: 52,
    tip: 'Swing wide around island to back in.',
    lot: { width: 58, height: 50 },
    start: { x: -15.5, z: 7.5, heading: H_N },
    target: { x: 19.5, z: -8.5, rot: H_W, width: 3.9, length: 15.6 },
    bays: [
      { x: 19.5, z: -13.1, rot: H_W, width: 3.9, length: 15.6 },
      { x: 19.5, z:  -8.5, rot: H_W, width: 3.9, length: 15.6, isTarget: true },
      { x: 19.5, z:  -3.9, rot: H_W, width: 3.9, length: 15.6 },
    ],
    parkedCars: [
      { x: 21.8, z: -13.1, rot: H_W, type: 'trailer', color: CAR_PALETTE[4] },
      // Target at z = -8.5
      { x: 21.8, z:  -3.9, rot: H_W, type: 'trailer', color: CAR_PALETTE[0] },
      // North wall service fleet
      { x: -12.0, z: -21.2, rot: H_S, type: 'van',     color: CAR_PALETTE[7] },
      { x:  -7.5, z: -21.2, rot: H_S, type: 'suv',     color: CAR_PALETTE[2] },
      { x:  -3.0, z: -21.2, rot: H_S, type: 'van',     color: CAR_PALETTE[3] },
    ],
    islands: [
      // SE Depot Courtyard
      { x:  9.5, z:  12.5, width: 27.0, length: 18.0, rot: 0, trees: 4 },
      // NW Corner planter
      { x: -23.5, z: -19.5, width: 6.5, length: 6.5, rot: 0, trees: 2 },
    ],
    pillars: [
      { x: -4.2, z:  2.2, size: 1.2 },
    ],
    lamps: [
      { x:  -1.5, z:   5.5 },
      { x:  21.5, z:   5.5 },
      { x:  -1.5, z:  19.5 },
      { x: -30.0, z: -26.0 },
    ],
    cones: [
      { x: -5.4, z:  0.6 },
      { x: -2.8, z:  0.6 },
    ],
    arrows: [
      { x: -15.5, z: -3.0, rot: H_N },
      { x:  -4.0, z: -11.0, rot: H_E },
    ],
  },

  // =========================================================================
  // TRUCK LEVEL 4: Logistics Terminal — Multi-lane hub & tight reverse dock
  // =========================================================================
  {
    id: 4,
    mode: 'truck',
    isTruck: true,
    name: 'Logistics Terminal',
    biome: 'city',
    difficulty: 'Expert',
    parTime: 65,
    tip: 'Clear the pillars and back into Bay 2.',
    lot: { width: 62, height: 52 },
    start: { x: -12.0, z: -15.5, heading: H_E },
    target: { x: 21.0, z: 12.6, rot: H_W, width: 3.9, length: 15.6 },
    bays: [
      { x: 21.0, z:  8.0, rot: H_W, width: 3.9, length: 15.6 },
      { x: 21.0, z: 12.6, rot: H_W, width: 3.9, length: 15.6, isTarget: true },
      { x: 21.0, z: 17.2, rot: H_W, width: 3.9, length: 15.6 },
    ],
    parkedCars: [
      { x: 23.2, z:  8.0, rot: H_W, type: 'trailer', color: CAR_PALETTE[3] },
      // Target at z = 12.6
      { x: 23.2, z: 17.2, rot: H_W, type: 'trailer', color: CAR_PALETTE[9] },
      // Parked trailers on north side
      { x:  12.0, z: -21.5, rot: H_E, type: 'trailer', color: CAR_PALETTE[2] },
      { x: -16.0, z:  21.5, rot: H_E, type: 'trailer', color: CAR_PALETTE[1] },
      { x:  -4.0, z:  21.5, rot: H_E, type: 'van',     color: CAR_PALETTE[7] },
    ],
    islands: [
      // Central freight divider island (leaves wide turnaround east of x = 3)
      { x:  -8.0, z: -2.0, width: 22.0, length: 6.0, rot: 0, trees: 3 },
      // SE corner curb
      { x:  21.0, z: 22.2, width: 14.0, length: 3.2, rot: 0, trees: 2 },
    ],
    pillars: [
      { x:  6.2, z:  3.8, size: 1.2 },
      { x: -5.5, z: 12.5, size: 1.2 },
    ],
    lamps: [
      { x: -17.5, z: -2.0 },
      { x:   1.5, z: -2.0 },
      { x:  21.0, z: 22.2 },
    ],
    cones: [
      { x:  8.5, z: -4.2 },
      { x:  8.5, z:  0.8 },
      { x: 12.0, z:  6.8 },
    ],
    arrows: [
      { x:  -2.0, z: -15.5, rot: H_E },
      { x:  12.5, z:  -9.0, rot: H_S },
      { x:   4.0, z:  12.6, rot: H_E },
    ],
  },
];

// =========================================================================
// DOWNTOWN CITY FREE ROAM MAP (Open Multi-Block City Playground for Car & Truck)
// =========================================================================
export function createFreeRoamLevel(modeId = 'car') {
  const isTruck = modeId === 'truck';

  // 4 realistic interior city blocks framing a 20m-wide Main St (x=0),
  // 16m-wide Market Ave (z=0), and 16m-wide outer loop avenues!
  const cityBlocks = [
    {
      x: -19,
      z: -15,
      width: 18,
      length: 14,
      style: 'tower_cafe',
      buildings: [
        { ox: -3.6, oz: -1.4, w: 8.6, d: 8.4, h: 11.5, color: 0xe2e8f0, awning: 0xef4444 },
        { ox:  4.2, oz:  1.4, w: 6.4, d: 6.8, h:  5.4, color: 0xfde68a, awning: 0x0ea5e9 },
      ],
      trees: [
        { ox:  5.8, oz: -4.2 },
        { ox: -6.2, oz:  4.5 },
      ],
    },
    {
      x: 19,
      z: -15,
      width: 18,
      length: 14,
      style: 'civic_park',
      isPark: true,
      buildings: [
        { ox:  3.8, oz: -1.6, w: 7.4, d: 7.6, h: 7.2, color: 0xdbeafe, awning: 0x10b981 },
      ],
      trees: [
        { ox: -5.2, oz: -3.6 },
        { ox: -5.5, oz:  3.2 },
        { ox: -1.4, oz:  0.4 },
        { ox:  5.6, oz:  4.4 },
      ],
    },
    {
      x: -19,
      z: 15,
      width: 18,
      length: 14,
      style: 'midtown_shops',
      buildings: [
        { ox: -3.8, oz:  0.6, w: 7.6, d: 9.2, h: 6.8, color: 0xfed7aa, awning: 0xf59e0b },
        { ox:  3.8, oz: -1.0, w: 6.8, d: 7.4, h: 9.4, color: 0xcbd5e1, awning: 0x8b5cf6 },
      ],
      trees: [
        { ox:  5.8, oz:  4.6 },
        { ox: -5.6, oz: -4.8 },
      ],
    },
    {
      x: 19,
      z: 15,
      width: 18,
      length: 14,
      style: 'plaza_hub',
      buildings: [
        { ox: -2.4, oz:  0.0, w: 10.2, d: 9.6, h: 13.0, color: 0xf1f5f9, awning: 0x2563eb },
      ],
      trees: [
        { ox:  5.6, oz: -4.0 },
        { ox:  5.6, oz:  4.0 },
      ],
    },
  ];

  // Crosswalks at the central crossroads & avenue entrances
  const crosswalks = [
    { x:  0, z: -8.6, rot: 0, width: 13.0 },
    { x:  0, z:  8.6, rot: 0, width: 13.0 },
    { x: -10.6, z: 0, rot: Math.PI / 2, width: 11.0 },
    { x:  10.6, z: 0, rot: Math.PI / 2, width: 11.0 },
    { x:  0, z: -22.6, rot: 0, width: 13.0 },
    { x:  0, z:  22.6, rot: 0, width: 13.0 },
  ];

  const freeRoamBays = isTruck
    ? [
        { id: 'fr_t1', label: 'North Ave Freight Stop', x:  19.0, z: -24.8, rot: H_E, width: 3.4, length: 14.8, parallel: true },
        { id: 'fr_t2', label: 'West Freight Strip',     x: -31.0, z: -15.0, rot: H_S, width: 3.4, length: 14.8, parallel: true },
        { id: 'fr_t3', label: 'East Loading Dock',      x:  36.2, z:  15.0, rot: H_W, width: 3.5, length: 15.0, anyDirection: false },
        { id: 'fr_t4', label: 'South Blvd Rig Bay',     x: -19.0, z:  24.8, rot: H_W, width: 3.4, length: 14.8, parallel: true },
      ]
    : [
        { id: 'fr_c1', label: 'Main St Parallel',       x:  -8.4, z: -15.0, rot: H_S, width: 2.85, length: 6.2, parallel: true },
        { id: 'fr_c2', label: 'Market Ave Parallel',    x:  19.0, z:  -6.3, rot: H_E, width: 2.85, length: 6.2, parallel: true },
        { id: 'fr_c3', label: 'Civic Park Reverse Bay', x:  15.8, z: -25.1, rot: H_N, width: 2.95, length: 5.5, anyDirection: false },
        { id: 'fr_c4', label: 'Civic Park Pull-In',     x:  22.2, z: -25.1, rot: H_N, width: 2.95, length: 5.5, anyDirection: true },
        { id: 'fr_c5', label: 'Angled Cafe Bay',        x: -19.0, z:   5.3, rot: H_N + 0.52, width: 2.95, length: 5.5, anyDirection: true },
        { id: 'fr_c6', label: 'West Ave Parallel',      x: -29.8, z:  15.0, rot: H_N, width: 2.85, length: 6.2, parallel: true },
        { id: 'fr_c7', label: 'Midtown Reverse Bay',    x: -15.8, z:  25.1, rot: H_S, width: 2.95, length: 5.5, anyDirection: false },
        { id: 'fr_c8', label: 'East Plaza Bay',         x:  31.2, z:  15.0, rot: H_E, width: 2.95, length: 5.6, anyDirection: true },
      ];

  // Realistic street-parked NPC city cars flanking the open practice spots (leaving wide avenues clear!)
  const parkedCars = isTruck
    ? [
        { x: -19.0, z: -24.8, rot: H_E, type: 'van',   color: CAR_PALETTE[4] },
        { x: -12.6, z: -24.8, rot: H_E, type: 'sedan', color: CAR_PALETTE[0] },
        { x:  -8.4, z: -18.5, rot: H_S, type: 'sedan', color: CAR_PALETTE[5] },
        { x:  -8.4, z: -11.5, rot: H_S, type: 'suv',   color: CAR_PALETTE[2] },
        { x:   8.4, z:  12.0, rot: H_N, type: 'hatch', color: CAR_PALETTE[6] },
        { x:   8.4, z:  18.2, rot: H_N, type: 'sedan', color: CAR_PALETTE[3] },
        { x:  19.0, z:  24.8, rot: H_W, type: 'pickup', color: CAR_PALETTE[9] },
        { x:  25.4, z:  24.8, rot: H_W, type: 'sedan', color: CAR_PALETTE[1] },
      ]
    : [
        // Flanking Main St Parallel (NW block east curb)
        { x:  -8.4, z: -21.2, rot: H_S, type: 'sedan', color: CAR_PALETTE[0] },
        { x:  -8.4, z:  -8.8, rot: H_S, type: 'suv',   color: CAR_PALETTE[4] },
        // Flanking Market Ave Parallel (NE block south curb)
        { x:  12.7, z:  -6.3, rot: H_E, type: 'hatch', color: CAR_PALETTE[3] },
        { x:  25.3, z:  -6.3, rot: H_E, type: 'sedan', color: CAR_PALETTE[5] },
        // Flanking Civic Park Bays (NE block north curb)
        { x:  12.6, z: -25.1, rot: H_N, type: 'suv',   color: CAR_PALETTE[6] },
        { x:  19.0, z: -25.1, rot: H_S, type: 'sedan', color: CAR_PALETTE[2] },
        { x:  25.4, z: -25.1, rot: H_N, type: 'van',   color: CAR_PALETTE[7] },
        // Flanking Angled Cafe Bay (SW block north curb)
        { x: -23.0, z:   5.3, rot: H_N + 0.52, type: 'hatch', color: CAR_PALETTE[1] },
        { x: -15.0, z:   5.3, rot: H_N + 0.52, type: 'sedan', color: CAR_PALETTE[4] },
        // Flanking West Ave Parallel (SW block west curb)
        { x: -29.8, z:   8.8, rot: H_N, type: 'sedan', color: CAR_PALETTE[9] },
        { x: -29.8, z:  21.2, rot: H_N, type: 'suv',   color: CAR_PALETTE[0] },
        // Flanking Midtown Reverse Bay (SW block south curb)
        { x: -19.0, z:  25.1, rot: H_S, type: 'sedan', color: CAR_PALETTE[10] },
        { x: -12.6, z:  25.1, rot: H_S, type: 'hatch', color: CAR_PALETTE[5] },
        // Flanking East Plaza Bay (SE block east curb)
        { x:  31.2, z:  11.8, rot: H_E, type: 'sedan', color: CAR_PALETTE[3] },
        { x:  31.2, z:  18.2, rot: H_E, type: 'van',   color: CAR_PALETTE[8] },
        // Extra downtown ambience cars along outer curbs
        { x: -19.0, z: -24.8, rot: H_E, type: 'pickup', color: CAR_PALETTE[2] },
        { x:  19.0, z:  24.8, rot: H_W, type: 'sedan',  color: CAR_PALETTE[6] },
      ];

  const bays = [
    ...freeRoamBays.map((b) => ({ ...b, isTarget: true })),
    ...parkedCars.map((pc) => ({
      x: pc.x,
      z: pc.z,
      rot: pc.rot,
      width: pc.type === 'van' ? 2.85 : 2.75,
      length: 5.6,
    })),
  ];

  // Streetlamps neatly seated on the corners of the 4 interior city blocks (never in road lanes!)
  const lamps = [
    { x: -10.8, z:  -8.8 },
    { x: -27.2, z: -21.2 },
    { x:  10.8, z:  -8.8 },
    { x:  27.2, z: -21.2 },
    { x: -10.8, z:   8.8 },
    { x: -27.2, z:  21.2 },
    { x:  10.8, z:   8.8 },
    { x:  27.2, z:  21.2 },
  ];

  return {
    id: isTruck ? 'free_roam_truck' : 'free_roam_car',
    mode: isTruck ? 'truck' : 'car',
    isTruck,
    isFreeRoam: true,
    name: 'Downtown City',
    biome: 'city',
    difficulty: 'Open',
    parTime: 0,
    tip: isTruck
      ? 'Cruise downtown freely and practice backing into any glowing freight bay.'
      : 'Cruise downtown freely and practice parallel, angled, or reverse parking in any glowing spot.',
    lot: { width: 88, height: 76 },
    start: isTruck
      ? { x: -3.2, z: 3.5, heading: H_N }
      : { x: -2.8, z: 2.0, heading: H_N },
    target: freeRoamBays[0],
    freeRoamBays,
    cityBlocks,
    crosswalks,
    bays,
    parkedCars,
    islands: [],
    pillars: [],
    lamps,
    cones: [
      { x:  8.6, z: -25.2 },
      { x: -8.6, z:  25.2 },
    ],
    arrows: [
      { x:  -3.0, z: -15.0, rot: H_N },
      { x:   3.0, z:  15.0, rot: H_S },
      { x:  18.0, z:   3.0, rot: H_E },
      { x: -18.0, z:  -3.0, rot: H_W },
    ],
  };
}

export const MODES = {
  car: {
    id: 'car',
    title: 'Car Mode',
    subtitle: 'Compact Coupe · 6 Parking Lots',
    badge: '6 LOTS',
    levels: CAR_LEVELS,
  },
  truck: {
    id: 'truck',
    title: 'Truck & Trailer',
    subtitle: 'Articulated Semi-Rig · 4 Freight Yards',
    badge: '4 DOCKS',
    levels: TRUCK_LEVELS,
  },
};

// Backwards-compatible alias
export const LEVELS = CAR_LEVELS;

/**
 * Precompute static OBB colliders for a level so physics stays super fast.
 */
export function buildLevelColliders(level) {
  const colliders = [];

  for (const pc of level.parkedCars) {
    const spec = VEHICLE_SIZES[pc.type] || VEHICLE_SIZES.sedan;
    colliders.push({
      kind: pc.type === 'trailer' ? 'trailer' : 'car',
      x: pc.x,
      z: pc.z,
      corners: getOBBCorners(pc.x, pc.z, pc.rot, spec.width, spec.length),
      radius: Math.hypot(spec.width, spec.length) * 0.5,
    });
  }

  for (const blk of level.cityBlocks || []) {
    colliders.push({
      kind: 'island',
      x: blk.x,
      z: blk.z,
      corners: getOBBCorners(blk.x, blk.z, blk.rot || 0, blk.width, blk.length),
      radius: Math.hypot(blk.width, blk.length) * 0.5,
    });
  }

  for (const isl of level.islands) {
    colliders.push({
      kind: 'island',
      x: isl.x,
      z: isl.z,
      corners: getOBBCorners(isl.x, isl.z, isl.rot || 0, isl.width, isl.length),
      radius: Math.hypot(isl.width, isl.length) * 0.5,
    });
  }

  for (const pil of level.pillars) {
    const s = pil.size || 0.9;
    colliders.push({
      kind: 'pillar',
      x: pil.x,
      z: pil.z,
      corners: getOBBCorners(pil.x, pil.z, 0, s, s),
      radius: s * 0.75,
    });
  }

  for (const lp of level.lamps || []) {
    const s = 0.56;
    colliders.push({
      kind: 'lamp',
      x: lp.x,
      z: lp.z,
      corners: getOBBCorners(lp.x, lp.z, 0, s, s),
      radius: 0.42,
    });
  }

  return colliders;
}
