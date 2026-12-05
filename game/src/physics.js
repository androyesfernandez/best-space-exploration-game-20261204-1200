// physics.js — how the Kestrel-9 flies.
// Newtonian thrust and drift, gravity wells around the star and the planets,
// a hull scrape when you kiss a world too hard, and soft walls at the edge
// of the Reach.

import { VIEW_W, VIEW_H, SHIP } from './config.js';
import { spawnExhaust } from './world.js';
import { playScrape, startThrustHum, stopThrustHum } from './audio.js';

export function createShip() {
  return {
    x: 210, y: 540,
    vx: 0, vy: 0,
    angle: -Math.PI / 2,
    thrusting: false,
    braking: false,
    trail: [],
  };
}

function gravityPull(ax, ay, bx, by, mass) {
  const dx = ax - bx;
  const dy = ay - by;
  const d2 = dx * dx + dy * dy;
  const d = Math.sqrt(d2) || 1;
  const f = mass / Math.max(d2, 900);
  return { x: (dx / d) * f, y: (dy / d) * f };
}

export function stepShip(ship, world, input, dt, onScrape) {
  const left = input.isDown('a', 'ArrowLeft');
  const right = input.isDown('d', 'ArrowRight');
  const thrust = input.isDown('w', 'ArrowUp');
  const brake = input.isDown('s', 'ArrowDown');

  if (left) ship.angle -= SHIP.rotateSpeed * dt;
  if (right) ship.angle += SHIP.rotateSpeed * dt;

  ship.thrusting = thrust;
  ship.braking = brake;

  if (thrust) {
    ship.vx += Math.cos(ship.angle) * SHIP.thrustAccel * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.thrustAccel * dt;
    spawnExhaust(world, ship.x - Math.cos(ship.angle) * 14, ship.y - Math.sin(ship.angle) * 14, ship.angle);
    startThrustHum();
  } else {
    stopThrustHum();
  }

  if (brake) {
    const damp = Math.exp(-SHIP.brakeDamp * dt);
    ship.vx *= damp;
    ship.vy *= damp;
  }

  // Gravity: the star pulls hard, the planets tug.
  const bodies = [world.star, ...world.planets];
  for (const b of bodies) {
    const g = gravityPull(b.x, b.y, ship.x, ship.y, b.gravity);
    ship.vx += g.x * dt;
    ship.vy += g.y * dt;
  }

  // Cap the speed, then drift.
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Soft walls: the Reach has an edge, and the ship bounces off it.
  if (ship.x < 16) { ship.x = 16; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > VIEW_W - 16) { ship.x = VIEW_W - 16; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 92) { ship.y = 92; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > VIEW_H - 16) { ship.y = VIEW_H - 16; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // Hull scrape: touching a planet or the star bounces you off and costs
  // fuel and hull. Repeated scrapes will end the survey.
  for (const b of bodies) {
    const d = Math.hypot(ship.x - b.x, ship.y - b.y);
    const minD = b.radius + SHIP.radius;
    if (d < minD && d > 0.01) {
      const nx = (ship.x - b.x) / d;
      const ny = (ship.y - b.y) / d;
      ship.x = b.x + nx * minD;
      ship.y = b.y + ny * minD;
      const dot = ship.vx * nx + ship.vy * ny;
      if (dot < 0) {
        ship.vx -= 1.7 * dot * nx;
        ship.vy -= 1.7 * dot * ny;
      }
      playScrape();
      onScrape(b.name);
    }
  }

  // Engine trail, kept short so it reads as motion, not clutter.
  ship.trail.push({ x: ship.x, y: ship.y });
  if (ship.trail.length > 26) ship.trail.shift();
}
