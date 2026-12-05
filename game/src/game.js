// game.js — the state machine and the rules that bind the pieces together.
// Title → playing → won / lost. Fuel, hull, the SOL clock, docking, the
// survey log, and the objective line all live here.

import { VIEW_W, VIEW_H, MISSION, SHIP, CONTROLS_HINT, MISSION_BRIEF } from './config.js';
import { buildWorld, advanceWorld, allSites, spawnBurst } from './world.js';
import { createShip, stepShip } from './physics.js';
import { fireScan, mineStep } from './scan.js';
import { drawGame } from './render.js';
import {
  ensureAudio, playPickupBlip, playDockClunk, playWinSting, playLoseSting,
  toggleMute, stopThrustHum,
} from './audio.js';

export const TOTAL_SITES = 6;

export function createGame(canvas, input) {
  const world = buildWorld(7);
  const ship = createShip();
  const game = {
    canvas, input, world, ship,
    state: 'title', // title | playing | won | lost
    frozen: false,  // screenshot staging freezes the simulation
    paused: false,
    timeLeft: MISSION.timeLimitSec,
    elapsed: 0,
    fuel: MISSION.startFuel,
    hull: MISSION.maxHull,
    ore: 0,
    oreFloat: 0,
    credits: 0,
    creditsFloat: 0,
    discoveries: 0,
    score: 0,
    scanCooldown: 0,
    banner: null,
    log: [],
    docked: false,
    dockTime: 0,
    mapOpen: false,
    navTarget: null,
    loseReason: '',
    shake: 0,
    muted: false,
    hoverSite: null,
    shipScale: 1,   // the cover shot stages the ship closer to the camera
    bigLabels: false,

    addLog(text) {
      const t = Math.floor(this.elapsed);
      const mm = String(Math.floor(t / 60)).padStart(2, '0');
      const ss = String(t % 60).padStart(2, '0');
      this.log.push(`T+${mm}:${ss}  ${text}`);
      if (this.log.length > 40) this.log.shift();
    },

    objective() {
      if (this.state === 'won') return 'MISSION COMPLETE — the Reach is charted.';
      if (this.discoveries < 3) return `Chart ${3 - this.discoveries} more site${3 - this.discoveries === 1 ? '' : 's'} to trace the signal.`;
      if (!this.world.paleSignal.charted) return 'Chart THE PALE SIGNAL at the edge of the Reach.';
      return 'All sites charted — dock at ANCHOR STATION to come home.';
    },

    start() {
      this.state = 'playing';
      this.addLog('LAUNCH — Kestrel-9 away from Anchor. The Reach is unmapped. Good hunting, Voss.');
      this.addLog('LOG — Survey brief: scan every site. Fuel and the SOL clock are both short.');
    },

    win() {
      this.state = 'won';
      this.score += Math.floor(this.timeLeft) * MISSION.timeBonusPerSec;
      stopThrustHum();
      playWinSting();
      this.addLog(`MISSION COMPLETE — the Pale Signal is charted and the Kestrel-9 is home. Score ${this.score}.`);
    },

    lose(reason) {
      this.state = 'lost';
      this.loseReason = reason;
      stopThrustHum();
      playLoseSting();
      this.addLog(`SIGNAL LOST — ${reason}`);
    },
  };
  game.addLog('KESTREL REACH SURVEY — SSV Kestrel-9, pilot Ilya Voss.');
  return game;
}

function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function formatClock(sec) {
  return fmtClock(sec);
}

export function updateGame(game, dt) {
  const { input, ship, world } = game;
  if (input.wasPressed('u')) game.muted = toggleMute();
  if (input.wasPressed('m')) game.mapOpen = !game.mapOpen;
  if (input.wasPressed('p') && game.state === 'playing') game.paused = !game.paused;
  if (game.banner) {
    game.banner.age += dt;
    if (game.banner.age >= game.banner.maxAge) game.banner = null;
  }
  if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 2.4);

  if (game.state === 'title') {
    advanceWorld(world, dt * 0.4);
    if (input.wasPressed('Enter') || input.mouse.clicked) {
      ensureAudio();
      game.start();
    }
    return;
  }
  if (game.state === 'won' || game.state === 'lost') {
    advanceWorld(world, dt * 0.3);
    if (input.wasPressed('Enter') || input.wasPressed('r')) {
      const fresh = createGame(game.canvas, game.input);
      Object.assign(game, fresh);
      game.state = 'title';
    }
    return;
  }

  // --- playing ---
  if (game.paused) return;
  game.elapsed += dt;
  game.timeLeft -= dt;
  if (game.scanCooldown > 0) game.scanCooldown -= dt;

  // Fuel: thrust and braking burn it; empty tanks strand the ship.
  if (ship.thrusting) game.fuel -= SHIP.thrustFuelPerSec * dt;
  if (ship.braking) game.fuel -= SHIP.brakeFuelPerSec * dt;
  if (game.fuel <= 0) {
    game.fuel = 0;
    game.lose('Out of fuel — the Kestrel-9 drifts silent among the stars.');
    return;
  }
  if (game.timeLeft <= 0) {
    game.timeLeft = 0;
    game.lose('The SOL clock ran out — the survey window closed with the Reach unmapped.');
    return;
  }

  if (input.wasPressed(' ')) fireScan(game);

  // Mouse: click a site to lock it as the nav target, click empty space for
  // a waypoint. The dashed course line and distance readout follow it.
  if (input.mouse.clicked) {
    ensureAudio();
    const mx = input.mouse.clickX;
    const my = input.mouse.clickY;
    let best = null;
    let bestD = 34;
    for (const site of allSites(world)) {
      if (site.id === 'pale' && !site.revealed) continue;
      const d = Math.hypot(mx - site.x, my - site.y);
      if (d < bestD) { bestD = d; best = site; }
    }
    const ad = Math.hypot(mx - world.anchor.x, my - world.anchor.y);
    if (ad < 40) {
      game.navTarget = { x: world.anchor.x, y: world.anchor.y, label: 'ANCHOR STATION' };
    } else if (best) {
      game.navTarget = { x: best.x, y: best.y, label: best.charted ? best.name : 'UNKNOWN SIGNAL' };
    } else {
      game.navTarget = { x: mx, y: my, label: 'WAYPOINT' };
    }
  }

  // Hover a site to read its name.
  game.hoverSite = null;
  if (input.mouse.inside) {
    for (const site of allSites(world)) {
      if (site.id === 'pale' && !site.revealed) continue;
      if (Math.hypot(input.mouse.x - site.x, input.mouse.y - site.y) < site.radius + 14) {
        game.hoverSite = site;
        break;
      }
    }
  }

  // Docking: slow and close to Anchor refuels, sells ore, and — once every
  // site is charted — ends the mission in a win.
  const anchorD = Math.hypot(ship.x - world.anchor.x, ship.y - world.anchor.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  const wasDocked = game.docked;
  game.docked = anchorD < 52 && speed < 60;
  if (game.docked && !wasDocked) {
    playDockClunk();
    game.addLog('DOCKED — Anchor Station. Tanks filling, ore offloading.');
  }
  if (game.docked) {
    game.dockTime += dt;
    game.fuel = Math.min(MISSION.maxFuel, game.fuel + MISSION.refuelPerSec * dt);
    if (game.ore >= 1) {
      const sell = Math.min(game.ore, 4 * dt); // ore offloads at 4 units a second
      game.ore -= sell;
      game.creditsFloat = (game.creditsFloat || 0) + sell * MISSION.oreSellPrice;
      game.credits = Math.floor(game.creditsFloat);
      if (Math.random() < dt * 2) playPickupBlip();
    }
    if (game.discoveries >= TOTAL_SITES && game.dockTime > 1.2) {
      game.win();
      return;
    }
  } else {
    game.dockTime = 0;
  }

  stepShip(ship, world, input, dt, (bodyName) => {
    game.fuel = Math.max(0, game.fuel - SHIP.hullScrapeFuel);
    game.hull = Math.max(0, game.hull - SHIP.hullScrapeDamage);
    game.shake = 0.6;
    game.addLog(`HULL — scrape against ${bodyName}. -${SHIP.hullScrapeFuel} FUEL, -${SHIP.hullScrapeDamage} HULL. Mind the gravity.`);
    if (game.hull <= 0) {
      game.lose('Hull breached — the Kestrel-9 broke apart against the rocks.');
    }
  });
  if (game.state !== 'playing') return;
  mineStep(game, dt);
  advanceWorld(world, dt);

  // Passive drift motes near the ship keep motion visible at low speed.
  if (Math.random() < dt * 6) {
    spawnBurst(world, ship.x + (Math.random() - 0.5) * 120, ship.y + (Math.random() - 0.5) * 120, '#5d7ea6', 1, 4);
  }
}

export function renderGame(game) {
  drawGame(game);
}

export { CONTROLS_HINT, MISSION_BRIEF, VIEW_W, VIEW_H };
