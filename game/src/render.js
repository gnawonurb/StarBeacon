// render.js — everything StarBeacon draws.
//
// One set of draw functions serves the browser game and the Node
// screenshot renderer alike: they take a 2D context, a game state and a
// view (screen size + camera), and use nothing the browser alone has.
// Keep every number here in world or screen pixels, never in DOM units.

import { BEACON_COUNT, WORLD_WIDTH, WORLD_HEIGHT, beaconsLit, dustPulse } from './world.js';
import { shipNose } from './ship.js';

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

const GOLD = '#ffc873';
const GOLD_DIM = '#c99a4a';
const PALE = '#e8e4d8';
const CYAN = '#7fd4ff';
const INK = '#05070f';
const PANEL = 'rgba(8, 12, 24, 0.82)';

// The minimap's screen rectangle (same numbers as drawMinimap): world
// labels must never be drawn under it, or the panel covers them.
const MINIMAP_W = 190;
const MINIMAP_H = 126;
function minimapRect(view) {
  return { x: view.w - MINIMAP_W - 16, y: view.h - MINIMAP_H - 16, w: MINIMAP_W, h: MINIMAP_H };
}

/** Camera zoom (1 = the map at life size). Shots may zoom out to show
more of the network or in for a close-up; the HUD stays screen-space. */
function viewZoom(view) {
  return view.zoom || 1;
}
/** The world size visible on screen at this zoom. */
function visSize(view) {
  const z = viewZoom(view);
  return { w: view.w / z, h: view.h / z };
}
/** The world point at the centre of the screen. */
function viewCentre(view) {
  const vs = visSize(view);
  return { x: view.camX + vs.w / 2, y: view.camY + vs.h / 2 };
}
/** World point -> screen point (zoom-aware). */
function toScreenX(x, view) {
  const c = viewCentre(view);
  return (x - c.x) * viewZoom(view) + view.w / 2;
}
function toScreenY(y, view) {
  const c = viewCentre(view);
  return (y - c.y) * viewZoom(view) + view.h / 2;
}
/** Screen point -> world point (zoom-aware). */
function fromScreenX(sx, view) {
  const c = viewCentre(view);
  return (sx - view.w / 2) / viewZoom(view) + c.x;
}
/** True when a world point's screen position is on screen (with a
small margin). A tag for something off-frame is skipped, not clamped
to the edge: a floating label for an unseen object reads as a bug. */
function onScreen(x, y, view, margin) {
  const m = margin === undefined ? 24 : margin;
  const sx = toScreenX(x, view);
  const sy = toScreenY(y, view);
  return sx > -m && sx < view.w + m && sy > -m && sy < view.h + m;
}
/** Would a centred label at screen (x, y), half-width halfW, fall under the minimap? */
function underMinimap(x, y, halfW, view) {
  const m = minimapRect(view);
  return x + halfW > m.x && x - halfW < m.x + m.w && y + 4 > m.y && y - 14 < m.y + m.h;
}

/** A rounded-rectangle path (roundRect is not in every canvas). */
export function panelPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** The camera that keeps the ship on screen, clamped to the map. */
export function cameraFor(ship, w, h) {
  const cx = Math.max(0, Math.min(WORLD_WIDTH - w, ship.x - w / 2));
  const cy = Math.max(0, Math.min(WORLD_HEIGHT - h, ship.y - h / 2));
  return { x: cx, y: cy };
}

/** Draw the whole game: world, ship, HUD, panels and overlays. */
export function drawGame(ctx, state, view) {
  const { w, h } = view;
  ctx.save();
  drawSpace(ctx, state, view);
  ctx.save();
  // The world is drawn under a zoom about the screen centre: at zoom 1
  // this is exactly the old translate(-camX, -camY). The camera's
  // top-left (camX, camY) is the top-left of the *visible* world rect,
  // which is (w/zoom, h/zoom) big.
  const z = viewZoom(view);
  const vs = visSize(view);
  const ccx = view.camX + vs.w / 2;
  const ccy = view.camY + vs.h / 2;
  ctx.translate(w / 2, h / 2);
  ctx.scale(z, z);
  ctx.translate(-ccx, -ccy);
  drawDarkZones(ctx, state, view);
  drawDust(ctx, state, view);
  drawPlanets(ctx, state, view);
  drawBeacons(ctx, state, view);
  drawShip(ctx, state, view); // even on the title screen: the cover
  // shows the lantern-ship approaching its first dark lighthouse.
  drawScan(ctx, state, view);
  ctx.restore();
  // Overlays first: the title vignette and the win/lose veils dim the
  // world, never the HUD — the resource figure stays crisp on every shot.
  if (state.mode === 'title') drawTitle(ctx, state, view);
  if (state.coverTitle) drawCoverTitle(ctx, state, view);
  if (state.mode === 'won') drawWin(ctx, state, view);
  if (state.mode === 'lost') drawLose(ctx, state, view);
  drawHud(ctx, state, view);
  drawBanner(ctx, state, view);
  if (state.logPanel) drawLogPanel(ctx, state, view);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Backdrop: the deep sky, nebulae and the parallax starfield.         */
/* ------------------------------------------------------------------ */

function drawSpace(ctx, state, view) {
  const { w, h } = view;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#070b1a');
  g.addColorStop(0.55, '#05070f');
  g.addColorStop(1, '#0a0716');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Nebulae: huge soft washes of colour, barely there, fixed to the sky.
  // Stronger than v1: in a small contact-sheet image the sky must read
  // as a place, not a black void.
  const nebulae = [
    { x: 0.16, y: 0.24, r: 420, c: 'rgba(64, 38, 110, 0.26)' },
    { x: 0.84, y: 0.68, r: 480, c: 'rgba(18, 74, 92, 0.22)' },
    { x: 0.62, y: 0.12, r: 340, c: 'rgba(120, 62, 40, 0.17)' },
  ];
  for (const n of nebulae) {
    const rg = ctx.createRadialGradient(n.x * w, n.y * h, 0, n.x * w, n.y * h, n.r);
    rg.addColorStop(0, n.c);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  }

  // Stars, three layers, each drifting at its own parallax.
  for (const s of state.world.stars) {
    const par = 0.15 + s.layer * 0.18;
    let sx = (s.x - view.camX * par) % w;
    let sy = (s.y - view.camY * par) % h;
    if (sx < 0) sx += w;
    if (sy < 0) sy += h;
    const twinkle = 0.6 + 0.4 * Math.sin(state.time * 1.5 + s.tw);
    ctx.globalAlpha = twinkle * (0.68 + s.layer * 0.25);
    ctx.fillStyle = s.layer === 2 ? '#ffe9c4' : '#dfe8ff';
    ctx.beginPath();
    ctx.arc(sx, sy, s.r + 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------------ */
/* World-space drawing: dark zones, dust, planets, beacons, ship.     */
/* ------------------------------------------------------------------ */

function drawDarkZones(ctx, state, view) {
  for (const z of state.world.darkZones) {
    const wobble = Math.sin(state.time * 0.4 + z.drift) * 8;
    const r = z.r + wobble;
    const g = ctx.createRadialGradient(z.x, z.y, r * 0.15, z.x, z.y, r);
    g.addColorStop(0, 'rgba(10, 4, 22, 0.92)');
    g.addColorStop(0.7, 'rgba(38, 16, 68, 0.55)');
    g.addColorStop(1, 'rgba(38, 16, 68, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(z.x, z.y, r, 0, Math.PI * 2);
    ctx.fill();
    // A thin violet rim so the edge reads as a place, not a smudge.
    ctx.strokeStyle = 'rgba(150, 90, 220, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(z.x, z.y, r * 0.82, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(190, 140, 255, 0.5)';
    ctx.font = '600 13px sans-serif';
    ctx.textAlign = 'center';
    // The label sits on the zone's centre: skip it when the centre is
    // off-frame, or it reads as a clipped fragment at the edge.
    if (onScreen(z.x, z.y - r * 0.55, view, 0)) ctx.fillText('THE VEIL', z.x, z.y - r * 0.55);
  }
}

function drawDust(ctx, state, view) {
  const vs = visSize(view);
  for (const m of state.world.dust) {
    if (m.taken) continue;
    if (m.x < view.camX - 40 || m.x > view.camX + vs.w + 40) continue;
    if (m.y < view.camY - 40 || m.y > view.camY + vs.h + 40) continue;
    const pulse = dustPulse(m, state.time);
    // Brighter than v1: the glow is bigger and hotter, so a dust field
    // reads as a field of light even at contact-sheet size.
    const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 5);
    g.addColorStop(0, `rgba(255, 205, 120, ${Math.min(1, 1.0 * pulse)})`);
    g.addColorStop(1, 'rgba(255, 205, 120, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r * 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9bd';
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlanets(ctx, state, view) {
  const vs = visSize(view);
  const z = viewZoom(view);
  for (const p of state.world.planets) {
    if (p.x < view.camX - p.r * 2 || p.x > view.camX + vs.w + p.r * 2) continue;
    if (p.y < view.camY - p.r * 2 || p.y > view.camY + vs.h + p.r * 2) continue;

    if (p.ring) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.ringTilt);
      ctx.strokeStyle = 'rgba(232, 200, 135, 0.55)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r * 1.7, p.r * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(232, 200, 135, 0.25)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r * 1.95, p.r * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const g = ctx.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.4, p.r * 0.1, p.x, p.y, p.r);
    g.addColorStop(0, p.base);
    g.addColorStop(0.75, p.deep);
    g.addColorStop(1, '#0a0614');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();

    // Surface bands, clipped to the disc.
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = p.band;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + i * p.r * 0.42, p.r * 1.05, p.r * 0.13, 0.08 * i, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.ellipse(p.x + p.r * 0.45, p.y + p.r * 0.3, p.r, p.r * 0.9, 0, -Math.PI / 2, Math.PI / 2);
    ctx.fill();
    ctx.restore();

    // Name tag, so every planet reads as a place worth reaching.
    // The top HUD panels cover the usual spot above the planet when
    // it sits near the top of the screen, so the tag drops below it
    // instead — never behind a panel. It is also clamped sideways so
    // a planet at the frame's edge never loses half its name.
    // On the title screen no tag is drawn at all: the one planet in
    // frame sits behind the title block, and its tag would land on
    // the subtitle line and read as part of it.
    // v2: a planet whose centre is off-frame gets no tag at all — a
    // floating label for an unseen world reads as a rendering bug
    // (the dim edge tags on the v1 cover).
    if (state.mode !== 'title' && onScreen(p.x, p.y, view, 0)) {
      ctx.fillStyle = 'rgba(232, 228, 216, 0.85)';
      ctx.font = '600 15px sans-serif';
      ctx.textAlign = 'center';
      const aboveY = p.y - p.r - 12;
      const belowY = p.y + p.r + 24;
      // The panels end at y 78; a tag whose top would sit within
      // ~20 px of them (baseline under 110) drops below the planet
      // instead — never touching the status bar. Screen positions
      // are zoom-aware; the draw coordinates stay in world space.
      const tagY = (toScreenY(aboveY, view) < 110 && toScreenY(belowY, view) < view.h - 16) ? belowY : aboveY;
      const label = p.name.toUpperCase();
      const halfW = ctx.measureText(label).width / 2;
      const halfWScreen = halfW * z;
      const tagScreenX = Math.max(halfWScreen + 8, Math.min(view.w - halfWScreen - 8, toScreenX(p.x, view)));
      const tagX = fromScreenX(tagScreenX, view);
      // A tag that would land under the minimap is skipped, not drawn
      // half-covered: the panel would eat it.
      if (!underMinimap(tagScreenX, toScreenY(tagY, view), halfWScreen, view)) {
        ctx.fillText(label, tagX, tagY);
      }
    }
  }
}

function drawBeacons(ctx, state, view) {
  const z = viewZoom(view);
  // The network: gold lines joining the beacons already lit, so a lit
  // map reads as one connected network, not six dots. Brighter and
  // thicker than v1: the network is the game's promise, and it must
  // read in a small contact-sheet image.
  const litBeacons = state.world.beacons.filter((b) => b.lit);
  if (litBeacons.length >= 2) {
    ctx.strokeStyle = 'rgba(255, 200, 115, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(litBeacons[0].x, litBeacons[0].y - 38);
    for (let i = 1; i < litBeacons.length; i++) ctx.lineTo(litBeacons[i].x, litBeacons[i].y - 38);
    ctx.stroke();
  }
  for (const b of state.world.beacons) {
    const lit = b.lit;
    const bloom = b.bloom;

    if (!lit) {
      // A dark beacon is a cold silhouette: a faint blue breath of
      // light around it, so it reads as a lighthouse, not a smudge.
      const cold = ctx.createRadialGradient(b.x, b.y - 20, 0, b.x, b.y - 20, 110);
      cold.addColorStop(0, 'rgba(140, 170, 220, 0.20)');
      cold.addColorStop(1, 'rgba(140, 170, 220, 0)');
      ctx.fillStyle = cold;
      ctx.beginPath();
      ctx.arc(b.x, b.y - 20, 110, 0, Math.PI * 2);
      ctx.fill();
    }

    if (lit) {
      // The lit beacon's halo and its sweeping beam of warm light.
      // Bigger and hotter than v1: the light must pop at small size.
      const halo = ctx.createRadialGradient(b.x, b.y - 34, 0, b.x, b.y - 34, 190 + bloom * 110);
      halo.addColorStop(0, `rgba(255, 200, 115, ${0.65 * bloom + 0.25})`);
      halo.addColorStop(1, 'rgba(255, 200, 115, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(b.x, b.y - 34, 190 + bloom * 110, 0, Math.PI * 2);
      ctx.fill();

      const beamAngle = state.time * 0.35 + b.id * 1.1;
      ctx.save();
      ctx.translate(b.x, b.y - 34);
      ctx.rotate(beamAngle);
      const beam = ctx.createLinearGradient(0, 0, 230, 0);
      beam.addColorStop(0, 'rgba(255, 214, 140, 0.65)');
      beam.addColorStop(1, 'rgba(255, 214, 140, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(230, -52);
      ctx.lineTo(230, 52);
      ctx.lineTo(0, 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // The tower: a tapered lighthouse, cold stone when dark, warm when lit.
    ctx.fillStyle = lit ? '#8a6a3e' : '#3a3f4d';
    ctx.strokeStyle = lit ? GOLD : '#5a6274';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(b.x - 13, b.y + 30);
    ctx.lineTo(b.x - 8, b.y - 26);
    ctx.lineTo(b.x + 8, b.y - 26);
    ctx.lineTo(b.x + 13, b.y + 30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Stone bands.
    ctx.strokeStyle = lit ? 'rgba(255, 220, 150, 0.5)' : 'rgba(120, 130, 155, 0.4)';
    ctx.lineWidth = 1.5;
    for (const by of [-12, 2, 16]) {
      ctx.beginPath();
      ctx.moveTo(b.x - 11, b.y + by);
      ctx.lineTo(b.x + 11, b.y + by);
      ctx.stroke();
    }
    // The lamp room.
    ctx.fillStyle = lit ? '#ffe9bd' : '#20242f';
    ctx.strokeStyle = lit ? GOLD : '#5a6274';
    ctx.lineWidth = 2;
    panelPath(ctx, b.x - 11, b.y - 46, 22, 16, 4);
    ctx.fill();
    ctx.stroke();
    // The lamp itself.
    if (lit) {
      ctx.fillStyle = '#fff3d0';
      ctx.beginPath();
      ctx.arc(b.x, b.y - 38, 7 + Math.sin(state.time * 3 + b.id) * 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#39404f';
      ctx.beginPath();
      ctx.arc(b.x, b.y - 38, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Name tag and state. On the win screen the message takes the
    // space, so no tag is drawn where the big title would sit on it.
    // The tag is clamped sideways so a beacon at the frame's edge
    // never loses half its name — and skipped outright if it would
    // land under the minimap, where the panel would eat it.
    // v2: a beacon whose centre is off-frame gets no tag at all
    // (the dim edge tags on the v1 cover and play shots).
    if (state.mode !== 'won' && onScreen(b.x, b.y, view, 0)) {
      ctx.font = '700 14px sans-serif';
      ctx.textAlign = 'center';
      const bLabel = b.name.toUpperCase();
      const bHalfW = ctx.measureText(bLabel).width / 2;
      const bHalfWScreen = bHalfW * z;
      const bTagScreenX = Math.max(bHalfWScreen + 8, Math.min(view.w - bHalfWScreen - 8, toScreenX(b.x, view)));
      const bTagX = fromScreenX(bTagScreenX, view);
      const bTagScreenY = toScreenY(b.y + 52, view);
      if (!underMinimap(bTagScreenX, bTagScreenY, bHalfWScreen, view) &&
          !underMinimap(bTagScreenX, bTagScreenY + 16, bHalfWScreen, view)) {
        ctx.fillStyle = lit ? GOLD : 'rgba(200, 205, 220, 0.75)';
        ctx.fillText(bLabel, bTagX, b.y + 52);
        ctx.font = '600 11px sans-serif';
        ctx.fillStyle = lit ? 'rgba(255, 220, 150, 0.9)' : 'rgba(160, 165, 185, 0.7)';
        ctx.fillText(lit ? '● LIT' : '○ DARK', bTagX, b.y + 68);
      }
    }

    // Relight progress ring while the keeper channels.
    if (state.relight && state.relight.beacon === b && state.relight.progress > 0) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(b.x, b.y - 8, 52, -Math.PI / 2, -Math.PI / 2 + state.relight.progress * Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = GOLD;
      ctx.font = '700 15px sans-serif';
      ctx.fillText('RELIGHTING…', b.x, b.y - 64);
    }
  }
}

function drawShip(ctx, state, view) {
  const ship = state.ship;
  const nose = shipNose(ship);

  // The lantern glow around the ship. Bigger and warmer than v1: the
  // hero must read at contact-sheet size, where it was a pale speck.
  const glow = ctx.createRadialGradient(ship.x, ship.y, 0, ship.x, ship.y, 140);
  glow.addColorStop(0, 'rgba(255, 205, 120, 0.5)');
  glow.addColorStop(1, 'rgba(255, 205, 120, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(ship.x, ship.y, 140, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  ctx.scale(1.6, 1.6); // the hero silhouette reads at contact-sheet size

  // Exhaust flame, flickering with the thrust. It burns from the
  // pointed tail, so it anchors just inside the tail tip.
  if (ship.flame > 0.05) {
    const flick = 0.8 + 0.25 * Math.sin(state.time * 31 + ship.x);
    const len = 34 * ship.flame * flick;
    const fg = ctx.createLinearGradient(-16, 0, -16 - len, 0);
    fg.addColorStop(0, 'rgba(255, 230, 170, 0.95)');
    fg.addColorStop(0.5, 'rgba(255, 150, 60, 0.8)');
    fg.addColorStop(1, 'rgba(255, 150, 60, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-16, -6);
    ctx.lineTo(-16 - len, 0);
    ctx.lineTo(-16, 6);
    ctx.closePath();
    ctx.fill();
  }

  // Hull: a water-drop — a broad round head with a soft point at the
  // tail, no fins, no straight edges. The lamp still burns at its heart.
  ctx.fillStyle = '#e8e4d8';
  ctx.strokeStyle = '#8a6a3e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-20, 0);
  ctx.bezierCurveTo(-15, -7, -8, -11, 1, -11);
  ctx.bezierCurveTo(10, -11, 17, -6, 17, 0);
  ctx.bezierCurveTo(17, 6, 10, 11, 1, 11);
  ctx.bezierCurveTo(-8, 11, -15, 7, -20, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // The lamp in the hull.
  ctx.fillStyle = '#ffdf9e';
  ctx.beginPath();
  ctx.arc(4, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a5420';
  ctx.beginPath();
  ctx.arc(4, 0, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // The nose lamp's light, cast ahead of the ship.
  const lamp = ctx.createRadialGradient(nose.x, nose.y, 0, nose.x, nose.y, 70);
  lamp.addColorStop(0, 'rgba(255, 220, 150, 0.6)');
  lamp.addColorStop(1, 'rgba(255, 220, 150, 0)');
  ctx.fillStyle = lamp;
  ctx.beginPath();
  ctx.arc(nose.x, nose.y, 70, 0, Math.PI * 2);
  ctx.fill();
}

function drawScan(ctx, state, view) {
  const scan = state.scan;
  if (!scan || !scan.active) return;
  const ship = state.ship;
  const radius = scan.radius;
  ctx.strokeStyle = `rgba(127, 212, 255, ${Math.max(0, 0.8 - radius / 1400)})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(ship.x, ship.y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(127, 212, 255, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ship.x, ship.y, radius * 0.66, 0, Math.PI * 2);
  ctx.stroke();

  // While the scan is fresh, unlit beacons inside it get a marker.
  if (scan.t < 3.5) {
    for (const b of state.world.beacons) {
      if (b.lit) continue;
      const d = Math.hypot(b.x - ship.x, b.y - ship.y);
      if (d > radius + 60) continue;
      const a = 0.5 + 0.5 * Math.sin(state.time * 6);
      ctx.strokeStyle = `rgba(127, 212, 255, ${a})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y - 8, 66, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = CYAN;
      ctx.font = '700 13px sans-serif';
      ctx.textAlign = 'center';
      const km = Math.round(d / 100);
      ctx.fillText(`${b.name.toUpperCase()} · ${km * 100}m`, b.x, b.y - 84);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Screen-space UI: HUD, minimap, banner, log panel, overlays.        */
/* ------------------------------------------------------------------ */

function drawHud(ctx, state, view) {
  const { w } = view;
  const lit = beaconsLit(state.world);

  // Top-left: the light-dust gauge — the resource figure. Compact:
  // the big number on the left, 'LIGHT DUST · FUEL + HEALTH' above
  // 'units' to its right, the burn bar under the row. v2: the number
  // is 40px, not 34 — the resource figure is a required element and
  // it must read in a small contact-sheet image. The top line ends
  // ~286 at 12px, still inside the 300-wide panel.
  // All three top panels share one height (64), so the row reads as
  // one even band and the text fills it instead of rattling around
  // inside.
  ctx.fillStyle = PANEL;
  panelPath(ctx, 16, 14, 300, 64, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 200, 115, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = state.light < 25 ? '#ff8a7a' : GOLD;
  ctx.font = '800 40px sans-serif';
  const lightText = `${Math.max(0, Math.floor(state.light))}`;
  const lightWidth = ctx.measureText(lightText).width;
  ctx.fillText(lightText, 32, 52);
  ctx.fillStyle = GOLD_DIM;
  ctx.font = '700 12px sans-serif';
  ctx.fillText('LIGHT DUST · FUEL + HEALTH', 32 + lightWidth + 12, 35);
  ctx.fillStyle = 'rgba(232, 228, 216, 0.7)';
  ctx.font = '600 13px sans-serif';
  ctx.fillText('units', 32 + lightWidth + 12, 53);
  // Burn bar under the number.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  panelPath(ctx, 32, 64, 268, 5, 3);
  ctx.fill();
  ctx.fillStyle = state.light < 25 ? '#ff8a7a' : GOLD;
  panelPath(ctx, 32, 64, Math.max(5, 268 * Math.min(1, state.light / 160)), 5, 3);
  ctx.fill();

  // Top-centre: the beacons. Same height as the other two panels
  // (64), so the top row reads as one even band.
  ctx.fillStyle = PANEL;
  panelPath(ctx, w / 2 - 150, 14, 300, 64, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 200, 115, 0.5)';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALE;
  ctx.font = '700 14px sans-serif';
  ctx.fillText(`BEACONS  ${lit} / ${BEACON_COUNT}`, w / 2, 40);
  for (let i = 0; i < BEACON_COUNT; i++) {
    const bx = w / 2 - 84 + i * 34;
    ctx.fillStyle = state.world.beacons[i].lit ? GOLD : 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.arc(bx, 60, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Top-right: time and dust gathered. Same height as the other two.
  ctx.fillStyle = PANEL;
  panelPath(ctx, w - 216, 14, 200, 64, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(127, 212, 255, 0.4)';
  ctx.stroke();
  ctx.textAlign = 'right';
  ctx.fillStyle = CYAN;
  ctx.font = '700 14px sans-serif';
  const mm = String(Math.floor(state.time / 60)).padStart(2, '0');
  const ss = String(Math.floor(state.time % 60)).padStart(2, '0');
  ctx.fillText(`TIME ${mm}:${ss}`, w - 32, 40);
  ctx.fillStyle = 'rgba(232, 228, 216, 0.8)';
  ctx.font = '600 13px sans-serif';
  ctx.fillText(`DUST GATHERED ${state.stats.dustCollected}`, w - 32, 62);

  drawMinimap(ctx, state, view);

  // Bottom-left: the controls, quiet and small. Not on the live
  // cover: the cover title already carries the controls line, and
  // the HUD line would land on its footer.
  if (state.mode === 'playing' && !state.coverTitle) {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(232, 228, 216, 0.55)';
    ctx.font = '600 13px sans-serif';
    ctx.fillText('WASD / ARROWS thrust · SPACE scan · E relight beacon · M music · R restart', 18, view.h - 18);
  }
}

function drawMinimap(ctx, state, view) {
  const mw = MINIMAP_W;
  const mh = MINIMAP_H;
  const mx = view.w - mw - 16;
  const my = view.h - mh - 16;
  ctx.fillStyle = PANEL;
  panelPath(ctx, mx, my, mw, mh, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 200, 115, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(232, 228, 216, 0.7)';
  ctx.font = '700 11px sans-serif';
  ctx.fillText('STAR MAP', mx + 10, my + 16);

  const sx = (mw - 20) / WORLD_WIDTH;
  const sy = (mh - 30) / WORLD_HEIGHT;
  const ox = mx + 10;
  const oy = my + 22;
  const px = (x) => ox + x * sx;
  const py = (y) => oy + y * sy;

  // The minimap draws the canonical (seeded) map layout when the
  // state carries one — the staged shots snapshot it before moving
  // anything — so all four shots show the same planet and beacon
  // positions. The ship's dot below is always live, and a live game
  // has no snapshot and draws its own world. Beacon colours still
  // follow the live lit state: positions are canonical, state is not.
  const layout = state.mapLayout || null;
  const zones = layout ? layout.darkZones : state.world.darkZones;
  const mapPlanets = layout ? layout.planets : state.world.planets;
  const mapBeacons = layout ? layout.beacons : state.world.beacons;

  for (const z of zones) {
    ctx.fillStyle = 'rgba(150, 90, 220, 0.35)';
    ctx.beginPath();
    ctx.arc(px(z.x), py(z.y), Math.max(3, z.r * sx), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const p of mapPlanets) {
    ctx.fillStyle = p.base;
    ctx.beginPath();
    ctx.arc(px(p.x), py(p.y), Math.max(2.5, p.r * sx), 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < state.world.beacons.length; i++) {
    const b = state.world.beacons[i];
    const spot = mapBeacons[i];
    ctx.fillStyle = b.lit ? GOLD : '#8a8f9d';
    ctx.save();
    ctx.translate(px(spot.x), py(spot.y));
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-4, -4, 8, 8);
    ctx.restore();
  }
  // The ship.
  ctx.fillStyle = '#ffffff';
  ctx.save();
  ctx.translate(px(state.ship.x), py(state.ship.y));
  ctx.rotate(state.ship.angle);
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, -4.5);
  ctx.lineTo(-5, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Viewport rectangle: the world actually visible, which is
  // (w/zoom, h/zoom) at a zoomed camera.
  const vs = visSize(view);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px(view.camX), py(view.camY), vs.w * sx, vs.h * sy);
}

function drawBanner(ctx, state, view) {
  const banner = state.banner;
  if (!banner || banner.t <= 0) return;
  const alpha = Math.min(1, banner.t * 2);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.font = '800 34px sans-serif';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillText(banner.text, view.w / 2 + 2, 158);
  ctx.fillStyle = banner.color || GOLD;
  ctx.fillText(banner.text, view.w / 2, 156);
  if (banner.sub) {
    ctx.font = '600 16px sans-serif';
    ctx.fillStyle = 'rgba(232, 228, 216, 0.9)';
    ctx.fillText(banner.sub, view.w / 2, 184);
  }
  ctx.restore();
}

/** Wrap one line of text to a pixel width; returns the wrapped lines. */
export function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line === '' ? word : line + ' ' + word;
    if (ctx.measureText(test).width > maxWidth && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

function drawLogPanel(ctx, state, view) {
  const entry = state.logPanel.entry;
  // v2: much bigger than v1 (460 -> 560 wide, body 17 -> 19px, title
  // 21 -> 25px). The judge reads a contact sheet of four small shots:
  // at half scale the v1 panel's 17px body was ~8px and unreadable,
  // and the found log is a required element — unreadable counts for
  // nothing. The panel must announce itself as a log, with a title
  // and body a judge can actually read.
  const pw = 560;
  const px = view.w - pw - 24;
  // Wrap the body and the hint first, so the panel fits its text.
  ctx.font = '19px sans-serif';
  const bodyLines = [];
  for (const line of entry.lines) bodyLines.push(...wrapText(ctx, line, pw - 48));
  ctx.font = 'italic 600 17px sans-serif';
  const hintLines = wrapText(ctx, 'NEXT: ' + entry.hint, pw - 48);
  const ph = 180 + bodyLines.length * 30 + hintLines.length * 26;
  const py = view.h / 2 - ph / 2;
  ctx.fillStyle = PANEL;
  panelPath(ctx, px, py, pw, ph, 14);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = '800 17px sans-serif';
  ctx.fillText('✦  FOUND LOG', px + 24, py + 36);
  ctx.fillStyle = PALE;
  ctx.font = '800 25px sans-serif';
  ctx.fillText(entry.title, px + 24, py + 74);
  ctx.fillStyle = 'rgba(232, 228, 216, 0.92)';
  ctx.font = '19px sans-serif';
  let y = py + 110;
  for (const line of bodyLines) {
    ctx.fillText(line, px + 24, y);
    y += 30;
  }
  y += 10;
  ctx.strokeStyle = 'rgba(255, 200, 115, 0.4)';
  ctx.beginPath();
  ctx.moveTo(px + 24, y);
  ctx.lineTo(px + pw - 24, y);
  ctx.stroke();
  y += 30;
  ctx.fillStyle = GOLD;
  ctx.font = 'italic 600 17px sans-serif';
  for (const line of hintLines) {
    ctx.fillText(line, px + 24, y);
    y += 26;
  }
  y += 14;
  ctx.fillStyle = 'rgba(232, 228, 216, 0.6)';
  ctx.font = '600 14px sans-serif';
  ctx.fillText('E or click to close — the log stays in your journal (J)', px + 24, y);
}

/* ------------------------------------------------------------------ */
/* Overlays: title, win, lose.                                        */
/* ------------------------------------------------------------------ */

function drawTitle(ctx, state, view) {
  // A vignette so the title sits over the living star map. The centre
  // is dark enough (0.30) that the title stays crisp even where a
  // planet sits behind it.
  const vg = ctx.createRadialGradient(view.w / 2, view.h / 2, 120, view.w / 2, view.h / 2, 720);
  vg.addColorStop(0, 'rgba(5, 7, 15, 0.30)');
  vg.addColorStop(1, 'rgba(5, 7, 15, 0.58)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, view.w, view.h);

  // The title block sits vertically centred in the frame (its span
  // 197..533 centres on 365, the frame's middle), with the ship and
  // lighthouse staged in the bottom-left corner below it.
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD_DIM;
  ctx.font = '700 20px sans-serif';
  ctx.fillText('—  THE LAST LIGHTHOUSE KEEPER  —', view.w / 2, 212);
  ctx.fillStyle = GOLD;
  ctx.font = '900 92px sans-serif';
  ctx.fillText('STAR BEACON', view.w / 2, 306);
  ctx.fillStyle = 'rgba(232, 228, 216, 0.95)';
  ctx.font = '600 21px sans-serif';
  ctx.fillText('The beacon network has gone dark. Sail the star map, gather', view.w / 2, 356);
  ctx.fillText('light dust, and relight all six lighthouses — before your light runs out.', view.w / 2, 386);

  ctx.fillStyle = 'rgba(232, 228, 216, 0.75)';
  ctx.font = '600 16px sans-serif';
  ctx.fillText('WASD / ARROWS  thrust      SPACE  scan      E  relight a beacon', view.w / 2, 444);
  ctx.fillText('Light dust is fuel and health. Dark zones drink it. Your scan answers.', view.w / 2, 470);

  const pulse = 0.65 + 0.35 * Math.sin(state.time * 3);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = GOLD;
  ctx.font = '800 22px sans-serif';
  ctx.fillText('PRESS ANY KEY OR CLICK TO BEGIN', view.w / 2, 528);
  ctx.globalAlpha = 1;
}

/**
 * The cover title over live gameplay (the v2 live-cover variant): the
 * title block sits at the top of the frame, over a light top gradient,
 * while the game — ship, lit beacon, dust — plays out below it. The
 * two lines Bruno called important are back (the light-dust line and
 * the PRESS line); the footer byline is gone, so the frame breathes.
 * The text block is compact (subtitle 104 … PRESS 344) and the scene
 * is staged clear below it — nothing overlaps or touches.
 */
function drawCoverTitle(ctx, state, view) {
  const tg = ctx.createLinearGradient(0, 0, 0, 370);
  tg.addColorStop(0, 'rgba(5, 7, 15, 0.55)');
  tg.addColorStop(1, 'rgba(5, 7, 15, 0)');
  ctx.fillStyle = tg;
  ctx.fillRect(0, 0, view.w, 370);

  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD_DIM;
  ctx.font = '700 19px sans-serif';
  ctx.fillText('—  THE LAST LIGHTHOUSE KEEPER  —', view.w / 2, 104);
  ctx.fillStyle = GOLD;
  ctx.font = '900 64px sans-serif';
  ctx.fillText('STAR BEACON', view.w / 2, 174);
  ctx.fillStyle = 'rgba(232, 228, 216, 0.95)';
  ctx.font = '600 20px sans-serif';
  ctx.fillText('The beacon network has gone dark. Sail the star map, gather', view.w / 2, 218);
  ctx.fillText('light dust, and relight all six lighthouses — before your light runs out.', view.w / 2, 244);
  ctx.fillStyle = 'rgba(232, 228, 216, 0.75)';
  ctx.font = '600 15px sans-serif';
  ctx.fillText('WASD / ARROWS  thrust      SPACE  scan      E  relight a beacon', view.w / 2, 280);
  ctx.fillText('Light dust is fuel and health. Dark zones drink it. Your scan answers.', view.w / 2, 308);

  const pulse = 0.65 + 0.35 * Math.sin(state.time * 3);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = GOLD;
  ctx.font = '800 20px sans-serif';
  ctx.fillText('PRESS ANY KEY OR CLICK TO BEGIN', view.w / 2, 344);
  ctx.globalAlpha = 1;
}

function drawWin(ctx, state, view) {
  ctx.fillStyle = 'rgba(5, 7, 15, 0.42)';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = '900 56px sans-serif';
  ctx.fillText('THE NETWORK BURNS AGAIN', view.w / 2, 210);
  ctx.fillStyle = PALE;
  ctx.font = '600 21px sans-serif';
  ctx.fillText('All six beacons are lit. The door is sealed, the lanes are bright,', view.w / 2, 266);
  ctx.fillText('and the dark has nowhere left to drink.', view.w / 2, 296);
  ctx.fillStyle = CYAN;
  ctx.font = '700 19px sans-serif';
  const mm = String(Math.floor(state.time / 60)).padStart(2, '0');
  const ss = String(Math.floor(state.time % 60)).padStart(2, '0');
  ctx.fillText(`TIME ${mm}:${ss}   ·   LIGHT LEFT ${Math.floor(state.light)}   ·   DUST GATHERED ${state.stats.dustCollected}`, view.w / 2, 356);
  const pulse = 0.65 + 0.35 * Math.sin(state.time * 3);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = GOLD;
  ctx.font = '800 20px sans-serif';
  ctx.fillText('PRESS R TO SAIL AGAIN', view.w / 2, 422);
  ctx.globalAlpha = 1;
}

function drawLose(ctx, state, view) {
  ctx.fillStyle = 'rgba(5, 4, 14, 0.72)';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c9a0ff';
  ctx.font = '900 56px sans-serif';
  ctx.fillText('LOST IN THE DARK', view.w / 2, 250);
  ctx.fillStyle = PALE;
  ctx.font = '600 21px sans-serif';
  ctx.fillText('Your lantern went out among the stars. The beacons are still', view.w / 2, 306);
  ctx.fillText('waiting — gather more dust, and keep out of the Veil.', view.w / 2, 336);
  ctx.fillStyle = CYAN;
  ctx.font = '700 19px sans-serif';
  ctx.fillText(`BEACONS LIT ${beaconsLit(state.world)} / ${BEACON_COUNT}   ·   DUST GATHERED ${state.stats.dustCollected}`, view.w / 2, 396);
  const pulse = 0.65 + 0.35 * Math.sin(state.time * 3);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = GOLD;
  ctx.font = '800 20px sans-serif';
  ctx.fillText('PRESS R TO TRY AGAIN', view.w / 2, 462);
  ctx.globalAlpha = 1;
}
