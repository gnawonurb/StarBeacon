// shots.js — the four staged screenshots of StarBeacon.
//
// Each shot is a real game state, built with the same `createGame` the
// player starts from and then staged deterministically: beacons lit,
// light-dust counts, the log panel open, the ship placed where the
// frame needs it. The renderer draws the state exactly as it would
// draw a live game, so the screenshots are the game's own pixels.

import { createGame, showBanner } from './main.js';
import { logForBeacon } from './log.js';
import { VIEW_WIDTH, VIEW_HEIGHT } from './render.js';

export const SHOT_SEED = 20261204;

/** Camera framing a world point, clamped to the map. */
function frameOn(x, y, w, h) {
  const camX = Math.max(0, Math.min(3600 - w, x - w / 2));
  const camY = Math.max(0, Math.min(2400 - h, y - h / 2));
  return { w, h, camX, camY };
}

/**
 * Camera framing a world point at a zoom, clamped to the map. The
 * visible world rect is (VIEW_WIDTH / zoom, VIEW_HEIGHT / zoom); the
 * view keeps the screen size and carries the zoom for the renderer.
 */
function frameOnZoom(x, y, z) {
  const vw = VIEW_WIDTH / z;
  const vh = VIEW_HEIGHT / z;
  const camX = Math.max(0, Math.min(3600 - vw, x - vw / 2));
  const camY = Math.max(0, Math.min(2400 - vh, y - vh / 2));
  return { w: VIEW_WIDTH, h: VIEW_HEIGHT, camX, camY, zoom: z };
}

/**
 * Snapshot the seeded map layout before staging moves anything.
 * The minimap draws from this snapshot, so all four shots show the
 * same planet and beacon positions even where the main view restages
 * a world. Positions only — beacon lit state stays live per shot.
 */
function snapshotLayout(state) {
  state.mapLayout = {
    planets: state.world.planets.map((p) => ({ x: p.x, y: p.y, r: p.r, base: p.base })),
    beacons: state.world.beacons.map((b) => ({ x: b.x, y: b.y })),
    darkZones: state.world.darkZones.map((z) => ({ x: z.x, y: z.y, r: z.r })),
  };
}

/** The cover: v1 title-screen arrangement, true map positions.
 * Text centred (drawTitle: subtitle, title, description, controls,
 * light-dust line, PRESS — no footer), graphics around the periphery:
 * a lit Northlight at the right edge, its beam sweeping toward the
 * ship below it, Lastlight dark at the left edge, Tideblue partway
 * in at the far right, dust motes scattered, the minimap bottom-right.
 * Nothing is restaged away from its true position, so the main view
 * and the STAR MAP agree: Northlight (1370, 520), Tideblue
 * (1559, 420) and Lastlight (520, 430) are all where the minimap
 * says they are. Camera frameOn(1070, 360) puts Northlight at frame
 * ~(940, 520) — clear of the centred text (widest line ends x 988)
 * with its tag clear of the minimap — and Lastlight at ~(90, 430). */
export function shotStart() {
  const state = createGame(SHOT_SEED);
  snapshotLayout(state);
  state.mode = 'title';
  state.time = 6.5;
  const home = state.world.beacons[0];
  home.lit = true;
  home.bloom = 0.85;
  state.stats.beaconsLit = 1;
  state.stats.dustCollected = 12;
  state.light = 104;
  state.journal = [0];
  // The ship below Northlight, nose on its lamp, flame full — the
  // lit beacon's beam sweeps down-left toward it at this time.
  state.ship.x = 1270;
  state.ship.y = 650;
  state.ship.angle = Math.atan2(home.y - state.ship.y, home.x - state.ship.x);
  state.ship.flame = 0.85;
  state.ship.thrusting = true;
  // Dust motes around the ship and the lit beacon, so the light has
  // something to catch. Dust is not on the minimap, so restaging it
  // is free.
  const spots = [[-140, -60], [-80, 50], [-30, -110], [40, 70], [100, -40], [150, 60], [-180, 10], [60, -130], [190, -90], [-50, 110], [120, 110], [-110, -140]];
  state.world.dust.slice(0, 12).forEach((m, i) => {
    m.x = state.ship.x + spots[i][0];
    m.y = state.ship.y + spots[i][1];
  });
  const view = frameOn(1070, 360, VIEW_WIDTH, VIEW_HEIGHT);
  view.time = state.time;
  return { state, view };
}

/**
 * The live cover (v2 variant): the lantern-ship beside Northlight as
 * it flares to life, the title overlaid at the top — a moment of play,
 * not a menu. The beacon is lit (bloom 0.85, beam sweeping) and the
 * ship thrusts with a full flame; Tideblue is restaged low-right so
 * it stays clear of the title block. Rendered separately for
 * comparison against the title-screen cover; the better one is shot 1.
 */
export function shotCoverLive() {
  const state = createGame(SHOT_SEED);
  snapshotLayout(state);
  state.mode = 'playing';
  state.time = 6.5;
  state.coverTitle = true;
  const home = state.world.beacons[0];
  home.lit = true;
  home.bloom = 0.85;
  state.stats.beaconsLit = 1;
  state.stats.dustCollected = 12;
  state.light = 104;
  state.journal = [0];
  // The ship, close under the beacon, nose on its lamp, flame full.
  state.ship.x = 1240;
  state.ship.y = 620;
  state.ship.angle = Math.atan2(home.y - state.ship.y, home.x - state.ship.x);
  state.ship.flame = 0.9;
  state.ship.thrusting = true;
  // Dust swirling around the pair, so the light has something to catch.
  const spots = [[-140, -60], [-80, 50], [-30, -110], [40, 70], [100, -40], [150, 60], [-180, 10], [60, -130], [190, -90], [-50, 110], [120, 110], [-110, -140]];
  state.world.dust.slice(0, 12).forEach((m, i) => {
    m.x = state.ship.x + spots[i][0];
    m.y = state.ship.y + spots[i][1];
  });
  // Tideblue low-right, clear of the title block, the ship, and the
  // minimap (its disc must not hide behind the STAR MAP panel). It
  // sits a little higher than the ship now: the camera moved down so
  // the beacon clears the taller title block, and Tideblue stays put
  // in the frame instead of sliding toward the bottom edge.
  const tideblue = state.world.planets[1];
  tideblue.x = 1600;
  tideblue.y = 580;
  // A slight zoom-in, so the pair fills the frame under the title.
  // The frame centres 40 lower than v2's first live cover: the title
  // block grew back two lines (light-dust + PRESS, footer removed),
  // so the beacon's lamp now lands ~40 px lower, with clear air
  // between the last text line and the scene.
  const view = frameOnZoom(1330, 440, 1.15);
  view.time = state.time;
  return { state, view };
}

/** Mid-game: three beacons lit, a scan going out, dust in the HUD.
 * Realism round: the real game never zooms, so the camera is zoom 1
 * (the visible world is 1280x720, exactly the real viewport). The
 * frame holds the north-east corner, the densest stretch of the map
 * at true positions: Verdant top-centre, Ember Gate lit at the
 * right, the Veil's dark disc centre-left, and the ship below the
 * beacon with its scan out and dust all around it — a planet, a
 * beacon, a dark zone and a dust field in one honest frame, no bare
 * middle. (The previous framing, centre 1915,600, left the middle
 * of the frame empty.) */
export function shotPlay() {
  const state = createGame(SHOT_SEED);
  snapshotLayout(state);
  state.mode = 'playing';
  state.time = 143;
  // Three beacons already burning.
  for (const id of [0, 1, 4]) {
    state.world.beacons[id].lit = true;
    state.world.beacons[id].bloom = 1;
  }
  state.stats.beaconsLit = 3;
  state.stats.dustCollected = 42;
  state.light = 118;
  state.journal = [0, 1];
  // The ship sails up to Ember Gate, nose on the beacon, so the
  // frame reads as a route, not a pose. Seeded spots: Verdant
  // (2747, 283), Ember Gate (2920, 430), the Veil (2645, 612, r185)
  // and the dust field (2974, 664) — all inside this frame. The ship
  // sits clear of the Veil (258 from its centre) and outside
  // relight range (171 from the beacon), so it reads as mid-flight.
  const target = state.world.beacons[1];
  state.ship.x = 2900;
  state.ship.y = 600;
  state.ship.angle = Math.atan2(target.y - state.ship.y, target.x - state.ship.x);
  state.ship.vx = Math.cos(state.ship.angle) * 210;
  state.ship.vy = Math.sin(state.ship.angle) * 210;
  state.ship.flame = 1;
  state.ship.thrusting = true;
  // Dust drifted around the ship's path.
  const spots = [[-120, -80], [-60, 40], [30, -90], [110, -10], [-160, 60], [60, 90], [150, 50], [-20, -130], [90, 120], [-90, -40]];
  state.world.dust.slice(0, 10).forEach((m, i) => {
    m.x = state.ship.x + spots[i][0];
    m.y = state.ship.y + spots[i][1];
  });
  // A scan pulse halfway out. The radius is 150 in world units — at
  // zoom 1 that is 150 screen pixels, a tight ring around the ship.
  state.scan = { active: true, radius: 150, t: 1.8, cooldown: 2.2 };
  // Zoom-1 frame on the north-east corner: Verdant top-centre,
  // Ember Gate right, the Veil centre-left, the ship below the
  // beacon with its scan out and dust around it. The STAR MAP
  // viewport rect is the real game's fixed size, and the ship's dot
  // sits north-east — a new spot from shots 1/3/4 (near Northlight,
  // south-west, south-centre).
  const view = frameOn(2800, 450, VIEW_WIDTH, VIEW_HEIGHT);
  view.time = state.time;
  return { state, view };
}

/** The discovery landing: Tideglass relit, its log open.
 * Realism round: the real game never zooms, so the camera is zoom 1
 * (the visible world is 1280x720, exactly the real viewport). The
 * frame holds the relight at life size — Amber Giant and Tideglass on
 * the left, the ship beside the fresh-lit beacon, dust motes catching
 * the bloom, and the big found-log panel on the right. The frame is
 * shifted left so Frostbite stays off-frame right, and its disc can
 * no longer sit behind the minimap (the v1 defect). */
export function shotFeedback() {
  const state = createGame(SHOT_SEED);
  snapshotLayout(state);
  state.mode = 'playing';
  state.time = 217;
  for (const id of [0, 1]) {
    state.world.beacons[id].lit = true;
    state.world.beacons[id].bloom = 1;
  }
  const beacon = state.world.beacons[2];
  beacon.lit = true;
  beacon.bloom = 0.65; // still blooming — the relight just happened
  state.stats.beaconsLit = 3;
  state.stats.dustCollected = 78;
  state.light = 96;
  state.journal = [0, 1, 2];
  state.ship.x = beacon.x - 150;
  state.ship.y = beacon.y + 110;
  state.ship.angle = Math.atan2(beacon.y - state.ship.y, beacon.x - state.ship.x);
  state.ship.flame = 0.4;
  state.ship.thrusting = false;
  // Dust motes around the ship and the fresh-lit beacon, so the bloom
  // has something to catch in the close frame.
  const spots = [[-120, -80], [-60, 40], [30, -90], [110, -10], [-160, 60], [60, 90], [150, 50], [-20, -130], [90, 120], [-90, -40]];
  state.world.dust.slice(0, 10).forEach((m, i) => {
    m.x = state.ship.x + spots[i][0];
    m.y = state.ship.y + spots[i][1];
  });
  state.logPanel = { entry: logForBeacon(2), t: 0 };
  showBanner(state, 'TIDEGLASS RELIT', '3 of 6 beacons burning', '#ffc873');
  state.banner.t = 2.6;
  // Zoom-1 frame on the relight: Amber Giant at ~(374, 209),
  // Tideglass at ~(620, 350), the ship at ~(470, 460) — all clear of
  // the log panel (x 696+) and the banner (y 156-184). Frostbite's
  // seeded spot (1530, 1871) falls off-frame right (frame ends x 1400).
  const view = frameOn(760, 1750, VIEW_WIDTH, VIEW_HEIGHT);
  view.time = state.time;
  return { state, view };
}

/** The win: the whole network lit, the map bright again.
 * Realism round: the real game never zooms, so the camera is zoom 1
 * (the visible world is 1280x720, exactly the real viewport). No
 * beacon is restaged. The frame holds a stretch of the southern
 * cluster at true positions — Tideglass and Vesper lit, Frostbite
 * beside them, the ship among them — so the main view and the STAR
 * MAP agree in every shot. The win title sits at the top; the
 * beacons and the ship are below it, clear of the text. The HUD
 * already says BEACONS 6/6 and the stats line carries the win, so
 * the frame does not need the whole cluster. */
export function shotEnd() {
  const state = createGame(SHOT_SEED);
  snapshotLayout(state);
  state.mode = 'won';
  state.time = 342;
  for (const b of state.world.beacons) {
    b.lit = true;
    b.bloom = 1;
  }
  state.stats.beaconsLit = 6;
  state.stats.dustCollected = 210;
  state.light = 87;
  state.journal = [0, 1, 2, 3, 4, 5];
  // The ship among the southern beacons, nose on Vesper, flame out —
  // the voyage is done. A different true location from shots 1/2/3,
  // so its STAR MAP dot sits somewhere new in each shot. It rests
  // low in the frame, filling the space under the win text.
  state.ship.x = 1200;
  state.ship.y = 2050;
  state.ship.angle = Math.atan2(2080 - state.ship.y, 1560 - state.ship.x);
  state.ship.flame = 0;
  state.ship.thrusting = false;
  // Southern stretch at true positions: Tideglass (740, 1740) left,
  // Vesper (1560, 2080) and Frostbite (1530, 1871) beside it. Zoom 1.
  // The frame sits a little higher than the cluster's centre so
  // Tideglass clears the win title and Vesper clears the minimap.
  const view = frameOn(1150, 1850, VIEW_WIDTH, VIEW_HEIGHT);
  view.time = state.time;
  return { state, view };
}

/** All four shots, in dossier order: the cover first. The cover is
 * back to the v1 title-screen arrangement (shotStart) — text centred,
 * graphics around the periphery, true map positions so the main view
 * and the STAR MAP agree. The live-gameplay cover (shotCoverLive)
 * stays in the file as the alternate. Every shot uses the real
 * game's camera (zoom 1, no frameOnZoom) so the STAR MAP viewport
 * rectangle is the same fixed size in all four shots, exactly as in
 * the real game. The ship sits at a different true location in each
 * shot, so its STAR MAP dot moves shot to shot; the four framings
 * show different parts of the map and different elements: cover
 * (title + lit Northlight), route + scan, relight + found log, win
 * over the southern stretch. */
export const SHOTS = [
  { file: '1-start.jpg', build: shotStart },
  { file: '2-play.jpg', build: shotPlay },
  { file: '3-feedback.jpg', build: shotFeedback },
  { file: '4-end.jpg', build: shotEnd },
];
