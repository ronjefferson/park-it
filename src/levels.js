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
// DOWNTOWN CITY FREE ROAM MAP (Logical Real-World Urban District)
// Unified 54m x 42m city grid (120m x 96m drivable district):
//   - Main St (x=0, 14m) & Market St (z=0, 12m) central crossroads
//   - West/East St (x=±54, 12m) & North/South Ave (z=±42, 12m) perimeter avenues
//   - 4 large, logical 41m x 30m city blocks:
//       NW: Old Town Shops & Corner Café (curbside parallel parking)
//       NE: Central Civic Park & Glass Library (continuous sidewalk park)
//       SW: Midtown Shops wrapping an enclosed Municipal Parking Lot (mid-block driveways)
//       SE: Commerce Plaza Tower & enclosed Rear Freight Service Yard (East St truck gate)
//   - Strict Right-Hand Traffic (RHT) across every lane, stop bar, arrow, and parked car!
// =========================================================================
export function createFreeRoamLevel(modeId = 'car') {
  const isTruck = modeId === 'truck';

  const cityGrid = {
    mainW: 14,
    streetW: 12,
    pitchX: 54,
    pitchZ: 42,
    innerBlockW: 41,
    outerBlockW: 42,
    blockD: 30,
  };

  const cityBlocks = [
    // --- NW BLOCK: Old Town Retail & Corner Café (x: -48..-7, z: -36..-6, 41m x 30m) ---
    {
      id: 'nw_oldtown',
      x: -27.5,
      z: -21,
      width: 41,
      length: 30,
      style: 'oldtown_cafe',
      buildings: [
        { ox: -12.6, oz: -6.4, w: 11.4, d: 11.6, h: 13.0, color: 0xe8d5c4, awning: 0xdc2626, setback: true, waterTower: true },
        { ox:  -0.4, oz: -7.0, w: 10.8, d: 10.4, h:  9.8, color: 0xf3e8d2, awning: 0x059669 },
        { ox:  11.8, oz: -6.6, w: 11.6, d: 11.2, h: 11.4, color: 0xe2e8f0, awning: 0x2563eb, setback: true },
        { ox: -12.8, oz:  6.8, w: 11.0, d: 10.4, h:  7.8, color: 0xfed7aa, awning: 0xd97706 },
        { ox:  -1.0, oz:  7.2, w: 10.2, d:  9.6, h:  6.4, color: 0xdbeafe, awning: 0x7c3aed },
        { ox:   8.8, oz:  6.8, w:  7.6, d:  8.4, h:  5.4, color: 0xfde68a, awning: 0x0ea5e9 },
      ],
      cafePatio: { ox: 15.8, oz: 8.6, w: 4.8, d: 6.2 },
      trees: [
        { ox: -18.8, oz: -13.2 },
        { ox:  -6.4, oz: -13.2 },
        { ox:   6.0, oz: -13.2 },
        { ox:  18.6, oz: -13.2 },
        { ox: -18.8, oz:  13.2 },
        { ox:  -6.4, oz:  13.2 },
        { ox:   4.6, oz:  13.2 },
        { ox:  18.6, oz:   0.2 },
      ],
      hydrants: [
        { ox:  19.2, oz: -4.2 },
        { ox: -19.2, oz:  0.8 },
      ],
      busStop: { ox: -19.0, oz: -4.6, rot: -Math.PI / 2 },
    },

    // --- NE BLOCK: Central Civic Park & Glass Library (x: +7..+48, z: -36..-6, 41m x 30m) ---
    {
      id: 'ne_civic_park',
      x: 27.5,
      z: -21,
      width: 41,
      length: 30,
      style: 'civic_park',
      isPark: true,
      parkRect: { ox: -6.0, oz: 0.0, w: 23.6, d: 24.4, hasFountain: true },
      buildings: [
        { ox: 12.6, oz: 0.0, w: 10.8, d: 21.6, h: 9.4, color: 0xdbeafe, awning: 0x10b981, modern: true, setback: true },
      ],
      trees: [
        { ox: -15.2, oz: -9.8 },
        { ox: -15.2, oz:  9.8 },
        { ox: -10.8, oz: -6.8 },
        { ox: -10.8, oz:  6.8 },
        { ox:  -1.2, oz: -6.8 },
        { ox:  -1.2, oz:  6.8 },
        { ox:   3.4, oz: -9.8 },
        { ox:   3.4, oz:  9.8 },
        { ox:  18.8, oz: -12.8 },
        { ox:  18.8, oz:  12.8 },
      ],
      benches: [
        { ox:  -6.0, oz: -4.8, rot: 0 },
        { ox:  -6.0, oz:  4.8, rot: Math.PI },
        { ox: -10.8, oz:  0.0, rot: Math.PI / 2 },
        { ox:  -1.2, oz:  0.0, rot: -Math.PI / 2 },
      ],
      hydrants: [
        { ox: -19.0, oz:  12.6 },
        { ox:   6.4, oz: -13.6 },
      ],
    },

    // --- SW BLOCK: Midtown Shops enclosing a real Municipal Surface Parking Lot ---
    // (Outer footprint x: -48..-7, z: +6..+36; mid-block driveways off Market St & Main St!)
    // West retail row (x: -48..-36, z: +6..+36)
    {
      id: 'sw_west_shops',
      x: -42,
      z: 21,
      width: 12,
      length: 30,
      style: 'midtown_shops',
      buildings: [
        { ox: -0.2, oz: -6.6, w: 7.8, d: 11.8, h: 8.6, color: 0xfed7aa, awning: 0xea580c, setback: true },
        { ox: -0.2, oz:  7.0, w: 7.8, d: 11.4, h: 6.6, color: 0xd4dce6, awning: 0x7c3aed },
      ],
      trees: [
        { ox: -4.5, oz: -13.2 },
        { ox: -4.5, oz:   0.4 },
        { ox: -4.5, oz:  13.2 },
      ],
      hydrants: [
        { ox: -4.8, oz: -5.4 },
      ],
    },
    // South boutique row (x: -36..-7, z: +25.5..+36) — low-rise for clear camera sightlines
    {
      id: 'sw_south_shops',
      x: -21.5,
      z: 30.75,
      width: 29,
      length: 10.5,
      style: 'midtown_shops',
      buildings: [
        { ox: -8.6, oz: 0.4, w: 8.2, d: 6.4, h: 5.6, color: 0xf8f3e6, awning: 0xf59e0b },
        { ox:  0.2, oz: 0.4, w: 7.8, d: 6.4, h: 6.4, color: 0xdbeafe, awning: 0x0284c7 },
        { ox:  8.8, oz: 0.4, w: 7.8, d: 6.4, h: 5.8, color: 0xe8d5c4, awning: 0x059669 },
      ],
      trees: [
        { ox: -13.0, oz: 3.8 },
        { ox:  13.0, oz: 3.8 },
      ],
      busStop: { ox: 0.0, oz: 4.1, rot: 0 },
    },
    // Market St north sidewalk border west of lot driveway (x: -36..-26.5, z: +6..+9)
    {
      id: 'sw_north_w',
      x: -31.25,
      z: 7.5,
      width: 9.5,
      length: 3.0,
      style: 'sidewalk_border',
      isPlanterStrip: true,
      trees: [
        { ox: -2.6, oz: 0.0 },
        { ox:  2.4, oz: 0.0 },
      ],
    },
    // Market St north sidewalk border east of lot driveway + corner plaza (x: -18.5..-7, z: +6..+9)
    {
      id: 'sw_north_e',
      x: -12.75,
      z: 7.5,
      width: 11.5,
      length: 3.0,
      style: 'sidewalk_border',
      isPlanterStrip: true,
      trees: [
        { ox: -3.2, oz: 0.0 },
        { ox:  2.0, oz: 0.0 },
      ],
    },
    // Main St east sidewalk border north of lot driveway + parking pay kiosk (x: -10..-7, z: +9..+13.5)
    {
      id: 'sw_east_n',
      x: -8.5,
      z: 11.25,
      width: 3.0,
      length: 4.5,
      style: 'sidewalk_border',
      parkingBooth: { ox: -0.2, oz: 0.6 },
    },
    // Main St east sidewalk border south of lot driveway (x: -10..-7, z: +21.5..+25.5)
    {
      id: 'sw_east_s',
      x: -8.5,
      z: 23.5,
      width: 3.0,
      length: 4.0,
      style: 'sidewalk_border',
      trees: [{ ox: 0.0, oz: 0.0 }],
    },

    // --- SE BLOCK: Commerce Plaza Tower & Enclosed Rear Commercial Service Yard ---
    // (Outer footprint x: +7..+48, z: +6..+36; 12m commercial service gate off East St!)
    // West commercial tower & plaza half (x: +7..+26, z: +6..+36)
    {
      id: 'se_commerce_tower',
      x: 16.5,
      z: 21,
      width: 19,
      length: 30,
      style: 'plaza_hub',
      buildings: [
        { ox:  1.4, oz: -4.2, w: 11.8, d: 13.4, h: 12.6, color: 0xf1f5f9, awning: 0x2563eb, modern: true, setback: true },
        { ox: -0.8, oz:  8.4, w: 12.6, d:  8.6, h:  6.4, color: 0xe2e8f0, awning: 0x0f766e, modern: true },
      ],
      loadingDock: { ox: 9.1, oz: 0.0, length: 18.0, doors: 3 },
      trees: [
        { ox: -7.6, oz: -13.0 },
        { ox: -7.6, oz:  -5.6 },
        { ox: -7.6, oz:   2.6 },
        { ox: -7.6, oz:  13.0 },
      ],
      benches: [
        { ox: -5.4, oz: -10.2, rot: Math.PI / 2 },
        { ox: -5.4, oz:  -1.4, rot: Math.PI / 2 },
      ],
      hydrants: [
        { ox: -8.2, oz: 7.4 },
      ],
    },
    // Market St continuous sidewalk wall framing north edge of service yard (x: +26..+48, z: +6..+9.5)
    {
      id: 'se_yard_north',
      x: 37,
      z: 7.75,
      width: 22,
      length: 3.5,
      style: 'sidewalk_border',
      isPlanterStrip: true,
      trees: [
        { ox: -7.0, oz: 0.0 },
        { ox:  0.0, oz: 0.0 },
        { ox:  7.0, oz: 0.0 },
      ],
    },
    // South Ave continuous sidewalk wall framing south edge of service yard (x: +26..+48, z: +32.5..+36)
    {
      id: 'se_yard_south',
      x: 37,
      z: 34.25,
      width: 22,
      length: 3.5,
      style: 'sidewalk_border',
      isPlanterStrip: true,
      trees: [
        { ox: -7.0, oz: 0.0 },
        { ox:  0.0, oz: 0.0 },
        { ox:  7.0, oz: 0.0 },
      ],
    },
    // East St north service-gate pier + small gatehouse (x: +45..+48, z: +9.5..+15)
    {
      id: 'se_gate_north',
      x: 46.5,
      z: 12.25,
      width: 3.0,
      length: 5.5,
      style: 'sidewalk_border',
      parkingBooth: { ox: 0.0, oz: 1.0 },
    },
    // East St south service-gate pier (x: +45..+48, z: +27..+32.5)
    {
      id: 'se_gate_south',
      x: 46.5,
      z: 29.75,
      width: 3.0,
      length: 5.5,
      style: 'sidewalk_border',
      trees: [{ ox: 0.0, oz: -0.6 }],
    },
  ];

  // Crosswalks + right-hand traffic stop bars at every downtown intersection (full curb-to-curb spans!)
  const crosswalks = [
    // Central Main St & Market St 4-way signalized intersection
    { x:   0.0, z:  -7.4, rot: 0, width: 13.6, stopBarOffset: -1.9 },
    { x:   0.0, z:   7.4, rot: 0, width: 13.6, stopBarOffset:  1.9 },
    { x:  -8.4, z:   0.0, rot: Math.PI / 2, width: 11.6, stopBarOffset: -1.9 },
    { x:   8.4, z:   0.0, rot: Math.PI / 2, width: 11.6, stopBarOffset:  1.9 },
    // Main St meets North Ave & South Ave
    { x:   0.0, z: -34.6, rot: 0, width: 13.6, stopBarOffset:  1.9 },
    { x:   0.0, z:  34.6, rot: 0, width: 13.6, stopBarOffset: -1.9 },
    { x:  -8.4, z: -42.0, rot: Math.PI / 2, width: 11.6, stopBarOffset: -1.9 },
    { x:   8.4, z: -42.0, rot: Math.PI / 2, width: 11.6, stopBarOffset:  1.9 },
    { x:  -8.4, z:  42.0, rot: Math.PI / 2, width: 11.6, stopBarOffset: -1.9 },
    { x:   8.4, z:  42.0, rot: Math.PI / 2, width: 11.6, stopBarOffset:  1.9 },
    // Market St meets West St & East St
    { x: -46.6, z:   0.0, rot: Math.PI / 2, width: 11.6, stopBarOffset:  1.9 },
    { x:  46.6, z:   0.0, rot: Math.PI / 2, width: 11.6, stopBarOffset: -1.9 },
    { x: -54.0, z:  -7.4, rot: 0, width: 11.6, stopBarOffset: -1.9 },
    { x: -54.0, z:   7.4, rot: 0, width: 11.6, stopBarOffset:  1.9 },
    { x:  54.0, z:  -7.4, rot: 0, width: 11.6, stopBarOffset: -1.9 },
    { x:  54.0, z:   7.4, rot: 0, width: 11.6, stopBarOffset:  1.9 },
    // Corner intersections (NW, NE, SW, SE)
    { x: -54.0, z: -34.6, rot: 0, width: 11.6, stopBarOffset:  1.9 },
    { x:  54.0, z: -34.6, rot: 0, width: 11.6, stopBarOffset:  1.9 },
    { x: -54.0, z:  34.6, rot: 0, width: 11.6, stopBarOffset: -1.9 },
    { x:  54.0, z:  34.6, rot: 0, width: 11.6, stopBarOffset: -1.9 },
    { x: -46.6, z: -42.0, rot: Math.PI / 2, width: 11.6, stopBarOffset:  1.9 },
    { x:  46.6, z: -42.0, rot: Math.PI / 2, width: 11.6, stopBarOffset: -1.9 },
    { x: -46.6, z:  42.0, rot: Math.PI / 2, width: 11.6, stopBarOffset:  1.9 },
    { x:  46.6, z:  42.0, rot: Math.PI / 2, width: 11.6, stopBarOffset: -1.9 },
  ];

  // Traffic signal poles seated cleanly on the 4 corners of Main St & Market St
  const trafficLights = [
    { x: -8.0, z: -7.0, rot: 0 },
    { x:  8.0, z: -7.0, rot: -Math.PI / 2 },
    { x:  8.0, z:  7.0, rot: Math.PI },
    { x: -8.0, z:  7.0, rot: Math.PI / 2 },
  ];

  // All bays strictly follow right-hand traffic on streets and real stall orientations in lots/yards!
  const freeRoamBays = isTruck
    ? [
        { id: 'fr_t1', label: 'North Ave Freight Stop',   x:  27.5, z: -37.8, rot: H_E, width: 3.4, length: 15.0, parallel: true },
        { id: 'fr_t2', label: 'West St Freight Zone',     x: -49.8, z: -21.0, rot: H_N, width: 3.4, length: 15.0, parallel: true },
        { id: 'fr_t3', label: 'Commerce Loading Dock',    x:  34.0, z:  20.0, rot: H_E, width: 3.5, length: 15.0, anyDirection: false },
        { id: 'fr_t4', label: 'South Ave Delivery Stop',  x: -27.5, z:  37.8, rot: H_W, width: 3.4, length: 15.0, parallel: true },
      ]
    : [
        { id: 'fr_c1', label: 'Main St Parallel',         x:  -5.5, z: -21.0, rot: H_S, width: 2.85, length: 6.2, parallel: true },
        { id: 'fr_c2', label: 'Civic Park Parallel',      x:   5.5, z: -21.0, rot: H_N, width: 2.85, length: 6.2, parallel: true },
        { id: 'fr_c3', label: 'Market St Parallel',       x:  27.0, z:  -4.6, rot: H_W, width: 2.85, length: 6.2, parallel: true },
        { id: 'fr_c4', label: 'North Ave Parallel',       x: -27.0, z: -37.6, rot: H_E, width: 2.85, length: 6.2, parallel: true },
        { id: 'fr_c5', label: 'Midtown Lot Reverse',      x: -27.2, z:  22.4, rot: H_N, width: 2.95, length: 5.5, anyDirection: false },
        { id: 'fr_c6', label: 'Midtown Lot Pull-In',      x: -17.3, z:  22.4, rot: H_N, width: 2.95, length: 5.5, anyDirection: true },
        { id: 'fr_c7', label: 'Midtown Side Bay',         x: -32.9, z:  16.2, rot: H_E, width: 2.95, length: 5.5, anyDirection: false },
        { id: 'fr_c8', label: 'Commerce Service Bay',     x:  29.4, z:  20.0, rot: H_E, width: 2.95, length: 5.6, anyDirection: false },
      ];

  // Every street-parked NPC car strictly obeys right-hand traffic!
  //   West curb = H_S | East curb = H_N | North curb = H_W | South curb = H_E
  const parkedCars = isTruck
    ? [
        // Docked semi-trailer & delivery van inside the Commerce Rear Service Yard
        { x:  31.0, z:  13.6, rot: H_E, type: 'trailer', color: CAR_PALETTE[0] },
        { x:  29.4, z:  27.4, rot: H_E, type: 'van',     color: CAR_PALETTE[4] },
        // Old Town Main St southbound curb cars
        { x:  -5.5, z: -27.6, rot: H_S, type: 'sedan',   color: CAR_PALETTE[5], parallel: true },
        { x:  -5.5, z: -16.0, rot: H_S, type: 'suv',     color: CAR_PALETTE[2], parallel: true },
        // Civic Park Main St northbound curb car
        { x:   5.5, z: -22.0, rot: H_N, type: 'hatch',   color: CAR_PALETTE[6], parallel: true },
        // Midtown Municipal Parking Lot commuter cars (off the street!)
        { x: -30.5, z:  22.4, rot: H_N, type: 'sedan',   color: CAR_PALETTE[1] },
        { x: -23.9, z:  22.4, rot: H_N, type: 'suv',     color: CAR_PALETTE[3] },
        { x: -17.3, z:  22.4, rot: H_N, type: 'hatch',   color: CAR_PALETTE[7] },
        // Outer avenue right-hand curb ambience
        { x: -27.5, z: -46.5, rot: H_W, type: 'pickup',  color: CAR_PALETTE[9], parallel: true },
        { x:  27.5, z:  46.5, rot: H_E, type: 'sedan',   color: CAR_PALETTE[8], parallel: true },
        { x:  58.5, z: -21.0, rot: H_N, type: 'suv',     color: CAR_PALETTE[3], parallel: true },
      ]
    : [
        // Flanking Main St Parallel (NW block East curb -> West side of Main St -> Southbound H_S)
        { x:  -5.5, z: -27.6, rot: H_S, type: 'sedan',   color: CAR_PALETTE[0], parallel: true },
        { x:  -5.5, z: -14.4, rot: H_S, type: 'suv',     color: CAR_PALETTE[4], parallel: true },
        // Flanking Civic Park Parallel (NE block West curb -> East side of Main St -> Northbound H_N)
        { x:   5.5, z: -27.6, rot: H_N, type: 'hatch',   color: CAR_PALETTE[6], parallel: true },
        { x:   5.5, z: -14.4, rot: H_N, type: 'sedan',   color: CAR_PALETTE[2], parallel: true },
        // Flanking Market St Parallel (NE block South curb -> North side of Market St -> Westbound H_W)
        { x:  20.4, z:  -4.6, rot: H_W, type: 'sedan',   color: CAR_PALETTE[5], parallel: true },
        { x:  33.6, z:  -4.6, rot: H_W, type: 'hatch',   color: CAR_PALETTE[3], parallel: true },
        // Flanking North Ave Parallel (NW block North curb -> South side of North Ave -> Eastbound H_E)
        { x: -33.6, z: -37.6, rot: H_E, type: 'pickup',  color: CAR_PALETTE[9], parallel: true },
        { x: -20.4, z: -37.6, rot: H_E, type: 'sedan',   color: CAR_PALETTE[1], parallel: true },
        // Midtown Municipal Parking Lot — South row (all nose-out / back-in against South shop curb)
        { x: -30.5, z:  22.4, rot: H_N, type: 'suv',     color: CAR_PALETTE[6] },
        { x: -23.9, z:  22.4, rot: H_N, type: 'sedan',   color: CAR_PALETTE[2] },
        { x: -20.6, z:  22.4, rot: H_N, type: 'van',     color: CAR_PALETTE[7] },
        { x: -14.0, z:  22.4, rot: H_N, type: 'hatch',   color: CAR_PALETTE[1] },
        // Midtown Municipal Parking Lot — West row (flanking Midtown Side Bay)
        { x: -32.9, z:  12.4, rot: H_E, type: 'sedan',   color: CAR_PALETTE[4] },
        // Commerce Rear Service Yard (flanking Commerce Service Bay)
        { x:  29.4, z:  15.0, rot: H_E, type: 'van',     color: CAR_PALETTE[8] },
        { x:  29.4, z:  25.0, rot: H_E, type: 'sedan',   color: CAR_PALETTE[3] },
        // Authentic neighborhood street-parked cars on outer & side curbs (strict Right-Hand Traffic!)
        { x:  24.0, z: -46.5, rot: H_W, type: 'sedan',   color: CAR_PALETTE[0], parallel: true },
        { x:  30.6, z: -46.5, rot: H_W, type: 'hatch',   color: CAR_PALETTE[5], parallel: true },
        { x: -27.5, z: -46.5, rot: H_W, type: 'suv',     color: CAR_PALETTE[3], parallel: true },
        { x: -27.5, z:  46.5, rot: H_E, type: 'sedan',   color: CAR_PALETTE[7], parallel: true },
        { x:  27.5, z:  46.5, rot: H_E, type: 'van',     color: CAR_PALETTE[10], parallel: true },
        { x: -58.5, z: -21.0, rot: H_S, type: 'sedan',   color: CAR_PALETTE[4], parallel: true },
        { x: -58.5, z:  21.0, rot: H_S, type: 'suv',     color: CAR_PALETTE[9], parallel: true },
        { x:  58.5, z: -21.0, rot: H_N, type: 'sedan',   color: CAR_PALETTE[1], parallel: true },
      ];

  const bays = [
    ...freeRoamBays.map((b) => ({ ...b, isTarget: true })),
    ...parkedCars
      .filter((pc) => pc.type !== 'trailer')
      .map((pc) => ({
        x: pc.x,
        z: pc.z,
        rot: pc.rot,
        parallel: Boolean(pc.parallel),
        width: pc.type === 'van' ? 2.85 : 2.75,
        length: pc.parallel ? 6.0 : 5.5,
      })),
  ];

  // Streetlamps neatly seated along the sidewalk edges of all 4 downtown blocks
  const lamps = [
    { x:  -8.0, z: -21.0 },
    { x: -46.8, z: -34.8 },
    { x: -46.8, z:  -7.2 },
    { x:   8.0, z: -21.0 },
    { x:  27.5, z: -34.8 },
    { x:  46.8, z: -34.8 },
    { x:  46.8, z:  -7.2 },
    { x: -46.8, z:   7.2 },
    { x: -46.8, z:  34.8 },
    { x:  -8.0, z:  34.8 },
    { x:   8.0, z:  34.8 },
    { x:  46.8, z:   7.2 },
    { x:  46.8, z:  34.8 },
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
      ? 'Cruise downtown and back into curbside freight zones or the Commerce rear loading dock.'
      : 'Cruise downtown and park along Main St, inside the Midtown lot, or at Commerce Plaza.',
    lot: { width: 120, height: 96 },
    cityGrid,
    start: isTruck
      ? { x: 2.5, z: 18.0, heading: H_N }
      : { x: 2.3, z: 16.0, heading: H_N },
    target: freeRoamBays[0],
    freeRoamBays,
    cityBlocks,
    crosswalks,
    trafficLights,
    bays,
    parkedCars,
    islands: [],
    pillars: [],
    lamps,
    cones: [
      { x: 27.0, z: 10.6 },
      { x: 27.0, z: 31.4 },
    ],
    // Strict right-hand traffic directional arrows on every main street segment
    arrows: [
      { x:   2.6, z: -21.0, rot: H_N },
      { x:  -2.6, z:  21.0, rot: H_S },
      { x:  27.5, z:   2.6, rot: H_E },
      { x: -27.5, z:  -2.6, rot: H_W },
      { x:  27.5, z: -44.6, rot: H_W },
      { x: -27.5, z:  44.6, rot: H_E },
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
