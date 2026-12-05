// config.js — the single place where the Kestrel Reach is tuned.
// Every number the game balances on, and every named place in it, lives here
// so a balance change never means hunting through the drawing code.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The survey skiff SSV Kestrel-9.
export const SHIP = {
  radius: 13,
  thrustAccel: 150,      // px/s^2 while the main engine burns
  rotateSpeed: 3.4,      // rad/s
  maxSpeed: 265,
  brakeDamp: 1.9,        // exponential damping while S is held
  thrustFuelPerSec: 5.5,
  brakeFuelPerSec: 2.0,
  scanFuelCost: 5,
  hullScrapeFuel: 4,     // fuel lost when the hull kisses a world
  hullScrapeDamage: 12,  // hull % lost on the same scrape
};

// The mission clock and the economy.
export const MISSION = {
  timeLimitSec: 360,      // one SOL of survey time, 6:00 on the clock
  startFuel: 100,
  maxFuel: 100,
  maxHull: 100,
  scanRange: 175,
  scanCooldownSec: 1.4,
  scanFuelCost: 5,
  dockRadius: 46,
  dockSpeedMax: 55,
  refuelPerSec: 22,
  oreSellPrice: 12,       // credits per unit of He-3
  mineRadius: 30,
  mineOrePerSec: 2.6,
  discoveryScore: 100,
  oreScore: 10,
  timeBonusPerSec: 2,
};

// Kestrel, the star at the heart of the system.
export const STAR = { x: 640, y: 360, radius: 46, name: 'KESTREL', gravity: 5200 };

// Anchor Station: home. Dock here to refuel, sell ore, and finish the survey.
export const ANCHOR = { x: 148, y: 606, radius: 26, name: 'ANCHOR STATION' };

// The four planets. Each hides one survey site; a site is "?" until scanned.
export const PLANETS = [
  {
    id: 'vireo', name: 'VIREO', site: 'Canopy Ruins', kind: 'jungle',
    orbit: 148, angle: 0.7, speed: 0.021, radius: 26,
    colors: ['#1d7a4d', '#3fae6e', '#0d3d28'], gravity: 1500,
    blurb: 'A jungle world. Stone arches rise out of the canopy — not natural.',
  },
  {
    id: 'ashkara', name: 'ASHKARA', site: 'Glass Flats', kind: 'lava',
    orbit: 214, angle: 2.6, speed: 0.016, radius: 22,
    colors: ['#c23b12', '#ff7a2a', '#5c1300'], gravity: 1300,
    blurb: 'A lava world. The flats are glass — something melted the sand flat.',
  },
  {
    id: 'thessa', name: 'THESSA', site: 'Ice Caves', kind: 'ice',
    orbit: 284, angle: 4.4, speed: 0.012, radius: 18,
    colors: ['#bfe3ff', '#5d9bd6', '#1c3a5c'], gravity: 1100,
    blurb: 'An ice moon. The caves breathe warm air. A fuel cache sleeps here.',
  },
  {
    id: 'marrow', name: 'MARROW', site: 'Ring Debris', kind: 'giant',
    orbit: 356, angle: 5.5, speed: 0.009, radius: 40,
    colors: ['#8a6fd6', '#c9a8ff', '#3c2a6e'], gravity: 2600,
    blurb: 'A ringed giant. The debris field is wreckage — old, and not ours.',
  },
];

// The wreck of the survey ship that flew this route before you.
export const DERELICT = {
  id: 'halcyon', name: 'SSV HALCYON', site: 'Derelict', kind: 'wreck',
  orbit: 322, angle: 1.9, speed: 0.010, radius: 16, gravity: 500,
  blurb: 'The Halcyon never came home. Her manifest names a fuel cache on Thessa.',
};

// The Pale Signal: it does not exist until three sites are charted.
export const PALE_SIGNAL = {
  id: 'pale', name: 'THE PALE SIGNAL', site: 'Signal Source', kind: 'signal',
  x: 1188, y: 128, radius: 14,
  blurb: 'A beacon older than the Reach, answering your scans in your own voice.',
};

export const ORE_NODES = 10;   // drifting He-3 asteroids, 6 ore each
export const STAR_COUNT = 230;  // background stars

export const CONTROLS_HINT =
  'W thrust · A/D steer · S brake · SPACE scan · E mine · M chart · CLICK set course';

export const MISSION_BRIEF =
  'Chart every site in the Kestrel Reach, trace the Pale Signal, and bring the Kestrel-9 home to Anchor before the SOL clock runs out.';

export const PALETTE = {
  hud: '#cfe8ff',
  hudDim: '#7fa3c4',
  accent: '#ffd166',
  danger: '#ff5d5d',
  good: '#7dff9e',
  log: '#9fd8c9',
  panel: 'rgba(8, 18, 32, 0.82)',
  panelEdge: 'rgba(140, 190, 255, 0.28)',
};
