// ship.js — the lantern-ship and how it flies.
//
// Thrust and drift: the ship accelerates where its nose points, keeps
// its velocity when the engines cut, and bleeds speed slowly to drag.
// The ship is a little lantern with a warm lamp — the silhouette the
// whole game is named after.

import { WORLD_WIDTH, WORLD_HEIGHT } from './world.js';

export const SHIP_THRUST = 300; // px per second squared
export const SHIP_TURN = 3.4; // radians per second
export const SHIP_DRAG = 0.35; // velocity kept per second is e^-drag
export const SHIP_MAX_SPEED = 430;
export const SHIP_RADIUS = 16;

/** A fresh ship, parked beside the first beacon, nose pointing at it. */
export function createShip(x, y, angle) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: angle === undefined ? -Math.PI / 2 : angle,
    thrusting: false,
    flame: 0, // 0..1, eases in and out so the flame flickers
  };
}

/**
 * Fly the ship one step. `input` is {left, right, thrust, boost} booleans;
 * `dt` is seconds. Pure physics — no DOM, no rendering.
 */
export function stepShip(ship, input, dt) {
  if (input.left) ship.angle -= SHIP_TURN * dt;
  if (input.right) ship.angle += SHIP_TURN * dt;

  ship.thrusting = !!input.thrust;
  if (ship.thrusting) {
    const power = input.boost ? SHIP_THRUST * 1.5 : SHIP_THRUST;
    ship.vx += Math.cos(ship.angle) * power * dt;
    ship.vy += Math.sin(ship.angle) * power * dt;
  }

  // Drag: the ship coasts, it does not stop dead. Holding brake
  // (S / Down) fires the retro thrusters and bleeds speed fast.
  let keep = Math.exp(-SHIP_DRAG * dt);
  if (input.brake) keep *= Math.exp(-2.6 * dt);
  ship.vx *= keep;
  ship.vy *= keep;

  // Cap the speed so the map stays readable.
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP_MAX_SPEED) {
    ship.vx = (ship.vx / speed) * SHIP_MAX_SPEED;
    ship.vy = (ship.vy / speed) * SHIP_MAX_SPEED;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // The map has edges: bounce softly off them instead of leaving.
  if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD_WIDTH - 40) { ship.x = WORLD_WIDTH - 40; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD_HEIGHT - 40) { ship.y = WORLD_HEIGHT - 40; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // The flame eases toward its target so it flickers instead of snapping.
  const target = ship.thrusting ? 1 : 0;
  ship.flame += (target - ship.flame) * Math.min(1, dt * 10);
}

/** Where the ship's nose is, for drawing the lamp and the flame. */
export function shipNose(ship) {
  return {
    x: ship.x + Math.cos(ship.angle) * 24,
    y: ship.y + Math.sin(ship.angle) * 24,
  };
}

/** Current speed, for the HUD and the playtest. */
export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}
