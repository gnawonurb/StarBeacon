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

/** The cover: the lantern-ship approaching Northlight, still dark. */
export function shotStart() {
  const state = createGame(SHOT_SEED);
  snapshotLayout(state);
  state.mode = 'title';
  state.time = 6.5;
  const home = state.world.beacons[0];
  // Park the ship just off the beacon's lamp, nose on it, and frame
  // the pair into the bottom-left corner of the cover: the beacon
  // lands at frame ~(270, 394), its tower's centre (y - 8) sitting
  // on the description's second line (baseline 386), and the ship
  // sits lower at ~(70, 550), nose still on the lighthouse — clear
  // of the centred title block above and the footer below.
  state.ship.x = home.x - 200;
  state.ship.y = home.y + 156;
  state.ship.angle = Math.atan2(home.y - state.ship.y, home.x - state.ship.x);
  state.ship.flame = 0.85;
  state.ship.thrusting = true;
  // A drift of dust motes around the ship, so the frame has somewhere
  // to go: the first few motes of the map, restaged beside the ship.
  // Shifted right of the ship so none falls off the frame's left edge.
  const spots = [[-20, -40], [20, 60], [90, -70], [140, 30], [-60, 20], [60, 90], [180, -30], [0, -100]];
  state.world.dust.slice(0, 8).forEach((m, i) => {
    m.x = state.ship.x + spots[i][0];
    m.y = state.ship.y + spots[i][1];
  });
  // Frame on the beacon offset so it lands bottom-left: frameOn
  // centres on its point, so aim 370 right and 34 up of the beacon
  // to put it at (270, 394) in a 1280x720 frame — its centre on the
  // description's second line. Tideblue sits behind the title's
  // right end, so it is restaged under the TIME panel's column
  // (frame x ~1164), enlarged a quarter so the corner reads less
  // empty, and lowered so its disc still clears the top HUD band
  // with room to spare.
  const tideblue = state.world.planets[1];
  tideblue.x = 2264;
  tideblue.y = 336;
  tideblue.r = tideblue.r * 1.25;
  const view = frameOn(home.x + 370, home.y - 34, VIEW_WIDTH, VIEW_HEIGHT);
  view.time = state.time;
  return { state, view };
}

/** Mid-game: three beacons lit, a scan going out, dust in the HUD. */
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
  // The ship sails below Tideblue, beside the lit Northlight beacon
  // standing by its planet — planet, beacon, dust and scan ring all
  // in one frame. Positions are read off the seeded map, never
  // assumed: Tideblue (1559, 420), Northlight (1370, 520), both at
  // their seeded spots since the re-plan paired each lighthouse with
  // its planet. The ship sits down-right of the planet so the scan
  // ring just misses its disc, and the beacon's tag stays clear of
  // the top HUD band. The restage happens BEFORE the ship's nose is
  // aimed, so it points at the planet's staged position.
  const planet = state.world.planets[1];
  state.ship.x = 1700;
  state.ship.y = 650;
  state.ship.angle = Math.atan2(planet.y - state.ship.y, planet.x - state.ship.x);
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
  // A scan pulse halfway out, with the next beacon marked. The camera
  // sits down with Tideblue, so the planet's disc and its tag clear
  // the top HUD band with room to spare while Northlight's tower and
  // tag stay in frame: no planet or beacon hides behind the status
  // bar, and none touches it. The scan radius is trimmed to 200 so
  // its top arc clears the panels too and the ring just misses
  // Tideblue's disc.
  state.scan = { active: true, radius: 200, t: 1.8, cooldown: 2.2 };
  // Frame on the ship's neighbourhood: Tideblue lands upper-middle,
  // Northlight to its lower-left, the ship down-right of the planet.
  const view = frameOn(1550, 520, VIEW_WIDTH, VIEW_HEIGHT);
  view.time = state.time;
  return { state, view };
}

/** The discovery landing: Tideglass relit, its log open. */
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
  state.logPanel = { entry: logForBeacon(2), t: 0 };
  showBanner(state, 'TIDEGLASS RELIT', '3 of 6 beacons burning', '#ffc873');
  state.banner.t = 2.6;
  // Tideglass now stands beside Amber Giant (494, 1599) at (740,
  // 1740), so the frame is fixed to the old framing point (917,
  // 1608) rather than the beacon: Amber Giant lands at frame
  // ~(217, 351), its disc clear of the HUD band and the banner, the
  // beacon at ~(463, 492) with its tag clear of the planet's disc,
  // and the ship at ~(313, 602).
  const view = frameOn(917, 1608, VIEW_WIDTH, VIEW_HEIGHT);
  view.time = state.time;
  return { state, view };
}

/** The win: the whole network lit, the map bright again. */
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
  // The ship rests in the clear lower-left of the frame, between
  // Vesper (above) and Lastlight (below) — two lit beacons and the
  // gold network line between them fill the frame behind the message.
  // Parked clear of the Veil: the dark zones sit at (2115, 1750) and
  // (1437, 1730).
  state.ship.x = 1250;
  state.ship.y = 1450;
  state.ship.angle = -Math.PI / 2;
  state.ship.flame = 0;
  state.ship.thrusting = false;
  // Vesper is restaged to the right, clear of the win title and the
  // top HUD band: its tower must not hide behind the status bar or
  // sit on the message. It lands at frame ~(1150, 200), the network
  // line running from it down to Lastlight, clear of the text.
  // Lastlight's seeded spot is now beside Rustfall, far off-frame,
  // so it is restaged too, to its old place at frame ~(660, 575):
  // the ship rests between the two lit beacons as before.
  state.world.beacons[4].x = 2270;
  state.world.beacons[4].y = 1065;
  state.world.beacons[5].x = 1780;
  state.world.beacons[5].y = 1440;
  const view = frameOn(1760, 1225, VIEW_WIDTH, VIEW_HEIGHT);
  view.time = state.time;
  return { state, view };
}

/** All four shots, in dossier order: the cover first. */
export const SHOTS = [
  { file: '1-start.jpg', build: shotStart },
  { file: '2-play.jpg', build: shotPlay },
  { file: '3-feedback.jpg', build: shotFeedback },
  { file: '4-end.jpg', build: shotEnd },
];
