// main.js — StarBeacon's game loop and rules.
//
// The state machine (title → playing → won / lost), the light economy
// (dust is fuel and health), the scan, the relight channel and the log
// panel all live here. `createGame` and `stepGame` are pure — they run
// in the browser and in Node playtests with the same code — while
// `startGame` wires them to a canvas, the keyboard and WebAudio.

import { createWorld, beaconsLit, nearestDarkBeacon, darkZoneAt, dustNear, RELIGHT_RADIUS, RELIGHT_SECONDS, BEACON_COUNT } from './world.js';
import { createShip, stepShip } from './ship.js';
import { createInput, readInput } from './input.js';
import { createAudio } from './audio.js';
import { logForBeacon } from './log.js';
import { drawGame, cameraFor, VIEW_WIDTH, VIEW_HEIGHT } from './render.js';

export const START_LIGHT = 100;
export const LIGHT_BURN = 0.8; // dust per second, just for keeping the lamp lit
export const LIGHT_VEIL_DRAIN = 7; // dust per second inside a dark zone
export const DUST_PICKUP_REACH = 34;
export const SCAN_RADIUS = 950;
export const SCAN_COOLDOWN = 4;
export const LIGHT_MAX = 220;

/**
 * A fresh game. The ship starts beside Northlight, the first beacon,
 * nose pointed at its dark tower.
 */
export function createGame(seed) {
  const world = createWorld(seed);
  const home = world.beacons[0];
  const ship = createShip(home.x - 190, home.y + 130, Math.atan2(home.y - (home.y + 130), home.x - (home.x - 190)));
  return {
    seed,
    mode: 'title',
    world,
    ship,
    light: START_LIGHT,
    time: 0,
    scan: { active: false, radius: 0, t: 0, cooldown: 0 },
    relight: null,
    logPanel: null,
    banner: null,
    stats: { dustCollected: 0, scans: 0, beaconsLit: 0 },
    journal: [], // log ids found, in order
    muted: false,
  };
}

/** Show a centre-screen message for a few seconds. */
export function showBanner(state, text, sub, color) {
  state.banner = { text, sub: sub || '', color: color || '#ffc873', t: 3.2 };
}

/**
 * One simulation step. `input` is the flat object `readInput` returns
 * (or a test input); `dt` is seconds, capped by the caller. `sfx` is
 * optional — the browser passes its audio board, Node passes nothing.
 */
export function stepGame(state, input, dt, sfx) {
  state.time += dt;
  if (state.banner) {
    state.banner.t -= dt;
    if (state.banner.t <= 0) state.banner = null;
  }
  // Beacons bloom toward their lit state.
  for (const b of state.world.beacons) {
    const target = b.lit ? 1 : 0;
    b.bloom += (target - b.bloom) * Math.min(1, dt * 2.2);
  }
  if (state.scan.cooldown > 0) state.scan.cooldown -= dt;
  if (state.scan.active) {
    state.scan.radius += dt * 620;
    state.scan.t += dt;
    if (state.scan.radius > SCAN_RADIUS) state.scan.active = false;
  }

  // Title screen: any key or click starts the voyage.
  if (state.mode === 'title') {
    if (input.confirm || input.thrust || input.scan || input.restart) {
      state.mode = 'playing';
      showBanner(state, 'RELIGHT THE SIX BEACONS', 'Follow the dust. Mind the Veil. Trust your scan.');
      if (sfx) sfx.startMusic();
    }
    return state;
  }

  // Won / lost: R starts a fresh voyage with the same map.
  if (state.mode === 'won' || state.mode === 'lost') {
    if (input.restart || input.confirm) {
      const fresh = createGame(state.seed);
      fresh.mode = 'playing';
      Object.assign(state, fresh);
    }
    return state;
  }

  // --- playing ---
  // The log panel pauses the ship, not the stars: dismiss with E/click.
  if (state.logPanel) {
    if (input.relightPressed || input.confirm) state.logPanel = null;
    return state;
  }

  // Steering.
  stepShip(state.ship, input, dt);
  if (sfx) {
    if (state.ship.thrusting) sfx.startThrust();
    else sfx.stopThrust();
  }

  // The lamp burns, always.
  state.light -= LIGHT_BURN * dt;

  // The Veil drinks light.
  const veil = darkZoneAt(state.world, state.ship.x, state.ship.y);
  if (veil) {
    state.light -= LIGHT_VEIL_DRAIN * dt;
    if (state.light < 40 && Math.floor(state.time * 2) !== Math.floor((state.time - dt) * 2)) {
      // A low-light warning, twice a second, while inside the dark.
      if (state.light > 0) showBanner(state, 'THE VEIL IS DRINKING YOUR LIGHT', 'Get out — or gather dust, fast.', '#ff8a7a');
    }
  }

  // Dust pickup: fly through a mote and it is yours.
  const motes = dustNear(state.world, state.ship.x, state.ship.y, DUST_PICKUP_REACH);
  for (const m of motes) {
    m.taken = true;
    state.light = Math.min(LIGHT_MAX, state.light + m.value);
    state.stats.dustCollected += m.value;
    if (sfx) sfx.pickup();
  }

  // Scan: a pulse that answers what is nearby.
  if (input.scan && state.scan.cooldown <= 0) {
    state.scan = { active: true, radius: 0, t: 0, cooldown: SCAN_COOLDOWN };
    state.stats.scans++;
    if (sfx) sfx.scan();
    const target = nearestDarkBeacon(state.world, state.ship.x, state.ship.y);
    if (target.beacon) {
      const km = Math.round(target.dist / 100);
      showBanner(state, `SCAN: ${target.beacon.name.toUpperCase()} ${km * 100}m AWAY`, 'The nearest dark beacon. Follow the gold ring.', '#7fd4ff');
    }
  }

  // Relight: hold E beside a dark beacon and channel light into it.
  const near = nearestDarkBeacon(state.world, state.ship.x, state.ship.y);
  if (near.beacon && near.dist < RELIGHT_RADIUS && input.relight) {
    if (!state.relight || state.relight.beacon !== near.beacon) {
      state.relight = { beacon: near.beacon, progress: 0 };
    }
    state.relight.progress += dt / RELIGHT_SECONDS;
    if (state.relight.progress >= 1) {
      const beacon = near.beacon;
      beacon.lit = true;
      beacon.bloom = 0.01;
      state.relight = null;
      state.stats.beaconsLit = beaconsLit(state.world);
      const entry = logForBeacon(beacon.id);
      state.journal.push(entry.id);
      state.logPanel = { entry, t: 0 };
      showBanner(state, `${beacon.name.toUpperCase()} RELIT`, `${state.stats.beaconsLit} of ${BEACON_COUNT} beacons burning`, '#ffc873');
      if (sfx) sfx.relight();
      if (state.stats.beaconsLit >= BEACON_COUNT) {
        state.mode = 'won';
        state.logPanel = null;
        if (sfx) sfx.win();
      }
    }
  } else if (state.relight) {
    // Stepped away or let go of E: the channel fades.
    state.relight.progress -= dt * 1.5;
    if (state.relight.progress <= 0) state.relight = null;
  }

  // Out of light: lost in the dark.
  if (state.light <= 0) {
    state.light = 0;
    state.mode = 'lost';
    if (sfx) {
      sfx.stopThrust();
      sfx.lose();
    }
  }

  return state;
}

/** The view the renderer needs: screen size plus the camera. */
export function viewFor(state, w, h) {
  const cam = cameraFor(state.ship, w, h);
  return { w, h, camX: cam.x, camY: cam.y, time: state.time };
}

/** Browser bootstrap: canvas, input, audio, the animation loop. */
export function startGame(canvas) {
  const ctx = canvas.getContext('2d');
  const input = createInput();
  const audio = createAudio();
  const state = createGame(20261204);

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(320, Math.floor(rect.width));
    canvas.height = Math.max(240, Math.floor(rect.height));
  };
  resize();
  if (typeof window !== 'undefined') window.addEventListener('resize', resize);
  input.attach(typeof window !== 'undefined' ? window : canvas);
  input.attachPointer(canvas);

  const unlock = () => {
    audio.unlock();
    audio.startMusic();
  };
  canvas.addEventListener('pointerdown', unlock);
  if (typeof window !== 'undefined') window.addEventListener('keydown', unlock, { once: true });

  // M toggles music; the button is the small note in the corner.
  const musicKey = (event) => {
    if (event.code === 'KeyM') {
      audio.unlock();
      const on = audio.toggleMusic();
      showBanner(state, on ? 'MUSIC ON' : 'MUSIC OFF', '', '#7fd4ff');
    }
    if (event.code === 'KeyJ' && state.journal.length > 0) {
      const entry = logForBeacon(state.journal[state.journal.length - 1]);
      state.logPanel = state.logPanel ? null : { entry, t: 0 };
    }
  };
  if (typeof window !== 'undefined') window.addEventListener('keydown', musicKey);

  let last = 0;
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    const flat = readInput(input);
    stepGame(state, flat, dt, audio);
    const view = viewFor(state, canvas.width, canvas.height);
    drawGame(ctx, state, view);
    input.endFrame();
    if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(frame);
  };
  if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(frame);

  return { state, input, audio };
}

// Browser entry: the page loads this module and starts the game.
if (typeof document !== 'undefined') {
  const canvas = document.getElementById('game');
  if (canvas) startGame(canvas);
}
