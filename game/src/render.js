// render.js — everything the player sees, drawn on one canvas.
// The world (star, planets, wreck, signal, station, ore), the ship, the HUD
// bar, the survey log, the mission checklist, the chart overlay, and the
// title / win / lose screens.
//
// Two critic fixes live here:
//  - Site labels are never drawn inside the timer zone at the top centre
//    (y < 90, middle third of the screen): a label that would land there is
//    flipped to hang below its planet instead.
//  - The SOL header is one clean line: "SOL 214 — 05:56".

import { VIEW_W, VIEW_H, PALETTE, CONTROLS_HINT, MISSION_BRIEF, MISSION } from './config.js';
import { allSites } from './world.js';
import { formatClock, TOTAL_SITES } from './game.js';

const FONT = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
const MONO = "'Cascadia Code', 'SF Mono', Consolas, 'DejaVu Sans Mono', monospace";

// The timer lives in the top centre of the HUD; labels must stay out of it.
const TIMER_ZONE = { x0: 426, x1: 854, y1: 92 };

function pill(ctx, x, y, w, h, fill, edge) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function text(ctx, str, x, y, font, color, align) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function drawBackground(ctx, world) {
  ctx.fillStyle = '#04060d';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (const n of world.nebulae) {
    const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    g.addColorStop(0, `rgba(${n.color}, ${n.a})`);
    g.addColorStop(1, `rgba(${n.color}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
  }
  for (const s of world.stars) {
    const tw = 0.7 + 0.3 * Math.sin(world.time * s.tw + s.x);
    ctx.globalAlpha = s.a * tw;
    ctx.fillStyle = '#dfeaff';
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }
  ctx.globalAlpha = 1;
  // Faint orbit rings so the system reads as a map, not a scatter.
  ctx.strokeStyle = 'rgba(140, 180, 230, 0.10)';
  ctx.setLineDash([4, 8]);
  ctx.lineWidth = 1;
  for (const p of world.planets) {
    ctx.beginPath();
    ctx.arc(world.star.x, world.star.y, p.orbit, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawStar(ctx, world) {
  const s = world.star;
  const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.radius * 3.2);
  glow.addColorStop(0, 'rgba(255, 190, 90, 0.55)');
  glow.addColorStop(0.4, 'rgba(255, 140, 50, 0.16)');
  glow.addColorStop(1, 'rgba(255, 140, 50, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(s.x - s.radius * 3.2, s.y - s.radius * 3.2, s.radius * 6.4, s.radius * 6.4);
  const body = ctx.createRadialGradient(s.x - 10, s.y - 12, 4, s.x, s.y, s.radius);
  body.addColorStop(0, '#fff3c4');
  body.addColorStop(0.55, '#ffb347');
  body.addColorStop(1, '#e8641c');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'KESTREL', s.x, s.y + s.radius + 16, `bold 12px ${FONT}`, PALETTE.hudDim, 'center');
}

function drawSiteLabel(ctx, site, game) {
  const big = game && game.bigLabels;
  const nameFont = big ? `bold 14px ${FONT}` : `bold 12px ${FONT}`;
  const statusFont = big ? `12px ${MONO}` : `11px ${MONO}`;
  const status = site.charted ? '✓ CHARTED' : '? UNKNOWN SITE';
  const statusColor = site.charted ? PALETTE.good : PALETTE.accent;
  ctx.font = nameFont;
  const nameW = ctx.measureText(site.name).width;
  ctx.font = statusFont;
  const statusW = ctx.measureText(status).width;
  const w = Math.max(nameW, statusW) + 16;
  const h = big ? 38 : 34;

  // Default: the label hangs above its planet. If that box would intrude
  // into the timer zone at the top centre, hang it below the planet.
  let labelTop = site.y - site.radius - 26 - 11;
  const overlapsTimer =
    labelTop < TIMER_ZONE.y1 &&
    site.x + w / 2 > TIMER_ZONE.x0 &&
    site.x - w / 2 < TIMER_ZONE.x1;
  const below = overlapsTimer || labelTop < 86;
  if (below) labelTop = site.y + site.radius + 16;

  // Nearly opaque, so a label that lands on top of the log panel reads
  // cleanly instead of letting log text ghost through it.
  pill(ctx, site.x - w / 2, labelTop, w, h, 'rgba(4, 10, 20, 0.94)', 'rgba(140,190,255,0.22)');
  text(ctx, site.name, site.x, labelTop + h / 2 - 8, nameFont, PALETTE.hud, 'center');
  text(ctx, status, site.x, labelTop + h / 2 + 9, statusFont, statusColor, 'center');
  if (!site.charted) {
    // A pulsing "?" marker on the far side of the label from the planet.
    const pulse = 0.6 + 0.4 * Math.sin(Date.now() / 350);
    ctx.globalAlpha = pulse;
    const qy = below ? labelTop + h + 16 : labelTop - 12;
    text(ctx, '?', site.x, qy, `bold 15px ${FONT}`, PALETTE.accent, 'center');
    ctx.globalAlpha = 1;
  }
}

function drawPlanet(ctx, p, world, game) {
  // Atmosphere rim.
  const rim = ctx.createRadialGradient(p.x, p.y, p.radius * 0.85, p.x, p.y, p.radius * 1.35);
  rim.addColorStop(0, 'rgba(255,255,255,0)');
  rim.addColorStop(0.75, p.colors[1] + '44');
  rim.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.radius * 1.35, 0, Math.PI * 2);
  ctx.fill();
  // Body.
  const g = ctx.createRadialGradient(p.x - p.radius * 0.35, p.y - p.radius * 0.4, p.radius * 0.1, p.x, p.y, p.radius);
  g.addColorStop(0, p.colors[1]);
  g.addColorStop(0.6, p.colors[0]);
  g.addColorStop(1, p.colors[2]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
  ctx.fill();
  // Surface marks: bands and a ring for the giant, lava cracks, craters.
  ctx.save();
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
  ctx.clip();
  if (p.kind === 'giant') {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let i = -2; i <= 2; i++) ctx.fillRect(p.x - p.radius, p.y + i * p.radius * 0.36, p.radius * 2, p.radius * 0.13);
    ctx.strokeStyle = 'rgba(220, 200, 255, 0.75)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.radius * 1.9, p.radius * 0.5, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220, 200, 255, 0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.radius * 2.25, p.radius * 0.62, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  } else if (p.kind === 'lava') {
    ctx.strokeStyle = 'rgba(255, 220, 120, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(p.x - p.radius * 0.7, p.y - p.radius * 0.2);
    ctx.quadraticCurveTo(p.x, p.y + p.radius * 0.3, p.x + p.radius * 0.7, p.y - p.radius * 0.3);
    ctx.moveTo(p.x - p.radius * 0.6, p.y + p.radius * 0.45);
    ctx.quadraticCurveTo(p.x + p.radius * 0.1, p.y + p.radius * 0.1, p.x + p.radius * 0.6, p.y + p.radius * 0.5);
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (const c of p.craters) {
      ctx.beginPath();
      ctx.arc(p.x + c.dx * p.radius, p.y + c.dy * p.radius, c.r * p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  drawSiteLabel(ctx, p, game);
}

function drawDerelict(ctx, world, game) {
  const d = world.derelict;
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(0.5 + Math.sin(world.time * 0.1) * 0.05);
  ctx.fillStyle = '#5a6068';
  ctx.fillRect(-18, -5, 36, 10);
  ctx.fillStyle = '#3a3f45';
  ctx.fillRect(2, -9, 12, 8);
  ctx.fillStyle = '#c23b12';
  ctx.fillRect(-18, -5, 36, 2);
  ctx.strokeStyle = '#8a929c';
  ctx.lineWidth = 1;
  ctx.strokeRect(-18, -5, 36, 10);
  // Blinking distress light.
  const blink = (Math.sin(world.time * 3) > 0) ? '#ff5d5d' : '#5c1300';
  ctx.fillStyle = blink;
  ctx.beginPath();
  ctx.arc(14, -8, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawSiteLabel(ctx, d, game);
}

function drawPaleSignal(ctx, world, game) {
  const s = world.paleSignal;
  if (!s.revealed) return;
  const pulse = 0.5 + 0.5 * Math.sin(world.time * 2.2);
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = `rgba(255, 209, 102, ${0.5 - i * 0.15})`;
    ctx.lineWidth = 2;
    const r = s.radius + i * 10 + pulse * 8;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.PI / 4 + world.time * 0.4);
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(-7, -7, 14, 14);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2;
  ctx.strokeRect(-11, -11, 22, 22);
  ctx.restore();
  drawSiteLabel(ctx, s, game);
}

function drawAnchor(ctx, world) {
  const a = world.anchor;
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.strokeStyle = '#7dff9e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, a.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.rotate(world.time * 0.5);
  ctx.strokeStyle = 'rgba(125, 255, 158, 0.6)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.rotate((Math.PI * 2) / 3);
    ctx.beginPath();
    ctx.moveTo(a.radius, 0);
    ctx.lineTo(a.radius + 10, 0);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#0d3d28';
  ctx.beginPath();
  ctx.arc(a.x, a.y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = (Math.sin(world.time * 4) > 0) ? '#7dff9e' : '#2a7a44';
  ctx.beginPath();
  ctx.arc(a.x, a.y, 4, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'ANCHOR STATION', a.x, a.y + a.radius + 16, `bold 12px ${FONT}`, PALETTE.good, 'center');
  text(ctx, 'HOME · REFUEL · SELL ORE', a.x, a.y + a.radius + 31, `11px ${MONO}`, PALETTE.hudDim, 'center');
}

function drawOreNodes(ctx, world) {
  for (const n of world.oreNodes) {
    if (n.ore <= 0) continue;
    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.rotate(n.rot);
    ctx.fillStyle = '#6b7280';
    ctx.beginPath();
    ctx.moveTo(9, -3); ctx.lineTo(3, -9); ctx.lineTo(-7, -7); ctx.lineTo(-10, 2); ctx.lineTo(-4, 9); ctx.lineTo(6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(1, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.font = `10px ${MONO}`;
    ctx.fillStyle = PALETTE.accent;
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.ceil(n.ore)} He-3`, n.x, n.y + 20);
  }
}

function drawShip(ctx, game) {
  const { ship, world } = game;
  const s = game.shipScale || 1;
  // Trail.
  ctx.strokeStyle = 'rgba(120, 190, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ship.trail.forEach((pt, i) => {
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  });
  ctx.stroke();
  // Faint scan-range ring so the player can feel the scan's reach.
  ctx.strokeStyle = 'rgba(140, 200, 255, 0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(ship.x, ship.y, MISSION.scanRange, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  ctx.scale(s, s);
  if (ship.thrusting) {
    // Engine flame: a bright core with a longer, softer outer tongue so the
    // burn reads clearly even at a glance.
    const flick = 16 + Math.random() * 12;
    const outer = ctx.createLinearGradient(-12, 0, -12 - flick * 1.5, 0);
    outer.addColorStop(0, 'rgba(255, 160, 60, 0.85)');
    outer.addColorStop(1, 'rgba(255, 90, 30, 0)');
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.moveTo(-12, -8);
    ctx.lineTo(-12 - flick * 1.5, 0);
    ctx.lineTo(-12, 8);
    ctx.closePath();
    ctx.fill();
    const core = ctx.createLinearGradient(-12, 0, -12 - flick, 0);
    core.addColorStop(0, 'rgba(255, 230, 150, 0.98)');
    core.addColorStop(1, 'rgba(255, 140, 40, 0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.moveTo(-12, -4.5);
    ctx.lineTo(-12 - flick, 0);
    ctx.lineTo(-12, 4.5);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a sleek survey skiff — long dart nose, swept solar wings.
  ctx.fillStyle = '#dfe9f5';
  ctx.beginPath();
  ctx.moveTo(17, 0);
  ctx.lineTo(-8, -7);
  ctx.lineTo(-13, -3);
  ctx.lineTo(-13, 3);
  ctx.lineTo(-8, 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2b6cb0';
  ctx.fillRect(-13, -12, 5, 5);
  ctx.fillRect(-13, 7, 5, 5);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-13, -12, 5, 1.5);
  ctx.fillRect(-13, 10.5, 5, 1.5);
  ctx.fillStyle = '#123a5c';
  ctx.beginPath();
  ctx.arc(6, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9fd8ff';
  ctx.beginPath();
  ctx.arc(7, -1, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Scan cooldown arc under the ship.
  if (game.scanCooldown > 0) {
    const frac = 1 - game.scanCooldown / MISSION.scanCooldownSec;
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ship.x, ship.y, 22 * s, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
  }
}

function drawPulsesAndParticles(ctx, world) {
  for (const pu of world.pulses) {
    const frac = pu.age / pu.maxAge;
    ctx.strokeStyle = `rgba(140, 220, 255, ${0.85 * (1 - frac)})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(pu.x, pu.y, 20 + frac * pu.range, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(140, 220, 255, ${0.4 * (1 - frac)})`;
    ctx.beginPath();
    ctx.arc(pu.x, pu.y, 12 + frac * pu.range * 0.6, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const pt of world.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
}

function drawNavLine(ctx, game) {
  const nav = game.navTarget;
  if (!nav) return;
  const { ship } = game;
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(nav.x, nav.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const d = Math.hypot(nav.x - ship.x, nav.y - ship.y);
  const mx = (ship.x + nav.x) / 2;
  const my = (ship.y + nav.y) / 2;
  const navText = `${nav.label} · ${Math.round(d * 10)} km`;
  ctx.font = `bold 11px ${MONO}`;
  const navW = ctx.measureText(navText).width + 20;
  pill(ctx, mx - navW / 2, my - 26, navW, 18, 'rgba(4,10,20,0.75)', null);
  text(ctx, navText, mx, my - 17, `bold 11px ${MONO}`, PALETTE.accent, 'center');
  ctx.strokeStyle = PALETTE.accent;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(nav.x, nav.y, 10, 0, Math.PI * 2);
  ctx.stroke();
}

// Site labels are drawn twice: once with the world (so the title screen,
// dimmed by its overlay, still shows them) and once after the HUD panels,
// so a label near the log panel — the Pale Signal's, at the Reach's edge —
// is never half-hidden behind a panel.
function drawSiteLabels(ctx, game) {
  for (const site of allSites(game.world)) {
    if (site.id === 'pale' && !site.revealed) continue;
    drawSiteLabel(ctx, site, game);
  }
}

function bar(ctx, x, y, w, frac, color) {
  pill(ctx, x, y, w, 14, 'rgba(255,255,255,0.08)', null);
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y + 1, (w - 2) * Math.max(0, Math.min(1, frac)), 12);
}

function drawHud(ctx, game) {
  const { fuel, hull, ore, credits, discoveries } = game;
  pill(ctx, 0, 0, VIEW_W, 84, 'rgba(4, 10, 20, 0.88)', 'rgba(140,190,255,0.18)');
  // Left: identity.
  text(ctx, 'SSV KESTREL-9', 16, 22, `bold 19px ${FONT}`, PALETTE.hud, 'left');
  text(ctx, 'PILOT ILYA VOSS · KESTREL REACH SURVEY', 16, 46, `11px ${MONO}`, PALETTE.hudDim, 'left');
  // Bottom row: fuel, hull, ore, credits.
  text(ctx, 'FUEL', 16, 70, `bold 12px ${MONO}`, PALETTE.hudDim, 'left');
  const fuelFrac = fuel / MISSION.maxFuel;
  const fuelColor = fuelFrac > 0.5 ? '#7dff9e' : fuelFrac > 0.25 ? '#ffd166' : '#ff5d5d';
  bar(ctx, 56, 62, 110, fuelFrac, fuelColor);
  text(ctx, `${Math.ceil(fuel)}`, 172, 70, `bold 14px ${MONO}`, fuelColor, 'left');
  text(ctx, 'HULL', 208, 70, `bold 12px ${MONO}`, PALETTE.hudDim, 'left');
  const hullFrac = hull / MISSION.maxHull;
  const hullColor = hullFrac > 0.5 ? '#7fb8ff' : hullFrac > 0.25 ? '#ffd166' : '#ff5d5d';
  bar(ctx, 254, 62, 110, hullFrac, hullColor);
  text(ctx, `${Math.ceil(hull)}%`, 370, 70, `bold 14px ${MONO}`, hullColor, 'left');
  text(ctx, `ORE ${Math.floor(ore)} He-3`, 424, 70, `bold 14px ${MONO}`, PALETTE.accent, 'left');
  text(ctx, `CREDITS ${credits} ¢`, 540, 70, `bold 14px ${MONO}`, PALETTE.hud, 'left');
  // Centre: the SOL clock, one clean line — no dangling "T-" prefix.
  const lowTime = game.timeLeft < 60;
  text(ctx, `SOL 214 — ${formatClock(game.timeLeft)}`, 640, 34, `bold 26px ${MONO}`, lowTime ? PALETTE.danger : PALETTE.hud, 'center');
  // Right: charted count + objective + score.
  text(ctx, `CHARTED ${discoveries}/${TOTAL_SITES}`, 1264, 22, `bold 19px ${FONT}`, discoveries >= TOTAL_SITES ? PALETTE.good : PALETTE.hud, 'right');
  text(ctx, game.objective(), 1264, 46, `11px ${MONO}`, PALETTE.hudDim, 'right');
  text(ctx, `SCORE ${game.score}`, 1264, 68, `bold 13px ${MONO}`, PALETTE.accent, 'right');
  // Docked indicator.
  if (game.docked) {
    pill(ctx, 540, 92, 200, 24, 'rgba(13, 61, 40, 0.9)', 'rgba(125,255,158,0.5)');
    text(ctx, '◉ DOCKED — REFUELLING · SELLING ORE', 640, 104, `bold 12px ${MONO}`, PALETTE.good, 'center');
  }
}

function wrapLog(ctx, str, maxW) {
  const words = str.split(' ');
  const lines = [];
  let cur = '';
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = word;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawChecklist(ctx, game, x, y, w) {
  const h = 104;
  pill(ctx, x, y, w, h, 'rgba(20, 28, 8, 0.82)', 'rgba(255,209,102,0.35)');
  text(ctx, 'MISSION — CHART THE REACH', x + 12, y + 16, `bold 12px ${FONT}`, PALETTE.accent, 'left');
  const rows = [
    {
      done: game.discoveries >= TOTAL_SITES,
      mark: game.discoveries >= TOTAL_SITES ? '✓' : '○',
      label: `Chart 6 sites (${game.discoveries}/6)`,
    },
    {
      done: game.world.paleSignal.charted,
      mark: game.world.paleSignal.charted ? '✓' : game.world.paleSignal.revealed ? '◐' : '○',
      label: 'Trace THE PALE SIGNAL',
    },
    {
      done: game.state === 'won',
      mark: game.state === 'won' ? '✓' : '○',
      label: 'Dock home at ANCHOR',
    },
  ];
  rows.forEach((row, i) => {
    const ry = y + 40 + i * 24;
    text(ctx, row.mark, x + 12, ry, `bold 14px ${MONO}`, row.done ? PALETTE.good : PALETTE.hudDim, 'left');
    text(ctx, row.label, x + 32, ry, `12px ${MONO}`, row.done ? PALETTE.good : PALETTE.hud, 'left');
  });
}

function drawLogPanel(ctx, game) {
  const x = 1000, y = 96, w = 264, h = 300;
  pill(ctx, x, y, w, h, PALETTE.panel, PALETTE.panelEdge);
  text(ctx, 'SURVEY LOG', x + 12, y + 16, `bold 13px ${FONT}`, PALETTE.hud, 'left');
  text(ctx, '— what the Reach told us —', x + 12, y + 32, `11px ${MONO}`, PALETTE.hudDim, 'left');
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.beginPath();
  ctx.moveTo(x + 12, y + 44);
  ctx.lineTo(x + w - 12, y + 44);
  ctx.stroke();
  const lines = game.log.slice(-5);
  ctx.font = `12px ${MONO}`;
  let ly = y + 60;
  for (const entry of lines) {
    const wrapped = wrapLog(ctx, entry, w - 24);
    for (const line of wrapped) {
      if (ly > y + h - 8) break;
      text(ctx, line, x + 12, ly, `12px ${MONO}`, PALETTE.log, 'left');
      ly += 15;
    }
  }
  // Objective box under the log.
  const oy = y + h + 10;
  pill(ctx, x, oy, w, 64, 'rgba(20, 28, 8, 0.82)', 'rgba(255,209,102,0.35)');
  text(ctx, 'NEXT', x + 12, oy + 14, `bold 11px ${MONO}`, PALETTE.accent, 'left');
  ctx.font = `12px ${MONO}`; // measure with the exact font the lines are drawn in
  const obj = wrapLog(ctx, game.objective(), w - 32);
  obj.slice(0, 2).forEach((line, i) => text(ctx, line, x + 12, oy + 32 + i * 15, `12px ${MONO}`, PALETTE.hud, 'left'));
  // Mission checklist, always visible in the right column.
  drawChecklist(ctx, game, x, oy + 74, w);
}

function drawHints(ctx, game) {
  text(ctx, CONTROLS_HINT, 16, VIEW_H - 14, `12px ${MONO}`, PALETTE.hudDim, 'left');
  if (game.hoverSite) {
    const s = game.hoverSite;
    const label = s.charted ? `${s.name} — ${s.site}` : `${s.name} — uncharted site`;
    pill(ctx, game.input.mouse.x + 14, game.input.mouse.y - 12, ctx.measureText(label).width + 20, 22, 'rgba(4,10,20,0.85)', PALETTE.panelEdge);
    text(ctx, label, game.input.mouse.x + 24, game.input.mouse.y - 1, `12px ${MONO}`, PALETTE.hud, 'left');
  }
  const right = [];
  if (game.paused) right.push('PAUSED');
  if (game.muted) right.push('SOUND OFF [U]');
  else right.push('P PAUSE · U SOUND');
  text(ctx, right.join('   '), VIEW_W - 16, VIEW_H - 14, `12px ${MONO}`, PALETTE.hudDim, 'right');
}

function drawBanner(ctx, game) {
  if (!game.banner) return;
  const b = game.banner;
  const frac = b.age / b.maxAge;
  const alpha = frac < 0.15 ? frac / 0.15 : frac > 0.7 ? (1 - frac) / 0.3 : 1;
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  // Top-left, under the HUD: the top-centre slot collides with planet labels.
  pill(ctx, 60, 96, 520, 64, 'rgba(4, 14, 26, 0.88)', 'rgba(125,255,158,0.55)');
  text(ctx, b.text, 320, 118, `bold 20px ${FONT}`, PALETTE.good, 'center');
  text(ctx, b.sub, 320, 142, `12px ${MONO}`, PALETTE.hud, 'center');
  ctx.globalAlpha = 1;
}

function drawMapOverlay(ctx, game) {
  const { world } = game;
  // Lighter dim than a full blackout: the chart should feel like a bright
  // instrument panel, not a curtain over the game.
  ctx.fillStyle = 'rgba(2, 5, 12, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'SYSTEM CHART — KESTREL REACH', 640, 112, `bold 26px ${FONT}`, PALETTE.hud, 'center');
  text(ctx, 'Every site you have charted, and every one still waiting.  [M] to close', 640, 140, `13px ${MONO}`, PALETTE.hudDim, 'center');
  const cx = 480, cy = 400, scale = 0.62;
  const toMap = (wx, wy) => [cx + (wx - world.star.x) * scale, cy + (wy - world.star.y) * scale];
  // Orbit rings.
  ctx.strokeStyle = 'rgba(140,180,230,0.35)';
  ctx.lineWidth = 1.5;
  for (const p of world.planets) {
    ctx.beginPath();
    ctx.arc(cx, cy, p.orbit * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Survey route: dashed green through the charted sites, in chart order.
  const charted = allSites(world).filter((s) => s.charted);
  ctx.strokeStyle = 'rgba(125, 255, 158, 0.8)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  charted.forEach((s, i) => {
    const [sx, sy] = toMap(s.x, s.y);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.stroke();
  // Course line from the ship to its nav target, so the next leg is visible.
  if (game.navTarget) {
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.85)';
    ctx.beginPath();
    const [shx, shy] = toMap(game.ship.x, game.ship.y);
    const [tx, ty] = toMap(game.navTarget.x, game.navTarget.y);
    ctx.moveTo(shx, shy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // Star + sites.
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'KESTREL', cx, cy + 26, `bold 12px ${MONO}`, PALETTE.accent, 'center');
  for (const [i, s] of allSites(world).entries()) {
    if (s.id === 'pale' && !s.revealed) continue;
    const [sx, sy] = toMap(s.x, s.y);
    ctx.fillStyle = s.charted ? PALETTE.good : PALETTE.accent;
    ctx.beginPath();
    ctx.arc(sx, sy, s.charted ? 7 : 5, 0, Math.PI * 2);
    ctx.fill();
    if (s.id === 'pale') {
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Labels cycle right / left / below so neighbouring sites never stack.
    const label = `${s.charted ? '✓' : '?'} ${s.name} — ${s.charted ? s.site : 'uncharted'}`;
    const color = s.charted ? PALETTE.good : PALETTE.hud;
    if (i % 3 === 0) {
      text(ctx, label, sx + 12, sy, `13px ${MONO}`, color, 'left');
    } else if (i % 3 === 1) {
      text(ctx, label, sx - 12, sy, `13px ${MONO}`, color, 'right');
    } else {
      text(ctx, label, sx, sy + 20, `13px ${MONO}`, color, 'center');
    }
  }
  // Ship position.
  const [shx, shy] = toMap(game.ship.x, game.ship.y);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(shx, shy, 4, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'KESTREL-9', shx + 10, shy, `bold 12px ${MONO}`, '#fff', 'left');
  // Legend.
  text(ctx, '✓ charted      ? uncharted      — — survey route      ✦ the Pale Signal wakes after 3 charted sites', 640, 660, `12px ${MONO}`, PALETTE.hudDim, 'center');
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(2, 5, 12, 0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'PALE SIGNAL', 640, 200, `bold 78px ${FONT}`, '#eaf4ff', 'center');
  text(ctx, '— SURVEY OF THE KESTREL REACH —', 640, 252, `bold 17px ${MONO}`, PALETTE.accent, 'center');
  pill(ctx, 340, 292, 600, 74, 'rgba(4, 14, 26, 0.85)', PALETTE.panelEdge);
  const brief = wrapLog(ctx, MISSION_BRIEF, 560);
  brief.forEach((line, i) => text(ctx, line, 640, 314 + i * 18, `14px ${FONT}`, PALETTE.hud, 'center'));
  const blink = 0.55 + 0.45 * Math.sin(Date.now() / 400);
  ctx.globalAlpha = blink;
  text(ctx, '▶  PRESS ENTER OR CLICK TO LAUNCH', 640, 420, `bold 20px ${FONT}`, PALETTE.good, 'center');
  ctx.globalAlpha = 1;
  text(ctx, CONTROLS_HINT, 640, 470, `13px ${MONO}`, PALETTE.hudDim, 'center');
  text(ctx, 'Fuel and the SOL clock are both short. Scan everything. Come home.', 640, 496, `13px ${MONO}`, PALETTE.hudDim, 'center');
  text(ctx, 'An original game · sound on for the full survey (U mutes)', 640, 640, `12px ${MONO}`, PALETTE.hudDim, 'center');
}

function drawEndScreen(ctx, game) {
  ctx.fillStyle = 'rgba(2, 5, 12, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const won = game.state === 'won';
  pill(ctx, 340, 120, 600, 420, 'rgba(4, 14, 26, 0.92)', won ? 'rgba(125,255,158,0.6)' : 'rgba(255,93,93,0.6)');
  text(ctx, won ? '✦ SIGNAL CHARTED ✦' : 'SIGNAL LOST', 640, 175, `bold 40px ${FONT}`, won ? PALETTE.good : PALETTE.danger, 'center');
  const sub = won ? 'The Pale Signal is mapped. The Reach is yours, Voss.' : game.loseReason;
  const subLines = wrapLog(ctx, sub, 520);
  subLines.slice(0, 2).forEach((line, i) => text(ctx, line, 640, 216 + i * 20, `14px ${FONT}`, PALETTE.hud, 'center'));
  const rows = [
    ['SITES CHARTED', `${game.discoveries}/${TOTAL_SITES}`],
    ['ORE MINED', `${Math.floor(game.ore)} He-3`],
    ['CREDITS EARNED', `${game.credits} ¢`],
    ['HULL REMAINING', `${Math.ceil(game.hull)}%`],
    ['TIME TO SPARE', formatClock(game.timeLeft)],
    ['FINAL SCORE', `${game.score}`],
  ];
  let y = 272;
  for (const [label, value] of rows) {
    text(ctx, label, 420, y, `bold 15px ${MONO}`, PALETTE.hudDim, 'left');
    text(ctx, value, 860, y, `bold 17px ${MONO}`, PALETTE.accent, 'right');
    y += 32;
  }
  const blink = 0.55 + 0.45 * Math.sin(Date.now() / 400);
  ctx.globalAlpha = blink;
  text(ctx, 'PRESS ENTER TO FLY AGAIN', 640, 492, `bold 16px ${FONT}`, PALETTE.hud, 'center');
  ctx.globalAlpha = 1;
}

export function drawGame(game) {
  const ctx = game.canvas.getContext('2d');
  const { world } = game;
  ctx.save();
  if (game.shake > 0) {
    ctx.translate((Math.random() - 0.5) * game.shake * 8, (Math.random() - 0.5) * game.shake * 8);
  }
  drawBackground(ctx, world);
  drawStar(ctx, world);
  for (const p of world.planets) drawPlanet(ctx, p, world, game);
  drawDerelict(ctx, world, game);
  drawPaleSignal(ctx, world, game);
  drawAnchor(ctx, world);
  drawOreNodes(ctx, world);
  // The chart overlay draws its own course line; the world nav line under
  // it would ghost through the dim as stray text.
  if (!game.mapOpen) drawNavLine(ctx, game);
  drawShip(ctx, game);
  drawPulsesAndParticles(ctx, world);
  ctx.restore();

  if (game.state === 'title') {
    drawHud(ctx, game);
    drawTitle(ctx, game);
    return;
  }
  drawHud(ctx, game);
  drawLogPanel(ctx, game);
  drawSiteLabels(ctx, game);
  drawHints(ctx, game);
  drawBanner(ctx, game);
  if (game.mapOpen) drawMapOverlay(ctx, game);
  if (game.paused && game.state === 'playing' && !game.mapOpen) {
    ctx.fillStyle = 'rgba(2, 5, 12, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(ctx, '❚❚  PAUSED', 640, 350, `bold 44px ${FONT}`, PALETTE.hud, 'center');
    text(ctx, 'Press P to resume the survey', 640, 396, `15px ${MONO}`, PALETTE.hudDim, 'center');
  }
  if (game.state === 'won' || game.state === 'lost') drawEndScreen(ctx, game);
}
