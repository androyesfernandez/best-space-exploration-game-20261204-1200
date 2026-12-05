// shots.js — stage deterministic mid-play states for the screenshots.
// Each shot sets the real game state (ship, fuel, log, discoveries, scan
// pulse) and freezes the simulation, so a screenshot is a true render of the
// game's own code at a chosen moment. Nothing here edits pixels.
//
// Cover fix: the ship is staged at 1.8x scale with its bow and the dashed
// course line aimed at the Pale Signal, so the cover reads as a ship flying
// toward the mystery — not a speck beside a planet.
// Map fix: five of six sites charted, the Signal revealed, and the survey
// route drawn, on the brighter chart overlay.

import { MISSION } from './config.js';
import { advanceWorld } from './world.js';

function setShip(game, x, y, angle, vx, vy) {
  game.ship.x = x;
  game.ship.y = y;
  game.ship.angle = angle;
  game.ship.vx = vx || 0;
  game.ship.vy = vy || 0;
  game.ship.thrusting = true;
  game.ship.trail = [];
  for (let i = 0; i < 26; i++) {
    game.ship.trail.push({ x: x - Math.cos(angle) * i * 3, y: y - Math.sin(angle) * i * 3 });
  }
}

function chartSite(game, id) {
  const site = [...game.world.planets, game.world.derelict, game.world.paleSignal]
    .find((s) => s.id === id);
  if (!site || site.charted) return;
  site.charted = true;
  game.world.chartedCount++;
  game.discoveries++;
  game.score += MISSION.discoveryScore;
}

function baseLog(game) {
  game.addLog('LAUNCH — Kestrel-9 away from Anchor. The Reach is unmapped. Good hunting, Voss.');
  game.addLog('LOG — Survey brief: scan every site. Fuel and the SOL clock are both short.');
}

export function applyShot(game, name) {
  const { world } = game;
  game.state = 'playing';
  game.frozen = true;
  // Advance the system to t=170 so every planet sits clear of the HUD bar
  // and the log panel (at t=0 Thessa's label hides behind the HUD).
  world.time = 170;
  advanceWorld(world, 170);

  if (name === 'cover') {
    // The cover: three sites charted, the Pale Signal awake, the big ship
    // mid-scan beside Marrow with the flame lit, the log, the fuel and the
    // clock all live — and the course line pointing at the Signal.
    game.elapsed = 178;
    game.timeLeft = 182;
    game.fuel = 54;
    game.ore = 22;
    game.credits = 210;
    game.shipScale = 1.8;
    game.bigLabels = true;
    chartSite(game, 'vireo');
    chartSite(game, 'halcyon');
    chartSite(game, 'ashkara');
    world.paleSignal.revealed = true;
    world.paleSignal.x = 1188;
    world.paleSignal.y = 128;
    const marrow = world.planets.find((p) => p.id === 'marrow');
    // Park the big ship up-left of Marrow, bow aimed at the Pale Signal.
    const aim = Math.atan2(world.paleSignal.y - (marrow.y - 110), world.paleSignal.x - (marrow.x - 170));
    setShip(game, marrow.x - 170, marrow.y - 110, aim, 24, -12);
    world.pulses.push({ x: game.ship.x, y: game.ship.y, age: 0.45, maxAge: 0.9, range: 260 });
    game.navTarget = { x: world.paleSignal.x, y: world.paleSignal.y, label: 'THE PALE SIGNAL' };
    baseLog(game);
    game.addLog('DISCOVERY — Vireo: Canopy Ruins. Stone arches rise out of the canopy — not natural.');
    game.addLog('DISCOVERY — SSV Halcyon: Derelict. Her manifest names a fuel cache on Thessa.');
    game.addLog('DISCOVERY — Ashkara: Glass Flats. Something melted the sand flat.');
    game.addLog('LOG — Something is answering our scans. A signal, pale and patient, at the edge of the Reach.');
    game.banner = { text: 'NEW SIGNAL DETECTED', sub: 'The Pale Signal — chart it, then come home', age: 0.4, maxAge: 3.2 };
    return;
  }

  if (name === 'scan') {
    // The scan landing: Thessa's ice caves resolve under the pulse.
    game.elapsed = 96;
    game.timeLeft = 264;
    game.fuel = 71;
    game.ore = 9;
    game.credits = 84;
    chartSite(game, 'vireo');
    chartSite(game, 'halcyon');
    const thessa = world.planets.find((p) => p.id === 'thessa');
    setShip(game, thessa.x - 95, thessa.y + 70, -0.9, 18, -8);
    world.pulses.push({ x: game.ship.x, y: game.ship.y, age: 0.55, maxAge: 0.9, range: 260 });
    thessa.charted = true;
    world.chartedCount++;
    game.discoveries++;
    game.score += MISSION.discoveryScore;
    world.fuelCacheFound = true;
    game.fuel = Math.min(MISSION.maxFuel, game.fuel + 30);
    baseLog(game);
    game.addLog('DISCOVERY — Vireo: Canopy Ruins. Stone arches rise out of the canopy — not natural.');
    game.addLog('DISCOVERY — SSV Halcyon: Derelict. Her manifest names a fuel cache on Thessa.');
    game.addLog('DISCOVERY — Thessa: Ice Caves. The caves breathe warm air. A fuel cache sleeps here.');
    game.addLog('LOG — Fuel cache cracked open on Thessa. +30 FUEL.');
    game.banner = { text: 'DISCOVERY — THESSA', sub: 'Ice Caves · +30 FUEL from the Halcyon cache', age: 0.3, maxAge: 2.6 };
    return;
  }

  if (name === 'map') {
    // The system chart, late in the survey: five of six sites charted, the
    // Pale Signal revealed, the route drawn, one leg left to fly.
    game.elapsed = 241;
    game.timeLeft = 119;
    game.fuel = 38;
    game.ore = 31;
    game.credits = 356;
    chartSite(game, 'vireo');
    chartSite(game, 'halcyon');
    chartSite(game, 'ashkara');
    chartSite(game, 'thessa');
    chartSite(game, 'marrow');
    world.paleSignal.revealed = true;
    const marrow = world.planets.find((p) => p.id === 'marrow');
    setShip(game, marrow.x - 120, marrow.y + 60, -1.2, 0, 0);
    game.ship.thrusting = false;
    game.navTarget = { x: world.paleSignal.x, y: world.paleSignal.y, label: 'THE PALE SIGNAL' };
    game.mapOpen = true;
    baseLog(game);
    game.addLog('DISCOVERY — Ashkara: Glass Flats. Something melted the sand flat.');
    game.addLog('LOG — Something is answering our scans. A signal, pale and patient, at the edge of the Reach.');
    game.addLog('DISCOVERY — Marrow: Ring Debris. The debris field is wreckage — old, and not ours.');
    return;
  }

  if (name === 'win') {
    // Mission complete: every site charted, docked home, score tallied.
    game.elapsed = 312;
    game.timeLeft = 48;
    game.fuel = 86;
    game.ore = 4;
    game.credits = 512;
    chartSite(game, 'vireo');
    chartSite(game, 'ashkara');
    chartSite(game, 'thessa');
    chartSite(game, 'marrow');
    chartSite(game, 'halcyon');
    world.paleSignal.revealed = true;
    chartSite(game, 'pale');
    setShip(game, world.anchor.x + 30, world.anchor.y - 8, -Math.PI / 2, 0, 0);
    game.ship.thrusting = false;
    game.docked = true;
    game.score += Math.floor(game.timeLeft) * MISSION.timeBonusPerSec;
    game.state = 'won';
    baseLog(game);
    game.addLog('DISCOVERY — The Pale Signal: Signal Source. A beacon older than the Reach.');
    game.addLog('MISSION COMPLETE — the Pale Signal is charted and the Kestrel-9 is home.');
    return;
  }

  // Unknown shot name: unfreeze and play normally from the title screen.
  game.frozen = false;
  game.state = 'title';
}
