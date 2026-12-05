// scan.js — the scan pulse and everything a discovery sets in motion.
// Scanning is the verb of the game: it charts sites, writes the survey log,
// pays out the Halcyon's fuel cache on Thessa, and wakes the Pale Signal
// once three sites are on the chart.

import { MISSION } from './config.js';
import { allSites, spawnBurst } from './world.js';
import { playScanPing, playDiscoveryChime } from './audio.js';

export function fireScan(game) {
  const { ship, world } = game;
  if (game.scanCooldown > 0) return;
  if (game.fuel < MISSION.scanFuelCost) {
    game.addLog('SCAN — not enough fuel. The dish stays dark.');
    return;
  }
  game.fuel -= MISSION.scanFuelCost;
  game.scanCooldown = MISSION.scanCooldownSec;
  world.pulses.push({ x: ship.x, y: ship.y, age: 0, maxAge: 0.9, range: 260 });
  playScanPing();

  let found = null;
  for (const site of allSites(world)) {
    if (site.charted) continue;
    if (site.id === 'pale' && !site.revealed) continue;
    const d = Math.hypot(ship.x - site.x, ship.y - site.y);
    if (d <= MISSION.scanRange + site.radius) {
      found = site;
      break;
    }
  }

  if (!found) {
    game.addLog('SCAN — nothing but static and old starlight.');
    return;
  }

  found.charted = true;
  world.chartedCount++;
  game.discoveries++;
  game.score += MISSION.discoveryScore;
  spawnBurst(world, found.x, found.y, '#7dff9e', 26, 90);
  playDiscoveryChime();
  game.addLog(`DISCOVERY — ${found.name}: ${found.site}. ${found.blurb}`);
  game.banner = { text: `DISCOVERY — ${found.name.toUpperCase()}`, sub: found.site, age: 0, maxAge: 2.6 };

  // The chain: the Halcyon's manifest points at a fuel cache on Thessa.
  if (found.id === 'halcyon') {
    game.addLog('LOG — Halcyon manifest recovered: emergency fuel cache buried on THESSA.');
  }
  // Scanning Thessa after the manifest was found pays out the cache.
  if (found.id === 'thessa' && !world.fuelCacheFound) {
    world.fuelCacheFound = true;
    game.fuel = Math.min(MISSION.maxFuel, game.fuel + 30);
    game.addLog('LOG — Fuel cache cracked open on Thessa. +30 FUEL.');
  }
  // Three charted sites wake the Pale Signal at the edge of the Reach.
  if (world.chartedCount === 3 && !world.paleSignal.revealed) {
    world.paleSignal.revealed = true;
    spawnBurst(world, world.paleSignal.x, world.paleSignal.y, '#ffd166', 40, 120);
    game.addLog('LOG — Something is answering our scans. A signal, pale and patient, at the edge of the Reach.');
    game.banner = { text: 'NEW SIGNAL DETECTED', sub: 'The Pale Signal — chart it, then come home', age: 0, maxAge: 3.2 };
  }
}

// Mining: hold E beside a drifting ore rock and it gives up its helium-3.
export function mineStep(game, dt) {
  const { ship, world, input } = game;
  if (!input.isDown('e')) return;
  for (const node of world.oreNodes) {
    if (node.ore <= 0) continue;
    const d = Math.hypot(ship.x - node.x, ship.y - node.y);
    if (d > MISSION.mineRadius + node.radius) continue;
    const take = Math.min(node.ore, MISSION.mineOrePerSec * dt);
    node.ore -= take;
    game.ore += take;
    game.oreFloat += take;
    if (game.oreFloat >= 1) {
      game.oreFloat -= 1;
      game.score += MISSION.oreScore;
      spawnBurst(world, node.x, node.y, '#ffd166', 3, 40);
    }
    return;
  }
}
