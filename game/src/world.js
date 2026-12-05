// world.js — builds the Kestrel Reach and keeps everything inside it moving.
// Planets circle the star, the derelict drifts on its own slow orbit, ore
// rocks tumble through the dark, and the Pale Signal waits — hidden — until
// three sites have been charted.

import { VIEW_W, VIEW_H, STAR, ANCHOR, PLANETS, DERELICT, PALE_SIGNAL, ORE_NODES, STAR_COUNT } from './config.js';
import { mulberry32, range } from './random.js';

export function buildWorld(seed) {
  const rng = mulberry32(seed);

  const stars = [];
  for (let i = 0; i < STAR_COUNT; i++) {
    stars.push({
      x: rng() * VIEW_W,
      y: rng() * VIEW_H,
      r: range(rng, 0.4, 1.7),
      a: range(rng, 0.25, 0.95),
      tw: range(rng, 0.5, 2.4),
    });
  }

  // Soft nebula blobs, painted once into the background layer.
  const nebulae = [];
  const nebColors = ['88, 60, 180', '20, 110, 120', '180, 80, 40', '40, 90, 170'];
  for (let i = 0; i < 5; i++) {
    nebulae.push({
      x: rng() * VIEW_W,
      y: rng() * VIEW_H,
      r: range(rng, 180, 340),
      color: nebColors[i % nebColors.length],
      a: range(rng, 0.05, 0.10),
    });
  }

  const planets = PLANETS.map((p) => ({
    ...p,
    x: STAR.x + Math.cos(p.angle) * p.orbit,
    y: STAR.y + Math.sin(p.angle) * p.orbit,
    charted: false,
    craters: Array.from({ length: 7 }, () => ({
      dx: range(rng, -0.55, 0.55),
      dy: range(rng, -0.55, 0.55),
      r: range(rng, 0.08, 0.22),
    })),
  }));

  const derelict = {
    ...DERELICT,
    x: STAR.x + Math.cos(DERELICT.angle) * DERELICT.orbit,
    y: STAR.y + Math.sin(DERELICT.angle) * DERELICT.orbit,
    charted: false,
  };

  const paleSignal = { ...PALE_SIGNAL, revealed: false, charted: false };

  const oreNodes = [];
  for (let i = 0; i < ORE_NODES; i++) {
    let x = 0, y = 0;
    // Keep ore out of the star's glare and off the HUD edges.
    do {
      x = range(rng, 90, VIEW_W - 90);
      y = range(rng, 110, VIEW_H - 90);
    } while (Math.hypot(x - STAR.x, y - STAR.y) < 120);
    oreNodes.push({
      x, y,
      vx: range(rng, -4, 4), vy: range(rng, -4, 4),
      ore: 6, radius: 9,
      spin: range(rng, -0.4, 0.4), rot: rng() * Math.PI * 2,
    });
  }

  return {
    seed,
    time: 0,
    stars,
    nebulae,
    planets,
    derelict,
    paleSignal,
    oreNodes,
    anchor: { ...ANCHOR },
    star: { ...STAR },
    particles: [],
    pulses: [],
    chartedCount: 0,
    fuelCacheFound: false,
  };
}

// Every place a scan can resolve: the four planets, the derelict, the Signal.
export function allSites(world) {
  return [...world.planets, world.derelict, world.paleSignal];
}

export function chartedSites(world) {
  return allSites(world).filter((s) => s.charted);
}

export function advanceWorld(world, dt) {
  world.time += dt;
  for (const p of world.planets) {
    p.angle += p.speed * dt;
    p.x = world.star.x + Math.cos(p.angle) * p.orbit;
    p.y = world.star.y + Math.sin(p.angle) * p.orbit;
  }
  const d = world.derelict;
  d.angle += d.speed * dt;
  d.x = world.star.x + Math.cos(d.angle) * d.orbit;
  d.y = world.star.y + Math.sin(d.angle) * d.orbit;
  for (const n of world.oreNodes) {
    n.x += n.vx * dt;
    n.y += n.vy * dt;
    n.rot += n.spin * dt;
    if (n.x < 60 || n.x > VIEW_W - 60) n.vx *= -1;
    if (n.y < 100 || n.y > VIEW_H - 60) n.vy *= -1;
  }
  // Particles age out; pulses expand and fade.
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const pt = world.particles[i];
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.life <= 0) world.particles.splice(i, 1);
  }
  for (let i = world.pulses.length - 1; i >= 0; i--) {
    const pu = world.pulses[i];
    pu.age += dt;
    if (pu.age >= pu.maxAge) world.pulses.splice(i, 1);
  }
}

export function spawnBurst(world, x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.3 + Math.random() * 0.7);
    world.particles.push({
      x, y,
      vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: 0.5 + Math.random() * 0.7, maxLife: 1.2,
      color, size: 1.5 + Math.random() * 2.5,
    });
  }
}

export function spawnExhaust(world, x, y, angle) {
  world.particles.push({
    x, y,
    vx: -Math.cos(angle) * 60 + (Math.random() - 0.5) * 24,
    vy: -Math.sin(angle) * 60 + (Math.random() - 0.5) * 24,
    life: 0.35, maxLife: 0.35,
    color: '#ffb347', size: 2 + Math.random() * 2,
  });
}
