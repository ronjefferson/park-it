const ECONOMY_KEY = 'parkit_economy_v1';

export const CAR_SKINS = [
  {
    id: 'coral_coupe',
    name: 'Coral Coupe',
    desc: 'Red coupe with hood stripe',
    price: 0,
    swatch: ['#e63946', '#ffffff'],
    style: 'coupe',
    bodyColor: 0xe63946,
    accentColor: 0xffffff,
    roughness: 0.24,
    metalness: 0.35,
  },
  {
    id: 'midnight_gt',
    name: 'Midnight GT',
    desc: 'Low GT with rear wing',
    price: 180,
    swatch: ['#1e3a8a', '#38bdf8'],
    style: 'sport',
    bodyColor: 0x1e3a8a,
    accentColor: 0x38bdf8,
    roughness: 0.16,
    metalness: 0.6,
  },
  {
    id: 'metro_taxi',
    name: 'Metro Taxi',
    desc: 'Yellow cab with roof sign',
    price: 240,
    swatch: ['#facc15', '#111827'],
    style: 'taxi',
    bodyColor: 0xfacc15,
    accentColor: 0x111827,
    roughness: 0.28,
    metalness: 0.22,
  },
  {
    id: 'trail_suv',
    name: 'Trail 4x4',
    desc: 'Lifted 4x4 with roof rack',
    price: 300,
    swatch: ['#166534', '#d6d3d1'],
    style: 'offroad',
    bodyColor: 0x166534,
    accentColor: 0x27272a,
    roughness: 0.42,
    metalness: 0.18,
  },
  {
    id: 'interceptor',
    name: 'Police Interceptor',
    desc: 'Cruiser with ram-bar & lights',
    price: 420,
    swatch: ['#111827', '#ef4444'],
    style: 'police',
    bodyColor: 0x111827,
    accentColor: 0xf8fafc,
    roughness: 0.2,
    metalness: 0.4,
  },
  {
    id: 'baja_pickup',
    name: '24K Baja Pickup',
    desc: 'Gold pickup with open bed',
    price: 550,
    swatch: ['#eab308', '#18181b'],
    style: 'pickup',
    bodyColor: 0xf5c542,
    accentColor: 0x18181b,
    roughness: 0.16,
    metalness: 0.78,
  },
];

export const TRUCK_SKINS = [
  {
    id: 'crimson_hauler',
    name: 'Crimson Hauler',
    desc: 'Red sleeper with twin stacks',
    price: 0,
    swatch: ['#e63946', '#e2e8f0'],
    model: 'classic',
    bodyColor: 0xe63946,
    accentColor: 0xffffff,
    chromeColor: 0xe2e8f0,
    roughness: 0.28,
    metalness: 0.3,
  },
  {
    id: 'peterbilt_389',
    name: 'Peterbilt 389',
    desc: 'Long-nose chrome classic',
    price: 220,
    swatch: ['#1d4ed8', '#e2e8f0'],
    model: 'peterbilt',
    bodyColor: 0x1d4ed8,
    accentColor: 0xf8fafc,
    chromeColor: 0xf1f5f9,
    roughness: 0.2,
    metalness: 0.45,
  },
  {
    id: 'euro_cabover',
    name: 'Euro Cabover',
    desc: 'Flat-nose cab with light rack',
    price: 280,
    swatch: ['#f1f5f9', '#0ea5e9'],
    model: 'cabover',
    bodyColor: 0xf1f5f9,
    accentColor: 0x0ea5e9,
    chromeColor: 0xdbeafe,
    roughness: 0.24,
    metalness: 0.28,
  },
  {
    id: 'aero_ev_semi',
    name: 'Aero EV Semi',
    desc: 'Sloped EV semi with LED bar',
    price: 380,
    swatch: ['#1e293b', '#38bdf8'],
    model: 'aero',
    bodyColor: 0x1e293b,
    accentColor: 0x38bdf8,
    chromeColor: 0x64748b,
    roughness: 0.18,
    metalness: 0.65,
  },
  {
    id: 'heavy_wrecker',
    name: 'Heavy Timber Rig',
    desc: 'Heavy rig with steel bullbar',
    price: 520,
    swatch: ['#047857', '#fbbf24'],
    model: 'heavy',
    bodyColor: 0x047857,
    accentColor: 0xfbbf24,
    chromeColor: 0xfde68a,
    roughness: 0.22,
    metalness: 0.55,
  },
];

export const TRAILER_SKINS = [
  {
    id: 'parkit_classic',
    name: 'Dry Van Box',
    desc: 'White box freight trailer',
    price: 0,
    swatch: ['#f1f5f9', '#e63946'],
    model: 'box',
    boxColor: 0xf1f5f9,
    stripeColor: 0xe63946,
    trimColor: 0x334155,
    roughness: 0.36,
    metalness: 0.14,
  },
  {
    id: 'chrome_tanker',
    name: 'Fuel / Water Tanker',
    desc: 'Chrome cylindrical tanker',
    price: 180,
    swatch: ['#e2e8f0', '#0ea5e9'],
    model: 'tanker',
    boxColor: 0xe2e8f0,
    stripeColor: 0x0ea5e9,
    trimColor: 0x475569,
    roughness: 0.14,
    metalness: 0.86,
  },
  {
    id: 'lumber_flatbed',
    name: 'Cargo Flatbed',
    desc: 'Open deck with wood crates',
    price: 240,
    swatch: ['#b45309', '#f97316'],
    model: 'flatbed',
    boxColor: 0xc28a4b,
    stripeColor: 0xf97316,
    trimColor: 0x1e293b,
    roughness: 0.72,
    metalness: 0.12,
  },
  {
    id: 'auto_carrier',
    name: 'Car Carrier',
    desc: 'Double-deck car hauler',
    price: 340,
    swatch: ['#dc2626', '#38bdf8'],
    model: 'carrier',
    boxColor: 0xdc2626,
    stripeColor: 0x38bdf8,
    trimColor: 0x334155,
    roughness: 0.4,
    metalness: 0.45,
  },
  {
    id: 'gold_container',
    name: 'Ribbed Gold Container',
    desc: 'Ribbed gold shipping box',
    price: 500,
    swatch: ['#eab308', '#18181b'],
    model: 'container',
    boxColor: 0xeab308,
    stripeColor: 0x18181b,
    trimColor: 0x18181b,
    roughness: 0.22,
    metalness: 0.8,
  },
];

export const SHOP_CATALOG = {
  car: CAR_SKINS,
  truck: TRUCK_SKINS,
  trailer: TRAILER_SKINS,
};

function defaultEconomyState() {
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

export function loadEconomy() {
  try {
    const raw = JSON.parse(localStorage.getItem(ECONOMY_KEY) || 'null');
    const def = defaultEconomyState();
    if (!raw || typeof raw !== 'object') return def;

    const validId = (cat, id, fallback) =>
      SHOP_CATALOG[cat].some((s) => s.id === id) ? id : fallback;

    return {
      coins: Math.max(0, Math.floor(Number(raw.coins) || 0)),
      owned: {
        car: Array.isArray(raw.owned?.car) ? [...new Set(['coral_coupe', ...raw.owned.car])] : def.owned.car,
        truck: Array.isArray(raw.owned?.truck) ? [...new Set(['crimson_hauler', ...raw.owned.truck])] : def.owned.truck,
        trailer: Array.isArray(raw.owned?.trailer) ? [...new Set(['parkit_classic', ...raw.owned.trailer])] : def.owned.trailer,
      },
      equipped: {
        car: validId('car', raw.equipped?.car, def.equipped.car),
        truck: validId('truck', raw.equipped?.truck, def.equipped.truck),
        trailer: validId('trailer', raw.equipped?.trailer, def.equipped.trailer),
      },
    };
  } catch {
    return defaultEconomyState();
  }
}

export function saveEconomy(state) {
  try {
    localStorage.setItem(ECONOMY_KEY, JSON.stringify(state));
  } catch {
  }
}

export function getSkinById(category, id) {
  const list = SHOP_CATALOG[category] || [];
  return list.find((s) => s.id === id) || list[0];
}

export function getEquippedSkins(econ) {
  return {
    car: getSkinById('car', econ.equipped.car),
    truck: getSkinById('truck', econ.equipped.truck),
    trailer: getSkinById('trailer', econ.equipped.trailer),
  };
}

export const MAX_DAILY_ATTEMPTS = 3;

export function calculateLevelPoints({ totalTime, parTime, alignPct, bumps }) {
  const safePar = Math.max(10, Number(parTime) || 30);
  const safeTime = Math.max(1, Number(totalTime) || safePar);
  const safeAlign = Math.max(0, Math.min(100, Math.round(Number(alignPct) || 0)));
  const safeBumps = Math.max(0, Math.floor(Number(bumps) || 0));

  const base = 300;
  let speedPts;
  if (safeTime <= safePar) {
    speedPts = 300 + Math.round(Math.min(100, ((safePar - safeTime) / safePar) * 200));
  } else {
    speedPts = Math.max(40, Math.round(300 * (safePar / safeTime)));
  }

  const qualityPts = Math.round((safeAlign / 100) * 180) + (safeAlign >= 92 ? 20 : 0);
  const cleanPts = safeBumps === 0 ? 100 : Math.max(-150, -safeBumps * 35);
  const total = Math.max(50, base + speedPts + qualityPts + cleanPts);

  return { total, base, speedPts, qualityPts, cleanPts };
}

export function calculateCoinReward({ totalTime, parTime, bumps, alignPct, isDaily, isTruck }) {
  const base = (isDaily ? 90 : 50) + (isTruck ? 15 : 0);

  const timeRatio = totalTime / Math.max(1, parTime);
  let speedBonus = 0;
  if (timeRatio <= 0.8) speedBonus = 80;
  else if (timeRatio <= 1.0) speedBonus = Math.round(55 + ((1.0 - timeRatio) / 0.2) * 25);
  else if (timeRatio <= 1.35) speedBonus = Math.round(((1.35 - timeRatio) / 0.35) * 40);
  else speedBonus = 10;

  const cleanBonus = bumps === 0 ? 45 : bumps === 1 ? 15 : 0;
  const alignBonus = alignPct >= 92 ? 25 : alignPct >= 85 ? 10 : 0;

  const total = base + speedBonus + cleanBonus + alignBonus;
  return { total, base, speedBonus, cleanBonus, alignBonus };
}

export function awardCoins(econ, amount) {
  econ.coins = Math.max(0, Math.floor(econ.coins + amount));
  saveEconomy(econ);
  return econ.coins;
}

export function applyServerEconomy(econ, serverEcon) {
  const def = defaultEconomyState();
  if (!serverEcon || typeof serverEcon !== 'object') {
    econ.coins = def.coins;
    econ.owned = def.owned;
    econ.equipped = def.equipped;
    saveEconomy(econ);
    return econ;
  }
  const validId = (cat, id, fallback) =>
    SHOP_CATALOG[cat].some((s) => s.id === id) ? id : fallback;

  econ.coins = Math.max(0, Math.floor(Number(serverEcon.coins) || 0));
  econ.owned = {
    car: Array.isArray(serverEcon.owned?.car) ? [...new Set(['coral_coupe', ...serverEcon.owned.car])] : def.owned.car,
    truck: Array.isArray(serverEcon.owned?.truck) ? [...new Set(['crimson_hauler', ...serverEcon.owned.truck])] : def.owned.truck,
    trailer: Array.isArray(serverEcon.owned?.trailer) ? [...new Set(['parkit_classic', ...serverEcon.owned.trailer])] : def.owned.trailer,
  };
  econ.equipped = {
    car: validId('car', serverEcon.equipped?.car, def.equipped.car),
    truck: validId('truck', serverEcon.equipped?.truck, def.equipped.truck),
    trailer: validId('trailer', serverEcon.equipped?.trailer, def.equipped.trailer),
  };
  saveEconomy(econ);
  return econ;
}

export function purchaseOrEquipSkin(econ, category, skinId) {
  const skin = getSkinById(category, skinId);
  if (!skin) return { ok: false, reason: 'not_found' };

  const ownedList = econ.owned[category];
  if (ownedList.includes(skin.id)) {
    econ.equipped[category] = skin.id;
    saveEconomy(econ);
    return { ok: true, action: 'equipped', skin };
  }

  if (econ.coins < skin.price) {
    return { ok: false, reason: 'insufficient_coins', needed: skin.price - econ.coins };
  }

  econ.coins -= skin.price;
  ownedList.push(skin.id);
  saveEconomy(econ);
  return { ok: true, action: 'purchased', skin };
}
