// world.js — the star map of StarBeacon.
//
// One seeded build of everything the ship can reach: the starfield, the
// planets worth visiting, the light-dust fields, the dark zones that
// drink light, and the six beacons. Generation is pure and deterministic:
// the same seed always builds the same map.

import { makeRng } from './random.js';

export const WORLD_WIDTH = 3600;
export const WORLD_HEIGHT = 2400;
export const BEACON_NAMES = ['Northlight', 'Ember Gate', 'Tideglass', 'Hollow Star', 'Vesper', 'Lastlight'];
export const BEACON_COUNT = 6;
export const DUST_VALUE = 6;
export const RELIGHT_RADIUS = 110;
export const RELIGHT_SECONDS = 1.2;

/** Planet looks: warm, cold and strange worlds, each a place in one frame. */
const PLANET_KINDS = [
  { name: 'Rustfall', base: '#b4552d', deep: '#5e2413', band: '#d98a4e', ring: false },
  { name: 'Tideblue', base: '#3f7fb5', deep: '#173a5e', band: '#8fc3e8', ring: false },
  { name: 'Verdant', base: '#4d8a4a', deep: '#1e4423', band: '#9ccb7f', ring: false },
  { name: 'Amber Giant', base: '#c99a4a', deep: '#7a5420', band: '#e8c887', ring: true },
  { name: 'Frostbite', base: '#a9c6d8', deep: '#4a6a80', band: '#e8f2f8', ring: false },
  { name: 'Ember', base: '#8a3a5e', deep: '#471426', band: '#c97a9a', ring: true },
];

/**
 * Build the whole map for a seed. Returns a plain object the renderer
 * and the simulation both read; nothing here touches the DOM.
 */
export function createWorld(seed) {
  const rng = makeRng(seed);

  // Starfield: three parallax layers of fixed stars.
  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    const count = [260, 150, 70][layer];
    for (let i = 0; i < count; i++) {
      stars.push({
        x: rng.range(0, WORLD_WIDTH),
        y: rng.range(0, WORLD_HEIGHT),
        r: rng.range(0.5, 1.1 + layer * 0.6),
        layer,
        tw: rng.range(0, Math.PI * 2),
      });
    }
  }

  // Planets: six named worlds, spread so the map reads as places.
  const planets = PLANET_KINDS.map((kind, i) => {
    const spreadX = 420 + (i % 3) * 1150 + rng.range(-120, 120);
    const spreadY = 380 + Math.floor(i / 3) * 1350 + rng.range(-160, 160);
    return {
      name: kind.name,
      x: spreadX,
      y: spreadY,
      r: kind.ring ? rng.range(120, 150) : rng.range(64, 104),
      base: kind.base,
      deep: kind.deep,
      band: kind.band,
      ring: kind.ring,
      ringTilt: rng.range(-0.5, 0.5),
    };
  });

  // Light-dust fields: clusters of glowing motes. Richer toward the
  // far side of the map, so going further pays.
  const dust = [];
  const fieldCentres = [];
  for (let f = 0; f < 9; f++) {
    const far = f / 8; // 0 = near home, 1 = far edge
    const cx = rng.range(200, WORLD_WIDTH - 200);
    const cy = rng.range(200, WORLD_HEIGHT - 200);
    fieldCentres.push({ x: cx, y: cy });
    const motes = Math.round(9 + far * 9);
    for (let i = 0; i < motes; i++) {
      dust.push({
        x: cx + rng.range(-170, 170),
        y: cy + rng.range(-170, 170),
        r: rng.range(3, 5.5),
        value: DUST_VALUE,
        taken: false,
        phase: rng.range(0, Math.PI * 2),
      });
    }
  }

  // Dark zones (the Veil): purple-black clouds that drain light.
  const darkZones = [];
  for (let i = 0; i < 5; i++) {
    darkZones.push({
      x: rng.range(500, WORLD_WIDTH - 500),
      y: rng.range(400, WORLD_HEIGHT - 400),
      r: rng.range(150, 230),
      drift: rng.range(0, Math.PI * 2),
    });
  }

  // Beacons: each lighthouse stands beside its planet — paired with
  // its nearest world, pulled in close to the disc but clear of it,
  // so the map reads as six places, each with its keeper. Exact
  // spots (no jitter): the ship must be able to park beside each
  // one inside RELIGHT_RADIUS without touching the planet's disc
  // or sitting inside the Veil, and the six stay spread across the map.
  //   Northlight  -> Tideblue    (214 from centre, 131 clear)
  //   Ember Gate  -> Verdant     (227 from centre, 126 clear)
  //   Tideglass   -> Amber Giant (283 from centre, 135 clear)
  //   Hollow Star -> Ember       (259 from centre, 126 clear)
  //   Vesper      -> Frostbite   (211 from centre, 132 clear)
  //   Lastlight   -> Rustfall    (206 from centre, 131 clear)
  const beaconSpots = [
    { x: 1370, y: 520 },
    { x: 2920, y: 430 },
    { x: 740, y: 1740 },
    { x: 2800, y: 1900 },
    { x: 1560, y: 2080 },
    { x: 520, y: 430 },
  ];
  const beacons = beaconSpots.map((spot, i) => ({
    id: i,
    name: BEACON_NAMES[i],
    x: spot.x,
    y: spot.y,
    lit: false,
    bloom: 0, // 0..1, animates up when relit
  }));

  return { seed, stars, planets, dust, darkZones, beacons, fieldCentres };
}

/** How many beacons are lit. */
export function beaconsLit(world) {
  let n = 0;
  for (const b of world.beacons) if (b.lit) n++;
  return n;
}

/** The nearest beacon to a point, and how far away it is. */
export function nearestBeacon(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const b of world.beacons) {
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return { beacon: best, dist: bestD };
}

/** The nearest unlit beacon to a point. */
export function nearestDarkBeacon(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const b of world.beacons) {
    if (b.lit) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return { beacon: best, dist: bestD };
}

/** True when a point sits inside any dark zone; returns the zone or null. */
export function darkZoneAt(world, x, y) {
  for (const z of world.darkZones) {
    if (Math.hypot(z.x - x, z.y - y) < z.r) return z;
  }
  return null;
}

/** Dust motes within reach of a point (for pickup). */
export function dustNear(world, x, y, reach) {
  const found = [];
  for (const m of world.dust) {
    if (m.taken) continue;
    if (Math.hypot(m.x - x, m.y - y) < reach + m.r) found.push(m);
  }
  return found;
}

/** A dust mote's glow pulse, 0..1, from the clock. */
export function dustPulse(mote, time) {
  return 0.55 + 0.45 * Math.sin(time * 2.2 + mote.phase);
}
